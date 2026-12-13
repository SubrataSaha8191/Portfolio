// The places of the story: an old desert city, drawn in the same ink as the wanderer.
import * as THREE from 'three';
import { EMBER, INK, ink, lined, NOISE, PAPER, shared } from './ink';
import { createHero } from './hero';

const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const INDIGO = 0x2b2a4a, SAND = 0xd8bd93, CLAY = 0xb8674a, DUSK = 0xe9a56a;

// ── scenery ─────────────────────────────────────────────────
// painted sky: a flat colour, brushed cloud streaks and a hatched sun
function sky(top, low, stroke, sun = [0.62, 0.62], sunColour = EMBER) {
  const material = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: {
      uPx: shared.uPx, uTime: shared.uTime, uView: { value: new THREE.Vector2(1, 1) }, uShift: { value: new THREE.Vector2() },
      uTop: { value: new THREE.Color(top) }, uLow: { value: new THREE.Color(low) }, uStroke: { value: new THREE.Color(stroke) },
      uSun: { value: new THREE.Vector2(...sun) }, uSunColour: { value: new THREE.Color(sunColour) }, uInk: { value: new THREE.Color(INK) },
    },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform vec3 uTop, uLow, uStroke, uSunColour, uInk; uniform vec2 uView, uSun, uShift; uniform float uPx, uTime;
      ${NOISE}
      void main(){
        vec2 uv = gl_FragCoord.xy / uView;
        float asp = uView.x / uView.y;
        vec3 col = mix(uLow, uTop, smoothstep(.18, .86, uv.y + (noise(vec2(uv.x * 3.0, 1.0)) - .5) * .12));
        vec2 q = vec2((uv.x - uSun.x - uShift.x) * asp, uv.y - uSun.y - uShift.y);
        float d = length(q), R = .2;
        float disc = step(d, R);
        col = mix(col, uSunColour, disc);
        col = mix(col, uInk, disc * step(.55, fract(d * 90.0)) * smoothstep(R * .2, R, q.x - q.y + .03) * .5);
        col = mix(col, uInk, step(abs(d - R), .0022));
        col = mix(col, uSunColour, step(abs(d - R * 1.22 - .004 * sin(uTime)), .0014) + step(abs(d - R * 1.48), .0008));
        float lane = (uv.y + sin(uv.x * 3.0 + 1.0) * .025) * 62.0;
        float brush = step(.66, noise(vec2(uv.x * 4.0 + floor(lane) * 3.7 - uTime * .025, floor(lane)))) * step(abs(fract(lane) - .5), .2);
        col = mix(col, uStroke, brush * smoothstep(.34, .7, uv.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  quad.renderOrder = -10;
  return quad;
}

const mesh = (geometry, material, width = 2, edges = 30) => {
  const m = new THREE.Mesh(geometry, material);
  if (width) lined(m, width);
  if (edges) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, edges), new THREE.LineBasicMaterial({ color: INK })));
  return m;
};
const at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
const box = (w, h, d, material, edges = 30) => mesh(new THREE.BoxGeometry(w, h, d), material, 0, edges);
const stone = (colour = SAND, extra) => ink(colour, { gap: 4.4, angle: 1.5, grain: 0.3, far: 120, fog: DUSK, ...extra });

// a row of arches standing under a deck
function arcade(spans, width, height, material) {
  const shape = new THREE.Shape();
  const total = spans * width;
  shape.moveTo(0, 0);
  for (let i = 0; i < spans; i++) {
    const x = i * width, r = width * 0.36, cx = x + width / 2, spring = height - r - 1.1;
    shape.lineTo(cx - r, 0);
    shape.lineTo(cx - r, spring);
    shape.absarc(cx, spring, r, Math.PI, 0, true);
    shape.lineTo(cx + r, 0);
    shape.lineTo(x + width, 0);
  }
  shape.lineTo(total, height);
  shape.lineTo(0, height);
  return mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false, curveSegments: 14 }), material, 0, 30);
}

