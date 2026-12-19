"""The closing theme. The melody that has been marching under the iron all along, in a major key and at walking pace: a felt piano, then strings, then voices. Composed and synthesised here."""
import numpy as np, soundfile as sf, subprocess, os
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100; rng = np.random.default_rng(5); out = os.path.dirname(os.path.abspath(__file__)) + '/../public/audio'
lp = lambda x, f, o=2: sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x); hp = lambda x, f, o=2: sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x); bp = lambda x, a, b: sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
hz = lambda m: 440 * 2 ** ((m - 69) / 12); BAR = 4 * 60 / 74; BARS = 16; END = int(BAR * BARS * SR); L = END
def put(buf, x, at, g=1., pan=0.):  # wraps round, so that it can go on for as long as someone stays
    i = (int(at * SR) + np.arange(len(x))) % L; a = (pan + 1) * np.pi / 4; np.add.at(buf[0], i, x * g * np.cos(a) * 1.41); np.add.at(buf[1], i, x * g * np.sin(a) * 1.41)
def piano(m, vel, dur=4.5):  # felt between the hammer and the string: few high partials, a soft thump, a long fall
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m); y = np.zeros(n); B = 3.5e-4 * 2 ** ((m - 60) / 14)
    for h in range(1, 13):
        fh = f * h * np.sqrt(1 + B * h * h)
        if fh > 9000: break
        a = vel ** (1 + h * .10) / h ** 1.12 * (1 - .75 * (h % 7 == 0)); d = (.55 + .30 * h) * 2 ** ((m - 60) / 22)
        for c in (-.35, .35): y += a * np.sin(2 * np.pi * (fh * 2 ** (c / 1200)) * t + rng.random() * .3) * (.75 * np.exp(-t * d * 1.9) + .25 * np.exp(-t * d * .45))
    y *= np.clip(t / .006, 0, 1); y += lp(rng.standard_normal(n), 420) * np.exp(-t * 55) * .32 * vel; return y * np.clip((dur - t) / .5, 0, 1)
def bow(m, sec, det=(-9, -3, 4, 10), bright=1500, a=.9, r=1.1):
    n = int(sec * SR); t = np.arange(n) / SR; y = np.zeros(n); vib = .0022 * np.sin(2 * np.pi * 5.2 * t + m) * np.clip(t / 1.2, 0, 1)
    for d in det: f = hz(m) * 2 ** (d / 1200); ph = 2 * np.pi * (f * (t + np.cumsum(vib) / SR) + rng.random()); y += sum(np.sin(ph * h) / h for h in range(1, int(min(24, 7000 / f)) + 1))
    e = np.clip(t / a, 0, 1) * np.clip((sec - t) / r, 0, 1); return lp(y / len(det), bright) * e * e * (3 - 2 * e)
D, A, Bm, G, Em = (62, 66, 69), (61, 64, 69), (62, 66, 71), (62, 67, 71), (59, 64, 67)
BARS_ = [(38, D), (38, D), (33, A), (35, Bm), (31, G), (40, Em), (33, A), (33, A), (38, D), (35, Bm), (31, G), (42, D), (40, Em), (33, A), (38, D), (38, D)]
#   the same steps as the march in score.py, with its flat notes raised
TUNE = [(0, 62, 3), (3, 66, 1), (4, 64, 2), (6, 62, 2), (8, 59, 3), (11, 61, 1), (12, 57, 4), (16, 62, 3), (19, 69, 1), (20, 67, 2), (22, 66, 2), (24, 64, 3), (27, 61, 1), (28, 62, 4)]
keys, strings, air = ([np.zeros(L), np.zeros(L)] for _ in range(3)); H = BAR / 2; soft = lambda b: .55 + .45 * np.clip((b - 2) / 8, 0, 1) * (1 if b < 14 else .55)
for s, m, d in TUNE:
    b = s / 2; at = s * H + rng.normal(0, .006); put(keys, piano(m + 12, .78 * soft(b) + .1, 5.5), at, 1.0, .12)
    if b >= 8: put(keys, piano(m, .5, 5), at + .012, .55, .05); put(strings, bow(m + 12, d * H + .7, bright=2100, a=.5), at - .06, .50, .25)
    if 4 <= b < 8: put(strings, bow(m, d * H + .7, bright=1300, a=.6), at - .06, .50, -.35)
for b, (r, c) in enumerate(BARS_):
    at = b * BAR; v = soft(b); put(keys, piano(r, .55 * v, 6), at + rng.normal(0, .005), .95, -.35); fig = [c[0] - 12 + 12 * (c[0] < 60), c[1], c[2], c[1], c[0] + 12, c[2], c[1], c[2]]
    for k, m in enumerate(fig):
        if k: put(keys, piano(m - (12 if b < 8 else 0), (.26 + .10 * (k % 4 == 0)) * v, 3.2), at + k * BAR / 8 + rng.normal(0, .009), .62, -.25 + .07 * k)
    if b >= 3: put(strings, bow(r if r > 34 else r + 12, BAR + .9, bright=520), at - .1, .62 * np.clip((b - 2) / 5, .35, 1) * (.6 if b > 14 else 1), -.1)
    if b >= 7:
        for m, p in zip(c, (-.6, .0, .6)): put(strings, bow(m, BAR + 1.0, bright=1100), at - .12, .24 * np.clip((b - 6) / 4, .3, 1) * (.6 if b > 14 else 1), p)
    if b >= 8:
        for m, p in zip(c, (-.7, .1, .7)): x = bow(m, BAR + 1.2, (-14, -5, 6, 13), 3200, 1.2, 1.3); put(air, bp(x, 450, 780) + .5 * bp(x, 980, 1350), at - .15, .34 * np.clip((b - 7) / 4, .3, 1) * (.6 if b > 14 else 1), p)
n = int(3.6 * SR); t = np.arange(n) / SR; hall = [lp(hp(rng.standard_normal(n), 160), 4200) * np.exp(-t * 1.75) * np.clip(t / .02, 0, 1) for _ in (0, 1)]; hall = [h / np.sqrt((h ** 2).sum()) for h in hall]
mix = []
for c in (0, 1):
    y = np.zeros(L)
    for bus, dry, wet in ((keys, 1., .42), (strings, .52, .40), (air, .38, .50)): w = fftconvolve(bus[c], hall[c]); w = np.pad(w, (0, -len(w) % L)).reshape(-1, L).sum(0); y += dry * bus[c] + wet * w
    mix.append(hp(y, 36) - .50 * lp(y, 140) + 1.1 * hp(y, 700) + 1.2 * hp(y, 2200))
x = np.stack(mix, 1); x = np.tanh(x / np.abs(x).max() * 1.35) * .8; p = int(.1 * SR); x = np.concatenate([x[-p:], x, x[:p]])
sf.write('/tmp/_f.wav', x, SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_f.wav', '-b:a', '128k', f'{out}/finale.mp3'], check=True); print('finale', round(L / SR, 3), 'rms by 4 bars', [round(float(np.sqrt((q ** 2).mean())), 3) for q in np.array_split(x, 4)])
