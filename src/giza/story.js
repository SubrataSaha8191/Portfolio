// The film, as a function of scroll. `s` is measured in beats; every beat is a few tenths of a screen.
// Directed for continuity: nothing appears that has not been set up. Where he comes from, where the
// fire comes from, how the walls get lit, how the doors open, how he reaches the summit: all on screen.
import * as THREE from 'three';
import { arsenal, path, projects, site } from '../data/content';
import { LAYOUT, CORRIDOR_FIRST, stelaPlacement } from './gl/sets';

const ease = (t) => t * t * (3 - 2 * t);
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (s, a, b) => ease(clamp((s - a) / (b - a)));
const track = (keys, name = '') => {
  if (import.meta.env?.DEV) for (let i = 1; i < keys.length; i++) if (keys[i][0] < keys[i - 1][0]) console.warn('keys out of order', name, keys[i - 1], keys[i]);
  return (s) => {
    if (s <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (s <= keys[i][0]) {
        const [s0, v0] = keys[i - 1], [s1, v1] = keys[i];
        return s1 === s0 ? v1 : lerp(v0, v1, ease((s - s0) / (s1 - s0)));
      }
    }
    return keys[keys.length - 1][1];
  };
};
// like track, for where he walks: it flows through a waypoint instead of halting at each one, stands still only
// where two keys hold the same value, and never strays outside the values of the two keys it is between
const flow = (keys) => {
  const d = keys.slice(1).map(([s, v], i) => (s - keys[i][0] > 1e-6 ? (v - keys[i][1]) / (s - keys[i][0]) : 0));
  const m = keys.map((_, i) => {
    if (i === 0 || i === keys.length - 1 || d[i - 1] * d[i] <= 0) return 0;
    const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0], w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
    return (w0 + w1) / (w0 / d[i - 1] + w1 / d[i]);
  });
  return (s) => {
    if (s <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (s <= keys[i][0]) {
        const [s0, v0] = keys[i - 1], [s1, v1] = keys[i], h = s1 - s0;
        if (h <= 0) return v1;
        const t = (s - s0) / h, u = 1 - t;
        return v0 * (1 + 2 * t) * u * u + m[i - 1] * h * t * u * u + v1 * t * t * (3 - 2 * t) - m[i] * h * t * t * u;
      }
    }
    return keys[keys.length - 1][1];
  };
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ── where things are ───────────────────────────────────────────
export const PLACES = {
  pole: V(-2.25, 1.75, -1.0), // the right-hand torch at the door
  bracket: V(-1.44, 2.75, CORRIDOR_FIRST), // the first torch in the gallery
  basin: V(LAYOUT.hall.basin[0], 0.78, LAYOUT.hall.basin[2]),
  brazier: V(-2.2, 1.35, LAYOUT.altar.z + 0.3),
  cup: V(0, 1.24, LAYOUT.altar.z + 0.12),
};

// ── the beats ──────────────────────────────────────────────────
const PANEL_AT = path.map((_, i) => 17.0 + i * 1.3);
const COLUMN_AT = arsenal.map((_, i) => 27.8 + i * 1.2);
const STELA_AT = projects.map((_, i) => 43.3 + i * 1.05);
export const MARKS = {
  arrive: 8.6, take: 11.8, threshold: 12.4, inside: 13.75, kindle: 14.9, marshal: 15.2, panels: 16.6,
  hall: 24.4, basinLit: 25.35, pillars: 27.4, altar: 33.6, drop: 35.65, cup: 36.2, drink: 37.3, eyes: 37.88, power: 38.3,
  doors: 40.5, sanctum: 41.9, works: STELA_AT[0] - 0.3, way: 50.6, shaft: 51.9, summit: 53.1, push: 55.6, end: 56.9,
};
export const LENGTH = MARKS.end;
const M = MARKS;