// a far-off city: domes, stepped towers and needles
function city(scene, { z, y, spread, count, seed, colour, fog }) {
  const rnd = seeded(seed);
  const m = ink(colour, { gap: 3.6, far: 260, fog, angle: 1.55 });
  for (let i = 0; i < count; i++) {
    const x = (rnd() - 0.5) * spread, zz = z - rnd() * 30, h = 3 + rnd() * 13, w = 1.6 + rnd() * 3;
    const kind = rnd();
    const tower = new THREE.Group();
    tower.add(at(box(w, h, w, m), 0, h / 2, 0));
    if (kind < 0.35) tower.add(at(mesh(new THREE.SphereGeometry(w * 0.62, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, 1.6, 0), 0, h, 0));
    else if (kind < 0.6) tower.add(at(mesh(new THREE.ConeGeometry(w * 0.72, w * 2.4, 4), m, 0, 20), 0, h + w * 1.2, 0, Math.PI / 4));
    else for (let k = 1; k < 4; k++) tower.add(at(box(w * (1 - k * 0.22), 0.9, w * (1 - k * 0.22), m), 0, h + k * 0.9 - 0.45, 0));
    // rows of dark windows on the faces we see
    const dark = new THREE.MeshBasicMaterial({ color: 0x2b1d33 });
    for (let k = 1.2; k < h - 0.8; k += 1.7) {
      for (const dx of [-0.24, 0.24]) if (rnd() > 0.3) tower.add(at(new THREE.Mesh(new THREE.PlaneGeometry(w * 0.13, 0.75), dark), dx * w, k, w / 2 + 0.02));
    }
    scene.add(at(tower, x, y, zz, (rnd() - 0.5) * 0.5));
  }
}

function birds(scene, count, seed) {
  const rnd = seeded(seed);
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.5, 0.06, -0.14, -0.08, -0.02, -0.12, 0, 0, 0, 0.08, -0.02, -0.12, 0.5, 0.06, -0.14], 3));
  const material = new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide });
  const flock = Array.from({ length: count }, () => {
    const b = new THREE.Mesh(shape, material);
    b.frustumCulled = false;
    scene.add(b);
    return { b, r: 5 + rnd() * 14, a: rnd() * 6.3, h: rnd() * 5, s: 0.16 + rnd() * 0.22 };
  });
  return (time, cx, cy, cz) => {
    for (const f of flock) {
      const a = f.a + time * f.s;
      f.b.position.set(cx + Math.cos(a) * f.r, cy + f.h + Math.sin(a * 2.3) * 0.6, cz + Math.sin(a) * f.r * 0.6);
      f.b.rotation.y = -a;
      f.b.scale.set(1, Math.sin(time * 9 + f.a * 3) * 3, 1);
    }
  };
}

// long pennants that ripple in the wind
function pennant(colour, length = 2.4) {
  const g = new THREE.PlaneGeometry(length, 0.55, 18, 2).translate(length / 2, 0, 0);
  const rest = g.attributes.position.array.slice();
  const m = new THREE.Mesh(g, ink(colour, { side: THREE.DoubleSide, gap: 4, fog: DUSK }));
  lined(m, 1.6);
  m.frustumCulled = false;
  return {
    m,
    wave(time, phase) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = rest[i * 3], k = x / length;
        p.setXYZ(i, x, rest[i * 3 + 1] * (1 - k * 0.8) + Math.sin(time * 5 - x * 2.6 + phase) * 0.14 * k - k * k * 0.25, Math.cos(time * 4 - x * 2 + phase) * 0.2 * k);
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    },
  };
}

