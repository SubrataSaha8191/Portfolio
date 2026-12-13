// The places, built as one connected world: the plateau outside, and inside the Great Pyramid
// a gallery, a hall of pillars and a sealed sanctum. Coordinates in metres; the walk runs along +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ink, lined, flameMaterial, emberMaterial, glowMaterial, NOISE, GOLD, INK, LAPIS, shared } from './ink';
import { relief, pillarBand, stela, starCeiling } from './glyphs';

export const LAYOUT = {
  pyramid: { half: 115, height: 146, top: 140, z0: 0 },
  door: { half: 1.3, height: 3.6 },
  corridor: { z0: 0, z1: 30, half: 1.6, wall: 3.6, panels: [9.4, 13.9, 18.4, 22.9, 27.4] },
  hall: { z0: 30, z1: 70, half: 11, height: 11, rows: [36, 42, 48, 54, 60, 66], basin: [-1.25, 0, 31.9] },
  altar: { z: 67.4 },
  sanctum: { z0: 70, z1: 86, half: 8, height: 8, centre: 76.5, radius: 5.2 },
};

const FAR = [[270, 340, 105, 136], [430, 560, 52, 65]];
export const CORRIDOR_FIRST = 5.5;

// ── small helpers ─────────────────────────────────────────────
let seed = 0x9e3779b9;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const vnoise = (() => {
  const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return (h(ix, iy) * (1 - u) + h(ix + 1, iy) * u) * (1 - v) + (h(ix, iy + 1) * (1 - u) + h(ix + 1, iy + 1) * u) * v;
  };
})();
const mesh = (geometry, material, line = 2) => { const m = new THREE.Mesh(geometry, material); if (line) lined(m, line); return m; };
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const smoothstep = (a, b, v) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// ── torches ───────────────────────────────────────────────────
// Every flame in the world is registered here; the frame picks the nearest few to light the stone.
export function createTorches() {
  const list = [];
  const stick = ink(0x4a2e18, { shade: 0.1 });
  const bronzeIn = ink(0x9a6526, { rim: 0.35, rimColour: 0xe0a63a, side: THREE.DoubleSide, shade: 0.05, inside: 0x2e1a0a });
  const cloth = ink(0x3b2617, { shade: 0.15, gap: 3 });
  const cord = ink(0x7a5228, { shade: 0.1 });
  const V2 = (x, y) => new THREE.Vector2(x, y);
  const add = (parent, x, y, z, { size = 1, mount = 'bracket', group = 'misc', brazier = false } = {}) => {
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    let ember = null;
    if (mount !== 'none') {
      if (brazier) {
        holder.add(mesh(new THREE.LatheGeometry([V2(0.16, -0.16), V2(0.3, -0.12), V2(0.42, 0.1), V2(0.45, 0.16), V2(0.4, 0.16)].map((p) => p.multiplyScalar(size)), 24), bronzeIn, 1.6));
        holder.add(mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.1 * size, 6).translate(0, -0.7 * size, 0), stick, 1.4));
        ember = new THREE.Mesh(new THREE.SphereGeometry(0.39 * size, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.22, 1).translate(0, 0.08 * size, 0), emberMaterial());
        holder.add(ember);
      } else {
        // a shaft, a bronze cup round its head, and a bundle of pitch-soaked cloth bound with cord
        if (mount === 'hand') {
          // a turned handle, slim where the fist closes round it, swelling under the cup and at the butt
          holder.add(mesh(new THREE.LatheGeometry([V2(0, -0.6), V2(0.02, -0.6), V2(0.025, -0.575), V2(0.021, -0.53), V2(0.0175, -0.4), V2(0.016, -0.3), V2(0.016, -0.1), V2(0.019, -0.075), V2(0.027, -0.05), V2(0.031, -0.02), V2(0.03, 0.02), V2(0, 0.02)], 14), stick, 1.2));
        } else holder.add(mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.62, 8).translate(0, -0.26, 0), stick, 1.4));
        holder.add(mesh(new THREE.LatheGeometry([V2(0.03, -0.03), V2(0.045, -0.01), V2(0.07, 0.06), V2(0.078, 0.085), V2(0.072, 0.088)], 18), bronzeIn, 1.3));
        const wrap = [];
        for (let i = 0; i <= 14; i++) { const y = 0.02 + i * 0.012; wrap.push(V2(0.058 + Math.sin(i * 1.9) * 0.004 + (i > 10 ? -(i - 10) * 0.008 : 0) + (i < 3 ? i * 0.002 : 0.006), y)); }
        wrap.push(V2(0.0, 0.2));
        holder.add(mesh(new THREE.LatheGeometry(wrap, 16), cloth, 1.2));
        [0.06, 0.11, 0.145].forEach((y, i) => holder.add(mesh(new THREE.TorusGeometry(0.066 - i * 0.002, 0.006, 6, 20).rotateX(Math.PI / 2).translate(0, y, 0), cord, 0)));
        ember = new THREE.Mesh(new THREE.SphereGeometry(0.054, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 1).translate(0, 0.165, 0), emberMaterial());
        holder.add(ember);
      }
    }
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flameMaterial());
    flame.scale.set(0.5 * size * (brazier ? 2.2 : 1), 1.0 * size * (brazier ? 1.8 : 1), 1);
    flame.position.y = mount === 'none' ? 0.06 : brazier ? 0.1 * size : 0.19;
    flame.frustumCulled = false;
    flame.renderOrder = 5;
    holder.add(flame);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMaterial(0xff8a30, 0.55));
    glow.scale.setScalar(2.6 * size * (brazier ? 1.8 : 1));
    glow.position.y = 0.3;
    glow.renderOrder = 4;
    holder.add(glow);
    parent.add(holder);
    const torch = { holder, flame, glow, ember, heat: 0, group, size: brazier ? 2.2 * size : size, light: new THREE.Vector3(), seed: rnd() * 10 };
    list.push(torch);
    return torch;
  };
  const tmp = new THREE.Vector3();
  // write the brightest nearby flames into the shared light slots
  const apply = (camera, time) => {
    const slots = shared.uTorch.value;
    const lit = [];
    for (const t of list) {
      t.flame.material.uniforms.uHeat.value = t.heat;
      if (t.ember) t.ember.material.uniforms.uHeat.value = Math.min(t.heat * 1.4, 1);
      t.glow.material.uniforms.uAmt.value = t.heat * (0.85 + Math.sin(time * 9 + t.seed) * 0.08);
      if (t.heat <= 0.01 || !t.holder.visible || !isShown(t.holder)) continue;
      t.holder.getWorldPosition(t.light);
      t.light.y += 0.35;
      const d = tmp.copy(t.light).sub(camera.position).length();
      lit.push([t.heat * t.size / (1 + d * d * 0.02), t]);
    }
    lit.sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < slots.length; i++) {
      const t = lit[i]?.[1];
      if (!t) { slots[i].set(0, -99, 0, 0); continue; }
      const flick = 0.86 + 0.09 * Math.sin(time * 11.3 + t.seed) + 0.05 * Math.sin(time * 23.1 + t.seed * 3);
      slots[i].set(t.light.x, t.light.y, t.light.z, t.heat * t.size * 1.25 * flick);
    }
  };
  return { list, add, apply };
}
const isShown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

