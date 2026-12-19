"""Sculpts the Uncrowned as signed distance volumes, skins every plate to the mocap rig, writes public/models/hero.glb.
   uv0 = (crevice occlusion, cloth looseness)   uv1 = (convex edge, plate id)"""
import sys, json, struct, numpy as np, fast_simplification as fs
from skimage.measure import marching_cubes
from scipy.spatial import cKDTree
import rig
J, ACC, BLOB = rig.load(); NAMES, BIND, IB = rig.rest(J, ACC)
JI = {n: i for i, n in enumerate(NAMES)}; P0 = {n: BIND[i][:3, 3] for n, i in JI.items()}
A = lambda *v: np.array(v, 'f4')

# ── sdf kit: p is (3, ...) ────────────────────────────────────
ln = lambda v: np.sqrt((v * v).sum(0))
at = lambda p, c: p - np.asarray(c, 'f4').reshape((3,) + (1,) * (p.ndim - 1))
def ell(p, c, r):
    q = at(p, c); r = np.asarray(r, 'f4').reshape((3,) + (1,) * (p.ndim - 1))
    k0 = ln(q / r); k1 = ln(q / (r * r)) + 1e-9; return k0 * (k0 - 1) / k1
def cap(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb; a = A(*a); b = A(*b); q = at(p, a); d = b - a
    h = np.clip((q * d.reshape((3,) + (1,) * (p.ndim - 1))).sum(0) / (d @ d), 0, 1)
    return ln(q - h * d.reshape((3,) + (1,) * (p.ndim - 1))) - (ra + (rb - ra) * h)
def box(p, c, b, r=0.0):
    q = np.abs(at(p, c)) - (np.asarray(b, 'f4') - r).reshape((3,) + (1,) * (p.ndim - 1))
    return ln(np.maximum(q, 0)) + np.minimum(q.max(0), 0) - r
def U(a, b, k=0.0):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def S(a, b, k=0.0): return -U(-a, b, k)
def X(a, b, k=0.0): return -U(-a, -b, k)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mir = lambda p: np.stack([np.abs(p[0]), p[1], p[2]])
def poly2(u, v, pts):
    d = np.full(u.shape, 9., 'f4')
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        dx, dy = x1 - x0, y1 - y0; h = np.clip(((u - x0) * dx + (v - y0) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.minimum(d, np.hypot(u - x0 - h * dx, v - y0 - h * dy))
    return d
def saw(x): return x - np.floor(x)

# ── meshing ──────────────────────────────────────────────
OUT = {}; PID = [0]
def part(mat, f, lo, hi, step, weights, tris=6000, mirror=False, loose=None, aofn=None):
    lo, hi = A(*lo), A(*hi); n = np.ceil((hi - lo) / step).astype(int) + 1
    ax = [np.linspace(lo[i], lo[i] + step * (n[i] - 1), n[i], dtype='f4') for i in range(3)]
    d = f(np.stack(np.meshgrid(*ax, indexing='ij')))
    d[[0, -1]] = np.maximum(d[[0, -1]], step); d[:, [0, -1]] = np.maximum(d[:, [0, -1]], step); d[:, :, [0, -1]] = np.maximum(d[:, :, [0, -1]], step)
    v, t, _, _ = marching_cubes(d, 0, spacing=(step,) * 3); v = v.astype('f4') + lo
    if mat in ('iron', 'trim', 'suit', 'chest'): tris = int(tris * .42)
    if len(t) > tris: v, t = fs.simplify(v, t.astype('i4'), target_count=tris)
    v = v.astype('f4'); e = step * .9; g = np.zeros_like(v)
    for i in range(3):
        o = np.zeros(3, 'f4'); o[i] = e; g[:, i] = f((v + o).T) - f((v - o).T)
    g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-9
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); flip = (fn * g[t].mean(1)).sum(1).mean() < 0
    if flip: t = t[:, ::-1]
    ao = np.zeros(len(v)); cv = np.zeros(len(v))
    for h, w in ((.006, .35), (.014, .35), (.03, .3)): ao += w * np.clip(f((v + g * h).T) / h, 0, 1)
    for h in (.004, .008): cv += .5 * np.clip(1 - (-f((v - g * h).T) / h), 0, 1)
    if aofn is not None: ao = aofn(v, g, ao)
    for s in ([1, -1] if mirror else [1]):
        vv = v * A(s, 1, 1); gg = g * A(s, 1, 1); tt = t if s > 0 else t[:, ::-1]
        add(mat, vv, gg, tt, ao, cv, (lambda p: weights(p, 'Left' if s > 0 else 'Right')), None if loose is None else loose(v))
def add(mat, v, n, t, ao, cv, weights, loose=None):
    w = weights(v); W = np.zeros((len(v), len(NAMES)), 'f4')
    for k, x in w: W[:, JI[k]] += np.broadcast_to(x, len(v))
    ix = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, ix, 1); ww /= ww.sum(1, keepdims=True) + 1e-9
    PID[0] += 1; pid = (PID[0] * .61803) % 1
    OUT.setdefault(mat, []).append(dict(v=v.astype('f4'), n=n.astype('f4'), t=t.astype('u4'), a=np.stack([ao, np.zeros(len(v)) if loose is None else loose / 1.5], 1).astype('f4'), b=np.stack([cv, np.full(len(v), pid)], 1).astype('f4'), j=ix.astype('u1'), w=ww.astype('f4')))
    print(f'{mat:8s} {len(t):6d} tris', flush=True)
def grid(mat, nu, nv, fn, weights, loose=1., ao=None, flip=False):
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv)); p = fn(u, v).reshape(3, -1).T
    i = np.arange(nu * nv).reshape(nv, nu); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
    t = np.concatenate([np.stack([a, c, b], 1), np.stack([b, c, d], 1)]); G = p.reshape(nv, nu, 3)
    n = np.cross(np.gradient(G, axis=1), -np.gradient(G, axis=0)).reshape(-1, 3); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    if flip: n = -n; t = t[:, ::-1]
    add(mat, p, n, t, np.ones(len(p)) if ao is None else ao(u, v).ravel(), np.zeros(len(p)), lambda q: weights(q, u.ravel(), v.ravel()), v.ravel() * loose if loose else None)
one = lambda n: (lambda p, s: [(n if n[0] != '*' else s + n[1:], 1.)])

