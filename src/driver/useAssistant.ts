// Copiloto por voz no ecrã do motorista (ADR-031): agendador (de 5 em 5 min o resumo, de 2 em 2 min "Está aí?"),
// botão "Falar" e perguntas rápidas. Espera sempre que os avisos dos distritos acabem. Desligado quando o som está desligado.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '@/i18n/pt-MZ';
import { formatTime } from '@/lib/format';
import { answer } from '@/lib/geo/assistant';
import type { RouteModel, Snapshot } from '@/lib/geo/progress';
import { DriverAssistant, type AssistantPhase } from './liveAssistant';
import { afterCheckin, initialSchedule, nextAction, tripStatus, DEFAULT_SCHEDULE, type ScheduleCfg, type TripContext } from './assistantTools';
import { driverApi, type Me, type useDriverRuntime } from './useDriverRuntime';

const A = t.driverAssistant;
const KICK_STATUS = '[SISTEMA] Dá ao motorista, em uma ou duas frases, a atualização da viagem: chama estado_viagem e diz onde está e quanto falta para o destino.';
const KICK_CHECKIN = '[SISTEMA] Pergunta ao motorista, de forma curta e simpática, se está aí e se está tudo bem, se não está com sono. Depois espera pela resposta.';
const KICK_ALARM = '[SISTEMA] O motorista não respondeu duas vezes. Diz com firmeza: atenção, se estiver com sono pare num lugar seguro e descanse.';

/** Intervalos: de fábrica 5 min / 2 min; nos testes, localStorage "if_assist_cycle" = "statusS,checkinS". */
function scheduleCfg(): ScheduleCfg {
  try {
    const v = localStorage.getItem('if_assist_cycle');
    if (v) { const [s, c] = v.split(',').map(Number); if (s! > 0 && c! > 0) return { statusMs: s! * 1000, checkinMs: c! * 1000, retryMs: Math.min(15_000, c! * 500) }; }
  } catch { /* sem armazenamento */ }
  return DEFAULT_SCHEDULE;
}

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.6, 1.2].forEach((at) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'square'; o.frequency.value = 880; g.gain.value = 0.6;
      o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.4);
    });
    setTimeout(() => void ctx.close().catch(() => {}), 2500);
  } catch { /* sem áudio */ }
}

export function useAssistant(me: Me, rt: ReturnType<typeof useDriverRuntime>, muted: boolean) {
  const [phase, setPhase] = useState<AssistantPhase>('idle');
  const [caption, setCaption] = useState<{ who: 'ai' | 'driver'; text: string } | null>(null);
  const [mode, setMode] = useState<'gemini' | 'local' | null>(null); // só se sabe depois da 1.ª conversa
  const [checking, setChecking] = useState(false);
  const active = (me.trip?.status === 'em_viagem' || me.trip?.status === 'pausada') && !muted;

  // contexto com os km na escala da rota do servidor (igual ao que o ecrã mostra)
  const scale = rt.route && me.route ? rt.route.lengthM / me.route.lengthM : 1;
  const scaled = useMemo(() => {
    const s = rt.snap;
    const snap: Snapshot | null = s ? { ...s, kmDone: s.kmDone != null ? s.kmDone / scale : null, kmLeft: s.kmLeft != null ? s.kmLeft / scale : null,
      nextPlace: s.nextPlace ? { ...s.nextPlace, km: s.nextPlace.km / scale } : null } : null;
    const route: RouteModel | null = rt.route ? { ...rt.route, places: rt.route.places.map((p) => ({ ...p, kmFromOrigin: p.kmFromOrigin / scale })) } : null;
    return { snap, route };
  }, [rt.snap, rt.route, scale]);
  const ctx = useRef<TripContext | null>(null);
  ctx.current = { snap: scaled.snap, route: scaled.route, districts: me.route?.districts ?? [], origin: me.trip?.origin ?? '', destination: me.trip?.destination ?? '',
    label: rt.snap?.label ? t.label(rt.snap.label) : me.progress?.current_label ?? null, fmtTime: (ms) => formatTime(ms) };

  const localAnswer = useCallback((q: string) => {
    const c = ctx.current!;
    const a = answer(q, c.snap, c.route, { ...t.assistant, noInfo: t.voice.noInfo }, (ms) => formatTime(ms), (s) => (s.label ? t.label(s.label) : null));
    return a;
  }, []);
  const statusText = useCallback(() => {
    const s = tripStatus(ctx.current!) as { sem_dados?: boolean; onde_esta?: string | null; km_por_fazer?: number | null; proxima_localidade?: { nome: string; km: number } | null; chegada_prevista?: string | null };
    if (s.sem_dados) return A.noGps;
    return A.status(s.onde_esta ?? null, s.km_por_fazer ?? null, ctx.current!.destination, s.proxima_localidade ?? null, s.chegada_prevista ?? null);
  }, []);

  const asst = useRef<DriverAssistant | null>(null);
  if (!asst.current) {
    asst.current = new DriverAssistant(() => ctx.current!, { speak: (x) => rt.speak(x), answer: localAnswer },
      { onPhase: setPhase, onCaption: (who, text) => setCaption({ who, text }), onMode: setMode });
  }
  useEffect(() => () => asst.current?.dispose(), []);
  useEffect(() => { if (muted) asst.current?.stop(); }, [muted]);
  // o áudio só pode começar depois de um toque no ecrã
  useEffect(() => {
    const u = () => asst.current?.unlock();
    window.addEventListener('pointerdown', u);
    return () => window.removeEventListener('pointerdown', u);
  }, []);

  // agendador
  const sched = useRef(initialSchedule(Date.now()));
  const isBusy = rt.isBusy;
  useEffect(() => {
    if (!active) return;
    const cfg = scheduleCfg();
    sched.current = initialSchedule(Date.now());
    let stopped = false;
    const tick = async () => {
      const a = asst.current!;
      if (stopped || a.running || isBusy()) return;
      const act = nextAction(sched.current, Date.now(), cfg);
      if (act === 'status') {
        sched.current = { ...sched.current, lastStatus: Date.now() };
        await a.run(KICK_STATUS, statusText(), 6_000);
      } else if (act === 'checkin') {
        setChecking(true);
        const replied = await a.run(KICK_CHECKIN, A.checkin, 10_000);
        setChecking(false);
        const r = afterCheckin(sched.current, replied, Date.now());
        sched.current = r.state;
        if (r.alarm) {
          beep();
          await a.run(KICK_ALARM, A.alarm, 8_000);
          if (me.trip) void driverApi(`/api/driver/trips/${me.trip.id}/alertness`, 'POST', { at: new Date().toISOString(), km: ctx.current?.snap?.kmDone ?? null }).catch(() => {});
        }
      }
    };
    const h = setInterval(() => void tick(), 3_000);
    return () => { stopped = true; clearInterval(h); };
  }, [active, me.trip?.id, isBusy, statusText]);

  const talk = useCallback(() => {
    const a = asst.current!;
    a.unlock();
    if (a.running) { a.stop(); return; }
    void a.run(null, null, 8_000);
  }, []);
  const quick = useCallback((q: string) => {
    const txt = localAnswer(q);
    setCaption({ who: 'ai', text: txt });
    rt.speak(txt);
  }, [localAnswer, rt.speak]);
  const imHere = useCallback(() => asst.current?.imHere(), []);

  return { phase, caption, mode, checking, active, talk, quick, imHere };
}