const paving = (fog) => new THREE.ShaderMaterial({
  uniforms: { uFog: { value: new THREE.Color(fog) }, uPaper: { value: new THREE.Color(SAND) }, uInk: { value: new THREE.Color(INK) } },
  vertexShader: 'varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 v = viewMatrix * w; vD = -v.z; gl_Position = projectionMatrix * v; }',
  fragmentShader: `uniform vec3 uFog, uPaper, uInk; varying vec3 vW; varying float vD; ${NOISE}
    void main(){
      vec2 g = vec2(vW.x / 1.5 + step(.5, fract(vW.z / 2.4)) * .5, vW.z / 1.2);
      vec2 d = abs(fract(g) - .5);
      float w = .012 + vD * .0004;
      float line = max(step(.5 - w, d.x), step(.5 - w * 1.2, d.y)) * step(.3, noise(vW.xz * 2.4));
      float scratch = step(.8, noise(vec2(vW.x * 9.0, vW.z * 1.4))) * step(.6, noise(vW.xz * 1.1));
      vec3 col = mix(uPaper, uInk, max(line, scratch * .7));
      gl_FragColor = vec4(mix(col, uFog, smoothstep(30.0, 90.0, vD)), 1.0);
    }`,
});

// hatched pool of shade under his feet
function shade() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPx: shared.uPx, uInk: { value: new THREE.Color(INK) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uInk; uniform float uPx; varying vec2 vUv;
      void main(){
        float fade = 1.0 - length(vUv);
        if (step(abs(fract(gl_FragCoord.y / uPx / 3.4) - .5), fade * .75) * step(.02, fade) < .5) discard;
        gl_FragColor = vec4(uInk, 1.0);
      }`,
  }));
  m.position.y = 0.012;
  return m;
}

// a camera that follows a list of [progress, x, y, z, lookX, lookY, lookZ] keys
function shot(camera, keys, p, ox = 0, oy = 0, oz = 0) {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], t = smooth(a[0], b[0], p);
  const v = a.map((n, k) => lerp(n, b[k], t));
  camera.position.set(ox + v[1], oy + v[2], oz + v[3]);
  return V(ox + v[4], oy + v[5], oz + v[6]);
}

const stage = (body, fov = 36) => {
  const scene = new THREE.Scene();
  const hero = createHero(body, scene, { fog: DUSK });
  // the wanderer is the part allowed to step outside the frame
  hero.group.userData.hero = hero.cloak.userData.hero = true;
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 600);
  return { scene, hero, camera };
};
// swing the whole camera a little with the mouse, around what it looks at
const lean = (camera, target, mx, my, amount = 1) => {
  const d = camera.position.clone().sub(target);
  d.applyAxisAngle(V(0, 1, 0), mx * 0.2 * amount);
  camera.position.copy(target).add(d);
  camera.position.y -= my * 0.14 * amount * d.length() * 0.3;
  camera.lookAt(target);
};

// ── the places ──────────────────────────────────────────────
export const SETS = {
  // walking the deck of an old aqueduct
  aqueduct(body) {
    const { scene, hero, camera } = stage(body);
    const sun = sky(0x2b2a4a, DUSK, 0x171530, [0.66, 0.6]);
    scene.add(sun);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(160, 3.4).rotateX(-Math.PI / 2), paving(DUSK));
    scene.add(deck);
    const m = stone();
    for (const z of [-1.95, 1.55]) scene.add(at(box(160, 0.3, 0.42, m), 0, -0.16, z + 0.2));
    scene.add(at(arcade(22, 6.4, 11, stone(CLAY)), -70, -11.3, 0.7));
    const rnd = seeded(3);
    for (let x = -30; x < 44; x += 3.1) if (rnd() > 0.25) scene.add(at(box(0.6 + rnd() * 0.5, 0.35 + rnd() * 0.45, 0.4, m), x, 0.2, -1.75, (rnd() - 0.5) * 0.3));
    const flags = [-9, 2, 13, 24].map((x, i) => {
      scene.add(at(box(0.11, 3.6, 0.11, ink(0x6a3b2c, { fog: DUSK })), x, 1.8, -1.9));
      const f = pennant(i % 2 ? EMBER : INDIGO);
      f.m.position.set(x + 0.05, 3.3, -1.9);
      scene.add(f.m);
      return f;
    });
    city(scene, { z: -55, y: -14, spread: 150, count: 34, seed: 5, colour: 0x8a5a68, fog: DUSK });
    city(scene, { z: -105, y: -14, spread: 260, count: 30, seed: 9, colour: 0xc08478, fog: DUSK });
    const flock = birds(scene, 11, 17);
    const under = shade();
    scene.add(under);
    let was = 0, x = -6;
    return {
      scene, camera,
      update({ time, dt, p }) {
        x = lerp(-7, 9, smooth(0, 1, p));
        const moving = dt > 0 ? Math.abs(x - was) / dt : 0;
        was = x;
        hero.group.position.set(x, 0, 0);
        hero.group.rotation.y = Math.PI / 2;
        this.speed = lerp(this.speed ?? 0, Math.min(moving, 2), 0.12);
        hero.update(dt, time, { speed: Math.max(this.speed, 0.85), wind: 0.55 });
        under.position.set(x, 0.012, 0);
        flags.forEach((f, i) => f.wave(time, i * 2));
        flock(time, x, 6, -26);
      },
      view({ p, mx, my, view }) {
        if (view === 'face') {
          const head = hero.head();
          camera.position.set(head.x + 0.5, head.y - 0.05, head.z + 0.22);
          return lean(camera, V(head.x, head.y + 0.015, head.z), mx, my, 0.5);
        }
        if (view === 'boots') {
          camera.position.set(x + 0.6, 0.34, 1.35);
          return lean(camera, V(x + 0.05, 0.24, 0), mx, my, 0.4);
        }
        // side on and wide, close beside him, round to the front, then behind
        const target = shot(camera, [
          [0, -0.4, 1.55, 7.4, 0.2, 1.35, 0],
          [0.3, 0.5, 1.35, 4.2, 0.3, 1.15, 0],
          [0.46, 1.02, 1.56, 0.5, 0, 1.63, 0.02],
          [0.57, 0.86, 1.6, 0.42, 0, 1.64, 0.02],
          [0.76, 3.1, 0.55, 0.9, 0, 1.3, 0],
          [1, -3.9, 2.5, 1.1, 3, 1.0, 0],
        ], p, x, 0, 0);
        sun.material.uniforms.uShift.value.set(-mx * 0.02, my * 0.015);
        lean(camera, target, mx, my);
      },
    };
  },

  // crouched on a beam at the top of a spire, then the dive
  spire(body) {
    const { scene, hero, camera } = stage(body, 42);
    scene.add(sky(0x191733, 0xd9785a, 0x0f0d22, [0.36, 0.56], 0xf2c07a));
    const m = stone(CLAY), wood = ink(0x7a4a33, { fog: DUSK, grain: 0.5, angle: 0.05 });
    const tower = new THREE.Group();
    tower.add(at(mesh(new THREE.CylinderGeometry(2.1, 2.6, 46, 12), m, 0, 20), 0, -23.4, -3.4));
    tower.add(at(mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.5, 12), stone(), 0, 20), 0, -0.55, -3.4));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      tower.add(at(box(0.55, 0.9 + (i % 3) * 0.4, 0.55, stone()), Math.sin(a) * 2.25, 0.1, -3.4 + Math.cos(a) * 2.25 * (Math.cos(a) > 0.7 ? 0.7 : 1), a));
    }
    scene.add(tower);
    scene.add(at(box(0.42, 0.26, 3.4, wood), 0, -0.14, -0.9));
    city(scene, { z: -16, y: -40, spread: 110, count: 46, seed: 23, colour: 0x7a4a63, fog: 0xd9785a });
    city(scene, { z: 34, y: -46, spread: 130, count: 40, seed: 29, colour: 0x5a3a5a, fog: 0xd9785a });
    city(scene, { z: -75, y: -36, spread: 240, count: 34, seed: 31, colour: 0xc08478, fog: 0xd9785a });
    const flock = birds(scene, 14, 41);
    let dive = 0;
    return {
      scene, camera,
      update({ time, dt, p }) {
        dive = smooth(0.7, 0.99, p);
        const fall = smooth(0.74, 1, p);
        const leap = smooth(0.7, 0.8, p);
        hero.group.position.set(0, 0.0 + Math.sin(leap * Math.PI) * 0.9 - fall * fall * 16, 0.55 + leap * 1.2 + fall * 2.4);
        hero.group.rotation.set(leap * 1.25 + fall * 0.9, 0, 0);
        hero.update(dt, time, { wind: 0.8, crouch: 1 - leap, spread: leap, dive: fall });
        flock(time, 0, -3, -8);
      },
      view({ p, mx, my, view }) {
        if (view === 'face') {
          const head = hero.head();
          camera.position.set(head.x + 0.16, head.y - 0.09, head.z + 0.52);
          return lean(camera, V(head.x, head.y + 0.015, head.z), mx, my, 0.5);
        }
        const y = hero.group.position.y;
        const target = shot(camera, [
          [0, -3.6, 0.25, 2.6, 0, 0.7, 0.3],
          [0.28, -0.9, 0.5, 3.6, 0, 0.8, 0.4],
          [0.5, 2.9, 1.5, 1.9, 0, 0.75, 0.4],
          [0.7, 2.6, 2.6, -2.6, 0, 0.3, 1.6],
          [1, 2.6, 2.6, -2.6, 0, 0.3, 1.6],
        ], p);
        const chase = smooth(0.73, 0.88, p);
        const here = hero.group.position;
        camera.position.lerp(V(here.x + 1.9, here.y + 3.1, here.z - 1.3), chase);
        target.lerp(V(here.x, here.y + 0.2, here.z + 0.9), chase);
        lean(camera, target, mx, my);
      },
    };
  },

  // he lands in a court where giant rings turn around a door of light
  court(body) {
    const { scene, hero, camera } = stage(body, 40);
    scene.add(sky(INDIGO, DUSK, 0x171530, [0.5, 0.52], 0xf7d9a0));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), paving(DUSK));
    scene.add(floor);
    const bronze = ink(0xb0834a, { gap: 3.6, fog: DUSK, grain: 0.3 });
    const centre = new THREE.Group();
    centre.position.set(0, 5.4, -14);
    const rings = [5.2, 4.2, 3.2].map((r, i) => {
      const ring = new THREE.Group();
      ring.add(mesh(new THREE.TorusGeometry(r, 0.26 - i * 0.04, 8, 72), bronze, 2, 0));
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        ring.add(at(box(0.34, 0.34, 0.62, stone()), Math.cos(a) * r, Math.sin(a) * r, 0));
      }
      centre.add(ring);
      return ring;
    });
    scene.add(centre);
    const door = new THREE.Mesh(new THREE.CircleGeometry(2.3, 48), ink(EMBER, { gap: 5, shade: 0.12, angle: 0.02 }));
    scene.add(at(door, 0, 5.4, -15.4));
    for (let i = 0; i < 9; i++) scene.add(at(box(13 - i * 0.8, 0.24, 0.9, stone()), 0, 0.12 + i * 0.24, -9 - i * 0.6));
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const c = mesh(new THREE.CylinderGeometry(0.52, 0.66, 9, 14), stone(), 2, 40);
      scene.add(at(c, s * (6.4 + (i % 2) * 0.4), 4.5, 6 - i * 4));
      scene.add(at(box(1.6, 0.5, 1.6, stone()), s * (6.4 + (i % 2) * 0.4), 9.2, 6 - i * 4));
    }
    city(scene, { z: -52, y: -2, spread: 120, count: 22, seed: 51, colour: 0x8a5a68, fog: DUSK });
    const under = shade();
    scene.add(under);
    let was = 0;
    return {
      scene, camera,
      update({ time, dt, p, hold }) {
        const rise = smooth(0.08, 0.32, p), z = lerp(2, -7.6, smooth(0.34, 0.96, p));
        const moving = dt > 0 ? Math.abs(z - was) / dt : 0;
        was = z;
        this.speed = lerp(this.speed ?? 0, Math.min(moving, 2), 0.15);
        hero.group.position.set(0, 0, z);
        hero.group.rotation.y = Math.PI;
        hero.update(dt, time, { crouch: 1 - rise, speed: p > 0.34 ? Math.max(this.speed, 0.7) : 0, wind: 0.35 + (1 - rise) * 0.9 });
        under.position.set(0, 0.012, z);
        const open = Math.max(hold, smooth(0.3, 0.8, p));
        rings.forEach((r, i) => {
          r.rotation.y = Math.sin(time * 0.35 + i * 2) * 0.5 * (1 - open);
          r.rotation.x = Math.cos(time * 0.3 + i) * 0.45 * (1 - open) + i * 0.02;
          r.rotation.z = time * (i % 2 ? -0.12 : 0.1) + open * (i + 1);
        });
      },
      view({ p, mx, my, view }) {
        const z = hero.group.position.z;
        if (view === 'face') {
          const head = hero.head();
          camera.position.set(head.x - 0.2, head.y - 0.07, head.z - 0.52);
          return lean(camera, V(head.x, head.y + 0.015, head.z), mx, my, 0.5);
        }
        const target = shot(camera, [
          [0, 0.7, 0.45, -1.5, -0.05, 1.05, 2],
          [0.3, 3.4, 1.2, 3.4, 0, 1.4, 0.5],
          [0.55, 1.1, 2.0, 5.5, 0, 2.4, -6],
          [1, 0, 2.6, 2.2, 0, 4.6, -14],
        ], p);
        if (p > 0.5) { camera.position.z += z * smooth(0.5, 0.75, p); }
        lean(camera, target, mx, my);
      },
    };
  },

  // the top of the last temple at daybreak
  summit(body) {
    const { scene, hero, camera } = stage(body, 38);
    const sun = sky(0x4a3a6a, 0xf5c27a, 0x2b2145, [0.5, 0.42], 0xfbe3ae);
    scene.add(sun);
    for (let i = 0; i < 6; i++) scene.add(at(box(5 + i * 2.2, 0.55, 5 + i * 1.6, stone()), 0, -0.28 - i * 0.55, -0.4));
    const flags = [-2.9, 2.9].map((x, i) => {
      scene.add(at(box(0.12, 4.2, 0.12, ink(0x6a3b2c, { fog: DUSK })), x, 2.1, -2.4));
      const f = pennant(i ? INDIGO : EMBER, 2.8);
      f.m.position.set(x, 3.9, -2.4);
      scene.add(f.m);
      return f;
    });
    city(scene, { z: -42, y: -22, spread: 130, count: 40, seed: 61, colour: 0x8a5a68, fog: 0xf5c27a });
    city(scene, { z: -90, y: -20, spread: 250, count: 30, seed: 67, colour: 0xd09a80, fog: 0xf5c27a });
    const flock = birds(scene, 16, 71);
    return {
      scene, camera,
      update({ time, dt }) {
        hero.group.position.set(0, 0, 0);
        hero.group.rotation.y = Math.sin(time * 0.2) * 0.06;
        hero.update(dt, time, { wind: 1 });
        flags.forEach((f, i) => f.wave(time, i * 3));
        flock(time, 0, 2, -24);
      },
      view({ p, mx, my }) {
        const target = shot(camera, [
          [0, 1.6, 0.5, 2.6, 0, 1.5, 0],
          [0.45, -1.2, 1.1, 4.4, 0, 1.3, 0],
          [1, 0, 1.9, 6.6, 0, 0.9, 0],
        ], p);
        // leave the lower part of the picture for the card
        if (camera.aspect < 0.9) target.y -= 0.5;
        sun.material.uniforms.uShift.value.set(-mx * 0.02, my * 0.015);
        lean(camera, target, mx, my);
      },
    };
  },
};

export { clamp, lerp, smooth, seeded, sky, stage, lean, stone, mesh, at, box, paving, shade, PAPER };
