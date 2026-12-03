import { describe, expect, it } from 'vitest';
import { afterCheckin, distanceTo, initialSchedule, nextAction, tripStatus, DEFAULT_SCHEDULE as C, type TripContext } from './assistantTools';
import type { RouteModel, Snapshot } from '@/lib/geo/progress';

const route = { coords: [], cum: [], lengthM: 657700, plannedDurationS: 36000,
  places: [{ placeId: 'a', name: 'Nicoadala', kmFromOrigin: 35 }, { placeId: 'b', name: 'Caia', kmFromOrigin: 245 }, { placeId: 'c', name: 'Gorongosa', kmFromOrigin: 470 }] } as unknown as RouteModel;
const snap = { kmDone: 200, kmLeft: 457.7, nextPlace: { placeId: 'b', name: 'Caia', km: 245, eta: null }, etaDestination: Date.UTC(2026, 11, 3, 16, 0),
  etaConfidence: 'media', speedKmh: 72.4, offRoute: false, provinceName: 'Zambézia' } as unknown as Snapshot;
const ctx = (s: Snapshot | null = snap): TripContext => ({ snap: s, route, districts: [{ code: 'x', name: 'Mopeia', province: 'Zambézia', km: 120 }, { code: 'y', name: 'Caia', province: 'Sofala', km: 240 }],
  origin: 'Quelimane', destination: 'Cidade da Beira', label: 'A 45 km de Caia', fmtTime: () => '18:00' });

describe('assistente: ferramentas com dados reais', () => {
  it('estado da viagem', () => {
    expect(tripStatus(ctx())).toMatchObject({ km_feitos: 200, km_por_fazer: 458, distrito: 'Mopeia', proxima_localidade: { nome: 'Caia', km: 45 }, chegada_prevista: '18:00', velocidade_kmh: 72 });
    expect(tripStatus(ctx(null))).toMatchObject({ sem_dados: true });
  });
  it('distância até uma localidade da rota, o destino, uma já passada, e uma fora da rota', () => {
    expect(distanceTo(ctx(), 'Gorongosa')).toEqual({ local: 'Gorongosa', km: 270 });
    expect(distanceTo(ctx(), 'gorongosa?')).toEqual({ local: 'Gorongosa', km: 270 });
    expect(distanceTo(ctx(), 'Beira')).toMatchObject({ destino: true, km: 458 });
    expect(distanceTo(ctx(), 'Nicoadala')).toMatchObject({ ja_passou: true });
    expect(distanceTo(ctx(), 'Lichinga')).toMatchObject({ na_rota: false });
    expect(distanceTo(ctx(null), 'Caia')).toMatchObject({ sem_dados: true });
  });
});

describe('assistente: agendador', () => {
  it('2 min → pergunta; 5 min → resumo; 2 faltas seguidas → alarme', () => {
    let st = initialSchedule(0);
    expect(nextAction(st, 60_000, C)).toBeNull();
    expect(nextAction(st, 120_000, C)).toBe('checkin');
    let r = afterCheckin(st, true, 120_000); st = r.state; expect(r.alarm).toBe(false);
    expect(nextAction(st, 300_000, C)).toBe('status');
    st = { ...st, lastStatus: 300_000 };
    expect(nextAction(st, 240_000, C)).toBe('checkin');
    r = afterCheckin(st, false, 240_000); st = r.state; expect(r.alarm).toBe(false); expect(st.misses).toBe(1);
    expect(nextAction(st, 250_000, C)).toBeNull();
    expect(nextAction(st, 255_000, C)).toBe('checkin'); // repete 15 s depois
    r = afterCheckin(st, false, 255_000); expect(r.alarm).toBe(true); expect(r.state.misses).toBe(0);
  });
});
