// The places. Each is built once, lit by the pen, and knows how to move on its own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { PAPER, BLUE } from './eventqr';
import { ink, flat, shared, INK, BONE, STEEL, GREEN, EMBER, VENOM, NOISE } from './ink';

const rnd = (s) => { let a = s; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };
const mesh = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; return o; };
const m4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const G = (g, ...a) => { const o = (g.index ? g.toNonIndexed() : g).applyMatrix4(m4(...a)); o.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(o.attributes.position.count * 2).map((_, i) => (i % 2 ? 0 : 1)), 2)); return o; };
const join = (list) => { const g = mergeGeometries(list); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
const box = (w, h, d, ...a) => G(new THREE.BoxGeometry(w, h, d), ...a), cyl = (r0, r1, h, n, ...a) => G(new THREE.CylinderGeometry(r0, r1, h, n), ...a), tor = (r, t, ...a) => G(new THREE.TorusGeometry(r, t, 10, 48), ...a), sph = (r, ...a) => G(new THREE.SphereGeometry(r, 28, 18), ...a);
const ones = (g) => { g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => (i % 2 ? 0 : 1)), 2)); return g; };

// ── the sky: one flood of colour, a sun with an engraver's halo, and clouds cut out of ink ──
export function sky({ col = 0x07120b, sun = [0, .16, -1], r = .2, sunCol = 0x35e65a, cloud = .5, cloudCol = INK, low = null, rays = 1 } = {}) {
  const m = flat(`uniform vec3 uSky, uSun, uSunCol, uCloudCol, uLow; uniform float uR, uCloud, uRays;
    float ring(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); float a = mod(i.x, n), b = mod(i.x + 1., n); return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x), mix(hash(vec2(a, i.y + 1.)), hash(vec2(b, i.y + 1.)), f.x), f.y); } // noise that meets itself after a full turn
    void main(){
      vec3 d = normalize(vW - cameraPosition); vec2 c = gl_FragCoord.xy / uPx; vec3 col = mix(uLow, uSky, smoothstep(-.02, .22, d.y + (noise(c * vec2(.02, .12)) - .5) * .12));
      vec3 s = normalize(uSun); float a = acos(clamp(dot(d, s), -1., 1.)); vec3 sx = normalize(cross(vec3(0,1,0), s)), sy = cross(s, sx); float th = atan(dot(d, sy), dot(d, sx)), tn = th / 6.28318531;
      float jag = (ring(vec2(tn * 88., 2.), 88.) - .5) * .012 * uR * 4.; float e = a / uR + jag;                       // 1 at the rim of the light
      if (uRays > 0.) { // strokes flung round it
        float sw = th / 6.2832 * 5. + e * 1.15 - uTime * .012; float i = mod(floor(sw), 5.); float f = fract(sw); float wd = .34 + .30 * hash(vec2(i, 5.)); float dry = noise(vec2(f * 26., e * 7. + i * 3.)); float band = step(.5 - wd * .5, f + dry * .10) * step(f - dry * .10, .5 + wd * .5);
        float halo = smoothstep(2.1, .9, e); vec3 g = mix(uSky, uSunCol, pow(halo, 1.8) * .62); g = floor(g * 18. + noise(c * .5) * .9) / 18.; col = mix(col, g, halo * (1. - band * smoothstep(.95, 1.02, e) * .92) * uRays); col = mix(col, uInk, band * step(1.0, e) * step(e, 1.5 + .4 * hash(vec2(i, 8.))) * .92 * uRays); }
      vec3 core = mix(uSunCol, uSunCol * 1.25 + .10, smoothstep(.75, .1, e)); core = mix(core, uSunCol * .72, smoothstep(.80, .84, e + (ring(vec2(tn * 31., e * 4.), 31.) - .5) * .25)); col = mix(col, core, smoothstep(1.01, .995, e));
      float scr = step(.80, ring(vec2(tn * 251. + e * 4., e * 2.5), 251.)) * step(.3, e) * step(e, 1.35) * step(.55, ring(vec2(tn * 19., 7.), 19.)); col = mix(col, uInk, scr * .85);
      vec2 q = vec2(atan(d.x, -d.z) * 2.2, d.y * 3.4); q.x += uTime * .006;
      float bil = 0.; float amp = .5; vec2 k = q * 1.7; for (int i = 0; i < 4; i++) { bil += amp * (1. - abs(noise(k + float(i) * 7.) * 2. - 1.)); k *= 2.15; amp *= .5; }
      float edge = bil * .62 - abs(q.y - .95 - noise(vec2(q.x * .8, 4.)) * .7) * .9 - 1. + uCloud * .95;
      float body = smoothstep(.0, .006, edge); float rim = smoothstep(.10, .0, edge);
      float str = step(.5, fract((d.y * 210. + noise(c * .05) * 1.6))) * smoothstep(.25, .04, edge);
      col = mix(col, mix(uCloudCol, uSky, str * .0 + step(.55, rim * noise(c * vec2(.03, .2)) * 1.5)), body);
      oCol = vec4(col, 1.); oMap = vec4(.5, .5, 0., 1000.); }`,
    { uSky: { value: new THREE.Color(col) }, uLow: { value: new THREE.Color(low ?? col) }, uSun: { value: new THREE.Vector3(...sun) }, uSunCol: { value: new THREE.Color(sunCol) }, uCloudCol: { value: new THREE.Color(cloudCol) }, uR: { value: r }, uCloud: { value: cloud }, uRays: { value: rays } }, { side: THREE.BackSide, depthWrite: false });
  const o = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), m); o.name = 'sky'; o.renderOrder = -10; o.frustumCulled = false; return o;
}
// tongues of drawn fire, always facing the reader
export const fireMat = (a = 0xff4a1c, b = 0xf2a20c) => flat(`uniform vec3 uA, uB; uniform float uHeat;
  void main(){ vec2 q = vec2((vUv.x - .5) * 2.4, vUv.y * 2.6); float t = uTime * 1.25 + vW.x * 3.; vec2 w = q + (vec2(fbm(vec2(q.x * 2., q.y * 1.6 - t * 2.2)), fbm(vec2(q.x * 2. + 9., q.y * 1.6 - t * 2.4))) - .5) * vec2(.75, .3) * (.3 + q.y * .5);
    float v = 1. - abs(w.x) / (.78 * smoothstep(-.1, .35, w.y) * (1. - smoothstep(.5, 2.35, w.y) * .93) + .02); v = min(v, (2.45 * uHeat - w.y) * 1.2); v += (fbm(vec2(w.x * 3.2, w.y * 1.8 - t * 3.4)) - .5) * .9 * smoothstep(0., 1., q.y);
    if (v < 0.) discard; vec3 col = uInk; col = mix(col, uA, step(.09, v)); col = mix(col, uB, step(.42, v - q.y * .16)); col = mix(col, uPaper, step(.80, v - q.y * .30)); oCol = vec4(col, 1.); oMap = vec4(.5, .5, .33, vD); }`,
  { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uHeat: { value: 1 } }, { side: THREE.DoubleSide });
const fire = (w, h, x, y, z, m) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h * .46, 0), m); o.position.set(x, y, z); o.userData.face = true; return o; };