# ── the mask: cut from plate, not carved. flat faces, exact corners, a machined bevel on every edge ─────
EY = 1.66; H = one('Head'); MS = A(1.12, 1., 1.03)
PLATES = {  # right half, anticlockwise from the front. (x, y, z) about the eye line
 'crest': [(0, .100, .0660), (0, .0140, .1085), (.0080, .0130, .1065), (.0135, .0460, .0975), (.0270, .100, .0610)],
 'browA': [(.0105, .0090, .1130), (.0470, .0230, .0965), (.0455, .0920, .0575), (.0310, .1000, .0590), (.0165, .0440, .0985)],
 'browB': [(.0470, .0230, .0965), (.0755, .0350, .0480), (.0700, .0820, .0250), (.0455, .0920, .0575)],
 'cheekA': [(.0195, -.0195, .1000), (.0255, -.0500, .0970), (.0310, -.0800, .0910), (.0440, -.0800, .0810), (.0500, -.0480, .0835), (.0530, -.0150, .0915)],
 'cheekB': [(.0530, -.0150, .0915), (.0500, -.0480, .0835), (.0440, -.0800, .0810), (.0620, -.0600, .0520), (.0680, -.0400, .0500), (.0760, -.0100, .0520)],
 'jawA': [(.0310, -.0800, .0910), (.0300, -.1140, .0880), (.0490, -.0980, .0640), (.0440, -.0800, .0810)],
 'jawB': [(.0440, -.0800, .0810), (.0490, -.0980, .0640), (.0670, -.0720, .0250), (.0620, -.0600, .0520)],
 'side': [(.0760, -.0100, .0520), (.0680, -.0400, .0500), (.0620, -.0600, .0520), (.0670, -.0720, .0250), (.0790, -.0200, .0080), (.0800, .0050, .0100)],
 'temple': [(.0760, -.0100, .0520), (.0800, .0050, .0100), (.0800, .0350, .0060), (.0755, .0350, .0480)],
 'templeB': [(.0755, .0350, .0480), (.0800, .0350, .0060), (.0740, .0840, -.0040), (.0700, .0820, .0250)],
 'crown': [(0, .1000, .0660), (.0270, .1000, .0610), (.0455, .0920, .0575), (.0700, .0820, .0250), (.0740, .0840, -.0040), (0, .1250, -.004)],
 'ridge': [(0, .0120, .1105), (0, -.0360, .1300), (.0062, -.0345, .1280), (.0034, .0115, .1098)],
 'nose': [(.0034, .0115, .1098), (.0062, -.0345, .1280), (.0185, -.0350, .0970), (.0090, .0100, .0965)],
 'under': [(0, -.0360, .1300), (0, -.0385, .0985), (.0185, -.0350, .0970), (.0062, -.0345, .1280)],
 'muzzle': [(0, -.0390, .1080), (0, -.0610, .1135), (.0262, -.0650, .1000), (.0240, -.0480, .0985), (.0195, -.0385, .0985)],
 'lip': [(0, -.0690, .1120), (0, -.0805, .1095), (.0280, -.0835, .0965), (.0282, -.0735, .0975)],
 'chinA': [(0, -.0825, .1075), (0, -.0935, .1065), (.0280, -.0965, .0950), (.0284, -.0855, .0955)],
 'chin': [(0, -.0955, .1100), (0, -.1170, .1070), (.0280, -.1155, .0940), (.0280, -.0985, .0965)],
 'throat': [(0, -.1170, .1070), (0, -.0950, .0200), (.0490, -.0820, .0150), (.0490, -.0980, .0640), (.0300, -.1140, .0880), (.0280, -.1155, .0940)],
 'throatB': [(.0490, -.0980, .0640), (.0490, -.0820, .0150), (.0670, -.0720, .0250)] }
FOLD = [('cheekA', 'cheekB'), ('jawA', 'jawB'), ('browA', 'browB'), ('ridge', 'nose'), ('side', 'temple'), ('nose', 'under'), ('ridge', 'under')]   # one sheet, bent: a crease and no gap
SOCK = ([(.0110, -.0210, .0930), (.0520, -.0170, .0820), (.0770, -.0090, .0500), (.0770, .0370, .0440), (.0085, .0125, .0960)], [(.0150, -.0085, .0770), (.0400, -.0095, .0725), (.0600, .0030, .0590), (.0625, .0150, .0560), (.0150, -.0010, .0780)])
DARK = [[(0, -.030, .0960), (0, -.1170, .0980), (.0300, -.1130, .0850), (.0340, -.0780, .0860), (.0240, -.0160, .0900), (.0120, -.0100, .0900)], [(0, .1000, .0560), (0, .0060, .0980), (.0130, .0060, .0960), (.0220, .0440, .0880), (.0360, .1000, .0480)]]
TRI = []
def emit(v, t, n, side, ao=1., pid=0., cv=0.):
    v = np.asarray(v, 'f8') * MS * A(side, 1, 1) + A(0, EY, 0); n = np.asarray(n, 'f8') / MS * A(side, 1, 1); n = n / np.linalg.norm(n)
    for a, b, c in t:
        q = np.cross(v[b] - v[a], v[c] - v[a]); TRI.append((v[[a, b, c]] if q @ n > 0 else v[[a, c, b]], np.tile(n, (3, 1)), ao, pid, cv))
def newell(P): P = np.asarray(P, 'f8'); Q = np.roll(P, -1, 0); n = np.cross(P, Q).sum(0); return n / np.linalg.norm(n)
key = lambda p: tuple(np.round(p, 5)); edge = lambda a, b: frozenset((key(a), key(b)))
folds = set()
for a, b in FOLD:
    ed = lambda P: {edge(P[i], P[(i + 1) % len(P)]) for i in range(len(P))}; folds |= ed(PLATES[a]) & ed(PLATES[b])
def inset(P, n, w):  # move each edge in by w[i], inside the plate
    m = len(P); N = [np.cross(n, (P[(i + 1) % m] - P[i]) / np.linalg.norm(P[(i + 1) % m] - P[i])) for i in range(m)]; R = []
    for i in range(m):
        a, b = N[i - 1], N[i]; k = np.linalg.solve(np.array([a, b, n]), [w[i - 1], w[i], 0]) if abs(np.cross(a, b) @ n) > .05 else (a * w[i - 1] + b * w[i]) / 2; R.append(P[i] + k)
    return np.array(R)
def plate(P, side, pid, gap=.0005, bev=.0013, drop=.0009, deep=.0085):
    P = np.asarray(P, 'f8'); n = newell(P); m = len(P)
    free = np.array([0. if edge(P[i], P[(i + 1) % m]) in folds or (P[i][0] == 0 and P[(i + 1) % m][0] == 0) else 1. for i in range(m)])
    A0 = inset(P, n, free * gap); A1 = inset(P, n, free * (gap + bev))
    lowr = np.array([max(free[i - 1], free[i]) for i in range(m)]); B = A0 - n * (drop * lowr)[:, None]
    emit([*A1, A1.mean(0)], [(i, (i + 1) % m, m) for i in range(m)], n, side, 1., pid)
    for i in range(m):
        if not free[i]: continue
        k = (i + 1) % m; e = P[k] - P[i]; out = np.cross(e / np.linalg.norm(e), n)
        emit([B[i], B[k], A1[k], A1[i]], [(0, 1, 2), (0, 2, 3)], n + out * 1.0, side, 1., pid, 1.)
        emit([B[i], B[k], B[k] - n * deep, B[i] - n * deep], [(0, 1, 2), (0, 2, 3)], out + n * .05, side, .35, pid)
    return n