// ── the hero ───────────────────────────────────────────────────
const { panels } = LAYOUT.corridor;
const sc = LAYOUT.sanctum.centre;
const zKeys = [
  [0, -96], [2.2, -84], [3.6, -74], [5.2, -62], [6.8, -42], [M.arrive, -14], [10.0, -1.15], [M.threshold, -1.15], [12.95, -0.55], [13.5, 2.6], [14.2, 4.0], [14.5, 4.8], [15.4, 4.8], [16.4, 6.4],
];
PANEL_AT.forEach((s, i) => { zKeys.push([s, panels[i] - 2.5], [s + 0.8, panels[i] - 1.8]); });
zKeys.push([23.6, 27.5], [24.4, 29.8], [24.9, 31.2], [25.6, 31.2], [26.0, 32.0], [27.4, 33.6]);
COLUMN_AT.forEach((s, i) => { zKeys.push([s, LAYOUT.hall.rows[i] - 2.1], [s + 0.75, LAYOUT.hall.rows[i] - 1.6]); });
zKeys.push([33.8, 60], [35.0, 66.75], [36.2, 67.0], [41.9, 67.0], [42.7, 73.4], [43.1, sc - 0.6], [M.summit, sc - 0.6]);
const heroZ = flow(zKeys);
const xKeys = [[8.9, 0], [10.0, -1.75], [M.threshold, -1.75], [12.95, -0.12], [13.5, 0], [14.2, -0.3], [14.5, -0.7], [15.4, -0.7], [16.4, 0], [24.4, 0], [24.9, -0.55], [25.6, -0.55], [26.4, 0], [27.4, 0], [COLUMN_AT[0], 1.2]];
COLUMN_AT.forEach((s) => xKeys.push([s + 0.75, 1.2]));
xKeys.push([33.6, 1.2], [35.0, -1.1], [35.9, -1.1], [36.2, 0]);
const heroX = flow(xKeys);

const gazeKeys = [[0, 0], [3.9, 0], [4.4, -0.35], [5.0, 0], [11.0, 0], [11.3, -0.75], [11.95, -0.75], [12.3, 0], [14.2, 0], [14.5, -0.75], [15.2, -0.75], [15.4, 0]];
PANEL_AT.forEach((s, i) => {
  const side = i % 2 ? 1 : -1; // panels alternate walls: -x is the hero's right
  gazeKeys.push([s - 0.25, 0], [s + 0.05, side * 1.05], [s + 0.72, side * 1.05], [s + 1.02, 0]);
});
gazeKeys.push([24.6, 0], [24.9, -0.5], [25.6, -0.5], [25.9, 0]);
COLUMN_AT.forEach((s) => { gazeKeys.push([s - 0.2, 0], [s + 0.1, 0.75], [s + 0.7, 0.75], [s + 0.98, 0]); });
gazeKeys.push([35.0, 0], [35.2, -0.6], [35.8, -0.6], [36.1, 0]);
const heroGaze = track(gazeKeys, 'gaze');

const yawKeys = [[0, 0], [43.0, 0]];
STELA_AT.forEach((s, i) => { const { a } = stelaPlacement(i); yawKeys.push([s - 0.05, a], [s + 0.8, a]); });
yawKeys.push([M.way + 0.4, 0]);
const heroYaw = track(yawKeys, 'yaw');

// what his hands do, in order
const grabTo = (at, from, to) => [at, from, to];
const GRABS = [
  grabTo(PLACES.pole, 11.3, 11.95),
  grabTo(PLACES.bracket, 14.5, 15.15),
  grabTo(PLACES.basin, 24.95, 25.55),
  grabTo(PLACES.brazier, 35.2, 35.85),
  grabTo(PLACES.cup, 36.25, 36.62),
];
const grabAt = (s) => {
  for (const [p, a, b] of GRABS) if (s > a - 0.05 && s < b + 0.35) return { point: p, w: ramp(s, a, a + 0.35) * (1 - ramp(s, b, b + 0.3)) };
  return { point: null, w: 0 };
};
const torchHeld = (s) => (s >= M.take && s < M.drop ? 1 : 0);
const torchPose = track([[11.9, 0], [12.3, 1], [M.drop, 1], [M.drop + 0.2, 0]], 'torchPose');
const reach = track([[10.15, 0], [10.5, 1], [10.75, 1], [11.0, 0]], 'reach');
const cup = track([[36.55, 0], [36.85, 1], [38.15, 1], [38.5, 0]], 'cup');
const drink = track([[37.4, 0], [37.75, 1], [38.0, 1], [38.25, 0]], 'drink');
const spread = track([[38.4, 0], [39.1, 1], [40.3, 1], [40.6, 0.2], [42.0, 0.25], [M.way + 0.2, 0.25], [M.way + 0.7, 1], [M.summit + 0.6, 1], [M.summit + 1.1, 0]], 'spread');
const lift = track([[38.5, 0], [39.6, 0.95], [40.5, 1.65], [41.9, 1.65], [43.1, 0.55], [M.way + 0.3, 0.55], [M.shaft, 6], [M.summit, 72]], 'lift');
const eyes = track([[M.eyes - 0.06, 0], [M.eyes + 0.02, 1.6], [M.eyes + 0.3, 1]], 'eyes');
const palmKeys = [[40.6, 0], [40.95, 1], [41.6, 1], [41.9, 0], [43.0, 0]];
STELA_AT.forEach((s) => palmKeys.push([s + 0.05, 0.2], [s + 0.3, 1], [s + 0.7, 1], [s + 0.95, 0.2]));
palmKeys.push([M.way, 0]);
const palm = track(palmKeys, 'palm');
const summitRise = track([[M.summit, -2.4], [M.summit + 0.8, 0]], 'rise');