// what comes off him once he is awake: a body of green fire standing behind him, and the ground letting go of its stones
export function aura() {
  const g = new THREE.Group(); const m = flat(`uniform float uA; void main(){ vec2 q = vec2((vUv.x - .5) * 3.6, vUv.y * 3.4); float t = uTime * 1.5;
      vec2 w = q; w.x += (fbm(vec2(q.x * 1.6, q.y * 1.1 - t * 1.7)) - .5) * (.35 + q.y * .30); w.y += (fbm(vec2(q.x * 2.6 + 5., q.y * .9 - t * 2.1)) - .5) * .8;
      float body = mix(.50, .62, smoothstep(0., .9, w.y)) * (1. - smoothstep(1.35, 2.9, w.y) * .86); float d = abs(w.x) - body * (.75 + uA * .75); float v = -d; v = min(v, (3.0 * uA - w.y) * .7); v = min(v, w.y + .12);
      float tongue = fbm(vec2(q.x * 4.2 + clamp(q.x * 1.6, -1., 1.) * q.y * .5, q.y * 1.15 - t * 2.6)); v += (tongue - .52) * 1.0; if (v < 0. || uA < .02) discard;
      vec3 col = vec3(.04, .22, .09); col = mix(col, vec3(.10, .62, .24), step(.10, v)); col = mix(col, vec3(.30, 1., .41), step(.26, v)); col = mix(col, vec3(.86, 1., .82), step(.52, v + (tongue - .5) * .5)); col = mix(col, uInk, step(.0, v) * step(v, .022));
      oCol = vec4(col, 1.); oMap = vec4(.5, .5, .0, 1000.); }`, { uA: { value: 0 } }, { side: THREE.DoubleSide }); const back = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.4).translate(0, 1.62, 0), m); g.add(back);
  const r = rnd(41), N = 46, st = new THREE.InstancedMesh(ones(new THREE.DodecahedronGeometry(.05, 0)), stone(), N), K = Array.from({ length: N }, () => ({ a: r() * 6.283, d: .75 + r() * 2.2, h: r(), s: .3 + r() * r() * 2.4, v: .10 + r() * .22, w: r() * 2 - 1 })); st.frustumCulled = false; g.add(st);
  const sp = new THREE.InstancedMesh(new THREE.PlaneGeometry(.016, .13), flat('void main(){ oCol = vec4(.62, 1., .62, 1.); oMap = vec4(.5, .5, .6, vD); }', {}, { side: THREE.DoubleSide }), 60), E = Array.from({ length: 60 }, () => ({ a: r() * 6.283, d: .35 + r() * 1.1, h: r(), v: .5 + r() * 1.1 })); sp.frustumCulled = false; g.add(sp);
  const M = new THREE.Matrix4(), O = new THREE.Vector3(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(), U = new THREE.Euler();
  g.userData.tick = (t, a, cam, x, y, z) => { g.position.set(x, 0, z); const yaw = Math.atan2(cam.position.x - x, cam.position.z - z); back.rotation.y = yaw; back.position.set(-Math.sin(yaw) * .55, y - .1, -Math.cos(yaw) * .55); m.uniforms.uA.value = a;
    K.forEach((k, i) => { const h = ((k.h + t * k.v * .45) % 1); O.set(Math.cos(k.a) * k.d, h * 2.6 * a - .02, Math.sin(k.a) * k.d); U.set(t * k.w, t * k.w * .7, k.a); M.compose(O, Q.setFromEuler(U), Z.setScalar(k.s * Math.min(1, a * 2) * (1 - h * h * .8))); st.setMatrixAt(i, M); }); st.instanceMatrix.needsUpdate = true;
    E.forEach((k, i) => { const h = (k.h + t * k.v * .6) % 1; O.set(Math.cos(k.a + h) * k.d, h * 2.9, Math.sin(k.a + h) * k.d); Q.setFromAxisAngle(Z.set(0, 1, 0), yaw); M.compose(O, Q, Z.set(1, 1.4, 1).multiplyScalar(a * (1 - h))); sp.setMatrixAt(i, M); }); sp.instanceMatrix.needsUpdate = true; };
  return g;
}

export async function loadKing() {
  const b = await (await fetch('/models/king.bin')).arrayBuffer(); const [n, t] = new Uint32Array(b, 0, 2); let o = 8;
  const p = Float32Array.from(new Int16Array(b, o, n * 3), (v) => v / 32000); o += n * 6; const nn = Float32Array.from(new Int8Array(b, o, n * 3), (v) => v / 127); o += n * 3;
  const a = new Uint8Array(b, o, n * 2), uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = a[i * 2] / 255; uv1[i * 2] = a[i * 2 + 1] / 255; } o += n * 2;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o, o + t * 6)), 1)); g.computeBoundingSphere(); return g;
}
const stone = (o = {}) => ink(0x22382c, { hi: 0x9fe0ae, dir: [.15, 1, .1], gap: 5.4, rim: 1, dots: 0, ...o });
const NIGHT = 0x0d2416, MOSS = 0x2f8f48;
const statue = (g, s, x, y, z, ry, rx = 0, rz = 0, mat = stone()) => { const o = mesh(g, mat); o.scale.setScalar(s); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

function dunes(size, seg, amp, path = 3) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (size / 2); p.setX(i, Math.sign(u) * Math.abs(u) ** 1.8 * size / 2); } const r = rnd(9), ph = Array.from({ length: 6 }, () => r() * 6.28);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k_ = Math.min(1, Math.max(0, (Math.abs(x) - path) / 16)), k = k_ * k_ * (3 - 2 * k_); p.setY(i, (Math.sin(x * .11 + z * .05 + ph[0]) + Math.sin(z * .13 - x * .04 + ph[1]) * .8 + Math.sin(x * .31 + z * .22 + ph[2]) * .3) * amp * k); }
  g.computeVertexNormals(); return ones(g);
}
function towers(list) {
  const parts = []; const r = rnd(31);
  for (const [x, z, h, w] of list) { // every tower stands on a footing sunk deep into the hill, however far the hill has fallen away under it
    const n = 6 + (r() * 3 | 0), turn = r() * 3; parts.push(cyl(w, w * 1.3, 34, n, x, -17, z, 0, turn), cyl(w * .74, w, h, n, x, h / 2, z, 0, turn), cyl(w * .9, w * .78, h * .05, n, x, h * 1.0, z, 0, r()), cyl(0, w * .72, h * (.35 + r() * .5), n, x, h * 1.02 + h * .2, z));
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(); parts.push(cyl(0, w * .16, h * .28, 5, x + Math.cos(a) * w * .85, h * 1.12, z + Math.sin(a) * w * .85)); parts.push(box(w * .22, h * .8 + 30, w * .5, x + Math.cos(a) * w * .86, h * .4 - 15, z + Math.sin(a) * w * .86, 0, -a)); }
  } return join(parts);
}

