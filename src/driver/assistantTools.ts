// Ferramentas do assistente de voz (ADR-031): respostas SÓ com dados calculados no telemóvel (motor de progresso + rota rodoviária).
// Usadas pelo Gemini (function calling) e pelo plano B local. Sem dados → "sem dados" (nunca se inventa).
import type { RouteModel, Snapshot } from '@/lib/geo/progress';
import type { RouteDistrict } from './districtVoice';

export type TripContext = {
  snap: Snapshot | null; route: RouteModel | null;
  districts: RouteDistrict[]; // km já na escala do motor
  origin: string; destination: string; label: string | null; fmtTime: (ms: number) => string;
};

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^(cidade|distrito|vila) (de|da|do) /, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const r = (n: number) => Math.round(n);

/** estado_viagem: onde está, quanto falta, próxima localidade, chegada prevista, velocidade. */
export function tripStatus(c: TripContext): Record<string, unknown> {
  const s = c.snap;
  if (!s || s.kmDone == null) return { sem_dados: true, origem: c.origin, destino: c.destination, motivo: 'ainda sem posição GPS na rota' };
  const dist = [...c.districts].reverse().find((d) => d.km <= s.kmDone! + 0.05) ?? null;
  return {
    origem: c.origin, destino: c.destination,
    onde_esta: c.label ?? null,
    distrito: dist ? dist.name : null, provincia: dist?.province ?? s.provinceName ?? null,
    km_feitos: r(s.kmDone), km_por_fazer: s.kmLeft != null ? r(s.kmLeft) : null,
    proxima_localidade: s.nextPlace ? { nome: s.nextPlace.name, km: Math.max(1, r(s.nextPlace.km - s.kmDone)) } : null,
    chegada_prevista: s.etaDestination && s.etaConfidence !== 'indisponivel' ? c.fmtTime(s.etaDestination) : null,
    velocidade_kmh: s.speedKmh != null ? r(s.speedKmh) : null,
    fora_da_rota: s.offRoute,
  };
}

/** distancia_ate(local): km pela estrada, ao longo da rota planeada, até uma localidade, distrito ou o destino. */
export function distanceTo(c: TripContext, place: string): Record<string, unknown> {
  const q = norm(place ?? '');
  if (!q) return { erro: 'local em falta' };
  const s = c.snap;
  const candidates: { nome: string; km: number }[] = [
    ...(c.route?.places ?? []).map((p) => ({ nome: p.name, km: p.kmFromOrigin })),
    ...c.districts.map((d) => ({ nome: d.name, km: d.km })),
  ];
  const isDest = norm(c.destination) === q || norm(c.destination).includes(q) || q.includes(norm(c.destination));
  const hit = isDest ? null : candidates.find((p) => norm(p.nome) === q) ?? candidates.find((p) => norm(p.nome).includes(q) || q.includes(norm(p.nome)));
  if (!isDest && !hit) return { local: place, na_rota: false, motivo: 'esse local não está na rota desta viagem' };
  if (!s || s.kmDone == null) return { local: isDest ? c.destination : hit!.nome, sem_dados: true, motivo: 'ainda sem posição GPS na rota' };
  if (isDest) return s.kmLeft != null ? { local: c.destination, destino: true, km: r(s.kmLeft) } : { local: c.destination, sem_dados: true };
  const km = hit!.km - s.kmDone;
  return km > 0.5 ? { local: hit!.nome, km: Math.max(1, r(km)) } : { local: hit!.nome, ja_passou: true };
}

/** Declarações para o Gemini (function calling). */
export const TOOL_DECLARATIONS = [
  { name: 'estado_viagem', description: 'Estado atual da viagem do camião: onde está, distrito, km feitos e por fazer até ao destino, próxima localidade, hora prevista de chegada e velocidade. Dados reais do GPS e da rota pela estrada.' },
  { name: 'distancia_ate', description: 'Quilómetros que faltam pela estrada, ao longo da rota desta viagem, até uma localidade, distrito ou o destino.',
    parameters: { type: 'OBJECT', properties: { local: { type: 'STRING', description: 'Nome da localidade, distrito ou destino' } }, required: ['local'] } },
] as const;

export function runTool(c: TripContext, name: string, args: Record<string, unknown> | undefined): Record<string, unknown> {
  if (name === 'estado_viagem') return tripStatus(c);
  if (name === 'distancia_ate') return distanceTo(c, String(args?.local ?? ''));
  return { erro: 'ferramenta desconhecida' };
}

// ── Agendador (puro, testável): resumo de 5 em 5 min, "está aí?" de 2 em 2 min; 2 faltas seguidas → alarme ──
export type ScheduleCfg = { statusMs: number; checkinMs: number; retryMs: number };
export const DEFAULT_SCHEDULE: ScheduleCfg = { statusMs: 5 * 60_000, checkinMs: 2 * 60_000, retryMs: 15_000 };
export type ScheduleState = { lastStatus: number; lastCheckin: number; misses: number };
export const initialSchedule = (now: number): ScheduleState => ({ lastStatus: now, lastCheckin: now, misses: 0 });

export function nextAction(st: ScheduleState, now: number, cfg: ScheduleCfg): 'status' | 'checkin' | null {
  if (st.misses > 0) return now - st.lastCheckin >= cfg.retryMs ? 'checkin' : null; // repetir a pergunta sem resposta
  if (now - st.lastStatus >= cfg.statusMs) return 'status';
  if (now - st.lastCheckin >= cfg.checkinMs) return 'checkin';
  return null;
}

export function afterCheckin(st: ScheduleState, replied: boolean, now: number): { state: ScheduleState; alarm: boolean } {
  if (replied) return { state: { ...st, lastCheckin: now, misses: 0 }, alarm: false };
  if (st.misses + 1 >= 2) return { state: { ...st, lastCheckin: now, misses: 0 }, alarm: true };
  return { state: { ...st, lastCheckin: now, misses: st.misses + 1 }, alarm: false };
}