def dome(c, n, side, r=.0025, pid=.5):
    n = n / np.linalg.norm(n); u = np.cross(n, (0, 1, 0)); u /= np.linalg.norm(u); w = np.cross(n, u)
    for a0, a1 in ((0, .52), (.52, 1.05), (1.05, 1.57)):
        for k in range(10):
            f = lambda a, b: c + (u * np.cos(b) / 1.12 + w * np.sin(b)) * r * np.sin(a) + n * r * .75 * np.cos(a); b0, b1 = k * .6283, (k + 1) * .6283; q = [f(a0, b0), f(a1, b0), f(a1, b1), f(a0, b1)]
            g = np.mean(q, 0) - (c - n * r * .2); emit(q, [(0, 1, 2), (0, 2, 3)], g, side, 1., pid, .6)
def on(name, x, y, lift=0.):  # the point of a plate above (x, y)
    P = np.asarray(PLATES[name], 'f8'); n = newell(P); c = P.mean(0); return A(x, y, c[2] - (n[0] * (x - c[0]) + n[1] * (y - c[1])) / n[2]).astype('f8') + n * lift, n
for s in (1, -1):
    PD = {name: .07 + ((k * 7) % 20) * .045 + (.02 if s > 0 else 0) for k, name in enumerate(PLATES)}
    for name, P in PLATES.items(): plate(P, s, PD[name])
    o, h = [np.asarray(q, 'f8') for q in SOCK]
    for i in range(5):
        k = (i + 1) % 5; q = [o[i], o[k], h[k], h[i]]; n = newell(q); n = n if n[2] > 0 else -n; emit(q, [(0, 1, 2), (0, 2, 3)], n, s, .55, .97); b = A(0, 0, -.012); emit([h[i], h[k], h[k] + b, h[i] + b], [(0, 1, 2), (0, 2, 3)], A(.0385, .001, .066) - (h[i] + h[k]) / 2, s, 0., .97)
    for P in DARK: P = np.asarray(P, 'f8'); emit([*P, P.mean(0)], [(i, (i + 1) % len(P), len(P)) for i in range(len(P))], (0, 0, 1), s, 0., .99)
    for name, pts in {'browA': [(.0205, .0178), (.0300, .0215), (.0395, .0252)], 'browB': [(.0525, .0305), (.0610, .0341), (.0695, .0377)], 'cheekA': [(.0250, -.0232), (.0340, -.0220), (.0430, -.0208)], 'cheekB': [(.0580, -.0190), (.0665, -.0180), (.0640, -.0330), (.0605, -.0450), (.0575, -.0560)], 'jawA': [(.0345, -.1035)], 'jawB': [(.0580, -.0770)], 'browA ': [(.0350, .0930)]}.items():
        for x, y in pts: c, n = on(name.strip(), x, y); dome(c, n, s, pid=PD[name.strip()])
    for i in range(3):  # three cuts for breath, below each cheekbone
        c, n = on('cheekA', .0385, -.0440 - i * .0100, .00015); u = A(.0068, .0016, 0); u = u - n * (u @ n); w = np.cross(n, u); w = w / np.linalg.norm(w) * .0009; emit([c - u - w * .4, c + u - w, c + u + w, c - u + w * .4], [(0, 1, 2), (0, 2, 3)], n, s, 0., .96)
def flush(mat, weights=lambda p: H(p, None)):
    v = np.concatenate([q[0] for q in TRI]); n = np.concatenate([q[1] for q in TRI]); ao = np.repeat([q[2] for q in TRI], 3); pid = np.repeat([q[3] for q in TRI], 3)
    add(mat, v, n, np.arange(len(v)).reshape(-1, 3), ao, np.repeat([q[4] for q in TRI], 3), weights); OUT[mat][-1]['b'][:, 1] = pid; TRI.clear()
# the break: steel that split under one blow. black and open where it was hit, closing to a hair, with fine cracks running off it at the corners
def fissure(name, pts, wide, seed, at_=.45, lip=True):  # wide: half width where it gapes; at_: where along it that is
    r_ = np.random.RandomState(seed); pid = .07 + ((list(PLATES).index(name) * 7) % 20) * .045; P = [np.array(pts[0], 'f8')]
    for a, b in zip(pts[:-1], pts[1:]):  # straight runs and sudden corners, the way metal tears
        a, b = np.array(a, 'f8'), np.array(b, 'f8'); e = b - a; L = np.hypot(*e); o = A(-e[1], e[0]) / L; m = max(1, int(round(L / .0062))); sg = 1 if r_.rand() > .5 else -1
        for k in range(1, m + 1):
            q = a + e * ((k + (r_.rand() - .5) * .5 * (k < m)) / m); sg = -sg; P.append(q + (o * sg * (.0005 + .0012 * r_.rand()) if k < m else 0))
    M = len(P); t = np.linspace(0, 1, M); W = wide * np.where(t < at_, t / at_, (1 - t) / (1 - at_)) ** .75 * (.72 + .56 * r_.rand(M)); n = on(name, 0, 0)[1]; N = []
    for i in range(M):
        d = P[min(i + 1, M - 1)] - P[max(i - 1, 0)]; d = np.array([-d[1], d[0]]) / np.hypot(*d); N.append(d if d[0] > 0 else -d)
    up = lambda q, h: on(name, q[0], q[1], h)[0]
    for i in range(M - 1):
        a, b = P[i], P[i + 1]; emit([up(a - N[i] * W[i], .00012), up(b - N[i + 1] * W[i + 1], .00012), up(b + N[i + 1] * W[i + 1], .00012), up(a + N[i] * W[i], .00012)], [(0, 1, 2), (0, 2, 3)], n, -1, .5, pid, .2)
        if lip:  # the torn edge is bent up a little on one side, and catches the light
            f = lambda i: .00030 + .30 * W[i]; emit([up(a + N[i] * W[i], .00014), up(b + N[i + 1] * W[i + 1], .00014), up(b + N[i + 1] * (W[i + 1] + f(i + 1)), .00010), up(a + N[i] * (W[i] + f(i)), .00010)], [(0, 1, 2), (0, 2, 3)], n + A(.5, .5, 0), -1, 1., pid, 1.)
    return P