// ── sky: night with a moon, turning to dawn ───────────────────
export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uDawn: { value: 0 }, uMoonDir: shared.uMoonDir, uSunDir: { value: new THREE.Vector3(0.75, 0.06, 0.66).normalize() }, uTime: shared.uTime, uPower: shared.uPower },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `
      varying vec3 vD; uniform float uDawn, uTime, uPower; uniform vec3 uMoonDir, uSunDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vD);
        float h = d.y;
        vec3 night = mix(vec3(.11, .12, .2), vec3(.02, .025, .06), smoothstep(-.02, .5, h));
        // stars: one at a random spot in some cells of a grid on the sphere, drawn as a soft point
        vec2 sp = vec2(atan(d.z, d.x) * 90.0, asin(clamp(d.y, -1.0, 1.0)) * 90.0);
        vec2 cell = floor(sp);
        float pick = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 at = vec2(fract(pick * 17.31), fract(pick * 41.77)) * .6 + .2;
        float size = .05 + fract(pick * 7.7) * .07;
        float star = step(.985, pick) * (1.0 - smoothstep(size * .4, size, length(fract(sp) - at))) * smoothstep(.0, .2, h) * (.65 + .35 * sin(uTime * 2.0 + pick * 60.0));
        night += vec3(.9, .85, .7) * star;
        float m = dot(d, normalize(uMoonDir));
        night = mix(night, vec3(.95, .92, .8), smoothstep(.9988, .9992, m) * (1.0 - uDawn));
        night += vec3(.25, .27, .35) * pow(max(m, 0.0), 60.0) * .5;
        // engraved horizon haze
        night += vec3(.12, .09, .06) * (1.0 - smoothstep(0.0, .12, h));
        vec3 dawn = mix(vec3(1.0, .62, .3), vec3(.36, .42, .62), smoothstep(0.0, .45, h));
        dawn = mix(dawn, vec3(.98, .8, .55), (1.0 - smoothstep(0.0, .06, abs(h - .01))) * .6);
        float s = dot(d, normalize(uSunDir));
        dawn = mix(dawn, vec3(1.0, .95, .78), smoothstep(.9975, .998, s));
        dawn += vec3(1.0, .55, .2) * pow(max(s, 0.0), 12.0) * .6;
        vec3 col = mix(night, dawn, uDawn);
        // engraving lines across the sky, like the reference prints
        float lines = step(.82, fract(gl_FragCoord.y / 3.0)) * .05 * (1.0 - uDawn * .7);
        col *= 1.0 - lines;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

// ── the plateau ───────────────────────────────────────────────
function pyramidGeometry(cx, cz, half, height, top = height, door = null) {
  // a pyramid, optionally truncated, its north face optionally cut by a doorway
  const k = top / height, th = half * (1 - k);
  const faces = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
    const A = new THREE.Vector3(cx + ax * half, 0, cz + az * half), B = new THREE.Vector3(cx + bx * half, 0, cz + bz * half);
    const C = new THREE.Vector3(cx + bx * th, top, cz + bz * th), D = new THREE.Vector3(cx + ax * th, top, cz + az * th);
    if (i === 0 && door) {
      // north face, drawn flat with a notch for the door, then folded up the slope
      const slant = Math.hypot(height, half);
      const sTop = slant * k;
      const dh = (door.height / height) * slant;
      const shape = new THREE.Shape([
        new THREE.Vector2(-half, 0), new THREE.Vector2(-door.half, 0), new THREE.Vector2(-door.half, dh), new THREE.Vector2(door.half, dh),
        new THREE.Vector2(door.half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(th, sTop), new THREE.Vector2(-th, sTop),
      ]);
      const g = new THREE.ShapeGeometry(shape);
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const u = p.getX(v), t = p.getY(v) / slant;
        p.setXYZ(v, cx + u, t * height, cz - half + t * half);
      }
      // the shape faced +z when flat; folded up the slope it would face inwards, so flip it
      const idx = Array.from(g.index.array);
      for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
      g.setIndex(idx);
      g.computeVertexNormals();
      faces.push(g.toNonIndexed());
      continue;
    }
    const g = new THREE.BufferGeometry().setFromPoints([A, C, B, A, D, C]);
    g.computeVertexNormals();
    // outward check
    const centre = new THREE.Vector3(cx, top * 0.3, cz);
    const n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0);
    if (n.dot(A.clone().sub(centre)) < 0) g.setFromPoints([A, B, C, A, C, D]);
    g.computeVertexNormals();
    faces.push(g);
  }
  if (top < height) faces.push(new THREE.PlaneGeometry(th * 2, th * 2).rotateX(-Math.PI / 2).translate(cx, top, cz));
  const all = faces.map((f) => { const n = f.index ? f.toNonIndexed() : f; n.deleteAttribute('uv'); if (!n.attributes.normal) n.computeVertexNormals(); return n; });
  const merged = mergeGeometries(all);
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(merged.attributes.position.count * 2), 2));
  return merged;
}

export function buildPlateau() {
  const group = new THREE.Group();
  const { half, height, top } = LAYOUT.pyramid;
  const limestone = ink(0xcdb181, { blocks: [0.95, 2.2], grain: 0.3, rim: 0.4 });
  const farStone = ink(0xc1a272, { blocks: [1.6, 3.6], grain: 0.2 });
  group.add(mesh(pyramidGeometry(0, half, half, height, top, LAYOUT.door), limestone, 2.4));
  for (const [x, z, hh, ht] of FAR) group.add(mesh(pyramidGeometry(x, z, hh, ht), farStone, 2));
  for (const [x, z] of [[-160, 40], [-160, 80], [-160, 120]]) group.add(mesh(pyramidGeometry(x, z, 18, 24), farStone, 1.6));

  // the portal: jambs, lintel and a chevron of relieving stones
  const portal = ink(0xb79a6c, { blocks: [0.9, 1.4], grain: 0.3, rim: 0.3 });
  const p = LAYOUT.door;
  group.add(mesh(mergeGeometries([
    box(0.7, p.height + 0.4, 3.2, -p.half - 0.35, (p.height + 0.4) / 2, 1.2),
    box(0.7, p.height + 0.4, 3.2, p.half + 0.35, (p.height + 0.4) / 2, 1.2),
    box(p.half * 2 + 1.6, 0.7, 3.2, 0, p.height + 0.35, 1.2),
  ]), portal, 2.2));
  for (const s of [-1, 1]) {
    const c = new THREE.BoxGeometry(2.6, 0.62, 3.0);
    c.rotateZ(s * -0.62);
    c.translate(s * 0.98, p.height + 1.55, 1.3);
    group.add(mesh(c, portal, 2.2));
  }

  // dunes: flat on the causeway and under the pyramids
  const g = new THREE.PlaneGeometry(2400, 2400, 240, 240).rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const n = vnoise(x * 0.012, z * 0.018) * 9 + vnoise(x * 0.05 + 3, z * 0.04) * 2.2 + vnoise(x * 0.3, z * 0.3) * 0.2;
    const path = smoothstep(9, 40, Math.abs(x)); // the causeway stays flat all the way in
    const pyramids = Math.min(
      smoothstep(half + 2, half + 30, Math.max(Math.abs(x), Math.abs(z - half))),
      ...FAR.map(([px, pz, ph]) => smoothstep(ph + 2, ph + 30, Math.max(Math.abs(x - px), Math.abs(z - pz)))),
      smoothstep(20, 34, Math.max(Math.abs(x + 160), Math.abs(z - 80) - 40)),
    );
    pos.setY(i, n * Math.min(1, path) * pyramids - 0.02 + vnoise(x * 1.3, z * 1.3) * 0.04);
  }
  g.computeVertexNormals();
  group.add(mesh(g, ink(0xd2ad78, { grain: 0.25, angle: 0.25, gap: 5, ripples: 1 }), 0));

  // an avenue of obelisks, gilded at the tips
  const obelisk = ink(0xb58f5c, { grain: 0.35, rim: 0.4 });
  const tip = ink(GOLD, { metal: 1 });
  for (const z of [-30, -21, -12]) for (const s of [-1, 1]) {
    group.add(mesh(new THREE.CylinderGeometry(0.32, 0.48, 7, 4, 1).rotateY(Math.PI / 4).translate(s * 5.2, 3.5, z), obelisk, 1.8));
    group.add(mesh(new THREE.ConeGeometry(0.33, 0.7, 4).rotateY(Math.PI / 4).translate(s * 5.2, 7.35, z), tip, 1.6));
    group.add(mesh(box(1.5, 0.5, 1.5, s * 5.2, 0.25, z), obelisk, 1.6));
  }
  // causeway slabs
  group.add(mesh(box(4.4, 0.08, 64, 0, 0.03, -30), ink(0xb39468, { blocks: [0.08, 1.6] }), 0));
  return group;
}

// the floating capstone: a gilded pyramidion with an eye, above the summit
export function buildCapstone() {
  const group = new THREE.Group();
  const gold = ink(GOLD, { metal: 1, rim: 1 });
  const cap = mesh(new THREE.ConeGeometry(2.4, 3.1, 4).rotateY(Math.PI / 4), gold, 2.4);
  group.add(cap);
  const eye = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMaterial(0xffd26a, 1));
  eye.scale.setScalar(9);
  eye.renderOrder = 6;
  group.add(eye);
  group.userData.eye = eye;
  return group;
}

// a channel of oil: a stone trough with a row of small flames that catch one after another
// as the fire front (uFront, 0..1 along its length) runs along it. One draw call for the whole row.
export function fireChannel(length, width, floor = false, reverse = false) {
  const count = Math.max(4, Math.round(length / 0.38));
  const g = new THREE.PlaneGeometry(1, 1);
  const at = new Float32Array(count), seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) { at[i] = (i + 0.5) / count; seeds[i] = rnd() * 10; }
  g.setAttribute('aT', new THREE.InstancedBufferAttribute(at, 1));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uFront: { value: 0 }, uTime: shared.uTime, uLen: { value: length }, uSize: { value: floor ? 0.34 : 0.3 } },
    vertexShader: `attribute float aT, aSeed; uniform float uFront, uLen, uSize, uTime; varying vec2 vUv; varying float vHeat, vSeed;
      void main(){
        vUv = uv; vSeed = aSeed;
        vHeat = clamp((uFront - aT) * uLen * 0.9, 0.0, 1.0) * step(0.001, uFront);
        float flick = 0.85 + 0.15 * sin(uTime * 9.0 + aSeed * 7.0);
        vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        c.xy += (uv - vec2(0.5, 0.1)) * vec2(0.55, 1.0) * uSize * (0.2 + vHeat * 0.8) * flick;
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: `varying vec2 vUv; varying float vHeat, vSeed; uniform float uTime;
      ${NOISE}
      float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 3.7) * .3 + noise(p * 4.3 + 9.1) * .15; }
      float band(float v, float at){ float aa = max(fwidth(v) * 1.8, .02); return smoothstep(at - aa, at + aa, v); }
      void main(){
        if (vHeat <= 0.01) discard;
        float t = mod(uTime, 900.0) * 1.3 + vSeed;
        vec2 q = vec2((vUv.x - .5) * 2.2, (vUv.y - .1) * 2.9);
        float h = max(q.y, 0.0);
        vec2 flow = vec2(q.x * 2.1, q.y * 1.5 - t * 2.4);
        vec2 w = q + (vec2(fbm(flow + 3.7), fbm(flow + 11.3)) - .5) * vec2(.42, .3) * (.25 + h * .7);
        float width = .55 * smoothstep(-.42, .28, w.y) * (1.0 - smoothstep(.5, 2.2, w.y) * .86) + .04;
        float v = min(min(1.0 - abs(w.x) / width, (w.y + .3) * 3.0), (2.3 - w.y) * 1.3);
        v += (fbm(vec2(w.x * 3.0, w.y * 1.7 - t * 3.6)) - .5) * (.3 + h * .85);
        float body = fbm(vec2(w.x * 3.4 + 7.0, w.y * 2.0 - t * 3.2));
        float core = v - h * .72 - abs(q.x) * .35 + (body - .5) * .5;
        vec3 col = vec3(.10, .015, .005);
        col = mix(col, vec3(.62, .06, .02), band(v, .05));
        col = mix(col, vec3(.96, .30, .04), band(v + (body - .5) * .5, .2));
        col = mix(col, vec3(1.0, .64, .16), band(core, .28));
        col = mix(col, vec3(1.0, .93, .72), band(core, .56));
        float a = band(v, -.06) * vHeat;
        vec3 light = vec3(.96, .3, .04) * exp(-max(-v, 0.0) * 2.4) * .25 * vHeat * (1.0 - a);
        gl_FragColor = vec4(col * a + light, a);
      }`,
  });
  const row = new THREE.InstancedMesh(g, m, count);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < count; i++) row.setMatrixAt(i, m4.makeTranslation((reverse ? 0.5 - at[i] : at[i] - 0.5) * length, 0, floor ? 0.03 : 0.1));
  row.frustumCulled = false;
  row.renderOrder = 5;
  // the trough itself: a ledge on the wall, or a groove cut in the floor
  const trough = mesh(new THREE.BoxGeometry(length, floor ? width : 0.1, floor ? 0.025 : 0.16).translate(0, 0, floor ? 0.0 : 0.06), ink(floor ? 0x1c140c : 0x6a5032, { blocks: [0, 0] }), floor ? 0 : 1.4);
  row.add(trough);
  return row;
}

