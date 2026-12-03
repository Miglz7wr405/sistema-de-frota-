// Assistente de voz do motorista (ADR-031). Dois motores com a mesma interface:
//  • Gemini Live (áudio nativo, vozes naturais): token efémero pedido ao servidor; a chave nunca está no telemóvel.
//    O microfone só abre nas janelas de escuta (depois de o assistente falar, ou ao tocar em "Falar") → poucos dados.
//    Os números vêm SEMPRE das ferramentas (assistantTools) calculadas no telemóvel — o modelo não inventa km nem horas.
//  • Plano B local (sem chave, sem rede, limite atingido, erro): voz do telemóvel + reconhecimento do navegador + answer().
// ⚠️ DEPENDÊNCIA EXTERNA: Gemini Live (plano grátis com limites de sessões/minutos). Não testado com o serviço real aqui.
import { driverApi } from './useDriverRuntime';
import { TOOL_DECLARATIONS, runTool, type TripContext } from './assistantTools';

export type AssistantPhase = 'idle' | 'connecting' | 'speaking' | 'listening' | 'thinking';
export type AssistantEvents = { onPhase: (p: AssistantPhase) => void; onCaption: (who: 'ai' | 'driver', text: string) => void; onMode: (m: 'gemini' | 'local') => void };
type Local = { speak: (t: string) => boolean; answer: (q: string) => string };

const SYSTEM = (c: TripContext) => `És o copiloto por voz de um motorista de camião em Moçambique, na viagem de ${c.origin} para ${c.destination}.
Fala SEMPRE em português de Moçambique (como em Portugal, nunca português do Brasil), com frases curtas e simples, tom calmo e amigo.
Nunca inventes números, lugares nem horas: para onde está, quanto falta, próxima localidade, chegada ou velocidade chama SEMPRE a ferramenta
estado_viagem; para "quanto falta até X" chama distancia_ate. Se a ferramenta disser sem dados ou que o local não está na rota, diz isso.
As distâncias são pela estrada. Responde em uma ou duas frases. Se o motorista disser que tem sono ou está cansado, aconselha a parar num lugar
seguro e descansar. Mensagens que começam por [SISTEMA] são instruções da app, não do motorista: não as leias em voz alta.`;

const b64ToBytes = (b: string) => Uint8Array.from(atob(b), (ch) => ch.charCodeAt(0));
function pcm16ToB64(f: Float32Array) {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) out[i] = Math.max(-1, Math.min(1, f[i]!)) * 0x7fff;
  const u8 = new Uint8Array(out.buffer); let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}

const WORKLET = `class M extends AudioWorkletProcessor{constructor(){super();this.b=[];this.n=0}process(i){const c=i[0]&&i[0][0];if(c){this.b.push(new Float32Array(c));this.n+=c.length;if(this.n>=1600){const o=new Float32Array(this.n);let k=0;for(const x of this.b){o.set(x,k);k+=x.length}this.port.postMessage(o,[o.buffer]);this.b=[];this.n=0}}return true}}registerProcessor('if-mic',M)`;

/** Altifalante: PCM 16 bits 24 kHz do Gemini, em fila sem cortes. */
class Speaker {
  ctx: AudioContext | null = null; private at = 0; private srcs: AudioBufferSourceNode[] = [];
  unlock() { if (!this.ctx) this.ctx = new AudioContext({ sampleRate: 24000 }); void this.ctx.resume().catch(() => {}); }
  play(b64: string) {
    this.unlock(); const ctx = this.ctx!;
    const bytes = b64ToBytes(b64); const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 1);
    const buf = ctx.createBuffer(1, pcm.length, 24000); const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i]! / 0x8000;
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination);
    this.at = Math.max(this.at, ctx.currentTime + 0.05); s.start(this.at); this.at += buf.duration;
    this.srcs.push(s); s.onended = () => { this.srcs = this.srcs.filter((x) => x !== s); };
  }
  get playing() { return !!this.ctx && this.ctx.currentTime < this.at - 0.02; }
  async drained() { while (this.playing) await new Promise((r) => setTimeout(r, 120)); }
  stop() { this.srcs.forEach((s) => { try { s.stop(); } catch { /* */ } }); this.srcs = []; this.at = 0; }
}

