# Música do anúncio, composta por código (sem direitos de terceiros): amapiano / afro-house moderno a 112 bpm, em Lá menor.
# Elementos: log drum (o "boing" do amapiano), bombo 4/4, palmas no 2 e 4, shaker com swing, hi-hat aberto, piano elétrico (FM)
# a "bombear" com o bombo, pluck com um gancho melódico, riser e impacto. A estrutura segue as cenas do vídeo:
# intro calma → entra a batida (registo) → groove → pausa com riser → drop no logotipo → saída.
# uso: python3 musica.py <segundos> <saida.wav> [t_entrada_batida] [t_drop]
import sys, wave
import numpy as np

SR = 48000
DUR = float(sys.argv[1]) if len(sys.argv) > 1 else 80.0
OUT = sys.argv[2] if len(sys.argv) > 2 else 'musica.wav'
T_BEAT_IN = float(sys.argv[3]) if len(sys.argv) > 3 else 16.3   # entra a batida completa
T_DROP = float(sys.argv[4]) if len(sys.argv) > 4 else 71.1      # drop final (logotipo)
BPM = 112.0
BEAT = 60.0 / BPM
BAR = 4 * BEAT
STEP = BEAT / 4
SWING = 0.18 * STEP  # atraso dos 16 avos pares (groove do amapiano)
OFF = T_DROP - round(T_DROP / BAR) * BAR  # grelha alinhada para o drop cair no início de um compasso
N = int(DUR * SR)
L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(11)

def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR

def add(start, sig, g=1.0, pan=0.0):
    i = int(round(start * SR))
    if i >= N or i + len(sig) <= 0: return
    a = max(0, -i); i = max(0, i); j = min(N, i + len(sig) - a)
    s = sig[a:a + j - i] * g
    L[i:j] += s * (1 - pan) ** 0.5 * 1.41 / 2 ** 0.5; R[i:j] += s * (1 + pan) ** 0.5 * 1.41 / 2 ** 0.5

def hp(x, k=1):  # agudos: diferenças sucessivas
    for _ in range(k): x = np.diff(x, prepend=0)
    return x

# ---------- instrumentos ----------
def kick():
    t = tt(0.42); f = 52 + 110 * np.exp(-t * 32)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
    click = hp(rng.standard_normal(len(t)), 1) * np.exp(-t * 400) * 0.25
    return np.tanh((s + click) * 1.6)

def log_drum(m, d=0.42):
    t = tt(d); f0 = hz(m); f = f0 * (1 + 0.9 * np.exp(-t * 55)) * (1 - 0.03 * t)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) + 0.45 * np.sin(2 * ph) * np.exp(-t * 9) + 0.2 * np.sin(3 * ph) * np.exp(-t * 14)
    env = np.minimum(1, t * 600) * np.exp(-t * 5.5)
    return np.tanh(s * env * 2.4) * 0.8

def clap():
    t = tt(0.25); nz = hp(rng.standard_normal(len(t)), 1)
    env = np.exp(-t * 30) + 0.6 * np.exp(-np.maximum(0, t - 0.011) * 30) * (t > 0.011) + 0.5 * np.exp(-np.maximum(0, t - 0.022) * 22) * (t > 0.022)
    return nz * env * 0.45

def rim():
    t = tt(0.06); return (np.sin(2 * np.pi * 1700 * t) + 0.5 * hp(rng.standard_normal(len(t)))) * np.exp(-t * 90) * 0.5

def shaker(acc):
    t = tt(0.07); return hp(rng.standard_normal(len(t)), 2) * np.exp(-t * (60 if acc else 85)) * 0.06

def hat_open():
    t = tt(0.22); return hp(rng.standard_normal(len(t)), 2) * np.exp(-t * 16) * 0.04

def ep(ms, d):  # piano elétrico FM (tipo Rhodes)
    t = tt(d); s = np.zeros(len(t))
    for k, m in enumerate(ms):
        f = hz(m); idx = 1.8 * np.exp(-t * 4) + 0.3
        s += np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t + k)) * (1 + 0.15 * np.sin(2 * np.pi * 5 * t))
    env = np.minimum(1, t / 0.008) * np.exp(-t * 0.9) * np.minimum(1, (d - t) / 0.05)
    return s * env / len(ms)

def pluck(m, d=0.32):
    t = tt(d); f = hz(m)
    s = np.sin(2 * np.pi * f * t + 1.2 * np.exp(-t * 20) * np.sin(2 * np.pi * 2 * f * t)) + 0.3 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 18)
    return s * np.minimum(1, t * 800) * np.exp(-t * 9)

def sub_boom():
    t = tt(2.2); f = 34 + 60 * np.exp(-t * 6)
    return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6) * 1.5)

def crash():
    t = tt(2.0); return hp(rng.standard_normal(len(t)), 2) * np.exp(-t * 2.2) * 0.22

def riser(d):
    t = tt(d); x = t / d
    nz = hp(rng.standard_normal(len(t)), 1) * (0.2 + 0.8 * x)
    tone = np.sin(2 * np.pi * np.cumsum(220 + 900 * x ** 2) / SR) * 0.25
    return (nz * 0.35 + tone) * x ** 2