B_ = fissure('browA', [(.0262, .0880), (.0292, .0640), (.0262, .0430), (.0335, .0190)], .00150, 5, .80)
C_ = fissure('cheekA', [(.0388, -.0168), (.0352, -.0262), (.0372, -.0330), (.0318, -.0415)], .00150, 8, .22)
for name, P, i, to, sd in (('browA', B_, -3, (.0090, .0065), 1), ('browA', B_, -6, (-.0075, .0060), 2), ('browA', B_, 4, (.0060, -.0070), 3), ('cheekA', C_, 2, (-.0072, -.0046), 5), ('cheekA', C_, -3, (.0085, -.0018), 6)):
    fissure(name, [P[i], P[i] + np.array(to) * .55 + np.array([.0008, -.0008]), P[i] + np.array(to)], .00050, sd + 20, .08, False)
flush('mask')
for s in (1, -1): part('eye', lambda p, s=s: ell(p, (s * .040, EY + .001, .0520), (.0160, .0160, .0160)), (s * .040 - .019, EY - .019, .031), (s * .040 + .019, EY + .019, .073), .0016, H, 900)

def cut(d, q, n, c, k=.0025):
    n = A(*n); n = n / np.linalg.norm(n); return X(d, np.tensordot(n, q, (0, 0)) - c, k)

def face(p):  # a bare face, for the stone kings
    q = mir(at(p, (0, EY, 0))); x, y, z = q; d = U(ell(q, (0, .034, -.006), (.080, .104, .103)), ell(q, (0, -.046, .026), (.066, .070, .072)), .03)
    d = U(d, box(q, (0, -.094, .064), (.026, .018, .024), .006), .012); d = U(d, cap(q, (.012, .022, .098), (.066, .034, .058), .012, .010), .008); d = U(d, cap(q, (0, .010, .100), (0, -.034, .116), .007, .012), .008)
    return S(d, ell(q, (.036, .000, .094), (.022, .013, .020)), .006)

# ── torso ────────────────────────────────────────────────
def spine(p, s=None):
    y = p[:, 1]; a, b, c = sm(1.02, 1.12, y), sm(1.13, 1.23, y), sm(1.2, 1.29, y)
    return [('Hips', 1 - a), ('Spine', a * (1 - b)), ('Spine1', b * (1 - c)), ('Spine2', c)]
def cuirass(p):
    m = mir(p); x, y, z = m
    d = U(ell(m, (0, 1.345, -.014), (.262, .150, .152)), ell(m, (0, 1.14, .008), (.160, .2, .114)), .06); d = U(d, cap(m, (.03, 1.535, -.035), (.235, 1.462, -.05), .052, .060), .04)
    low = sm(1.262, 1.25, y); d = d - .0      # lapped bands over the belly
    d = U(d, np.maximum(ell(m, (.098, 1.350, .078), (.122, .080, .072)), 1.258 - y + x * .12), .022); d = S(d, cap(m, (0, 1.30, .165), (0, 1.43, .145), .010, .006), .022); d = S(d, cap(m, (.0, 1.08, .128), (.0, 1.24, .135), .006), .018)      # breastplate
    d = d + 0
    d = S(d, ell(m, (.305, 1.445, -.045), (.085, .09, .09)), .012); d = S(d, ell(p, (0, 1.545, -.02), (.07, .07, .07)), .01)
    d = np.maximum(d, y - np.interp(x, [0, .088, .122, .18, .34], [1.512, 1.510, 1.468, 1.435, 1.41]).astype('f4'))      # nothing of it may stand above the cape
    return np.maximum(d, 1.045 - y)
part('chest', cuirass, (-.33, 1.03, -.20), (.33, 1.60, .20), .0034, spine, 14000)
def gorget(p):
    q = p.copy(); q[0] = q[0] / 1.24; r = np.hypot(q[0], q[2] + .024); y = p[1]
    t = .066 + .05 * sm(1.52, 1.43, y) - .006 * (1 - saw((y - 1.43) / .032)); return np.maximum(np.abs(r - t) - .007, np.maximum(1.435 - y + p[2] * .25, y - 1.553 + p[2] * .12))
part('suit', gorget, (-.16, 1.39, -.17), (.16, 1.59, .13), .003, lambda p, s: [('Neck', sm(1.47, 1.56, p[:, 1])), ('Spine2', 1 - sm(1.47, 1.56, p[:, 1]))], 5000)
SH = P0['LeftArm']
def pauldron(p):  # kept for reference: the cape always covers it, and steel nobody sees can only show through
    q = at(p, SH + A(.074, .000, 0)); x, y, z = q
    base = ell(q, (0, 0, 0), (.112, .064, .092)); base = cut(base, q, (.1, .9, .42), .060, .010); base = cut(base, q, (.25, .25, .93), .082, .010); base = cut(base, q, (.1, .9, -.42), .060, .010); k = (x + .10 + z * z * 1.2) / .092
    d = base - .0110 * np.clip(1.15 - saw(k) * 1.25, 0, 1)  - .012 * sm(-.02, -.09, x); d = U(d, cap(q, (-.04, .056, 0), (.08, .046, 0), .005, .003), .012)
    d = U(d, np.maximum(np.abs(base - .012) - .006, np.abs(x + .078 + y * .25) - .006), .004)            # raised haute-piece rim
    d = np.maximum(d, -(y + .038 + .9 * np.maximum(x, 0) * 0 - .25 * np.abs(z))); d = S(d, base + .013) + .006; return np.maximum(d, p[1] - 1.498)
def under(p, s):  # it hangs from exactly the bones the cape over it hangs from, so neither can pass through the other
    x = np.abs(p[:, 0]); a = sm(.13, .24, x); b = (1 - a) * .5 * sm(.08, .16, x); return [(s + 'Arm', a), (s + 'Shoulder', b), ('Spine2', 1 - a - b)]
if False: part('iron', pauldron, (.03, 1.34, -.20), (.38, 1.62, .10), .0026, under, 16000, True)

# ── arms and hands ─────────────────────────────────────────
ay, az = SH[1], SH[2]
def limb(x0, x1, r, edge=.006, bands=()):
    def f(p):
        x = p[0]; R = np.interp(x, *zip(*r)).astype('f4'); rr = np.hypot((p[1] - ay), (p[2] - az)) - R
        for b in (x0, x1) + tuple(bands): rr = rr - edge * np.exp(-((x - b) / .0045) ** 2)
        return np.maximum(rr, np.maximum(x0 - .004 - x, x - x1 - .004))
    return f
part('iron', limb(.285, .392, [(.28, .060), (.34, .058), (.4, .049)]), (.27, ay - .08, az - .08), (.41, ay + .08, az + .08), .0026, one('*Arm'), 5000, True)
def elbow(p):
    q = at(p, (.43, ay, az)); d = ell(q, (0, 0, -.006), (.044, .052, .056)); d = U(d, cap(q, (0, 0, -.045), (.004, 0, -.064), .014, .005), .02)
    return d - .004 * (1 - saw((q[0] + .05) / .026))