// ── the world ──────────────────────────────────────────────────
const power = track([[M.eyes - 0.1, 0], [M.eyes + 0.3, 0.35], [40.3, 1], [M.end, 1]], 'power');
const corridorFront = track([[M.kindle, 0], [16.5, 1]], 'corridor');
const hallFront = track([[M.basinLit + 0.15, 0], [27.1, 1]], 'hall');
const across = track([[M.basinLit, 0], [M.basinLit + 0.25, 1]], 'across');
const brazierL = track([[38.5, 0], [38.8, 1]], 'brazierL');
const doors = track([[41.0, 0], [41.8, 1]], 'doors');
const dawn = track([[M.summit, 0.85], [M.push, 1]], 'dawn');
const shaftBeam = track([[50.3, 0], [50.8, 1], [M.summit, 1]], 'beam');

export function region(s) {
  if (s < M.inside) return 'outside';
  if (s < M.summit) return 'inside';
  return 'summit';
}

// the altar stands on a low dais (16 cm): step up onto it
const dais = (x, z) => {
  const az = LAYOUT.altar.z + 0.4;
  const inX = 1 - ramp(Math.abs(x), 1.55, 1.75), inZ = ramp(z, az - 1.3, az - 1.12) * (1 - ramp(z, az + 1.1, az + 1.25));
  return 0.16 * inX * inZ;
};
// The altar stands between the cup and the doors, its slab 1.14 m high: on the way through he rises clear over it.
// (He drinks at z = 67.0, just short of the slab, so this starts past that spot and never lifts him there.)
const overAltar = (x, z) => {
  const az = LAYOUT.altar.z;
  const inX = 1 - ramp(Math.abs(x), 1.4, 1.7), inZ = ramp(z, az - 0.4, az - 0.26) * (1 - ramp(z, az + 1.3, az + 1.9));
  return 1.34 * inX * inZ;
};
export function heroAt(s) {
  const top = s >= M.summit;
  const g = grabAt(s);
  return {
    pos: top ? V(0, LAYOUT.pyramid.top + summitRise(s), LAYOUT.pyramid.half) : V(heroX(s), Math.max(lift(s) + dais(heroX(s), heroZ(s)), overAltar(heroX(s), heroZ(s))), heroZ(s)),
    yaw: top ? 0.86 : heroYaw(s),
    walking: (s < 38.4 && !(s > 9.95 && s < 12.4)) || (top && s > M.summit + 1.2),
    torch: torchPose(s),
    torchHeld: torchHeld(s),
    grab: g.w, grabAt: g.point,
    reach: reach(s), cup: cup(s), drink: drink(s),
    spread: spread(s), lift: top ? 0 : clamp(lift(s)),
    palm: palm(s), gaze: heroGaze(s), eyes: eyes(s),
    wind: s < M.inside ? 0.22 : top ? 0.5 : 0.18 + power(s) * 0.5,
    cupHeld: s > 36.6 && s < 38.4,
  };
}

export function worldAt(s) {
  const r = region(s);
  const inside = r === 'inside';
  const reveal = STELA_AT.map((at) => ramp(s, at + 0.1, at + 0.55));
  return {
    region: r,
    show: {
      plateau: !inside,
      corridor: s > 8 && s < 43,
      hall: inside && s > 21,
      sanctum: inside && s > 40,
      capstone: r === 'summit',
      sand: !inside,
    },
    amb: r === 'outside' ? 0.62 : r === 'summit' ? 1.2 : s < 24 ? 0.0 : 0.1 + power(s) * 0.08,
    ambIn: s < 24 ? 0.0 : 0.1 + power(s) * 0.08,
    dawn: r === 'summit' ? dawn(s) : 0,
    fog: r === 'outside' ? [0x0d0f1a, 70, 1100] : r === 'summit' ? [0xe7b47a, 200, 2000] : [0x070504, 10, 48],
    power: power(s),
    heat: {
      entrance: 1,
      poleTaken: s >= M.take,
      corridorFront: corridorFront(s),
      kindled: s >= M.kindle,
      basin: s >= M.basinLit ? 1 : 0,
      across: across(s),
      hallFront: hallFront(s),
      hallBoost: 1 + power(s) * 0.25,
      brazierR: s >= M.drop ? 1 : 0,
      brazierL: brazierL(s),
      sanctum: reveal,
    },
    heroTorch: torchHeld(s),
    doors: doors(s),
    reveal,
    beam: shaftBeam(s),
    motes: power(s) * (r === 'inside' ? 1 : 0.6),
    capstoneEye: ramp(s, M.summit + 0.8, M.push),
  };
}