// ── the gallery ───────────────────────────────────────────────
export function buildCorridor(torches, path) {
  const group = new THREE.Group();
  const { z0, z1, half, wall, panels } = LAYOUT.corridor;
  const len = z1 - z0, mid = (z0 + z1) / 2;
  const stoneM = ink(0xb3935f, { blocks: [0.9, 1.7], grain: 0.25, rim: 0.2 });
  // walls and vault stop 5 cm inside the hall's doorway wall, so no two faces ever share a plane and flicker
  const parts = [
    box(0.6, wall, len - 0.05, -half - 0.3, wall / 2, mid - 0.025), box(0.6, wall, len - 0.05, half + 0.3, wall / 2, mid - 0.025),
    box(half * 2 + 1.2, 0.3, len, 0, -0.15, mid),
  ];
  // corbelled vault: each course steps in over the one below (first stretch kept low for the porch)
  for (let k = 0; k < 4; k++) {
    const y = wall + k * 0.5 + 0.25, inset = (k + 1) * 0.18;
    for (const s of [-1, 1]) parts.push(box(0.6, 0.5, len - 3.05, s * (half + 0.3 - inset), y, mid + 1.475));
  }
  parts.push(box(half * 2 + 1.2, 0.4, len - 3.05, 0, wall + 2.2, mid + 1.475));
  parts.push(box(half * 2 + 1.2, 0.5, 3, 0, wall + 0.25, z0 + 1.5));
  group.add(mesh(mergeGeometries(parts), stoneM, 2));

  // carved and painted reliefs, one for each chapter so far, alternating walls
  panels.forEach((z, i) => {
    const s = i % 2 ? 1 : -1;
    const m = ink(0xffffff, { map: relief(path[i], i), shade: -0.15 }); // unpainted sunk relief, dressed into the wall
    m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.25), m);
    plane.position.set(s * (half - 0.005), 1.3, z);
    plane.rotation.y = -s * Math.PI / 2;
    group.add(plane);
  });
  // a marshal of torches down both walls
  // a marshal of torches down both walls, joined by a channel of oil that carries the fire
  const lights = [];
  for (let z = CORRIDOR_FIRST; z < z1; z += 2.6) {
    for (const s of [-1, 1]) lights.push(torches.add(group, s * (half - 0.16), 2.75, z, { group: 'corridor' }));
  }
  const channels = [-1, 1].map((s) => {
    // the ledge faces into the gallery on both walls; the fire always runs away from the door
    const c = fireChannel(z1 - CORRIDOR_FIRST + 0.4, 0.12, false, s < 0);
    c.rotation.y = -s * Math.PI / 2;
    c.position.set(s * (half - 0.012), 2.5, (CORRIDOR_FIRST + z1) / 2);
    group.add(c);
    return c;
  });
  return { group, lights, channels };
}

