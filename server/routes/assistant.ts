// Assistente de voz do motorista (ADR-031): conversa falada com o Gemini Live, a partir do telemóvel.
// A chave NUNCA sai do servidor: o motorista (com viagem em curso) recebe um token efémero de uso único, válido poucos minutos.
// ⚠️ DEPENDÊNCIA EXTERNA: GEMINI_API_KEY (Google AI Studio). Opcional: GEMINI_LIVE_MODEL (senão escolhe-se sozinho, da lista
// de modelos da conta, um que suporte conversa em tempo real com áudio nativo). Sem chave → 503 e o telemóvel usa o plano B
// (voz do telemóvel + respostas calculadas localmente).
import { GoogleGenAI } from '@google/genai';
import { route, ok, HttpError } from '../http.js';
import { one } from '../db.js';
import { requireDriver, asDriver, limitOr429, getMember } from '../auth.js';

let cachedModel: { name: string; at: number } | null = null;

/** Modelo Live: GEMINI_LIVE_MODEL, ou o 1.º da conta que suporte bidiGenerateContent (áudio nativo de preferência). */
export async function liveModel(key: string): Promise<string> {
  if (process.env.GEMINI_LIVE_MODEL) return process.env.GEMINI_LIVE_MODEL;
  if (cachedModel && Date.now() - cachedModel.at < 6 * 3600_000) return cachedModel.name;
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
  if (!r.ok) throw new HttpError(503, 'assistente_indisponivel', `modelos: HTTP ${r.status}`);
  const j = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  const live = (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('bidiGenerateContent')).map((m) => m.name.replace(/^models\//, ''));
  const pick = live.find((n) => /native-audio/.test(n) && !/thinking/.test(n)) ?? live.find((n) => /live/.test(n)) ?? live[0];
  if (!pick) throw new HttpError(503, 'assistente_indisponivel', 'nenhum modelo Live nesta conta');
  cachedModel = { name: pick, at: Date.now() };
  return pick;
}

/** Token efémero (v1alpha): 1 uso, nova sessão só nos próximos 2 min, sessão até 30 min. */
async function ephemeralToken(key: string) {
  const ai = new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: 'v1alpha' } });
  const now = Date.now();
  const tok = await ai.authTokens.create({ config: { uses: 1, newSessionExpireTime: new Date(now + 2 * 60_000).toISOString(), expireTime: new Date(now + 30 * 60_000).toISOString() } });
  if (!tok.name) throw new HttpError(503, 'assistente_indisponivel', 'token vazio');
  return tok.name;
}

route('POST', '/api/driver/assistant/token', async (req) => {
  const d = await requireDriver(req);
  await limitOr429(`assist:${d.driverId}`, 3600, 120); // ~1 sessão por minuto no máximo
  const trip = await asDriver(d, (c) => one(c, `select id from trips where driver_id = $1 and status in ('em_viagem','pausada') and deleted_at is null limit 1`, [d.driverId]));
  if (!trip) throw new HttpError(409, 'sem_viagem_ativa');
  const key = process.env.GEMINI_API_KEY;
  if (process.env.ASSISTANT_STUB === '1' && !process.env.VERCEL) return ok({ token: 'stub-token', model: 'stub-live-model', stub: true });
  if (!key) throw new HttpError(503, 'assistente_indisponivel');
  try {
    const [model, token] = await Promise.all([liveModel(key), ephemeralToken(key)]);
    return ok({ token, model, voice: process.env.GEMINI_LIVE_VOICE || 'Orus' });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.warn('[assistente]', (e as Error).message);
    throw new HttpError(503, 'assistente_indisponivel');
  }
});

// Plataforma: confirma a chave sem telemóvel (lista de modelos + token efémero + pedido curto de texto).
route('GET', '/api/platform/assistant/selftest', async (req) => {
  const m = await getMember(req);
  if (!m) throw new HttpError(401, 'nao_autenticado');
  if (!m.isPlatformAdmin) throw new HttpError(403, 'sem_permissao');
  const key = process.env.GEMINI_API_KEY;
  if (!key) return ok({ ok: false, step: 'chave', error: 'GEMINI_API_KEY não está definida na Vercel.' });
  const out: Record<string, unknown> = { ok: false };
  try {
    out.liveModel = await liveModel(key);
    await ephemeralToken(key); out.token = true;
    const ai = new GoogleGenAI({ apiKey: key });
    const r = await ai.models.generateContent({ model: process.env.GEMINI_MODEL || 'gemini-2.5-flash', contents: 'Responde só: OK' });
    out.text = (r.text ?? '').trim().slice(0, 40);
    out.ok = true;
  } catch (e) { out.error = (e as Error).message.slice(0, 300); }
  return ok(out);
});
