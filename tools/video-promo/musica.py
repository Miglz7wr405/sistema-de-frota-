# Base musical de anúncio, composta por código (sem direitos de terceiros): afro-pop leve a 100 bpm em Dó maior.
# Marimba em arpejos, baixo, acordes suaves (pad), bombo, palmas no 2 e 4 e shaker em 16 avos. Entrada e saída suaves.
# uso: python3 musica.py <segundos> <saida.wav>
import sys, wave
import numpy as np

SR = 48000
DUR = float(sys.argv[1]) if len(sys.argv) > 1 else 74.0
OUT = sys.argv[2] if len(sys.argv) > 2 else 'musica.wav'
BPM = 100.0
BEAT = 60.0 / BPM
N = int(DUR * SR)
L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(7)

def note(f):  # MIDI → Hz
    return 440.0 * 2 ** ((f - 69) / 12)

def add(buf, start, sig, gain=1.0):
    i = int(start * SR)
    if i >= N: return
    j = min(N, i + len(sig)); buf[i:j] += sig[: j - i] * gain

def marimba(f, dur=0.45):
    t = np.arange(int(dur * SR)) / SR
    env = np.exp(-t * 9.0)
    s = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 25) + 0.15 * np.sin(2 * np.pi * f * 10 * t) * np.exp(-t * 60)
    return s * env * np.minimum(1, t * 400)

def bass(f, dur):
    t = np.arange(int(dur * SR)) / SR
    env = np.minimum(1, t * 200) * np.exp(-t * 2.2)
    return (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t)) * env

def pad(freqs, dur):
    t = np.arange(int(dur * SR)) / SR
    env = np.minimum(1, t / 0.4) * np.minimum(1, (dur - t) / 0.4)
    s = sum(np.sin(2 * np.pi * f * t + k) + 0.5 * np.sin(2 * np.pi * f * 1.003 * t) for k, f in enumerate(freqs))
    return s * env / len(freqs)

def kick():
    t = np.arange(int(0.35 * SR)) / SR
    f = 110 * np.exp(-t * 18) + 45
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)

def clap():
    t = np.arange(int(0.18 * SR)) / SR
    nz = rng.standard_normal(len(t))
    nz = nz - np.concatenate([[0], nz[:-1]]) * 0.6
    return nz * np.exp(-t * 28) * 0.5

def shaker():
    t = np.arange(int(0.07 * SR)) / SR
    nz = rng.standard_normal(len(t)); nz = nz - np.concatenate([[0], nz[:-1]])
    return nz * np.exp(-t * 70) * 0.18

# progressão: C – Am – F – G (1 compasso de 4 tempos cada)
prog = [(48, [60, 64, 67]), (45, [57, 60, 64]), (41, [57, 60, 65]), (43, [59, 62, 67])]
arp = [0, 2, 1, 2, 0, 1, 2, 1]  # padrão de marimba em colcheias
bar = 4 * BEAT
nbars = int(np.ceil(DUR / bar))
K, C, S = kick(), clap(), shaker()
for b in range(nbars):
    t0 = b * bar
    root, chord = prog[b % 4]
    intro = b < 2  # 2 compassos só com pad e marimba
    add(L, t0, pad([note(x) for x in chord], bar), 0.10); add(R, t0, pad([note(x + 12) for x in chord], bar), 0.08)
    for k in range(8):
        f = note(chord[arp[k]] + 12)
        sig = marimba(f)
        pan = 0.35 if k % 2 else -0.35
        add(L, t0 + k * BEAT / 2, sig, 0.16 * (1 - pan)); add(R, t0 + k * BEAT / 2, sig, 0.16 * (1 + pan))
    if not intro:
        for k, off in enumerate([0, 1.5, 2, 3.5]):  # baixo sincopado
            add(L, t0 + off * BEAT, bass(note(root), BEAT * 0.9), 0.28); add(R, t0 + off * BEAT, bass(note(root), BEAT * 0.9), 0.28)
        for k in (0, 2):
            add(L, t0 + k * BEAT, K, 0.55); add(R, t0 + k * BEAT, K, 0.55)
        add(L, t0 + 2.75 * BEAT, K, 0.3); add(R, t0 + 2.75 * BEAT, K, 0.3)
        for k in (1, 3):
            add(L, t0 + k * BEAT, C, 0.35); add(R, t0 + k * BEAT, C, 0.35)
        for k in range(16):
            g = 0.9 if k % 2 else 0.5
            add(L, t0 + k * BEAT / 4, S, g * 0.8); add(R, t0 + k * BEAT / 4 + 0.006, S, g)

# entrada e saída suaves; normalizar
t = np.arange(N) / SR
fade = np.minimum(1, t / 1.5) * np.minimum(1, (DUR - t) / 3.0)
mix = np.stack([L * fade, R * fade], axis=1)
mix = mix / (np.max(np.abs(mix)) + 1e-9) * 0.85
pcm = (mix * 32767).astype('<i2')
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok', OUT, DUR, 's')