// ── the hall of pillars ───────────────────────────────────────
function columnGeometry() {
  const shaft = new THREE.LatheGeometry([
    [0, 0], [0.95, 0], [0.95, 0.25], [0.78, 0.3], [0.8, 0.7], [0.74, 6.0], [0.7, 6.9], [0.82, 7.15], [1.15, 7.7], [1.42, 8.3], [1.45, 8.45], [0.9, 8.5], [0.9, 8.6], [0, 8.6],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  const abacus = new THREE.BoxGeometry(1.7, 0.6, 1.7).translate(0, 8.9, 0);
  shaft.deleteAttribute('uv'); abacus.deleteAttribute('uv');
  const g = mergeGeometries([shaft.toNonIndexed(), abacus.toNonIndexed()]);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}

export function buildHall(torches, arsenal) {
  const group = new THREE.Group();
  const { z0, z1, half, height, rows } = LAYOUT.hall;
  const mid = (z0 + z1) / 2, len = z1 - z0;
  const wallM = ink(0xa98a5c, { blocks: [1.1, 2.4], grain: 0.25 });
  const door = LAYOUT.corridor;
  // the doorway is cut 3 cm wider and taller than the corridor, so its jambs sit hidden inside the corridor's walls instead of on top of them
  const dh = door.half + 0.03, dw = door.wall + 0.03;
  group.add(mesh(mergeGeometries([
    box(1, height, len, -half - 0.5, height / 2, mid), box(1, height, len, half + 0.5, height / 2, mid),
    box(half - dh, height, 1, -(half + dh) / 2, height / 2, z0 - 0.5), box(half - dh, height, 1, (half + dh) / 2, height / 2, z0 - 0.5),
    box(dh * 2, height - dw, 1, 0, (height + dw) / 2, z0 - 0.5),
    box(half - 2.2, height, 1, -(half + 2.2) / 2, height / 2, z1 + 0.5), box(half - 2.2, height, 1, (half + 2.2) / 2, height / 2, z1 + 0.5),
    box(4.4, height - 5.2, 1, 0, (height + 5.2) / 2, z1 + 0.5),
  ]), wallM, 2));
  group.add(mesh(box(half * 2 + 2, 0.3, len, 0, -0.15, mid), ink(0x8e7148, { blocks: [0.3, 2.0] }), 0)); // ends where the corridor's and the sanctum's floors begin, never under them
  // a ceiling of stars, as the tombs have
  const stars = starCeiling();
  stars.repeat.set(10, 18);
  const ceilM = ink(0xffffff, { map: stars });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, len), ceilM);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, height, mid);
  group.add(ceil);
  ceil.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 18 : 10); });

  // columns, instanced; an architrave along each row
  const colM = ink(0xb5432a, { grain: 0.3, rim: 0.45, shade: 0.02 });
  const xs = [-8, -4, 4, 8];
  const cols = new THREE.InstancedMesh(columnGeometry(), colM, xs.length * rows.length);
  const m4 = new THREE.Matrix4();
  let k = 0;
  for (const x of xs) for (const z of rows) cols.setMatrixAt(k++, m4.makeTranslation(x, 0, z));
  lined(cols, 2.2);
  cols.frustumCulled = false;
  group.add(cols);
  group.add(mesh(mergeGeometries(xs.map((x) => box(1.5, 0.9, len - 2, x, 9.65, mid))), ink(0x9a7a4c, { blocks: [0.9, 3] }), 2));

  // the techniques, carved and painted on the inner right-hand row
  const bands = arsenal.map((a, i) => {
    const m = ink(0xffffff, { map: pillarBand(a), rim: 0.3 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.815, 0.815, 4.2, 48, 1, true), m);
    band.position.set(4, 3.6, rows[i]);
    band.rotation.y = -Math.PI / 4 - Math.PI / 2 + Math.PI; // face back up the hall and in towards the aisle
    group.add(band);
    return band;
  });
  // the lighting: a torch on the aisle side of every inner column, and moonlight from a slot above
  const lights = [];
  for (const z of rows) for (const s of [-1, 1]) lights.push(torches.add(group, s * 3.15, 3.0, z - 0.2, { group: 'hall' }));
  // a basin by the door, and channels cut in the floor that carry its fire down both aisles
  const [bx, , bz] = LAYOUT.hall.basin;
  group.add(mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.3, 18).translate(bx, 0.55, bz), ink(GOLD, { metal: 1 }), 1.6));
  group.add(mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.42, 8).translate(bx, 0.2, bz), ink(0x6e5434), 1.4));
  const basin = torches.add(group, bx, 0.72, bz, { group: 'basin', mount: 'none', size: 1.1 });
  const across = fireChannel(6.3, 0.16, true);
  across.rotation.x = -Math.PI / 2;
  across.position.set(0, 0.015, bz + 0.5);
  group.add(across);
  const channels = [-1, 1].map((s) => {
    const c = fireChannel(z1 - 3 - (bz + 0.5), 0.16, true);
    c.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    c.position.set(s * 3.15, 0.016, (bz + 0.5 + z1 - 3) / 2);
    group.add(c);
    return c;
  });
  const beam = lightBeam(3.2, height, 0x9fb6ff, 0.28);
  beam.position.set(0, 0, 48);
  group.add(beam);

  // the altar and the cup
  const az = LAYOUT.altar.z;
  const altarM = ink(0x8a6a44, { blocks: [0.35, 0.9], rim: 0.35 });
  group.add(mesh(mergeGeometries([box(1.9, 1.02, 1.0, 0, 0.51, az + 0.55), box(2.3, 0.12, 1.3, 0, 1.08, az + 0.55), box(3.4, 0.16, 2.4, 0, 0.08, az + 0.4)]), altarM, 2));
  const braziers = [-2.2, 2.2].map((x) => torches.add(group, x, 1.25, az + 0.3, { group: 'braziers', brazier: true, size: 1 }));
  const cup = new THREE.Group();
  cup.add(mesh(new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.09, 0.015], [0.02, 0.04], [0.016, 0.13], [0.03, 0.15], [0.085, 0.2], [0.1, 0.29], [0.094, 0.3], [0.08, 0.22], [0, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 20), ink(GOLD, { metal: 1, rim: 0.9, side: THREE.DoubleSide }), 1.6));
  const elixir = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20).rotateX(-Math.PI / 2).translate(0, 0.27, 0), new THREE.MeshBasicMaterial({ color: 0x5fd0ff }));
  cup.add(elixir);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMaterial(0x6fd4ff, 0.9));
  halo.scale.setScalar(1.4); halo.position.y = 0.3; halo.renderOrder = 6;
  cup.add(halo);
  cup.userData = { elixir, halo };
  cup.position.set(0, 1.14, az + 0.12);
  group.add(cup);

  // the sealed doors to the sanctum
  const doorM = ink(0x7a5a34, { grain: 0.3, rim: 0.4 });
  const doors = [-1, 1].map((s) => {
    const d = mesh(box(2.2, 5.2, 0.4, s * 1.1, 2.6, 0), doorM, 2);
    d.position.z = z1 + 0.3;
    const glyphPlate = mesh(new THREE.CircleGeometry(0.5, 24).translate(-s * 0.0, 3.1, -0.21).rotateY(Math.PI), ink(GOLD, { metal: 1 }), 1.4);
    glyphPlate.position.x = s * 0.0;
    d.add(glyphPlate);
    group.add(d);
    return d;
  });
  return { group, lights, braziers, bands, cup, doors, beam, basin, across, channels };
}