part('iron', elbow, (.37, ay - .07, az - .1), (.49, ay + .07, az + .07), .0026, lambda p, s: [(s + 'ForeArm', .6), (s + 'Arm', .4)], 5000, True)
def vam(p):
    d = limb(.478, .664, [(.47, .055), (.52, .060), (.6, .049), (.65, .041), (.668, .046)], .005, (.545,))(p); d = U(d, cap(p, (.5, ay + .056, az), (.655, ay + .042, az), .006, .004), .008)
    return S(d, np.maximum(np.abs(np.abs(p[2] - az) - .012) - .001, -(p[1] - ay)) * 1., .002) if False else d
part('iron', vam, (.46, ay - .085, az - .085), (.69, ay + .085, az + .085), .0026, one('*ForeArm'), 9000, True)
def gaunt(p):
    x, y, z = at(p, (.7133, ay, az)); r = np.hypot(y, z * .88)
    cuff = np.maximum(np.abs(r - (.037 + .022 * sm(0, -.075, x))) - .0035, np.maximum(x - .006, -.078 - x)); q = at(p, (.7133, ay, az))
    dome = np.stack([q[0], q[1] + q[2] ** 2 * 7.5, q[2] / (.80 + .20 * sm(.0, .085, q[0]))]); back = box(dome, (.044, .0165, .0005), (.047, .0085, .0425), .0082) - .003 * (1 - saw(x / .033)); back = np.maximum(back, -y + .002 - z * z * 8)
    kn = np.full(x.shape, 9., 'f4')
    for n in ('Index', 'Middle', 'Ring', 'Pinky'): kn = np.minimum(kn, ell(p, P0[f'LeftHand{n}1'] + A(-.004, .010, 0), (.0135, .0085, .0105)))
    return U(U(cuff, back, .006), kn, .003)
part('iron', gaunt, (.63, ay - .07, az - .075), (.83, ay + .07, az + .075), .0015, lambda p, s: [(s + 'ForeArm', .85 * sm(.708, .672, np.abs(p[:, 0]))), (s + 'Hand', 1 - .85 * sm(.708, .672, np.abs(p[:, 0])))], 14000, True)
for n, r in (('Thumb', .0118), ('Index', .0100), ('Middle', .0104), ('Ring', .0098), ('Pinky', .0086)):
    for k in (1, 2, 3):
        a, b = P0[f'LeftHand{n}{k}'], P0[f'LeftHand{n}{k + 1}']
        if n == 'Thumb' and k == 1: r1 = .0145
        else: r1 = r
        dr = (b - a) / np.linalg.norm(b - a); upn = A(0, 1, 0) if n != 'Thumb' else A(-.2, .75, .62); upn = upn - dr * (upn @ dr); upn /= np.linalg.norm(upn)
        def fin(p, a=a, b=b, r=r1, k=k, dr=dr, upn=upn):
            e = b if k < 3 else b - dr * .002; d = cap(p, a + dr * .001, e, r, r * (.94 if k < 3 else .72)); h = np.tensordot(upn, at(p, a), (0, 0)); L = np.linalg.norm(b - a); t = np.tensordot(dr, at(p, a), (0, 0)) / L
            plate = np.maximum(d - .0026 - .0016 * np.clip(1 - t * 1.4, 0, 1), np.maximum(-h - .003, np.maximum(-t - .12, t - .80))); band = np.maximum(d - .0034, np.abs(t - .80) - .035); kn = ell(p, a + upn * .0035, (r * 1.18, r * 1.05, r * 1.18))
            return U(U(U(d, plate, .0006), np.maximum(band, -h - .003), .0005), kn, .0012)
        lo = np.minimum(a, b) - .02; hi = np.maximum(a, b) + .02
        part('iron', fin, lo, hi, .0011, one(f'*Hand{n}{k}'), 1700, True)

def clasp(p):
    q = at(mir(p), (.152, 1.462, .186)); n = A(.36, .30, .88); n /= np.linalg.norm(n); h = np.tensordot(n, q, (0, 0)); rr = np.sqrt(np.maximum((q * q).sum(0) - h * h, 0))
    d = np.maximum(rr - .043, np.abs(h) - .007 - .004 * sm(.037, .0, rr)); d = U(d, np.maximum(np.abs(rr - .037) - .004, np.abs(h) - .0115), .001); a = np.arctan2(q[1], q[0])
    return d
part('trim', clasp, (.09, 1.40, .12), (.22, 1.53, .245), .0017, one('Spine2'), 5000, True)
def chain(p):
    d = np.full(p.shape[1:], 9., 'f4')
    for y0, sag, N in ((1.440, .050, 13), (1.430, .100, 17)):
        for i in range(N):
            f = lambda t: A((t * 2 - 1) * .136, y0 - sag * (1 - (t * 2 - 1) ** 2), .196 + .014 * (1 - (t * 2 - 1) ** 2)); c = f((i + .5) / N); e = f((i + 1.15) / N) - f((i - .15) / N); L = np.linalg.norm(e); e /= L
            nn = A(0, .2, 1.) if i % 2 else A(0, 1., -.2); nn = nn - e * (nn @ e); nn /= np.linalg.norm(nn); b = np.cross(nn, e); q = at(p, c); u, v, w = np.abs(np.tensordot(e, q, (0, 0))), np.tensordot(b, q, (0, 0)), np.tensordot(nn, q, (0, 0))
            ring = np.hypot(np.hypot(np.maximum(u - L * .5 + .0070, 0), v) - .0062, w) - .0024; d = np.minimum(d, ring)
    return d
part('trim', chain, (-.16, 1.30, .15), (.16, 1.47, .24), .0011, one('Spine2'), 8000)
# ── hips and legs ──────────────────────────────────────────
def belt(p):
    q = p.copy(); q[0] = q[0] / 1.30; r = np.hypot(q[0], p[2] - .006); y = p[1] + .03 * np.abs(p[0]) - .0
    d = np.maximum(np.abs(r - .129) - .008, np.abs(y - 1.045) - .030) ; d = d - .003 * np.exp(-((np.abs(y - 1.045) - .022) / .004) ** 2)
    ax, ay_ = np.abs(p[0]), np.abs(p[1] - 1.042); oc = np.maximum(np.maximum(ax - .052, ay_ - .040), (ax + ay_) * .7071 - .056); b = np.maximum(oc, np.abs(p[2] - .136) - .013); ring = np.maximum(oc, -(oc + .010))
    b = U(b, np.maximum(ring, np.abs(p[2] - .145) - .005), .002); cut = np.abs(poly2(p[0], p[1], [(.013, 1.058), (-.011, 1.056), (-.011, 1.046), (.011, 1.039), (.011, 1.029), (-.013, 1.027)])) - .0035
    return U(d, U(b, np.maximum(cut, np.abs(p[2] - .153) - .004)), .003)