export function waste(king, opt = {}) {
  const s = new THREE.Scene(); s.add(sky({ cloud: .2, ...opt.sky }));
  const sand = ink(NIGHT, { hi: MOSS, dir: [.05, .25, 1], gap: 5.4, dots: 0, contrast: 0 }); const ground = mesh(dunes(400, 160, 1.5), sand, false); s.add(ground);
  const r = rnd(77), ruins = [];
  for (let i = 0; i < 90; i++) { const a = r() * 6.28, d = 60 + r() * 120, h = 4 + r() * r() * 34, w = 2 + r() * 5; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 16) continue; ruins.push(box(w, h, w * (.6 + r()), x, h * .42, z, (r() - .5) * .25, r() * 3, (r() - .5) * .3)); if (r() > .5) ruins.push(box(w * .5, h * .4, w * .5, x + w * .3, h * .9, z, 0, r() * 3, (r() - .5) * .4)); }
  s.add(mesh(join(ruins), ink(0x14261b, { hi: 0x4fae68, dir: [1, .12, .3], gap: 5, blocks: 1.4, rim: 1, dots: 0 }), false));
  const rocks = []; for (let i = 0; i < 70; i++) { const x = (r() < .5 ? -1 : 1) * (1.6 + r() * r() * 22), z = (r() - .5) * 130, k = .06 + r() * r() * .7; rocks.push(G(new THREE.DodecahedronGeometry(k, 0), x, k * .15, z, r() * 3, r() * 3, 0, 1, .55 + r() * .5, 1)); }
  s.add(mesh(join(rocks), stone()));
  if (king) { s.userData.kings = []; s.add(statue(king, 26, -19, -5, -34, .42)); s.add(statue(king, 26, 20, -7, -36, -.45, 0, -.06)); s.add(statue(king, 9, 11, -7.6, -12, -.9, -.55, .5)); s.children.slice(-3).forEach((o) => { o.castShadow = false; s.userData.kings.push(o); o.userData.y = o.position.y; }); } // too big for the small shadow map that follows him: they would be cut off in it
  return s;
}
export function citadel(king) {
  const s = waste(king, { sky: { r: .34, cloud: .2 } });
  const hill = G(new THREE.ConeGeometry(44, 30, 11, 4), 6, 8, -110), T = towers([[6, -108, 54, 5.5], [-7, -104, 36, 4], [18, -105, 40, 4.4], [-16, -100, 22, 3.6], [28, -100, 25, 3.8], [-1, -98, 26, 3.2], [12, -97, 30, 3.4], [-26, -96, 15, 3], [38, -96, 17, 3.2]]); T.translate(0, 10, 0);
  s.add(mesh(join([hill, T]), ink(0x0c1a12, { dir: [1, .1, .4], gap: 5, rim: 1, hi: 0x4fe070, dots: 0 }), false));
  const steps = []; for (let i = 0; i < 26; i++) steps.push(box(5 - i * .06, .34, 1.2, 0, i * .17 - .1, -6 - i * 1.2)); s.add(mesh(join(steps), stone({ dir: [.2, 1, 1] })));
  return s;
}

// ── the gate: four rings that only open when they agree ──
function ringGeo(r0, r1, depth, teeth, gap) {
  const sh = new THREE.Shape(), N = teeth * 8; for (let i = 0; i <= N; i++) { const a = (i / N) * 6.2832, k = (i % 8 < 4) ? r1 : r1 - .12; const f = i ? 'lineTo' : 'moveTo'; sh[f](Math.cos(a) * k, Math.sin(a) * k); }
  const h = new THREE.Path(); h.absarc(0, 0, r0, 0, 6.2832, true); sh.holes.push(h); if (gap) for (let i = 0; i < gap; i++) { const a = (i / gap) * 6.2832 + .4, m = (r0 + r1) / 2; const c = new THREE.Path(); c.absarc(Math.cos(a) * m, Math.sin(a) * m, (r1 - r0) * .2, 0, 6.2832, true); sh.holes.push(c); }
  return G(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: .03, bevelThickness: .04, bevelSegments: 1, curveSegments: 64 }), 0, 0, 0);
}
export function gate() {
  const s = new THREE.Scene(); s.add(sky({ r: .42, sunCol: 0x6cff7a, cloud: 0 }));
  const wall = new THREE.Shape(); wall.moveTo(-14, -1); wall.lineTo(14, -1); wall.lineTo(14, 16); wall.lineTo(-14, 16); wall.closePath(); const hole = new THREE.Path(); hole.absarc(0, 3.15, 3.2, 0, 6.2832, true); wall.holes.push(hole);
  const wg = G(new THREE.ExtrudeGeometry(wall, { depth: 1.6, bevelEnabled: false, curveSegments: 64 }), 0, 0, -1.6); s.add(mesh(wg, ink(0x1c3024, { hi: 0x6fbf83, blocks: 1.05, dir: [1, .1, .1], gap: 5.4, dots: 0 })));
  const lip = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; lip.push(box(.74, .5, .4, Math.cos(a) * 3.42, 3.15 + Math.sin(a) * 3.42, .02, 0, 0, a + 1.5708)); } s.add(mesh(join(lip), stone()));
  const iron = ink(0x6f8577, { hi: 0xdcefdc, metal: 1, clean: .5, rim: 1, dir: [.7, 1, .1], gap: 5, dots: 0 }), dark = ink(0x1d3a29, { hi: 0x7fd694, metal: .8, clean: .5, rim: 1, gap: 5, dots: 0 }), gold = ink(0x8fa596, { hi: 0xf4fff0, metal: 1, glowCol: VENOM, dots: 0 });
  const rings = [[2.5, 3.14, 24, 12, iron], [1.82, 2.42, 18, 9, dark], [1.16, 1.74, 14, 7, iron], [.5, 1.08, 10, 5, gold]].map(([a, b, t, g, m], i) => { const o = mesh(ringGeo(a, b, .34 - i * .03, t, g), m); o.position.set(0, 3.15, -.62 + i * .07); return o; });
  const hub = mesh(join([cyl(.46, .46, .3, 40, 0, 0, 0, 1.5708), tor(.34, .035, 0, 0, .16)]), dark); hub.position.set(0, 3.15, -.3);
  const door = new THREE.Group(); door.add(...rings, hub); s.add(door);
  const floor = mesh(ones(new THREE.PlaneGeometry(60, 40, 1, 1).rotateX(-Math.PI / 2)), ink(NIGHT, { hi: MOSS, blocks: 1.3, dir: [1, .2, .1], gap: 5.6, contrast: 0, dots: 0 }), false); s.add(floor);
  floor.position.y = -.48; const steps = [0, 1, 2].map((i) => box(8 - i * 1.1, .16, 3 - i * .7, 0, -.40 + i * .16, .2)); s.add(mesh(join(steps), stone())); // he stands on the top step: that is nought
  s.userData.ground = [0, 1, 2].map((i) => [4 - i * .55, .2 - (1.5 - i * .35), .2 + (1.5 - i * .35), -.32 + i * .16]).concat([[99, -99, 99, -.48]]); // the same steps, as the cloth feels them: half width, back, front, height
  s.userData.tick = (t, { open = 0, hold = 0 }) => {
    const k = Math.min(1, open / .6), e = 1 - (1 - k) ** 3; rings.forEach((o, i) => { o.rotation.z = (i % 2 ? -1 : 1) * ((1 - e) * (2.2 + i * .7) + Math.sin(t * .4 + i) * .05 * (1 - e) + t * .05 * (1 - e)); });
    const r = Math.max(0, (open - .62) / .38), q = r * r * (3 - 2 * r); door.position.x = q * 6.6; door.rotation.z = 0; rings.forEach((o) => { o.rotation.z -= q * 2.06; }); gold.uniforms.uGlow.value = Math.max(hold, k * .8);
  };
  return s;
}