export function lightBeam(radius, height, colour, strength) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(colour) }, uAmt: { value: 1 }, uStrength: { value: strength }, uTime: shared.uTime },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform vec3 uCol; uniform float uAmt, uStrength, uTime;
      ${NOISE}
      void main(){ float face = abs(dot(normalize(vN), normalize(vV)));
        float dust = .7 + .3 * noise(vec2(vUv.x * 30.0, vUv.y * 8.0 - uTime * .3));
        float a = pow(face, 1.6) * smoothstep(0.0, .25, vUv.y) * uAmt * uStrength * dust;
        gl_FragColor = vec4(uCol * a, 1.0); }`,
  });
  const g = new THREE.CylinderGeometry(radius * 0.7, radius, height, 32, 1, true).translate(0, height / 2, 0);
  const beam = new THREE.Mesh(g, m);
  beam.renderOrder = 7;
  return beam;
}

// ── the sanctum ──────────────────────────────────────────────
export function stelaPlacement(i) {
  const { centre, radius } = LAYOUT.sanctum;
  const a = -1.2 + i * (2.4 / 6);
  return { a, x: Math.sin(a) * radius, z: centre + Math.cos(a) * radius };
}

export function buildSanctum(torches, projects) {
  const standM = ink(0x4a2e18, { shade: 0.1 }), standFoot = ink(0x9a6526, { rim: 0.3 });
  const group = new THREE.Group();
  const { z0, z1, half, height } = LAYOUT.sanctum;
  const mid = (z0 + z1) / 2, len = z1 - z0;
  const wallM = ink(0x8f7048, { blocks: [0.8, 1.6], grain: 0.3 });
  const hole = 2.2;
  group.add(mesh(mergeGeometries([
    box(1, height, len - 0.05, -half - 0.5, height / 2, mid + 0.025), box(1, height, len - 0.05, half + 0.5, height / 2, mid + 0.025),
    box(half * 2 + 2, height, 1, 0, height / 2, z1 + 0.5),
    box(half * 2 + 2, 0.3, len, 0, -0.15, mid),
    box(half * 2 + 2, 0.5, (len - hole * 2) / 2 - 0.05, 0, height + 0.25, z0 + 0.05 + ((len - hole * 2) / 2 - 0.05) / 2),
    box(half * 2 + 2, 0.5, z1 - (LAYOUT.sanctum.centre + hole), 0, height + 0.25, (z1 + LAYOUT.sanctum.centre + hole) / 2),
    box(half - hole, 0.5, hole * 2, -(half + hole) / 2, height + 0.25, LAYOUT.sanctum.centre), box(half - hole, 0.5, hole * 2, (half + hole) / 2, height + 0.25, LAYOUT.sanctum.centre),
  ]), wallM, 2));
  // gold ring inlaid in the floor
  group.add(mesh(new THREE.RingGeometry(1.6, 1.9, 48).rotateX(-Math.PI / 2).translate(0, 0.01, LAYOUT.sanctum.centre), ink(GOLD, { metal: 1, glow: 0.2 }), 0));

  const plinthM = ink(0x6e5434, { blocks: [0.2, 1] });
  const stelae = projects.map((p, i) => {
    const { a, x, z } = stelaPlacement(i);
    const holder = new THREE.Group();
    holder.position.set(x, 0, z);
    holder.rotation.y = a + Math.PI;
    holder.add(mesh(box(2.1, 0.5, 0.9, 0, 0.25, 0), plinthM, 1.8));
    // round-topped slab
    const shape = new THREE.Shape();
    shape.moveTo(-0.9, 0); shape.lineTo(0.9, 0); shape.lineTo(0.9, 2.15); shape.absarc(0, 2.15, 0.9, 0, Math.PI, false); shape.lineTo(-0.9, 0);
    const slabG = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false, curveSegments: 24 });
    slabG.translate(0, 0.5, -0.15);
    holder.add(mesh(slabG, ink(0xc9b285, { grain: 0.25 }), 2));
    const faceG = new THREE.ShapeGeometry(shape, 24);
    const uv = faceG.attributes.uv, pos = faceG.attributes.position;
    for (let v = 0; v < uv.count; v++) uv.setXY(v, (pos.getX(v) + 0.9) / 1.8, pos.getY(v) / 3.05);
    faceG.translate(0, 0.5, 0.152);
    const m = ink(0xffffff, { map: stela(p, i), grain: 0.08 });
    m.uniforms.uBlank.value.set(0xc9b285);
    m.uniforms.uReveal.value = 0;
    holder.add(new THREE.Mesh(faceG, m));
    group.add(holder);
    // in the gap beside each stela, set back level with it, so no stand ever covers the carving
    const lx = x * 1.04 + Math.cos(a) * 1.2, lz = LAYOUT.sanctum.centre + (z - LAYOUT.sanctum.centre) * 1.04 - Math.sin(a) * 1.2;
    const light = torches.add(group, lx, 1.85, lz, { group: 'sanctum', size: 0.9 });
    // a bronze-footed stand carries the torch, so the fire sits on something
    group.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.6, 8).translate(lx, 0.8, lz), standM, 1.2));
    group.add(mesh(new THREE.CylinderGeometry(0.06, 0.22, 0.12, 12).translate(lx, 0.06, lz), standFoot, 1.2));
    return { holder, material: m, light };
  });
  // the shaft above the sanctum, up through the stone
  const shaftM = ink(0x7d6040, { blocks: [0.9, 1.5], grain: 0.3 });
  const sh = 70;
  group.add(mesh(mergeGeometries([
    box(0.6, sh, hole * 2 + 1.2, -hole - 0.3, height + sh / 2, LAYOUT.sanctum.centre), box(0.6, sh, hole * 2 + 1.2, hole + 0.3, height + sh / 2, LAYOUT.sanctum.centre),
    box(hole * 2, sh, 0.6, 0, height + sh / 2, LAYOUT.sanctum.centre - hole - 0.3), box(hole * 2, sh, 0.6, 0, height + sh / 2, LAYOUT.sanctum.centre + hole + 0.3),
  ]), shaftM, 2));
  const beam = lightBeam(1.8, 80, 0xffd27a, 0.0);
  beam.position.set(0, 0, LAYOUT.sanctum.centre);
  group.add(beam);
  return { group, stelae, beam };
}

// ── drifting particles: sand outside, gold motes once he has drunk ─────
export function createSand() {
  const n = 1400;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd() * 60 - 30; pos[i * 3 + 1] = rnd() * 6; pos[i * 3 + 2] = rnd() * 60 - 30; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uCentre: { value: new THREE.Vector3() }, uPx: shared.uPx, uAmt: { value: 1 } },
    vertexShader: `uniform float uTime, uPx; uniform vec3 uCentre; varying float vA;
      void main(){ vec3 p = position; p.x = mod(p.x + uTime * 2.2 - uCentre.x + 30.0, 60.0) - 30.0 + uCentre.x; p.z = mod(p.z - uCentre.z + 30.0 + sin(uTime * .3 + p.y) * 2.0, 60.0) - 30.0 + uCentre.z;
        p.y += sin(uTime * 1.3 + p.x) * .2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * 34.0 / -mv.z; vA = smoothstep(40.0, 2.0, -mv.z); }`,
    fragmentShader: 'varying float vA; uniform float uAmt; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vec3(.85, .72, .5) * (1.0 - d * 2.0) * vA * .55 * uAmt, 1.0); }',
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  return points;
}

export function createMotes() {
  const n = 700;
  const seedA = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { seedA[i * 3] = rnd() * Math.PI * 2; seedA[i * 3 + 1] = rnd(); seedA[i * 3 + 2] = rnd(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seedA, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uCentre: { value: new THREE.Vector3() }, uPx: shared.uPx, uAmt: { value: 0 } },
    vertexShader: `attribute vec3 seed; uniform float uTime, uPx, uAmt; uniform vec3 uCentre; varying float vA;
      void main(){ float a = seed.x + uTime * (.4 + seed.z * .9); float r = .5 + seed.y * (1.2 + uAmt * 4.0);
        float y = mod(seed.z * 6.0 + uTime * (.3 + seed.y * .5), 6.0) - 1.0;
        vec3 p = uCentre + vec3(cos(a) * r, y, sin(a) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * (20.0 + seed.y * 30.0) / -mv.z;
        vA = uAmt * smoothstep(5.0, 0.0, y) * smoothstep(-1.0, 0.0, y); }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); if (d > .5 || vA < .01) discard; gl_FragColor = vec4(vec3(1.0, .74, .3) * pow(1.0 - d * 2.0, 1.5) * vA, 1.0); }',
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  return points;
}

export { INK, LAPIS };