/** Microfone: PCM 16 kHz em pedaços de 100 ms, só enquanto a janela de escuta está aberta. */
class Mic {
  private ctx: AudioContext | null = null; private stream: MediaStream | null = null; private node: AudioWorkletNode | null = null;
  async start(onChunk: (b64: string) => void) {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.ctx = new AudioContext({ sampleRate: 16000 });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    await this.ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    this.node = new AudioWorkletNode(this.ctx, 'if-mic');
    this.node.port.onmessage = (e) => onChunk(pcm16ToB64(e.data as Float32Array));
    this.ctx.createMediaStreamSource(this.stream).connect(this.node);
  }
  stop() {
    try { this.node?.disconnect(); } catch { /* */ }
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => {});
    this.ctx = null; this.stream = null; this.node = null;
  }
  get on() { return !!this.stream; }
}

type LiveSession = { sendClientContent: (p: unknown) => void; sendRealtimeInput: (p: unknown) => void; sendToolResponse: (p: unknown) => void; close: () => void };

export class DriverAssistant {
  mode: 'gemini' | 'local' = 'gemini';
  private session: LiveSession | null = null;
  private connecting: Promise<LiveSession> | null = null;
  private speaker = new Speaker(); private mic = new Mic();
  private turnWaiters: (() => void)[] = []; private heardWaiters: (() => void)[] = [];
  private idleTimer: ReturnType<typeof setTimeout> | null = null; private busy = false; private failedAt = 0;
  private aiText = ''; private driverText = ''; private tapped = false;
  constructor(private ctx: () => TripContext, private local: Local, private ev: AssistantEvents) {}

  /** Chamar num toque do utilizador: o Chrome só deixa tocar áudio depois de um gesto. */
  unlock() { this.speaker.unlock(); }
  get running() { return this.busy; }