// ── the forge ──
export const WORK = { at: [-.02, .991, .012], tilt: .80, size: 1.34 }; // where the mask lies on the anvil
export function forge(plate) {
  const s = new THREE.Scene(); s.add(sky({ col: 0x120604, low: 0x120604, sun: [0, .1, -1], r: .30, sunCol: 0xff4a1c, cloud: 0 }));
  const st = ink(0x3a1409, { dir: [1, .08, .1], gap: 5.6, rim: 1, hi: 0xff7a3a, blocks: 1.1, contrast: 0, dots: 0 }); const P = [];
  for (let i = 0; i < 7; i++) for (const x of [-1, 1]) { const z = 2 - i * 4.4; P.push(cyl(.62, .70, 8, 10, x * 5.2, 4, z), cyl(1.05, .66, .9, 10, x * 5.2, 8.3, z), cyl(.78, 1.0, .5, 10, x * 5.2, .25, z)); P.push(G(new THREE.TorusGeometry(5.2, .42, 6, 22, Math.PI), 0, 8.5, z)); }
  s.add(mesh(join(P), st));
  s.add(mesh(ones(new THREE.PlaneGeometry(40, 60).rotateX(-Math.PI / 2).translate(0, 0, -14)), ink(0x2a0e06, { blocks: 1.6, dir: [1, .1, .3], gap: 5.4, contrast: 0, hi: 0xd8521f, dots: 0 }), false));
  const iron = ink(0x5c5049, { metal: 1, clean: .5, rim: 1, gap: 5, hi: 0xffd9b0, dots: 0 });
  const horn = new THREE.ConeGeometry(1, .52, 28, 6).rotateZ(-Math.PI / 2).scale(1, .088, .150).translate(.66, .782, 0); { const P = horn.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + Math.max(0, (P.getX(i) - .40) / .52) * .070); horn.computeVertexNormals(); } // the horn grows out of the block, a step below its face, and stays inside its outline
  s.add(mesh(join([box(.5, .5, .42, 0, .25, 0), box(.34, .3, .28, 0, .6, 0), box(.82, .2, .36, 0, .82, 0), G(horn, 0, 0, 0)]), iron));
  // his own mask, half made: it lies back on an iron stake, brow to the hammer, and the tongs hold it by the cheek
  const hot = ink(0x8ea396, { hi: 0xf2fff0, metal: .55, clean: .9, rim: 1, gap: 4.4, dots: 0, mask: true, glowCol: 0xff7a2a }); const face = mesh(plate, hot); face.position.y = -1.66;
  const work = new THREE.Group(); work.add(face); work.position.set(...WORK.at); work.rotation.set(-WORK.tilt, 0, 0); work.scale.setScalar(WORK.size); s.add(work);
  s.add(mesh(join([sph(1, WORK.at[0], .925, -.010, 0, 0, 0, .074, .118, .074), cyl(.080, .100, .022, 24, WORK.at[0], .930, -.004)]), iron));
  const rod = (a, b, r0, r1 = r0) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r1, r0, d.length(), 10).toNonIndexed(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return G(g, ...A.add(B).multiplyScalar(.5).toArray()); };
  const tongs = [], reins = (k) => [[.66, .945 + k * .010, -.070], [.50, .945 + k * .011, -.054], [.30, .948 + k * .012, -.034], [.235, .951 - k * .004, -.020]]; // two arms crossed on a rivet
  const over = [...reins(-1), [.185, .985, .020], [.136, 1.006, .058], [.1085, 1.016, .076], [.0935, 1.034, .100]], under = [...reins(1), [.180, .944, .020], [.120, .938, .050], [.080, .950, .058], [.0745, .985, .062], [.0740, 1.006, .068]]; // one jaw closes over the cheek, the other goes in under the rim: the plate is between them
  for (const J of [over, under]) for (let i = 0; i < J.length - 1; i++) { const r = J === over && i > 4 ? .0100 : .0085; tongs.push(rod(J[i], J[i + 1], r, r), sph(r * 1.01, ...J[i + 1])); } tongs.push(cyl(.015, .015, .034, 14, .250, .950, -.023)); s.add(mesh(join(tongs), iron));
  const fm = fireMat(), bowls = [], fires = [];
  for (let i = 0; i < 5; i++) { const x = [-3.2, -1.9, 0, 1.9, 3.2][i], z = [-3.4, -6.4, -8.2, -6.4, -3.4][i]; bowls.push(cyl(.75, .34, .5, 12, x, 1.35, z), cyl(.12, .3, 1.2, 8, x, .6, z), tor(.75, .06, x, 1.6, z, 1.5708)); const f = fire(1.8, 2.7, x, 1.45, z, fireMat()); fires.push(f); s.add(f); }
  s.add(mesh(join(bowls), iron));
  const ch = []; const r = rnd(5); for (let c = 0; c < 9; c++) { const x = (r() - .5) * 8, z = -2 - r() * 14, n = 10 + (r() * 16 | 0); for (let i = 0; i < n; i++) ch.push(G(new THREE.TorusGeometry(.085, .022, 5, 10), x, 9 - i * .2, z, 0, i % 2 ? 1.57 : 0, 0, .75, 1.25, 1)); } s.add(mesh(join(ch), iron, false));
  // sparks
  const N = 70, sp = new THREE.InstancedMesh(new THREE.BoxGeometry(.012, .012, .07), flat('void main(){ oCol = vec4(1., .86, .45, 1.); oMap = vec4(.5, .5, .6, vD); }'), N), dir = Array.from({ length: N }, () => { const a = r() * 6.28, u = .5 + r() * 1.6; return [Math.cos(a) * (.6 + r() * 1.4), u * 1.7, Math.sin(a) * (.6 + r() * 1.2), .35 + r() * .5]; }); sp.frustumCulled = false; s.add(sp);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(0, 0, 1), O = new THREE.Vector3(), one = new THREE.Vector3();
  s.userData.tick = (t, { since = 9, lit = 5, heat = .4, fan = 0 }) => {
    dir.forEach(([x, y, z, l], i) => { const k = since / l; if (k > 1 || k < 0) { M.makeScale(0, 0, 0); } else { O.set(WORK.at[0] + x * since, 1.14 + y * since - 4.2 * since * since, z * since); A.set(x, y - 8.4 * since, z).normalize(); Q.setFromUnitVectors(B, A); one.setScalar(1 - k); M.compose(O, Q, one); } sp.setMatrixAt(i, M); }); sp.instanceMatrix.needsUpdate = true;
    hot.uniforms.uGlow.value = heat; fires.forEach((f, i) => { const h = THREE.MathUtils.clamp(lit - i, .22, 1); f.material.uniforms.uHeat.value += (h * (1 + fan * .55) - f.material.uniforms.uHeat.value) * (.06 + fan * .1); });
  };
  return s;
}
export function hammer() { const g = join([cyl(.016, .019, .62, 10, 0, .06, 0), box(.115, .105, .23, 0, .36, 0), cyl(.062, .05, .04, 8, 0, .36, .13, 1.5708), tor(.021, .006, 0, -.2, 0, 1.5708)]); return mesh(g, ink(0x5c5049, { metal: 1, rim: 1, gap: 4.6, hi: 0xffd9b0, dots: 0 })); }