# ---------- harmonia e padrões ----------
# Am9 – Fmaj7 – C(add9) – G6  (graves do log drum: A, F, C, G)
CHORDS = [[57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [55, 60, 64, 67, 74], [55, 59, 62, 64, 67]]
ROOTS = [45, 41, 48, 43]
LOG_PAT = [(0, 0), (3, 0), (6, 12), (8, 0), (10, 7), (11, 0), (14, 12)]  # (16 avo, intervalo)
EP_PAT = [(0, 1.0), (3, 0.7), (6, 0.8), (10, 0.75), (12, 0.6)]          # stabs de acordes (16 avo, força)
HOOK = [(0, 76), (2, 79), (3, 76), (6, 74), (8, 72), (10, 74), (11, 76), (14, 69)]  # pentatónica de Lá menor

K, CL, RM, HO = kick(), clap(), rim(), hat_open()
pump = np.ones(N)  # "bombar" dos acordes (sidechain falso pelo bombo)
first = int(np.floor((0 - OFF) / BAR)); last = int(np.ceil((DUR - OFF) / BAR))
t_break = T_DROP - 2 * BAR + BEAT * 0  # 2 compassos de pausa com riser antes do drop
for b in range(first, last):
    t0 = OFF + b * BAR
    if t0 + BAR <= 0 or t0 >= DUR: continue
    ci = b % 4; chord = CHORDS[ci]; root = ROOTS[ci]
    full = t0 >= T_BEAT_IN - BAR * 0.5 and not (t_break <= t0 < T_DROP)
    mid = 8.0 - BAR * 0.5 <= t0 < T_BEAT_IN - BAR * 0.5       # 8–16 s: log drum + shaker, sem bombo
    brk = t_break <= t0 < T_DROP
    final = t0 >= T_DROP
    sw = lambda s: t0 + s * STEP + (SWING if s % 2 else 0)
    # acordes: sempre (intro mais suave)
    gch = 0.34 if (full or final) else (0.30 if mid else 0.42)
    for s, v in EP_PAT if (full or final or mid) else [(0, 1.0), (8, 0.7)]:
        d = STEP * (3 if s in (0, 6) else 2) + 0.12
        add(sw(s), ep(chord, d if (full or final or mid) else BAR / 2), gch * v, -0.2)
        add(sw(s) + 0.012, ep([m + 12 for m in chord[:3]], d if (full or final or mid) else BAR / 2), gch * v * 0.35, 0.3)
    if brk:
        continue
    if not (mid or full or final):  # intro: só um shaker suave e rim, para não ficar vazio
        for s in range(0, 16, 2): add(sw(s), shaker(s % 4 == 2), 0.5, 0.3)
        for s in (6, 14): add(sw(s), RM, 0.18, -0.4)
    if mid or full or final:
        for s, iv in LOG_PAT:
            add(sw(s), log_drum(root - 12 + iv), 0.5 if not mid else 0.4)
        for s in range(16):
            add(sw(s), shaker(s % 4 == 2), 1.0 if s % 2 else 0.6, 0.35 if s % 2 else -0.35)
    if full or final:
        for k in range(4):
            add(t0 + k * BEAT, K, 0.9)
            i = int((t0 + k * BEAT) * SR)
            if 0 <= i < N:
                j = min(N, i + int(BEAT * SR)); x = np.arange(j - i) / SR
                pump[i:j] = np.minimum(pump[i:j], 1 - 0.45 * np.exp(-x * 9))
            add(t0 + k * BEAT + BEAT / 2, HO, 1.0, 0.25)
        for k in (1, 3): add(t0 + k * BEAT, CL, 0.85, -0.05)
        for s in (3, 7, 13): add(sw(s), RM, 0.35, 0.5)
        if final or (b % 8) in (4, 5):  # gancho melódico de vez em quando e sempre no final
            for s, m in HOOK: add(sw(s), pluck(m), 0.13 if not final else 0.19, 0.15)
    # viragem de bateria no compasso antes da entrada da batida
    if T_BEAT_IN - BAR * 1.5 <= t0 < T_BEAT_IN - BAR * 0.5:
        for s in (12, 13, 14, 15): add(sw(s), CL, 0.3 + 0.12 * (s - 12))

# pausa: riser e rufo antes do drop
add(t_break, riser(T_DROP - t_break), 0.55)
for k in range(16):
    tk = T_DROP - BAR + k * STEP
    add(tk, CL, 0.12 + 0.04 * k)
# drop: impacto
add(T_DROP, sub_boom(), 0.9); add(T_DROP, crash(), 1.0, -0.3); add(T_DROP + 0.01, crash(), 1.0, 0.3)

# eco curto (espaço) para dar profundidade
def space(x):
    y = x.copy()
    for d, g in ((0.031, 0.22), (0.067, 0.16), (0.113, 0.11), (0.171, 0.07)):
        k = int(d * SR); y[k:] += x[:-k] * g
    return y
L = space(L * pump ** 0.4); R = space(R * pump ** 0.4)

t = np.arange(N) / SR
fade = np.minimum(1, t / 1.2) * np.minimum(1, (DUR - t) / 2.5)
mix = np.stack([L * fade, R * fade], axis=1)
mix = np.tanh(mix / (np.percentile(np.abs(mix), 99.9) + 1e-9) * 0.9) * 0.92
pcm = (mix / np.max(np.abs(mix)) * 0.89 * 32767).astype('<i2')
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok', OUT, DUR, 's', f'{BPM:.0f} bpm', f'drop {T_DROP}s')
