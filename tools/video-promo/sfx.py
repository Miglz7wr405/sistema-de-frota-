# Efeitos sonoros do anúncio, gerados por código: "whoosh" (ruído filtrado em varrimento) e "impacto" (bombo grave + brilho).
# uso: python3 sfx.py <segundos> <saida.wav> "w:3.4,w:11.1,i:9.7,..."   (w = whoosh, i = impacto; tempo em segundos)
import sys, wave
import numpy as np

SR = 48000
DUR = float(sys.argv[1]); OUT = sys.argv[2]
EV = [(e.split(':')[0], float(e.split(':')[1])) for e in sys.argv[3].split(',') if e]
N = int(DUR * SR); L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(11)

def lowpass(x, a):  # filtro de 1 polo com coeficiente variável (a: array 0..1)
    y = np.zeros_like(x); acc = 0.0
    for i in range(len(x)):
        acc += a[i] * (x[i] - acc); y[i] = acc
    return y

def whoosh(d=0.55):
    n = int(d * SR); t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    sweep = 0.02 + 0.5 * (t / d) ** 2  # abre o filtro: som a passar
    s = lowpass(nz, sweep) - lowpass(nz, sweep * 0.25)
    env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.5
    return s * env * 0.9, np.linspace(-0.8, 0.8, n)

def impact(d=1.2):
    n = int(d * SR); t = np.arange(n) / SR
    f = 70 * np.exp(-t * 6) + 38
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2)
    crack = rng.standard_normal(n) * np.exp(-t * 40) * 0.35
    return (boom + crack) * 0.9, np.zeros(n)

for kind, at in EV:
    s, pan = whoosh() if kind == 'w' else impact()
    i = int(at * SR); j = min(N, i + len(s)); k = j - i
    L[i:j] += s[:k] * (1 - pan[:k]) * 0.5; R[i:j] += s[:k] * (1 + pan[:k]) * 0.5

mix = np.stack([L, R], axis=1); mix = mix / (np.max(np.abs(mix)) + 1e-9) * 0.8
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok', OUT, len(EV), 'efeitos')
