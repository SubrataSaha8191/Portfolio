"""The score and the sounds. Five stems on one 16-bar loop so the film can grow louder as it goes, plus one-shots. All synthesised here."""
import numpy as np, soundfile as sf, subprocess, os, sys
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100; rng = np.random.default_rng(11); out = os.path.dirname(os.path.abspath(__file__)) + '/../public/audio'
lp = lambda x, f, o=2: sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x); hp = lambda x, f, o=2: sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x); bp = lambda x, a, b: sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
BPM = 60; BAR = 4 * 60 / BPM; BARS = 16; L = int(BAR * BARS * SR); T = np.arange(L) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def verb(sec, dec, f): n = int(sec * SR); t = np.arange(n) / SR; h = [lp(rng.standard_normal(n), f) * np.exp(-t * dec) for _ in (0, 1)]; return [x / np.sqrt((x ** 2).sum()) for x in h]
HALL = verb(4, 1.5, 4500); ROOM = verb(1.2, 5, 6000)
def put(buf, x, at, g=1., pan=0.):  # wraps round, so the loop has no seam
    i = (int(at * SR) + np.arange(len(x))) % L; np.add.at(buf[0], i, x * g * (1 - max(pan, 0))); np.add.at(buf[1], i, x * g * (1 + min(pan, 0)))
def wet(buf, h, g):
    o = []
    for c in (0, 1): w = fftconvolve(buf[c], h[c]); y = buf[c].copy(); w = np.pad(w, (0, -len(w) % L)).reshape(-1, L).sum(0); o.append(y + g * w)
    return o
def saw(f, n, det=(0,), ph=True):
    t = np.arange(n) / SR; y = np.zeros(n)
    for d in det: ff = f * 2 ** (d / 1200); k = int(min(40, 9000 / ff)); p = rng.random() ; y += sum(np.sin(2 * np.pi * (ff * h * t + p * h)) / h for h in range(1, k + 1))
    return y / len(det)