// ── shots ──────────────────────────────────────────────────────
// cam(t, h) → { pos, look, fov } or { pov, pitch, fov }   h: { p (feet), head, cup, yaw }
const rotY = (v, a) => V(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, -v.x * Math.sin(a) + v.z * Math.cos(a));
const pov = (pitch = -0.06, fov = 62) => () => ({ pov: true, pitch, fov });
const fixed = (pos, look, fov = 45) => () => ({ pos, look, fov });
const T = LAYOUT.pyramid;

export const SHOTS = [
  // ACT I: the plateau
  { // establishing: high over the dunes, craning down to a small figure walking towards the pyramids
    at: 0, cut: null,
    cam: (t, h) => {
      const k = ease(t);
      return { pos: V(lerp(-26, -3.2, k), lerp(34, 2.6, k), lerp(-150, h.p.z - 6, k)), look: V(0, lerp(40, 1.4, k), lerp(60, h.p.z + 2, k)), fov: lerp(50, 44, k) };
    },
  },
  { at: 2.2, cut: 'lines', cam: (t, h) => ({ pos: h.p.clone().add(V(-0.5, 0.2, lerp(-1.5, -1.05, t))), look: h.p.clone().add(V(0.15, 0.6, 3.4)), fov: 42 }) },
  { at: 3.6, cut: 'lines', cam: (t, h) => ({ pos: h.head.clone().add(V(lerp(1.6, 1.35, t), -0.55, -1.3)), look: h.head.clone().add(V(0, 0.08, 0)), fov: 36 }) },
  { at: 5.2, cut: 'lines', cam: (t, h) => ({ pos: h.head.clone().add(V(0.42, -0.2, -0.95)), look: h.head.clone().add(V(-0.2, lerp(2.4, 4.4, t), 12)), fov: 52 }) },
  { at: 6.8, cut: 'lines', cam: (t, h) => ({ pos: h.p.clone().add(V(0.6, 0.65, lerp(2.6, 2.0, t))), look: h.head.clone().add(V(0, -0.08, 0)), fov: 38 }) },
  { at: M.arrive, cut: 'lines', cam: fixed(V(5.5, 2.0, -11.5), V(-0.6, 2.1, 0), 40) }, // arrival: the portal, both fires, him walking up
  { at: 10.0, cut: 'lines', cam: fixed(V(-0.85, 1.55, -1.75), V(-1.9, 1.4, -0.45), 38) }, // his hand on the stone
  { at: 11.0, cut: 'lines', cam: fixed(V(0.6, 1.55, -3.5), V(-1.8, 1.55, -0.9), 44) }, // he takes the torch from its pole
  { at: M.threshold, cut: 'lines', cam: (t) => ({ pos: V(0.5, 1.7, lerp(-4.8, -4.0, t)), look: V(0, 1.6, 3), fov: 46 }) }, // through the door, from behind
  // ACT II: the gallery
  { at: 13.6, cut: 'lines', cam: pov(-0.03, 64) }, // inside, his light, a bracket, 
  { at: 14.4, cut: 'lines', cam: (t) => ({ pos: V(0.55, 2.0, lerp(2.7, 3.0, t)), look: V(-1.25, 2.35, 5.4), fov: 48 }) }, // he touches his flame to the bracket
  { at: M.marshal, cut: 'lines', cam: (t, h) => ({ pos: h.p.clone().add(V(0.55, 0.75, -1.9)), look: V(0, lerp(1.6, 2.0, t), 24), fov: 50 }) }, // the fire runs ahead
  { at: M.panels, cut: 'lines', cam: pov(-0.04, 64) },
  { at: 23.2, cut: 'lines', cam: (t, h) => ({ pos: h.p.clone().add(V(0.35, 0.9, -2.5)), look: h.p.clone().add(V(0, 2.4, 6)), fov: 48 }) },
  // ACT III: the hall
  { at: M.hall, cut: 'lines', cam: fixed(V(2.6, 0.7, 36.2), V(-0.7, 0.9, 31.2), 50) }, // the basin and the running fire
  { at: 26.0, cut: 'lines', cam: (t, h) => ({ pos: h.p.clone().add(V(-1.25, 0.3, 1.7)), look: h.head.clone().add(V(0.3, lerp(1.2, 1.8, t), -1.2)), fov: 54 }) },
  {
    at: M.pillars, cut: 'lines',
    cam: (t, h) => ({ pos: h.head.clone().add(V(-0.75, 0.32, -1.25)), look: h.head.clone().lerp(V(3.3, 3.5, h.p.z + 1.7), 0.62), fov: 50 }),
  },
  { at: M.altar, cut: 'lines', cam: (t, h) => ({ pos: h.p.clone().add(V(0.85, 0.7, -2.4)), look: h.cup.clone(), fov: 42 }) },
  { at: 35.0, cut: 'lines', cam: fixed(V(1.5, 1.45, 64.6), V(-1.5, 1.25, 67.3), 46) }, // the torch goes into the brazier
  { at: M.cup, cut: 'lines', cam: (t, h) => ({ pos: h.p.clone().add(rotY(V(-1.0, 1.4, lerp(0.75, 0.6, t)), h.yaw)), look: h.p.clone().add(rotY(V(-0.1, 1.2, 0.35), h.yaw)), fov: 40 }) }, // from his right, the cup hand
  { at: M.drink, cut: 'lines', cam: (t, h) => ({ pos: h.p.clone().add(rotY(V(lerp(-1.2, -1.1, t), 1.62, lerp(0.62, 0.52, t)), h.yaw)), look: h.head.clone().add(rotY(V(-0.02, 0.0, 0.16), h.yaw)), fov: 40 }) }, // front three-quarter on the cup side: muzzle, cup and hand in one frame
  {
    at: M.power, cut: 'flash',
    cam: (t, h) => ({ pos: h.p.clone().add(rotY(V(0, 0.35, lerp(2.4, 3.2, t)), lerp(0.35, 2.5, t))), look: h.head.clone().add(V(0, -0.1, 0)), fov: 46 }),
  },
  // ACT IV: the sanctum and the summit
  { at: M.doors, cut: 'lines', cam: fixed(V(1.7, 2.35, 62.6), V(-0.2, 2.25, 70.3), 54) }, // from behind: all of him, floating clear above the altar as the doors part
  { at: M.sanctum, cut: 'lines', cam: pov(-0.02, 66) },
  { at: M.way, cut: 'lines', cam: (t, h) => ({ pos: V(1.4, 1.1, sc - 2.0), look: h.head.clone(), fov: 60 }) },
  { at: M.shaft, cut: 'lines', cam: (t, h) => ({ pos: h.head.clone().add(V(0.7, 3.2, 0.5)), look: h.head.clone(), fov: 58 }) },
  {
    at: M.summit, cut: 'flash',
    cam: (t, h) => {
      const a = h.yaw + Math.PI + lerp(-0.35, 1.25, t);
      return { pos: V(0, T.top + 1.6, T.half).add(rotY(V(0, 0.1, lerp(2.6, 1.9, t)), a)), look: h.head.clone().add(V(0, lerp(0.15, 0.7, t), 0)), fov: 46 };
    },
  },
  {
    at: M.push, cut: 'lines',
    cam: (t, h) => {
      // three-quarter, so the jackal's muzzle reads in profile against the dawn
      const f = rotY(V(0, 0, 1), h.yaw + lerp(0.95, 0.75, ease(t)));
      return { pos: h.head.clone().addScaledVector(f, lerp(1.5, 0.62, ease(t))).add(V(0, -0.04, 0)), look: h.head.clone().add(V(0, 0.02, 0)), fov: 40 };
    },
  },
];
SHOTS.forEach((shot, i) => { shot.to = SHOTS[i + 1]?.at ?? LENGTH; });
export const shotAt = (s) => { let i = 0; while (i < SHOTS.length - 1 && s >= SHOTS[i + 1].at) i++; return i; };