part('trim', belt, (-.20, .985, -.16), (.20, 1.105, .17), .0020, one('Hips'), 13000)
def tasset(p):
    q = at(p, (.155, .95, .03)); c, s = np.cos(.5), np.sin(.5); a = np.arctan2(p[2] - .0, p[0]); r = np.hypot(p[0] / 1.18, p[2] - .006); y = p[1]
    t = .128 + .05 * sm(1.03, .84, y) - .008 * saw((1.035 - y) / .05); d = np.abs(r - t) - .0045
    w = .115 * (1 - .55 * sm(.92, .835, y)); side = np.abs((a - .42) * r) - w; return np.maximum(np.maximum(d, side), np.maximum(y - 1.03, .84 - y))
lx = P0['LeftLeg'][0]
def leg(y0, y1, prof, bands=()):
    Y, R, Z = [np.array(v, 'f4') for v in zip(*prof)]
    def f(p):
        y = p[1]; rr = np.hypot(p[0] - lx, p[2] - np.interp(y, Y, Z).astype('f4')) - np.interp(y, Y, R).astype('f4')
        for b in (y0, y1) + tuple(bands): rr = rr - .005 * np.exp(-((y - b) / .005) ** 2)
        rr = U(rr, rr + 9 * 0 + np.abs(p[0] - lx) * .8 - .012 + .02 * (p[2] < 0), .004)
        return np.maximum(rr, np.maximum(y0 - y, y - y1))
    return f
part('iron', leg(.60, .73, [(.58, .068, .012), (.7, .081, .016), (.86, .09, .012)], (.645,)), (lx - .13, .58, -.12), (lx + .13, .88, .14), .0034, one('*UpLeg'), 2600, True)
def knee(p):
    q = at(p, (lx, .53, .022)); d = ell(q, (0, 0, 0), (.06, .075, .066)) - .006 * (1 - saw((q[1] + .075) / .04)); d = U(d, cap(q, (0, .04, .055), (0, -.03, .075), .006, .012), .02); return S(d, ell(q, (0, 0, -.06), (.05, .09, .05)), .01)
part('iron', knee, (lx - .09, .43, -.07), (lx + .09, .63, .13), .003, lambda p, s: [(s + 'Leg', .7), (s + 'UpLeg', .3)], 3000, True)
part('iron', leg(.105, .475, [(.1, .045, -.014), (.16, .046, -.014), (.3, .062, -.014), (.38, .070, -.012), (.475, .062, .004)], (.14,)), (lx - .1, .09, -.11), (lx + .1, .49, .1), .003, one('*Leg'), 4000, True)
def boot(p):
    q = at(p, (lx, 0, 0)); d = U(cap(q, (0, .045, -.05), (0, .035, .075), .046, .043), cap(q, (0, .032, .08), (0, .012, .185), .042, .012), .02); d = U(d, cap(q, (0, .085, -.02), (0, .06, .03), .046, .04), .02)
    d = d - .0045 * (1 - saw((q[2] - .01) / .032)) * sm(.0, .03, q[2]); return np.maximum(d, -.004 - p[1])
part('iron', boot, (lx - .07, -.01, -.12), (lx + .07, .145, .22), .0024, lambda p, s: [(s + 'ToeBase', sm(.06, .1, p[:, 2])), (s + 'Foot', 1 - sm(.06, .1, p[:, 2]))], 4000, True)

# ── cloth: hood, tunic, cloak ───────────────────────────────
def spl(t, k):  # smooth track through keys
    from scipy.interpolate import PchipInterpolator as Pc
    k = np.asarray(k, 'f4'); return np.stack([Pc(k[:, 0], k[:, i])(t) for i in range(1, k.shape[1])])
def hood(u, v):  # a pointed cowl. v: brim to nape, t: peak to collar. it frames the plate closely and ends at the neck; the shoulders belong to the cape
    t = np.abs(u - .5) * 2; sg = np.sign(u - .5); h = t ** 1.45
    ty, tz, a, c = spl(v, [(0, 1.768, .156, .222, .40), (.06, 1.784, .152, .234, .36), (.2, 1.822, .104, .246, .20), (.4, 1.842, .020, .246, .13), (.6, 1.818, -.066, .226, .14), (.78, 1.744, -.136, .176, .22), (.9, 1.640, -.160, .120, .30), (1, 1.510, -.168, .070, .40)])
    ly, lz = spl(v, [(0, 1.512, .118), (.06, 1.506, .120), (.2, 1.496, .082), (.4, 1.492, .010), (.6, 1.488, -.070), (.78, 1.486, -.132), (.9, 1.484, -.158), (1, 1.482, -.170)])
    x = a * h ** .66 * (1 - c * h ** 3); y = ty + (ly - ty) * h; z = tz + (lz - tz) * h ** .8 - .014 * np.sin(np.pi * h) * (1 - v)
    k = v * 4.6 + h * .55; f = -(1 - np.abs(np.sin(k * np.pi))) ** 2.2 * .010 * sm(.25, .8, h) * sm(.10, .24, v)                       # a few hard creases, pulled in toward the throat
    r_ = np.stack([x, z + .02]); r_ /= np.linalg.norm(r_, axis=0) + 1e-6
    return np.stack([(x + r_[0] * f) * sg, y, z + r_[1] * f])
def hoodw(p, u=None, v=None):
    y = p[:, 1]; a, b = sm(1.585, 1.67, y), sm(1.47, 1.585, y); return [('Head', a), ('Neck', b * (1 - a)), ('Spine2', (1 - b) * (1 - .4 * sm(.1, .2, np.abs(p[:, 0])))), ('LeftShoulder', (1 - b) * .4 * sm(.1, .2, p[:, 0])), ('RightShoulder', (1 - b) * .4 * sm(.1, .2, -p[:, 0]))]
grid('hood', 141, 90, hood, hoodw, 0, lambda u, v: np.where((v > .066) & (v < .076), .0, 1.), flip=True)
def mantle(u, v):  # the cape over the shoulders: down off the neck, flat along the trapezius, then over the edge of the arm
    op = .16 + .30 * sm(0, 1, v); a = op + u * (2 * np.pi - 2 * op); c, sn = np.cos(a), np.sin(a)
    sx, sy = spl(v, [(0, .100, 1.540), (.3, .178, 1.526), (.6, .262, 1.524), (.8, .325, 1.520), (.92, .365, 1.512), (1, .392, 1.500)])
    fz, fy = spl(v, [(0, .104, 1.528), (.3, .140, 1.490), (.6, .172, 1.446), (.8, .186, 1.410), (.92, .192, 1.380), (1, .196, 1.350)])
    bz, by = spl(v, [(0, .110, 1.540), (.3, .160, 1.500), (.6, .192, 1.440), (.8, .204, 1.390), (.92, .208, 1.350), (1, .212, 1.300)])
    z_, yz = np.where(c > 0, fz, bz), np.where(c > 0, fy, by); w = sn * sn; y = sy * w + yz * (1 - w)
    f = -(1 - np.abs(np.sin(a * 6.5 + .5 + v * .5))) ** 2. * .020 * sm(.05, .7, v)                                                        # pleats: flat cloth, sharp valleys
    rx = sx + f * .9; rz = z_ + f; return np.stack([sn * rx, y + f * .7 * w, c * rz - .016])