  // ── Gemini ──
  private async connect(): Promise<LiveSession> {
    if (this.session) return this.session;
    if (this.connecting) return this.connecting;
    this.ev.onPhase('connecting');
    this.connecting = (async () => {
      const tok = await driverApi<{ token: string; model: string; voice?: string; stub?: boolean }>('/api/driver/assistant/token', 'POST');
      if (tok.stub) throw new Error('stub');
      const { GoogleGenAI, Modality } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: tok.token, httpOptions: { apiVersion: 'v1alpha' } });
      const s = await ai.live.connect({
        model: tok.model,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: tok.voice || 'Orus' } } },
          systemInstruction: SYSTEM(this.ctx()),
          tools: [{ functionDeclarations: TOOL_DECLARATIONS as unknown as never[] }],
          inputAudioTranscription: {}, outputAudioTranscription: {},
        },
        callbacks: {
          onmessage: (m) => this.onMessage(m as unknown as Record<string, any>),
          onerror: () => { this.session = null; },
          onclose: () => { this.session = null; this.mic.stop(); this.flushTurn(); },
        },
      });
      this.session = s as unknown as LiveSession;
      this.ev.onMode('gemini');
      return this.session;
    })();
    try { return await this.connecting; } finally { this.connecting = null; }
  }

  private onMessage(m: Record<string, any>) {
    const sc = m.serverContent;
    if (m.toolCall?.functionCalls?.length) {
      this.ev.onPhase('thinking');
      const functionResponses = m.toolCall.functionCalls.map((f: { id?: string; name: string; args?: Record<string, unknown> }) =>
        ({ id: f.id, name: f.name, response: { output: runTool(this.ctx(), f.name, f.args) } }));
      this.session?.sendToolResponse({ functionResponses });
    }
    if (sc?.inputTranscription?.text) {
      this.driverText += sc.inputTranscription.text; this.ev.onCaption('driver', this.driverText.trim());
      if (this.driverText.trim().length > 1) { this.heardWaiters.splice(0).forEach((f) => f()); }
    }
    for (const p of sc?.modelTurn?.parts ?? []) {
      if (p.inlineData?.data) {
        if (this.mic.on) this.mic.stop(); // o assistente vai responder: fecha o microfone (sem eco)
        this.speaker.play(p.inlineData.data); this.ev.onPhase('speaking');
      }
    }
    if (sc?.outputTranscription?.text) { this.aiText += sc.outputTranscription.text; this.ev.onCaption('ai', this.aiText.trim()); }
    if (sc?.interrupted) this.speaker.stop();
    if (sc?.turnComplete) this.flushTurn();
  }
  private flushTurn() { this.turnWaiters.splice(0).forEach((f) => f()); }
  private turnDone(ms = 30_000) { return new Promise<void>((res) => { const t = setTimeout(res, ms); this.turnWaiters.push(() => { clearTimeout(t); res(); }); }); }

  /** Janela de escuta: true se o motorista falou (e o assistente já respondeu). */
  private async listenGemini(ms: number): Promise<boolean> {
    const s = this.session; if (!s) return false;
    this.tapped = false; this.driverText = '';
    this.ev.onPhase('listening');
    await this.mic.start((b64) => this.session?.sendRealtimeInput({ audio: { data: b64, mimeType: 'audio/pcm;rate=16000' } }));
    const spoke = await new Promise<boolean>((res) => {
      const t = setTimeout(() => res(false), ms);
      this.heardWaiters.push(() => { clearTimeout(t); res(true); });
    });
    if (!spoke || this.tapped) { this.mic.stop(); try { s.sendRealtimeInput({ audioStreamEnd: true }); } catch { /* */ } return spoke; }
    this.aiText = '';
    await this.turnDone(); await this.speaker.drained();
    this.mic.stop();
    return true;
  }

  private async converseGemini(kick: string | null, listenMs: number): Promise<boolean> {
    const s = await this.connect();
    if (kick) {
      this.aiText = '';
      s.sendClientContent({ turns: [{ role: 'user', parts: [{ text: kick }] }], turnComplete: true });
      this.ev.onPhase('thinking');
      await this.turnDone(); await this.speaker.drained();
    }
    let replied = false;
    for (let i = 0; i < 4; i++) { // até 4 trocas seguidas
      if (!(await this.listenGemini(i === 0 ? listenMs : 8_000))) break;
      replied = true;
      if (this.tapped) break; // tocou em "Estou aqui": não há fala para responder
    }
    return replied;
  }

  // ── Plano B local ──
  private async waitSynth() { await new Promise((r) => setTimeout(r, 300)); while ('speechSynthesis' in window && speechSynthesis.speaking) await new Promise((r) => setTimeout(r, 200)); }
  private recognize(ms: number): Promise<string | null> {
    const W = window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any };
    const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!SR) return new Promise((res) => setTimeout(() => res(null), ms)); // sem reconhecimento: só o toque "Estou aqui" conta
    return new Promise((res) => {
      const r = new SR(); r.lang = 'pt-PT'; r.interimResults = false; r.maxAlternatives = 1;
      let done = false; const end = (v: string | null) => { if (!done) { done = true; clearTimeout(t); try { r.stop(); } catch { /* */ } res(v); } };
      const t = setTimeout(() => end(null), ms);
      r.onresult = (e: any) => end(String(e.results?.[0]?.[0]?.transcript ?? '') || null);
      r.onerror = () => end(null); r.onend = () => end(null);
      try { r.start(); } catch { end(null); }
    });
  }
  private async sayLocal(text: string) { this.ev.onPhase('speaking'); this.ev.onCaption('ai', text); this.local.speak(text); await this.waitSynth(); }
  private async converseLocal(text: string | null, listenMs: number): Promise<boolean> {
    if (text) await this.sayLocal(text);
    this.ev.onPhase('listening');
    const q = await Promise.race([this.recognize(listenMs), new Promise<string>((res) => this.heardWaiters.push(() => res('__toque__')))]);
    this.heardWaiters = [];
    if (!q) return false;
    if (q !== '__toque__') { this.ev.onCaption('driver', q); await this.sayLocal(this.local.answer(q)); }
    return true;
  }

  // ── API usada pelo ecrã e pelo agendador ──
  /** O motorista tocou em "Estou aqui" (conta como resposta). */
  imHere() { this.tapped = true; this.mic.stop(); this.heardWaiters.splice(0).forEach((f) => f()); }
  stop() { this.speaker.stop(); this.mic.stop(); if ('speechSynthesis' in window) speechSynthesis.cancel(); this.flushTurn(); this.heardWaiters.splice(0).forEach((f) => f()); }

  /** Executa uma conversa. kick = instrução [SISTEMA] para o Gemini; localText = o que dizer no plano B. Devolve se o motorista respondeu. */
  async run(kick: string | null, localText: string | null, listenMs: number): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true; if (this.idleTimer) clearTimeout(this.idleTimer);
    try {
      const geminiOk = this.mode === 'gemini' || Date.now() - this.failedAt > 10 * 60_000; // volta a tentar o Gemini de 10 em 10 min
      if (geminiOk) {
        try { this.mode = 'gemini'; return await this.converseGemini(kick, listenMs); }
        catch { this.failedAt = Date.now(); this.mode = 'local'; this.ev.onMode('local'); this.session?.close(); this.session = null; this.mic.stop(); }
      }
      return await this.converseLocal(localText, listenMs);
    } finally {
      this.busy = false; this.ev.onPhase('idle');
      this.idleTimer = setTimeout(() => { this.session?.close(); this.session = null; }, 20_000); // fecha a sessão parada (poupa dados)
    }
  }
  dispose() { this.stop(); this.session?.close(); this.session = null; if (this.idleTimer) clearTimeout(this.idleTimer); }
}