// ── seven relics, one for each thing he made ──
export function relics() {
  const iron = () => ink(0x7d9486, { hi: 0xeafbe8, metal: 1, clean: .6, rim: 1, gap: 4.8, dots: 0 }), gold = () => ink(0xc98a3c, { metal: 1, clean: .6, rim: .8, gap: 4.6, hi: 0xffe6b0, dots: 0 }), tone = (c, g = .5) => ink(c, { gloss: g, rim: .8, gap: 4.8, dots: 0 }), grp = (...o) => { const g = new THREE.Group(); g.add(...o); return g; };
  const R = {}; const r = rnd(3);
  { // Voyager: an armillary sphere that finds the safe road
    const a = mesh(join([tor(.15, .007), tor(.15, .007, 0, 0, 0, 1.57)]), gold()), b = mesh(tor(.168, .011, 0, 0, 0, 1.2, .3), iron()), c = mesh(sph(.085), tone(0x3f86c9)), n = mesh(join([cyl(.004, .004, .42, 8), cyl(0, .016, .05, 8, 0, .22, 0), sph(.013, 0, -.21, 0)]), gold()); n.rotation.z = .41;
    const land = []; for (let i = 0; i < 9; i++) { const v = new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(.083); land.push(G(new THREE.DodecahedronGeometry(.018 + r() * .02, 0), v.x, v.y, v.z)); } c.add(mesh(join(land), tone(0x1d7a3c)));
    R.voyager = grp(a, b, c, n); R.voyager.userData.tick = (t) => { a.rotation.y = t * .5; b.rotation.y = -t * .35; c.rotation.y = t * .8; }; }
  { // OMEN: a terminal cut into a monolith, its cursor awake
    const body = mesh(join([box(.25, .31, .05), box(.29, .03, .085, 0, -.165, 0), box(.27, .018, .07, 0, .165, 0)]), tone(0x202622, .8)); const scr = flat(`void main(){ vec2 p = vUv * vec2(26., 30.); vec2 i = floor(p); float row = 29. - i.y; float len = floor(hash(vec2(row + floor(uTime * 1.6) * 1., 4.)) * 18.) + 4.; float vis = step(row, mod(floor(uTime * 5.), 34.)); float on = step(2., i.x) * step(i.x, len) * step(.28, hash(i + floor(uTime * 1.6))) * step(.22, fract(p.y)) * step(.16, fract(p.x)) * vis * step(.5, mod(row, 2.));
      float cur = step(abs(row - mod(floor(uTime * 5.), 34.)), .5) * step(i.x, 3.) * step(2., i.x) * step(.5, fract(uTime * 2.)); vec3 g = vec3(.43, 1., .35); oCol = vec4(mix(vec3(.02, .06, .03), g, max(on, cur)), 1.); oMap = vec4(.5, .5, .2, vD); }`); const sc = new THREE.Mesh(new THREE.PlaneGeometry(.21, .26), scr); sc.position.z = .0262; R.omen = grp(body, sc); }
  { // EventQRApp: its own mark, cut out of metal. a calendar, the code of one guest, and the glass that checks it
    const K = .0060, cut = (d, depth, z) => { const g = []; for (const p of new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths) for (const q of p.toShapes()) g.push(G(new THREE.ExtrudeGeometry(q, { depth, bevelSize: .35, bevelThickness: .5, bevelOffset: -.35, bevelSegments: 1, curveSegments: 10 }), 0, 0, 0)); const o = join(g); o.rotateX(Math.PI); o.translate(-29.7, 32, z + depth); o.scale(K, K, K); return o; };
    const leaf = new THREE.Shape(); { const w = 25.4, h = 24, c = 6; leaf.moveTo(-w + c, -h); leaf.lineTo(w - c, -h); leaf.quadraticCurveTo(w, -h, w, -h + c); leaf.lineTo(w, h - c); leaf.quadraticCurveTo(w, h, w - c, h); leaf.lineTo(-w + c, h); leaf.quadraticCurveTo(-w, h, -w, h - c); leaf.lineTo(-w, -h + c); leaf.quadraticCurveTo(-w, -h, -w + c, -h); }
    R.eventqr = grp(mesh(G(new THREE.ExtrudeGeometry(leaf, { depth: 3, bevelEnabled: false }), -3.5 * K, 0, -3 * K, 0, 0, 0, K), tone(0x0b1a2e, .6)), mesh(cut(PAPER, 2.5, 0), ink(0xdfe9da, { hi: 0xffffff, gloss: .6, rim: .6, gap: 4.6, dots: 0 })), mesh(cut(BLUE, 5, 0), ink(0x1f65ff, { hi: 0x9cc2ff, gloss: .9, rim: .8, gap: 4.6, dots: 0 }))); }
  { // FaceLock: a padlock with a face
    const b = new THREE.Shape(); b.moveTo(-.12, .08); b.lineTo(.12, .08); b.lineTo(.125, -.05); b.lineTo(.06, -.16); b.lineTo(-.06, -.16); b.lineTo(-.125, -.05); b.closePath(); for (const x of [-1, 1]) { const e = new THREE.Path(); e.moveTo(x * .025, .0); e.lineTo(x * .085, .022); e.lineTo(x * .08, -.002); e.lineTo(x * .03, -.018); e.closePath(); b.holes.push(e); } const k = new THREE.Path(); k.absarc(0, -.065, .014, 0, 6.283, true); b.holes.push(k); const k2 = new THREE.Path(); k2.moveTo(-.006, -.078); k2.lineTo(.006, -.078); k2.lineTo(.013, -.12); k2.lineTo(-.013, -.12); k2.closePath(); b.holes.push(k2);
    const eye = ink(VENOM, { glow: 1 }); const back = mesh(box(.19, .18, .012, 0, -.03, -.022), eye, false); const whole = b.clone(); whole.holes = []; const lid = mesh(join([G(new THREE.ExtrudeGeometry(whole, { depth: .012, bevelSize: .008, bevelThickness: .006, bevelSegments: 1 }), 0, 0, -.052), ...[[-.1, .06], [.1, .06], [-.1, -.045], [.1, -.045], [-.048, -.14], [.048, -.14]].map(([x, y]) => sph(.009, x, y, -.058))]), iron()); /* an iron back, riveted on: the light only shows through the face */ R.facelock = grp(lid, mesh(G(new THREE.ExtrudeGeometry(b, { depth: .06, bevelSize: .008, bevelThickness: .01, bevelSegments: 1 }), 0, 0, -.03), iron()), mesh(join([G(new THREE.TorusGeometry(.078, .019, 10, 30, Math.PI), 0, .13, 0), cyl(.019, .019, .06, 12, -.078, .105, 0), cyl(.019, .019, .06, 12, .078, .105, 0)]), gold()), back); }
  { // Agni Drishti: the eye in orbit
    const pan = []; for (const x of [-1, 1]) for (let i = 0; i < 3; i++) pan.push(box(.062, .12, .006, x * (.105 + i * .068), .12, 0)); const gnd = -.215; // it watches the ground from above, and tells two kinds of heat apart: the stack that always burns, and the wood that should not
    const craft = mesh(join([box(.085, .13, .085, 0, .12, 0), box(.45, .008, .008, 0, .12, 0), cyl(.004, .004, .08, 6, 0, .22, 0), sph(.011, 0, .265, 0), cyl(.003, .003, .05, 6, 0, .018, 0), sph(.008, 0, -.008, 0)]), iron()), dish = mesh(G(new THREE.SphereGeometry(.07, 28, 10, 0, 6.283, 0, 1.1), 0, -.013, 0), ink(0xc98a3c, { side: THREE.DoubleSide, gloss: 1, hi: 0xffdf9a }));
    const land = mesh(join([cyl(.170, .160, .022, 40, 0, gnd, 0)]), tone(0x3d7a4c)), works = mesh(join([box(.060, .030, .050, -.078, gnd + .026, .008), box(.026, .046, .030, -.112, gnd + .034, .004), cyl(.008, .012, .085, 10, -.058, gnd + .053, .004)]), iron());
    const pines = []; for (const [x, z, h] of [[.042, -.052, .9], [.078, -.030, 1.1], [.118, -.012, .9], [.052, .050, .8], [.104, .052, 1]]) pines.push(cyl(.004, .004, .02, 6, x, gnd + .018, z), cyl(0, .020 * h, .036 * h, 7, x, gnd + .040 * h, z), cyl(0, .015 * h, .030 * h, 7, x, gnd + .060 * h, z)); const flare = fire(.055, .075, -.058, gnd + .092, .004, fireMat()), wild = fire(.095, .095, .078, gnd + .012, .022, fireMat());
    const waves = [0, 1, 2].map(() => mesh(tor(1, .035, 0, 0, 0, Math.PI / 2), ink(VENOM, { glow: 1 }), false)); R.agni = grp(craft, mesh(join(pan), ink(0x3d74d6, { hi: 0x9cc2ff, glow: .35, glowCol: 0x2f62c4, dots: 0 })), dish, land, works, mesh(join(pines), tone(0x35a455)), flare, wild, ...waves); R.agni.userData.tilt = .40; // leaning towards us, so the ground can be read
    R.agni.userData.tick = (t) => waves.forEach((w, i) => { const k = (t * .45 + i / 3) % 1, f = Math.sin(k * Math.PI); w.position.y = -.018 - k * .052; const r = .035 + k * .075; w.scale.set(r, Math.max(.001, f) * .09, r); }); } // the sweep stops above the flames
  { // ChainFlow: what is said, linked to what is done
    const L = (x, y, ry) => { const c = new THREE.CatmullRomCurve3([[-.055, .03], [-.04, .07], [.04, .07], [.055, .03], [.055, -.03], [.04, -.07], [-.04, -.07], [-.055, -.03]].map(([a, b]) => new THREE.Vector3(a, b * 1.15, 0)), true); return G(new THREE.TubeGeometry(c, 60, .0155, 10, true), x, y, 0, 0, ry, 0); };
    const bars = Array.from({ length: 13 }, (_, i) => { const o = mesh(box(.012, .1, .012), ink(VENOM, { glow: .9 }), false); const a = (i / 13) * 6.283; o.position.set(Math.cos(a) * .19, 0, Math.sin(a) * .19); return o; }); R.chainflow = grp(mesh(join([L(0, .115, 0), L(0, -.115, 0)]), iron()), mesh(L(0, 0, 1.57), gold()), ...bars); R.chainflow.userData.tick = (t) => bars.forEach((o, i) => { o.scale.y = .3 + 1.3 * Math.abs(Math.sin(t * 3 + i * 1.7) * Math.sin(t * 1.3 + i)); }); }
  { // WEBGuard: a shield strung with a web
    const b = new THREE.Shape(); b.moveTo(0, .19); b.quadraticCurveTo(.08, .16, .145, .15); b.quadraticCurveTo(.155, -.06, 0, -.2); b.quadraticCurveTo(-.155, -.06, -.145, .15); b.quadraticCurveTo(-.08, .16, 0, .19); const w = []; const ray = (a) => [Math.cos(a), Math.sin(a)]; const lim = (a) => .125 + .03 * Math.max(0, -Math.sin(a)) + .01 * Math.abs(Math.sin(a)); const stick = (x0, y0, x1, y1) => w.push(box(Math.hypot(x1 - x0, y1 - y0), .0055, .010, (x0 + x1) / 2, (y0 + y1) / 2, .030, 0, 0, Math.atan2(y1 - y0, x1 - x0)));
    for (let i = 0; i < 10; i++) { const a = i * .6283 + .314, c = a + .6283, [x, y] = ray(a), [u, v] = ray(c); stick(0, 0, x * lim(a), y * lim(a)); for (const k of [.3, .55, .8]) stick(x * lim(a) * k, y * lim(a) * k, u * lim(c) * k, v * lim(c) * k); }
    R.webguard = grp(mesh(G(new THREE.ExtrudeGeometry(b, { depth: .03, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 20 }), 0, 0, -.015), tone(0xa92a1c, .9)), mesh(join(w), gold(), false), mesh(sph(.022, 0, 0, .03), iron())); }
  return R;
}
export function vault(R) {
  const s = new THREE.Scene(); const sk = sky({ r: .3, cloud: 0, rays: 1 }); s.add(sk); s.add(mesh(ones(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2)), ink(NIGHT, { hi: MOSS, dots: 0, contrast: 0 }), false)); const hold = new THREE.Group(); s.add(hold); Object.values(R).forEach((g) => { g.visible = false; hold.add(g); });
  s.userData.hold = hold; s.userData.sky = sk.material.uniforms; return s;
}