def mantlew(p, u=None, v=None):  # outside the collarbone it rides on the arm, exactly as the armour under it does
    x = np.abs(p[:, 0]); a = sm(.13, .24, x); b = (1 - a) * .5 * sm(.08, .16, x); L = p[:, 0] > 0
    return [('LeftArm', a * L), ('RightArm', a * ~L), ('LeftShoulder', b * L), ('RightShoulder', b * ~L), ('Spine2', 1 - a - b)]
grid('hood', 220, 30, mantle, mantlew, 0, lambda u, v: np.where((v > .86) & (v < .90), .0, 1.))
fold = lambda a, v: (1 - 2 * np.abs(np.sin(a * 5 + .9 * np.sin(a * 2.3))) ** .7) * .62 + np.sin(a * 23 + v * 2.2) * .16 * (1 - .5 * v) + np.sin(a * 4.2 + 2) * .38
LONG = 1.50   # half as long again as he is tall enough for: the rest is the train
def cloak(u, v):
    v = v * LONG; V1 = np.minimum(v, 1.12)
    a = (u - .5) * 2 * 2.12; f = fold(a, v); side = np.sin(a); bk = np.cos(a); s = sm(0, .16, v)
    rx = .110 + .275 * s + .19 * V1; rz = .080 + .130 * s + .26 * V1; amp = (.004 + .070 * V1 ** .7) * sm(0, .12, v)
    x = side * (rx + f * amp); z = -.035 - bk * (rz + f * amp) + .06 * s * np.clip(-bk, 0, 1) - .0 * v
    y = 1.518 - .063 * sm(0, .2, v) - v * (1.36 + .035 * np.sin(a * 6) + .022 * np.sin(a * 13.7 + 1)) + .02 * v * np.abs(side); return np.stack([x, y, z])
def cloakw(p, u, v):
    k = .55 * (1 - sm(.2, .6, v)) * sm(.02, .12, v); x = p[:, 0]; return [('Spine2', 1 - k * sm(.08, .2, np.abs(x))), ('LeftShoulder', k * sm(.08, .2, x)), ('RightShoulder', k * sm(.08, .2, -x))]
grid('cloth', 220, 130, cloak, lambda p, u, v: cloakw(p, u, v * LONG), True, lambda u, v: np.clip(.62 + .5 * fold((u - .5) * 4.24, v), .0, 1) * sm(0, .04, v) + (1 - sm(0, .04, v)) * .3)
OUT['cloth'][-1]['a'][:, 1] = np.minimum(OUT['cloth'][-1]['a'][:, 1] * LONG, 1.)   # 1 at the very hem, past the knee it keeps loosening
OUT['cloth'][-1]['b'][:, 0] = np.tile(np.linspace(0, 1, 220), 130)   # where across the cloth: the simulation needs to know
def tunic(u, v):
    a = u * np.pi * 2 + np.pi; f = np.sin(a * 11 + np.sin(a * 2) * 1.5) * .6 + np.sin(a * 6) * .4; amp = .003 + .022 * v
    hp = .034 * sm(.02, .28, v); x = np.sin(a) * (.156 + hp + .070 * v + f * amp); z = .006 + np.cos(a) * (.120 + hp + .085 * v + f * amp); y = 1.035 - v * (.60 + .05 * np.cos(a * 2) + .012 * np.sin(a * 13)); return np.stack([x, y, z])
def tunicw(p, u, v):
    L = sm(-.1, .1, p[:, 0]); h = sm(.0, .6, v) * .85; return [('Hips', 1 - h), ('LeftUpLeg', h * L), ('RightUpLeg', h * (1 - L))]
grid('tunic', 121, 34, tunic, tunicw, .34, lambda u, v: np.clip(.6 + .5 * np.sin((u * 2 * np.pi + np.pi) * 11), .1, 1) * sm(0, .15, v))

def tabard(u, v):
    x = (u - .5) * (.17 - .03 * v); y = 1.03 - v * (.52 + .05 * (1 - np.abs(u - .5) * 2)); z = .151 + .034 * sm(.02, .28, v) + .100 * v ** .8 + .006 * np.sin(u * 14) * v - x * x * 2.2; return np.stack([x, y, z])
grid('cloth', 25, 30, tabard, lambda p, u, v: [('Hips', 1 - .6 * sm(.1, .9, v)), ('LeftUpLeg', .3 * sm(.1, .9, v)), ('RightUpLeg', .3 * sm(.1, .9, v))], .4, lambda u, v: .75 + .25 * np.sin(u * 14))
# ── the undersuit: the mannequin, without its head ───────────────
SK = J['skins'][0]['joints']
for m in J['meshes']:
    a = m['primitives'][0]['attributes']; v, n, jj, ww = ACC(a['POSITION']), ACC(a['NORMAL']), ACC(a['JOINTS_0']), ACC(a['WEIGHTS_0']).astype('f4'); t = ACC(m['primitives'][0]['indices']).reshape(-1, 3)
    dom = jj[np.arange(len(jj)), ww.argmax(1)]; hd = [JI[k] for k in NAMES if k.startswith('Head') or k.endswith('Eye')]; keep = ~np.isin(dom, hd)
    vis = keep & ~((np.abs(v[:, 0]) > .80)) & ~((np.abs(v[:, 0]) < .155) & (v[:, 1] > 1.06) & (v[:, 1] < 1.475)) & ~((v[:, 1] > 1.40) & (v[:, 1] < 1.475) & (np.abs(v[:, 0]) < .2))
    vis &= ~((np.abs(v[:, 0]) > .722) & (v[:, 1] > ay + .004))   # the back of the hand is plate
    vis &= ~((v[:, 1] > .70) & (v[:, 1] < 1.05) & (np.abs(v[:, 0]) < .30))   # under the tunic there is nobody: what is not there cannot come through it
    t = t[vis[t].all(1)]; used = np.unique(t); mp = np.zeros(len(v), 'i8'); mp[used] = np.arange(len(used))
    OUT.setdefault('suit', []).append(dict(v=v[used], n=n[used], t=mp[t].astype('u4'), a=np.tile(A(.8, 0), (len(used), 1)), b=np.tile(A(0, .37), (len(used), 1)), j=jj[used].astype('u1'), w=ww[used]))