def env(n, a, r, s=1.): t = np.arange(n) / SR; e = np.clip(t / a, 0, 1) * np.clip((n / SR - t) / r, 0, 1); return e * e * (3 - 2 * e) * s
new = lambda: [np.zeros(L), np.zeros(L)]
ROOTS = [38, 38, 39, 38, 34, 36, 33, 33, 38, 38, 39, 41, 34, 36, 39, 33]            # D, Eb, Bb, C, A: dark, and always pulled home
CH = {38: (62, 65, 69), 39: (63, 67, 70), 34: (62, 65, 70), 36: (60, 64, 67), 33: (61, 64, 69), 41: (60, 65, 69)}
drone, strings, drums, brass, choir = new(), new(), new(), new(), new()
THEME = [(0, 62, 3), (3, 65, 1), (4, 63, 2), (6, 62, 2), (8, 58, 3), (11, 60, 1), (12, 57, 4), (16, 62, 3), (19, 69, 1), (20, 67, 2), (22, 65, 2), (24, 63, 3), (27, 62, 1), (28, 61, 4)]
def taiko(f=62, d=5.5, n=.9): m = int(n * SR); t = np.arange(m) / SR; return np.sin(2 * np.pi * (f * t + 34 / 22 * (1 - np.exp(-t * 22)))) * np.exp(-t * d) + lp(rng.standard_normal(m), 900) * np.exp(-t * 34) * .55
def clang(f=410, d=3.2, n=1.6): m = int(n * SR); t = np.arange(m) / SR; return sum(np.sin(2 * np.pi * f * k * t + k) * np.exp(-t * d * (1 + i * .45)) / (1 + i * .5) for i, k in enumerate((1, 2.76, 5.4, 8.93, 1.51, 3.93))) + hp(rng.standard_normal(m), 3000) * np.exp(-t * 70) * .8
def warm(x, d): return np.tanh(x * d) / np.tanh(d)   # iron has to be overdriven a little; it is also what lets small speakers hear the low notes
def horn(m, sec, g=1., grit=1.6):  # low brass, several players who never quite agree: dark at first, then it opens like a door
    n = int(sec * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for c in (-11, -4, 3, 10):
        w = 1 + .0035 * np.exp(-t * 9) * rng.normal(0, 1) + .0012 * np.sin(2 * np.pi * 4.6 * t + rng.random() * 6) * np.clip(t - .6, 0, 1); ph = 2 * np.pi * np.cumsum(hz(m) * 2 ** (c / 1200) * w) / SR; k = int(min(26, 5200 / hz(m)))
        y += sum(np.sin(ph * h + rng.random() * 6) / h ** .9 for h in range(1, k + 1)) / 4
    op = np.clip(t / .22, 0, 1) * (.45 + .55 * np.exp(-t * .55)); y = lp(y, 260) * .9 + lp(y, 900) * .7 * op + lp(y, 2300) * .55 * op ** 2; y *= 1 + .10 * np.sin(2 * np.pi * 27 * t) * np.exp(-t * 1.2)
    return warm(y, grit) * env(n, .06, min(.6, sec * .35)) * g
def men(m, sec, g=1.):  # a choir of low voices: 'oh', closing towards 'oo'
    n = int(sec * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for c in (-17, -8, -2, 5, 12, 19):
        v = 1 + .0045 * np.sin(2 * np.pi * rng.uniform(4.4, 5.6) * t + rng.random() * 6) * np.clip(t / .8, 0, 1); ph = 2 * np.pi * np.cumsum(hz(m) * 2 ** (c / 1200) * v) / SR; k = int(min(30, 4200 / hz(m))); y += sum(np.sin(ph * h + rng.random() * 6) / h for h in range(1, k + 1)) / 6
    air = bp(rng.standard_normal(n), 500, 2400) * .010; return (lp(y, 240) * .45 + bp(y, 330, 560) * 1.25 + bp(y, 720, 980) * .75 + bp(y, 2300, 2900) * .16 + air) * env(n, .28, .7) * g
def war(g=1., f=41, n=2.6):  # the big drum: a skin the size of a door, the room under it, and enough of the skin's own voice to be heard without a subwoofer
    m = int(n * SR); t = np.arange(m) / SR; b = np.sin(2 * np.pi * (f * t + 58 / 26 * (1 - np.exp(-t * 26)))) * np.exp(-t * 2.8); skin = sum(np.sin(2 * np.pi * (f * k * t + 1.2 * (1 - np.exp(-t * 34))) + k) * np.exp(-t * d) * a for k, d, a in ((2.3, 5, 1.), (3.6, 7, .85), (5.1, 10, .6), (7.4, 14, .4)))
    hit = bp(rng.standard_normal(m), 180, 1500) * np.exp(-t * 24) * 1.5 + bp(rng.standard_normal(m), 1500, 5000) * np.exp(-t * 75) * .5; return warm(b * .62 + skin * .62 + hit, 1.9) * g
def boots(n=.30): m = int(n * SR); t = np.arange(m) / SR; return sum(np.pad(bp(rng.standard_normal(m), 110, 1500) * np.exp(-t * rng.uniform(26, 40)), (int(rng.uniform(0, .035) * SR), 0))[:m] for _ in range(7)) / 4  # an army, not a drummer
BEAT = BAR / 4
for b, r in enumerate(ROOTS):
    n = int((BAR + 1.1) * SR); t = np.arange(n) / SR; at = b * BAR; late = b >= 8
    # what never stops: the floor of the hall, beating slowly against itself
    for c, p in ((0, -.6), (1, .6)): put(drone, warm(lp(saw(hz(r - 12), n, (-9, 4, 8)) * .7 + saw(hz(r), n, (-6, 7)) * .28, 210 + 90 * (b % 4)), 2.2) * env(n, 1., 1.1) * (1 + .22 * np.sin(2 * np.pi * t / BEAT * .5 + c)), at, .42, p)
    put(drone, np.sin(2 * np.pi * hz(r - 12) * t) * env(n, .9, 1.), at, .34); put(drone, warm(bp(saw(hz(r), n, (-8, 1, 9)), 90, 420), 2.5) * env(n, 1.3, 1.1), at, .30, .1); put(drone, lp(saw(hz(r + 1), n, (-5, 6)), 380) * env(n, 2.4, 1.2), at, .05 if b % 4 != 3 else .14, .3)  # one wrong note, far back, that grows before every turn
    # low strings: short, hard bows, three and three and two
    for k in range(16):
        acc = k in (0, 3, 6, 8, 11, 14); m = int(BAR / 16 * SR * (1.25 if acc else .9)); u = np.arange(m) / SR; q = r + (1 if k in (6, 14) and r in (38, 33) else 7 if k in (3, 11) else 0); a = 1. if acc else .38
        x = saw(hz(q), m, (-10, -3, 8)) + .6 * saw(hz(q + 12), m, (-7, 6)); x = lp(x, 700 + 1500 * a) * np.exp(-u * (7 if acc else 15)) * np.clip(u / .006, 0, 1) + bp(rng.standard_normal(m), 900, 3200) * np.exp(-u * 70) * .12 * a; x *= np.clip((m / SR - u) / .02, 0, 1); put(strings, warm(x, 1.3), at + k * BAR / 16 + abs(rng.normal(0, .004)), .62 * a, -.4 if k % 2 else .25)
    # drums: one blow that the whole bar hangs from
    put(drums, war(), at, 1.); put(drums, war(.62, 46, 2.), at + 2 * BEAT, 1., .1); put(drums, war(.40, 52, 1.2), at + 3.5 * BEAT, 1., -.15)
    if late: put(drums, war(.45, 49, 1.4), at + 1.5 * BEAT, 1., -.1); put(drums, war(.34, 55, 1.), at + 2.75 * BEAT, 1., .2)
    for q in range(4): put(drums, boots(), at + q * BEAT, .62 if q % 2 == 0 else .46, -.25 if q % 2 else .25)
    if b % 2: x = clang(174, 1.5, 3.2); put(drums, lp(x, 3600), at + 2 * BEAT, .20, .35)   # iron on iron, low
    if b % 8 == 7:
        for k in range(16): put(drums, taiko(62 + k % 3 * 6, 8, .7), at + 2 * BEAT + k * BEAT / 8, .10 + .40 * (k / 15) ** 1.6, -.4 + .05 * k)  # the roll that brings it round again
    # brass: the weight under the tune, struck with the drum
    for q, g in ((r - 12, .55), (r, .75), (r + 7, .34 if r != 33 else .26)): put(brass, horn(q, BAR * (.92 if late else .62), g, 1.9), at, .40, (q % 3 - 1) * .3)
    if late: put(brass, horn(r, BEAT * .7, .8, 2.3), at + 3.25 * BEAT, .34, -.2)
    for q, p in zip(CH[r], (-.65, 0, .65)): put(choir, men(q - 12, BAR + .9, 1.), at, .50, p)
    put(choir, men(r, BAR + .9, 1.), at, .55, -.15)
    if late: put(choir, men(CH[r][1], BAR + .9, .7), at, .34, .4)
for s, q, d in THEME:  # the tune itself, down where the horns are heaviest; the second time men sing it too
    sec = d * BAR / 2 * .98 + .12; put(brass, horn(q - 12, sec, 1., 2.1), s * BAR / 2, .78, .12); put(brass, horn(q - 24, sec, 1., 1.6), s * BAR / 2, .42, -.12)
    if s >= 16: put(choir, men(q, sec + .3, 1.), s * BAR / 2, .62, 0); put(brass, horn(q, sec, .7, 1.8), s * BAR / 2, .30, .3)
def save(name, x, pk, rate='128k', pad=True):
    x = np.stack(x, 1); x = np.tanh(x / np.abs(x).max() * 1.25) * pk
    if pad: p = int(.1 * SR); x = np.concatenate([x[-p:], x, x[:p]])
    sf.write('/tmp/_s.wav', x, SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_s.wav', '-b:a', rate, f'{out}/{name}.mp3'], check=True); print(name, round(len(x) / SR, 2))
save('drone', wet(drone, HALL, .20), .75, '80k'); save('strings', wet(strings, HALL, .35), .6, '96k'); save('drums', wet(drums, HALL, .40), .9, '96k'); save('brass', wet(brass, HALL, .50), .75, '96k'); save('choir', wet(choir, HALL, .85), .65, '96k')
print('loop', L / SR)
if 'march' in sys.argv: sys.exit()  # the march alone; the sounds below stay as they are
rng = np.random.default_rng(12)
# one-shots
def shot(name, x, h=ROOM, g=.4, pk=.7, tail=1.2):
    n = len(x) + int(tail * SR); o = []
    for c in (0, 1): w = fftconvolve(x, h[c])[:n]; y = np.pad(x, (0, n - len(x))); y[:len(w)] += g * w; o.append(y)
    o = [y * np.concatenate([np.ones(n - 4000), np.linspace(1, 0, 4000)]) for y in o]; save('sfx/' + name, o, pk, '80k', False)
os.makedirs(out + '/sfx', exist_ok=True); N = lambda s: int(s * SR); tt = lambda s: np.arange(N(s)) / SR; ns = lambda s: rng.standard_normal(N(s))
for i in range(4): t = tt(.35); shot(f'step{i}', lp(ns(.35), 260 + 50 * i) * np.exp(-t * 26) * 2.4 + bp(ns(.35), 900, 2600) * np.exp(-t * 60) * .25 + .05 * clang(1500 + 190 * i, 18, .35)[:len(t)] , ROOM, .5, .5, .5)
t = tt(1.1); shot('cloak', bp(ns(1.1), 180, 900) * np.sin(np.pi * np.clip(t / 1.1, 0, 1)) ** 2 * (1 + .6 * np.sin(t * 43)), ROOM, .3, .45, .4)
t = tt(2.2); shot('strike', clang(523, 2.2, 2.2) + .9 * np.pad(taiko(70, 8, .8), (0, N(2.2) - N(.8))) + hp(ns(2.2), 4000) * np.exp(-t * 16) * .4, HALL, .5, .85, 2)
t = tt(3.2); e = np.clip(t / .5, 0, 1) * np.clip((3.2 - t) / 1, 0, 1); shot('gate', lp(ns(3.2), 130, 4) * 7 * e * (1 + .5 * np.sin(t * 31)) + bp(ns(3.2), 300, 900) * .22 * e * (np.sin(t * 60) > .6), HALL, .6, .85, 2)
t = tt(.5); shot('lock', np.pad(clang(220, 12, .5), (0, 0)) * .7 + taiko(90, 16, .5), HALL, .35, .7, 1)
t = tt(.32); shot('ink', hp(ns(.32), 1800) * np.exp(-((t - .09) / .05) ** 2) * (1 + np.sin(t * 900) * .3), ROOM, .25, .3, .3)
t = tt(.09); shot('tick', clang(1900, 60, .09) , ROOM, .2, .2, .15)
t = tt(2.6); cr = np.zeros(N(2.6))
for k in range(46): a = int(rng.beta(1.1, 4) * 2.0 * SR); c = clang(rng.uniform(700, 3400), rng.uniform(10, 30), .3); cr[a:a + len(c)] += c * rng.uniform(.1, .5) * np.exp(-a / SR * 1.2)
shot('shatter', cr + np.pad(taiko(46, 3, 1.6), (0, N(2.6) - N(1.6))) * 1.8 + hp(ns(2.6), 2500) * np.exp(-t * 7) * .6, HALL, .6, .9, 2.5)
t = tt(4.); shot('braam', np.tanh((lp(saw(hz(26), N(4.), (-14, 0, 12)), 900) + .7 * lp(saw(hz(33), N(4.), (-9, 8)), 1200)) * 2.2) * np.clip(t / .03, 0, 1) * np.exp(-t * .9) + np.pad(taiko(40, 2.4, 2), (0, N(2.))), HALL, .6, .9, 2.4)
t = tt(1.); shot('heart', taiko(48, 11, 1.) + .7 * np.pad(taiko(44, 12, .72), (N(.28), 0))[:N(1.)], ROOM, .1, .7, .1)
# loops: wind, fire, charge
def loop(x, f=.5): n = N(f); y = x[:-n].copy(); w = np.linspace(0, 1, n); y[:n] = x[:n] * np.sqrt(w) + x[-n:] * np.sqrt(1 - w); return y
t = tt(12.5); w = [loop(sum(bp(ns(12.5), f, f * 1.5) * (.5 + .5 * np.sin(2 * np.pi * t / 12 * k + p)) for f, k, p in ((240, 1, 0), (430, 2, 1 + c), (760, 3, 2)))) for c in (0, 1)]; save('wind', w, .5, '64k')
t = tt(8.5); cr = (rng.random(N(8.5)) < .0011) * rng.standard_normal(N(8.5)) * 5; cr = fftconvolve(cr, np.exp(-tt(.02) * 420))[:N(8.5)]; f = [loop(lp(ns(8.5), 320) * (1 + .4 * np.sin(2 * np.pi * t / 8 * 5)) * 1.8 + hp(cr, 900) * .9) for _ in (0, 1)]; save('fire', f, .5, '64k')
t = tt(6.5); x = loop(sum(np.sin(2 * np.pi * f * t * round(1 * 6) / 6) * (.6 + .4 * np.sin(2 * np.pi * t / 6 * k)) for f, k in ((55, 3), (82.5, 5), (110.5, 7), (165, 4), (220.5, 9))) + bp(ns(6.5), 1500, 4000) * .25); save('charge', [x, x], .5, '64k')