// ── the throne ──
export function throne(king) {
  const s = new THREE.Scene(); s.add(sky({ r: .34, cloud: 0 }));
  const P = []; for (let i = 0; i < 6; i++) P.push(box(9 - i * 1.1, .24, 8 - i * 1.0, 0, -.12 - (5 - i) * .24 + .0, -.6)); s.add(mesh(join(P), stone({ dir: [1, 1, .1] }))); s.add(mesh(dunes(300, 60, 2.2, 8).translate(0, -1.5, 0), ink(NIGHT, { hi: MOSS, dir: [.05, .25, 1], contrast: 0, dots: 0 }), false));
  const T = [box(1.05, .46, .9, 0, .23, -.30), box(.18, .68, .95, -.49, .34, -.26), box(.18, .68, .95, .49, .34, -.26), box(.25, .08, 1.02, -.49, .715, -.24), box(.25, .08, 1.02, .49, .715, -.24)]; // a seat of slabs
  const r = rnd(21); for (let i = -7; i <= 7; i++) { const h = 3.5 - Math.abs(i) * .24 + (r() - .5) * .5, w = .155, d = .20; // each blade stands on its own foot behind the seat and leans from there, its point going with it
    const blade = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), tip = new THREE.ConeGeometry(w / Math.SQRT2, .55, 4).rotateY(Math.PI / 4).scale(1, 1, d / w).translate(0, h + .27, 0); for (const g of [blade, tip]) T.push(G(g, i * .165, 0, -.86 - Math.abs(i) * .035, -.05, i * -.03, i * -.045)); }
  s.add(mesh(join(T), ink(0x16241c, { metal: .6, clean: .6, rim: 1, dir: [1, .1, .2], gap: 5, hi: 0x9fe0ae, contrast: 0, dots: 0 })));
  if (king) for (const x of [-1, 1]) s.add(statue(king, 11, x * 8.5, -3.5, -9, x * -.38)); return s;
}