// ── narration ──────────────────────────────────────────────────
// first person, words lighting up as you pass them. Every claim comes from data/content.js.
const NARRATIVE = {
  edu: 'The first wall is the one I am still carving.',
  hult: 'Then a contest that wanted more than code.',
  sih: 'A hackathon, and a map full of fire.',
  qr: 'My first post in the field: shipping to people who would really use it.',
  git: 'And the work I sign with my own hand.',
};
const say = (at, to, side, text, extra = {}) => ({ at, to, side, say: text, ...extra });
export const CAPTIONS = [
  say(0.35, 2.0, 'left', 'Giza, the hour before dawn. I walked in from the open desert, the way every story here begins.'),
  say(2.45, 3.45, 'right', site.statement),
  say(3.85, 5.05, 'left', `My name stays with me for now. What I can tell you: I study Computer Science and Engineering at ${site.school}, and I spend the rest of my time building on top of it.`, { tag: 'Who walks here' }),
  say(5.45, 6.65, 'right', 'Ahead, two fires burn at the foot of the Great Pyramid. That is where I am going.'),
  say(7.05, 8.45, 'left', 'You will not see my face yet. The work comes first.'),
  say(8.85, 9.85, 'right', 'The door stands open. The dark inside it does not move.'),
  say(10.15, 10.9, 'left', 'Every door I have opened, I opened by hand.'),
  say(11.15, 12.25, 'right', 'Nobody walks into that dark without fire. I take the torch from its pole.'),
  say(12.6, 13.45, 'left', 'One step, and the desert is gone.'),
  say(13.85, 15.05, 'right', 'My light reaches a few steps, no more. On the wall: a bracket, and a channel of oil running away into the dark.'),
  say(15.3, 16.45, 'left', 'I give it the flame. The fire runs ahead of me, torch to torch, and the walls start to speak.'),
  ...path.map((entry, i) => ({
    at: PANEL_AT[i] + 0.05, to: PANEL_AT[i] + 1.05, side: i % 2 ? 'right' : 'left', panel: true,
    tag: entry.tag, title: entry.title, where: entry.where, say: NARRATIVE[entry.vis] ?? '', text: entry.text,
  })),
  say(23.35, 24.3, 'right', 'The gallery ends in a hall too big for one torch. Only a slit of moonlight gets in.'),
  say(24.55, 25.9, 'left', 'A basin of oil waits by the door. I lower the flame into it, and the fire races down the floor.'),
  say(26.1, 27.3, 'right', 'A forest of pillars stands up out of the dark. Each one is carved with a craft I practise.'),
  ...arsenal.map((group, i) => ({
    at: COLUMN_AT[i] + 0.05, to: COLUMN_AT[i] + 1.0, side: 'right', pillar: true,
    tag: `Pillar ${['I', 'II', 'III', 'IV', 'V'][i]}`, title: group.title, where: group.note, tools: group.tools,
  })),
  say(33.75, 34.9, 'left', 'At the end of the hall, on an altar, a cup that glows by itself.'),
  say(35.1, 36.1, 'right', 'I need both hands for this. The torch goes into the brazier.'),
  say(36.35, 37.2, 'left', 'Curiosity, mostly. It tastes like a bug at two in the morning.'),
  say(37.4, 37.85, 'right', 'I drink.'),
  say(38.45, 40.35, 'left', 'And everything gets louder. Sharper. Brighter.'),
  say(40.6, 41.8, 'right', 'Behind the altar, sealed doors. I do not push. I ask, and they open.'),
  say(42.0, STELA_AT[0] - 0.05, 'left', 'Seven stelae in the dark, blank as unwritten stone. Seven builds. Watch them burn in.'),
  say(M.way + 0.1, M.shaft - 0.05, 'left', 'When the seventh is written, the ceiling opens.'),
  say(M.shaft + 0.1, M.summit - 0.1, 'right', 'Up through the heart of the pyramid…'),
  say(M.summit + 0.25, M.push - 0.15, 'left', '…to where the capstone waits over all of Giza, as the sun comes up.'),
  say(M.push + 0.05, M.end - 0.25, 'right', 'And now you can see who has been walking you through this.'),
];
export const WORKS = projects.map((p, i) => ({ project: p, at: STELA_AT[i] + 0.2, to: STELA_AT[i] + 1.0 }));

export const CHAPTERS = [
  { id: 'journey', label: 'Journey', at: 0 },
  { id: 'path', label: 'Path', at: M.marshal },
  { id: 'craft', label: 'Craft', at: M.hall },
  { id: 'works', label: 'Works', at: M.works },
  { id: 'reveal', label: 'Reveal', at: null },
];