# ── write: source nodes, skin and clips, our meshes ──────────────
g = {k: J[k] for k in ('asset', 'scene', 'scenes', 'nodes')}; g['buffers'] = []; blob = bytearray(); views = []; accs = []
def put(a, ty, target=None, mm=False, norm=False):
    while len(blob) % 4: blob.append(0)
    v = dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes)
    if target: v['target'] = target
    views.append(v); blob.extend(a.tobytes()); ct = {'f4': 5126, 'u4': 5125, 'u2': 5123, 'u1': 5121, 'i2': 5122, 'i1': 5120}[a.dtype.str[1:]]
    c = dict(bufferView=len(views) - 1, componentType=ct, count=a.shape[0] if ty != 'SCALAR' else a.size, type=ty)
    if norm: c['normalized'] = True
    if mm: c['min'] = a.reshape(a.shape[0], -1).min(0).tolist(); c['max'] = a.reshape(a.shape[0], -1).max(0).tolist()
    accs.append(c); return len(accs) - 1
sk = dict(J['skins'][0]); sk['inverseBindMatrices'] = put(IB.transpose(0, 2, 1).astype('f4'), 'MAT4'); g['skins'] = [sk]
g['materials'] = [dict(name=k, doubleSided=True) for k in OUT]; g['meshes'] = []; nodes = [dict(n) for n in J['nodes']]
slots = [i for i, n in enumerate(nodes) if 'mesh' in n]; arm = next(i for i, n in enumerate(nodes) if n.get('name') == 'Armature')
for k, (name, ps) in enumerate(OUT.items()):
    o = np.cumsum([0] + [len(q['v']) for q in ps]); cat = lambda f: np.concatenate([q[f] for q in ps]); T = np.concatenate([q['t'] + s for q, s in zip(ps, o)]).astype('u4')
    if o[-1] < 65536: T = T.astype('u2')
    nn = np.zeros((o[-1], 4), 'i1'); nn[:, :3] = np.clip(np.round(cat('n') * 127), -127, 127); w8 = np.round(cat('w') * 255).astype('i4'); w8[:, 0] += 255 - w8.sum(1)
    at_ = dict(POSITION=put(cat('v').astype('f4'), 'VEC3', 34962, True), NORMAL=put(cat('n').astype('f4'), 'VEC3', 34962), TEXCOORD_0=put(np.round(np.clip(cat('a'), 0, 1) * 65535).astype('u2'), 'VEC2', 34962, norm=True), TEXCOORD_1=put(np.round(np.clip(cat('b'), 0, 1) * 65535).astype('u2'), 'VEC2', 34962, norm=True), JOINTS_0=put(cat('j').astype('u1'), 'VEC4', 34962), WEIGHTS_0=put(w8.clip(0, 255).astype('u1'), 'VEC4', 34962, norm=True))
    g['meshes'].append(dict(name=name, primitives=[dict(attributes=at_, indices=put(T.ravel(), 'SCALAR', 34963), material=k)])); nd = dict(name=name, mesh=k, skin=0)
    if k < len(slots): nodes[slots[k]] = nd
    else: nodes.append(nd); nodes[arm]['children'] = list(nodes[arm]['children']) + [len(nodes) - 1]
    print('==', name, o[-1], 'verts', len(T), 'tris')
g['nodes'] = nodes; g['animations'] = []
for an in J['animations']:
    if an['name'] not in ('idle', 'walk', 'run', 'agree', 'headShake', 'sneak_pose', 'sad_pose'): continue
    cache = {}; ss = []
    for s in an['samplers']:
        for f in ('input', 'output'):
            if s[f] not in cache: ar = ACC(s[f]); cache[s[f]] = put(ar, J['accessors'][s[f]]['type'], None, f == 'input')
        ss.append(dict(s, input=cache[s['input']], output=cache[s['output']]))
    g['animations'].append(dict(name=an['name'], channels=an['channels'], samplers=ss))
while len(blob) % 4: blob.append(0)
g['accessors'] = accs; g['bufferViews'] = views; g['buffers'] = [dict(byteLength=len(blob))]
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open('../public/models/hero.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
print('hero.glb', (28 + len(js) + len(blob)) // 1024, 'KB')

# ── the stone kings: they were given their crowns ─────────────────────
def king(p):  # in metres at human size; the world scales it up
    q = at(p, (0, EY, 0)); m = mir(q); d = U(face(p), ell(q, (0, .03, -.02), (.086, .108, .108)), .012)
    d = U(d, np.maximum(np.abs(np.hypot(m[0], (q[2] + .004) * .86) - .090) - .009, np.abs(q[1] - .076) - .022), .004)
    a = np.arctan2(p[0], p[2]); d = U(d, np.maximum(np.abs(np.hypot(p[0], (p[2] + .004) * .86) - .092) - .008, np.maximum(q[1] - .098 - .062 * np.abs(np.cos(a * 4)) ** 1.6, .07 - q[1])), .003)
    d = U(d, cap(p, (0, 1.40, -.02), (0, 1.60, -.02), .085, .06), .03); d = U(d, ell(mir(p), (.12, 1.36, -.02), (.17, .12, .12)), .05); d = U(d, ell(p, (0, 1.16, 0), (.2, .3, .13)), .06)
    d = d - .005 * (np.abs(np.sin(p[1] * 38)) > .93) * (p[1] < 1.47)
    bite = U(ell(p, (.10, 1.80, .02), (.085, .10, .12)), ell(p, (-.27, 1.36, 0), (.09, .13, .2)), .02); d = S(d, bite + .010 * np.sin(p[0] * 90) * np.sin(p[1] * 70 + p[2] * 60), .004)
    for pts in ([(.06, 1.75), (.03, 1.69), (.045, 1.64), (.02, 1.58), (.035, 1.50), (-.01, 1.42), (.02, 1.30)], [(-.2, 1.45), (-.12, 1.40), (-.1, 1.33), (-.02, 1.30)]): d = S(d, np.maximum(poly2(p[0], p[1], pts) - .0032, -p[2] + .0))
    return np.maximum(d, .95 - p[1])
OUT.clear(); part('k', king, (-.34, .93, -.18), (.34, 1.86, .18), .0032, H, 15000); k = OUT['k'][0]
v = k['v'] - A(0, .95, 0); sc = 32000.; open('../public/models/king.bin', 'wb').write(struct.pack('<II', len(v), len(k['t'])) + np.round(v * sc).clip(-32767, 32767).astype('<i2').tobytes() + np.round(k['n'] * 127).astype('i1').tobytes() + np.round(np.clip(np.stack([k['a'][:, 0], k['b'][:, 0]], 1), 0, 1) * 255).astype('u1').tobytes() + k['t'].astype('<u2').tobytes())
print('== king', len(v), 'verts')