// ── behind the mask ──
// the vigil: a black hall, wet stone, and one great window with his initial cast across it. the glass burns where the reader points
export function vigil() {
  const s = new THREE.Scene(), Z = -2.7; const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.font = '900 1080px "Grenze Gotisch Variable"'; x.textAlign = 'center'; x.fillStyle = '#fff'; const b = x.measureText('S'); x.fillText('S', 512 - (b.actualBoundingBoxRight - b.actualBoundingBoxLeft) / 2, 512 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2); const T = new THREE.CanvasTexture(c); T.anisotropy = 4;
  const u = { uT: { value: T }, uM: { value: new THREE.Vector2() }, uRise: { value: 0 }, uCx: { value: 0 } };
  const WALL = `uniform sampler2D uT; uniform vec2 uM; uniform float uRise, uCx;
    float letter(vec2 p){ vec2 q = p / 4.15 + .5; return q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. ? 0. : texture2D(uT, q).a; }
    vec3 window_(vec2 w, out float solid){ // w: metres on the far wall
      w.x -= uCx; vec2 p = w - vec2(0., 1.86); float r = length(p); solid = 0.; float pulse = .5 + .5 * sin(uTime * .7);
      float hot = smoothstep(2.3, .1, length(p - uM * vec2(1.5, 1.2))) * .42 + uRise * .5;
      // pipes and tracery, running up into the dark
      float cx = w.x * 5.2, ci = floor(cx), cf = abs(fract(cx) - .5); float vein = noise(vec2(ci * 3.1, w.y * 2.2 + ci)); float arch = abs(fract(w.y * .62 + hash(vec2(ci, 1.)) + cf * cf * 1.6) - .5);
      float lit = smoothstep(6.2, 1.2, length(p * vec2(.95, 1.15))) * (.50 + .25 * vein + hot * .35); float bars = step(.10, cf) * step(cf, .40) * step(.035, arch) * step(.30, vein + lit * .22);
      vec3 col = vec3(.006, .014, .008); col = mix(col, vec3(.02, .09, .035), step(.16, lit) * bars); col = mix(col, vec3(.05, .24, .07), step(.40, lit) * bars); col = mix(col, vec3(.22, .52, .10), step(.66, lit + .12 * (vein - .5)) * bars);
      if (r < 1.78) { // leaded glass
        vec2 g = p; g.x += .13 * sin(p.y * 1.7 + 1.); float k = g.x * 4.6, gi = floor(k), gf = fract(k); float yy = p.y * 1.05 + hash(vec2(gi, 4.)) * 3. + .30 * abs(gf - .5); float yi = floor(yy), yf = fract(yy);
        float lead = min(min(gf, 1. - gf) / 4.6, min(yf, 1. - yf) / 1.05); lead = min(lead, abs(r - 1.12) * .9); float h = hash(vec2(gi * 1.7 + 3., yi)); float v = h * .55 + hot + .30 * smoothstep(1.8, .2, r) + .06 * pulse;
        col = mix(vec3(.04, .30, .12), vec3(.10, .62, .20), step(.34, v)); col = mix(col, vec3(.34, .90, .24), step(.58, v)); col = mix(col, vec3(.80, 1., .42), step(.84, v)); col = mix(col, vec3(.97, 1., .82), step(1.16, v)); col *= .86 + .14 * step(.5, noise(p * 9. + h * 20.)); col = mix(col, vec3(.012, .03, .016), step(lead, .016)); }
      float a = letter(p), ring = step(1.74, r) * step(r, 2.12); solid = max(step(.5, a), ring);
      if (solid > .5) { // cast iron, lit only along its edges
        float e = a > .5 ? letter(p + vec2(-.045, .045)) : step(1.74, length(p + vec2(-.045, .045))) * step(length(p + vec2(-.045, .045)), 2.12); float e2 = a > .5 ? letter(p + vec2(.05, -.04)) : 1.;
        col = vec3(.045, .10, .065) * (.75 + .5 * step(.56, noise(p * 5.5))); col = mix(col, vec3(.10, .20, .13), step(.62, noise(p * vec2(2., 1.1) + 4.))); col = mix(col, vec3(.40, .62, .40), step(e, .5)); col = mix(col, vec3(.01, .02, .012), step(e2, .5)); if (a > .5) { float o = min(min(letter(p + vec2(.10, 0.)), letter(p - vec2(.10, 0.))), min(letter(p + vec2(0., .10)), letter(p - vec2(0., .10)))); float o2 = min(min(letter(p + vec2(.13, 0.)), letter(p - vec2(.13, 0.))), min(letter(p + vec2(0., .13)), letter(p - vec2(0., .13)))); col = mix(col, vec3(.20, .36, .22), step(o2, .5) * step(.5, o)); }
        else if (abs(r - 1.83) < .012 || abs(r - 2.03) < .012) col = vec3(.20, .36, .22); }
      return col; }`;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 16).translate(0, 8, Z), flat(WALL + `
    void main(){ float so; vec3 col = window_(vW.xy, so); float f = fbm(vec2(vW.x * .55 + uTime * .05, vW.y * 1.3 - uTime * .03)); float fog = smoothstep(1.5, 0., vW.y + (f - .5) * 1.5) * smoothstep(7., 1.5, abs(vW.x - uCx)); col = mix(col, vec3(.05, .20, .08), step(.40, fog) * .55); col = mix(col, vec3(.08, .30, .12), step(.72, fog) * .5); oCol = vec4(col, 1.); oMap = vec4(.5, .5, .1, 1000.); }`, u)); wall.castShadow = false; s.add(wall);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 14).rotateX(-Math.PI / 2).translate(0, 0, Z + 7), flat(WALL + `uniform vec2 uHe; // where he stands, and how far the cloak runs out behind him
    void main(){ vec3 V = normalize(vW - cameraPosition); vec2 q = vW.xz; float wet = noise(q * vec2(1.4, 2.6) + 3.); vec2 rip = vec2(noise(q * vec2(7., 22.)) - .5, noise(q * vec2(5., 16.) + 9.) - .5) * (.04 + .07 * wet); vec3 r = normalize(vec3(V.x + rip.x, -V.y + abs(rip.y) * .5, V.z)); float t = (${Z.toFixed(2)} - vW.z) / min(r.z, -.02); vec2 h = vW.xy + r.xy * t; float so; vec3 col = window_(h, so) * (1.05 - .45 * step(.60, wet));
      float tb = -vW.z / min(r.z, -.02); vec2 b = vW.xy + r.xy * tb; float back = uHe.x - b.x; if (vW.z > 0. && b.y < 1.82 && back > -.10 - .14 * smoothstep(.25, .75, b.y) + .05 * wet && back < .20 + uHe.y * pow(1. - b.y / 1.82, 1.7) - .30 * wet * step(b.y, .5) && noise(q * vec2(3., 19.) + 5.) > .24 + .22 * smoothstep(.3, 1.6, vW.z)) col = vec3(.004, .010, .006);
      vec2 sl = vec2(q.x * .8 + floor(q.y * 1.1) * .5, q.y * 1.1); vec2 sf = min(fract(sl), 1. - fract(sl)); col *= .35 + .65 * step(.014, min(sf.x, sf.y)); col *= smoothstep(8., 3., length((q - vec2(uCx, 0.)) * vec2(.85, 1.))); col = max(col, vec3(.006, .014, .008)); oCol = vec4(col, 1.); oMap = vec4(.5, 1., .2, vD); }`, { ...u, uHe: { value: new THREE.Vector2(.72, 1.15) } })); s.add(floor);
  const posts = mesh(join([0, 1].map((i) => cyl(.20, .24, 9, 10, i * 9, 4.5, 2.35))), ink(0x06100a, { dots: 0, contrast: 0, rim: 1 }), false); s.add(posts); // pillars between him and us, so that the walk has somewhere to pass
  s.userData.tick = (t, { m, rise = 0, x = .72, cx = 0 }) => { u.uCx.value = wall.position.x = floor.position.x = cx; floor.material.uniforms.uHe.value.x = x; posts.position.x = 4.2 + Math.floor((cx + 4.8) / 9) * 9 - 9; if (m) u.uM.value.set(m.x, -m.y); u.uRise.value = rise; }; return s;
}
// what is behind the mask: light, drawn as a comic draws it
export const dawn = () => new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flat(`uniform float uR, uHole; void main(){ vec2 q = (vUv - .5) * 2.; float r = length(q); vec2 d = q / max(r, 1e-4); float j = noise(d * 4.5 + uTime * .9) * .6 + noise(d * 13. - uTime * 1.3) * .4; float R = uR * (.72 + j * .56), H = uHole * (.80 + j * .5); if (r > R || r < H) discard;
    float k = r / R, e = uHole > 0. ? (r - H) / .10 : 9.; vec3 c = vec3(.95, 1., .92); c = mix(c, vec3(.62, 1., .66), step(.66, k)); c = mix(c, vec3(.18, .86, .34), step(.84, k)); if (e < 1.) c = mix(vec3(.18, .86, .34), vec3(.62, 1., .66), step(.45, e)); oCol = vec4(c, 1.); oMap = vec4(.5, .5, .83, vD); }`, { uR: { value: 1 }, uHole: { value: 0 } }));
export function unmask(portrait) {
  const s = new THREE.Scene(); s.add(sky({ r: .30, cloud: 0, sunCol: 0x7dff86 }));
  const m = flat(`uniform sampler2D uPic; uniform float uShow; // an engraving: the darker the photograph, the thicker the line
    void main(){ vec4 p = texture2D(uPic, vUv); if (p.a < .55) discard; float l = dot(p.rgb, vec3(.3, .59, .11)); float blue = smoothstep(.05, .16, p.b - p.r); vec2 c = gl_FragCoord.xy / uPx;
      float wob = (noise(c * .05) - .5) * 2.2; float g = 4.6; float s = (c.y + c.x * .22 + l * 7. + wob) / g; float w = abs(fract(s) - .5) * 2.; float dark = smoothstep(.80, .12, l + blue * .16); float k = smoothstep(dark + .16, dark - .16, w) * step(.05, dark);
      float s2 = (c.y * .35 - c.x + wob) / g; k = max(k, smoothstep(.16, -.16, abs(fract(s2) - .5) * 2. - (dark - .62) * 1.7)); k = max(k, smoothstep(.17, .10, l));
      vec3 base = mix(vec3(.93, 1., .90), vec3(.10, .48, .24), blue); oCol = vec4(mix(base, uInk, k), 1.); oMap = vec4(.5, .5, .4, vD); }`, { uPic: { value: portrait }, uShow: { value: 1 } });
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.30 * .857, 1.30), m); pic.position.set(0, 1.30, -.35); s.add(pic);
  // dust in the light, drifting past him
  const N = 46, sh = new THREE.InstancedMesh(ones(new THREE.TetrahedronGeometry(.011, 0).scale(1, 1.5, .4)), ink(0x7d9486, { hi: 0xeafbe8, metal: 1, rim: 1, dots: 0 }), N), r = rnd(17), D = Array.from({ length: N }, () => ({ x: (r() < .5 ? -1 : 1) * (.22 + r() * 1.1), y: .7 + r() * 1.6, z: r() * 3.4, v: .55 + r() * .5, w: r() * 6, s: .5 + r() * 1.2 })); sh.frustumCulled = false; s.add(sh);
  const M = new THREE.Matrix4(), O = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), K = new THREE.Vector3();
  s.userData.tick = (t, { burst = -1 }) => { pic.visible = burst >= 0; D.forEach((q, i) => { const z = 1.6 - (q.z + t * q.v * (burst >= 0 ? .25 : 1)) % 3.4; O.set(q.x + Math.sin(t * .5 + q.w) * .05, q.y + Math.sin(t * .7 + q.w * 2.) * .06, z); E.set(t * .7 + q.w, t * .5 + q.w, 0); M.compose(O, Q.setFromEuler(E), K.setScalar(q.s)); sh.setMatrixAt(i, M); }); sh.instanceMatrix.needsUpdate = true; };
  return s;
}
export function masthead(text, font = '900 420px "Grenze Gotisch Variable"') {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 768; const x = c.getContext('2d'); x.font = font; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; let s = 420; const w = x.measureText(text).width; s = Math.min(760, s * 1960 / w); x.font = font.replace('420', s | 0); x.fillStyle = '#fff'; x.fillText(text, 1024, 384 + s * .30);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; const m = flat('uniform sampler2D uT; uniform vec3 uC; uniform float uShow; void main(){ float a = texture2D(uT, vUv).a; if (a < .5) discard; float cut = noise(vec2(vUv.x * 90., 2.)) * .35 + vUv.y * .65; if (cut > uShow * 1.1) discard; oCol = vec4(uC, 1.); oMap = vec4(.5, .5, .77, vD); }', { uT: { value: t }, uC: { value: new THREE.Color(0xeafbe4) }, uShow: { value: 1 } });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2048 / 768, 1), m); o.userData = { size: (s | 0) / 768, base: -(s * .30) / 768 }; return o; // its letter size and baseline, in its own units
}
export { EMBER, GREEN };
