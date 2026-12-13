// The sealed wall. A click sends his fist at it; the stones break away and the fire behind shows through.
import * as THREE from 'three';
import { EMBER, ink, lined, NOISE, shared } from './ink';
import { at, box, clamp, lerp, mesh, paving, seeded, shade, smooth, stage, stone } from './sets';

const W = 14, H = 8, D = 0.5;

// a rectangle divided into irregular stones, each cut back by the bisectors with its neighbours
function cells(rnd) {
  const seeds = [];
  const cols = 14, rows = 8;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) seeds.push([-W / 2 + ((c + 0.2 + rnd() * 0.6) * W) / cols, ((r + 0.25 + rnd() * 0.5) * H) / rows]);
  return seeds.map(([x, y]) => {
    let poly = [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]];
    for (const [ox, oy] of seeds) {
      if ((ox === x && oy === y) || Math.hypot(ox - x, oy - y) > 2.6) continue;
      const nx = ox - x, ny = oy - y, mx = (x + ox) / 2, my = (y + oy) / 2;
      const side = ([px, py]) => (px - mx) * nx + (py - my) * ny;
      const next = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length], sa = side(a), sb = side(b);
        if (sa <= 0) next.push(a);
        if (sa * sb < 0) next.push([a[0] + ((b[0] - a[0]) * sa) / (sa - sb), a[1] + ((b[1] - a[1]) * sa) / (sa - sb)]);
      });
      poly = next;
    }
    return { poly, cx: poly.reduce((s, q) => s + q[0], 0) / poly.length, cy: poly.reduce((s, q) => s + q[1], 0) / poly.length };
  });
}

// the carved disc that marks a seal
function emblem(mark) {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const g = c.getContext('2d');
  g.fillStyle = '#120d16';
  g.beginPath(); g.arc(128, 128, 124, 0, 6.5); g.fill();
  g.fillStyle = '#f2ead9';
  g.beginPath(); g.arc(128, 128, 112, 0, 6.5); g.fill();
  g.strokeStyle = '#120d16'; g.lineWidth = 6;
  g.beginPath(); g.arc(128, 128, 90, 0, 6.5); g.stroke();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); g.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); g.stroke(); }
  g.fillStyle = '#d8461c';
  g.font = "400 120px 'Yuji Syuku', serif";
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(mark, 128, 134);
  return new THREE.CanvasTexture(c);
}

// seals: [{ x, y, mark }]
export function createVault(body, seals, { tone = 0xd8bd93, fire = EMBER, onStrike, onBreak }) {
  const { scene, hero, camera } = stage(body, 40);
  const rnd = seeded(71);

  // the furnace behind
  const furnace = new THREE.Mesh(new THREE.PlaneGeometry(W + 10, H + 8), new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uFire: { value: new THREE.Color(fire) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; uniform vec3 uFire; varying vec2 vUv; ${NOISE}
      void main(){
        vec2 p = (vUv - .5) * vec2(2.2, 1.6);
        float a = atan(p.y, p.x), r = length(p);
        float ray = step(.5, noise(vec2(a * 14.0, uTime * 1.4))) * smoothstep(.05, .4, r);
        float n = noise(vec2(a * 5.0, r * 7.0 - uTime * 2.0));
        vec3 col = mix(uFire, vec3(1.0, .84, .42), step(.55, n + (.45 - r)));
        col = mix(col, vec3(.07, .05, .09), ray * step(.3, r));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  scene.add(at(furnace, 0, H / 2, -1.7));

  const faces = stone(tone, { fog: 0x2b2a4a, far: 60 });
  const edges = stone(0x8a6450, { fog: 0x2b2a4a, shade: 0.25 });
  const blocks = cells(rnd).map(({ poly, cx, cy }) => {
    const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2((x - cx) * 0.985, (y - cy) * 0.985)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false }).translate(0, 0, -D / 2);
    const m = new THREE.Mesh(g, [faces, edges]);
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: 0x120d16 })));
    m.position.set(cx, cy, (rnd() - 0.5) * 0.08);
    scene.add(m);
    return { m, cx, cy, home: m.position.clone(), loose: false, v: new THREE.Vector3(), w: new THREE.Vector3() };
  });

  // the rest of the hall
  const frame = stone(0xb8674a, { fog: 0x2b2a4a });
  scene.add(at(box(W + 3, 0.8, 1.3, frame), 0, H + 0.4, 0), at(box(W + 8, 7, 0.8, edges), 0, H + 4.2, -0.3));
  for (const s of [-1, 1]) {
    scene.add(at(box(5, H + 2, 0.8, edges), s * (W / 2 + 2.6), H / 2, -0.3));
    scene.add(at(mesh(new THREE.CylinderGeometry(0.62, 0.76, H, 14), stone(), 2, 40), s * (W / 2 - 0.2), H / 2, 1));
    scene.add(at(box(1.9, 0.5, 1.9, frame), s * (W / 2 - 0.2), H - 0.05, 1));
  }
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(40, 26).rotateX(-Math.PI / 2).translate(0, 0, 10), paving(0x2b2a4a)));

  const marks = seals.map((s) => {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.72, 48), new THREE.MeshBasicMaterial({ map: emblem(s.mark), transparent: true }));
    disc.position.set(s.x, s.y, D / 2 + 0.1);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.035, 8, 48), ink(EMBER, { gap: 3 }));
    ring.position.copy(disc.position);
    lined(ring, 1.6);
    scene.add(disc, ring);
    return { disc, ring };
  });

  const chips = Array.from({ length: 90 }, () => {
    const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.05 + rnd() * 0.1), edges);
    m.visible = false;
    scene.add(m);
    return { m, v: new THREE.Vector3(), life: 0 };
  });
  const shock = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0, depthWrite: false }));
  scene.add(shock);
  const under = shade();
  scene.add(under);

  // over his shoulder: large in the foreground, the wall beyond
  let home = -1.85;
  hero.group.position.set(home, 0, 6.5);
  hero.group.rotation.y = Math.PI * 0.86;

  const opened = new Set();
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -D / 2), point = new THREE.Vector3();
  let chipAt = 0, blow = 3, quake = 0, goalX = -1.85, pending = null;

  const burst = (x, y, radius) => {
    for (const b of blocks) {
      if (b.loose) continue;
      const dx = b.cx - x, dy = b.cy - y, d = Math.hypot(dx, dy);
      if (d > radius) continue;
      const k = 1 - d / (radius + 0.4);
      b.loose = true;
      b.v.set(dx * 1.8 + (rnd() - 0.5), dy * 1.4 + rnd() * 2.4, 2 + k * 6 + rnd() * 2);
      b.w.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(9);
    }
    for (let i = 0; i < 45; i++) {
      const c = chips[chipAt++ % chips.length];
      c.m.visible = true;
      c.m.position.set(x, y, 0.4);
      c.v.set((rnd() - 0.5) * 9, (rnd() - 0.3) * 8, 1 + rnd() * 7);
      c.life = 1.5 + rnd();
    }
    shock.position.set(x, y, D / 2 + 0.3);
    blow = 0;
    quake = 0.3;
  };

  const strike = (x, y, seal) => {
    point.set(x, y, D / 2);
    if (!hero.punch(point)) return false;
    pending = { x, y, seal };
    goalX = clamp(x * 0.3 + home + 0.3, home - 0.7, home + 1.8);
    onStrike?.();
    return true;
  };
  const sealNear = (x, y) => seals.findIndex((s, i) => !opened.has(i) && Math.hypot(s.x - x, s.y - y) < 1.2);

  return {
    scene, camera,
    open(i) {
      if (opened.has(i)) { onBreak?.(i); return; }
      strike(seals[i].x, seals[i].y, i);
    },
    // ndc: where on the picture the visitor clicked
    hit(ndc) {
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, point)) return;
      const x = clamp(point.x, -W / 2 + 0.5, W / 2 - 0.5), y = clamp(point.y, 0.7, H - 0.6);
      const i = sealNear(x, y);
      if (i >= 0) strike(seals[i].x, seals[i].y, i); else strike(x, y, -1);
    },
    update({ time, dt }) {
      const x = hero.group.position.x;
      const next = lerp(x, goalX, 1 - Math.exp(-dt * 7));
      const speed = dt > 0 ? Math.abs(next - x) / dt : 0;
      hero.group.position.x = next;
      under.position.set(next, 0.012, 6.5);
      if (hero.update(dt, time, { fight: 1, speed: speed > 0.3 ? Math.min(speed * 0.4, 1.4) : 0, wind: 0.3 + quake * 3 }) && pending) {
        const { x: px, y: py, seal } = pending;
        pending = null;
        if (seal >= 0) {
          opened.add(seal);
          marks[seal].disc.visible = marks[seal].ring.visible = false;
          burst(px, py, 1.3);
          onBreak?.(seal);
        } else burst(px, py, 0.7);
      }
      for (const b of blocks) {
        if (!b.loose) continue;
        const m = b.m;
        if (m.position.y < -3) { m.visible = false; continue; }
        b.v.y -= 16 * dt;
        m.position.addScaledVector(b.v, dt);
        m.rotation.x += b.w.x * dt; m.rotation.y += b.w.y * dt; m.rotation.z += b.w.z * dt;
      }
      for (const c of chips) {
        if (!c.m.visible) continue;
        c.life -= dt;
        c.v.y -= 12 * dt;
        c.m.position.addScaledVector(c.v, dt);
        c.m.rotation.x += dt * 9;
        if (c.m.position.y < 0.05) { c.m.position.y = 0.05; c.v.multiplyScalar(0.5); c.v.y = Math.abs(c.v.y); }
        if (c.life < 0) c.m.visible = false;
      }
      blow += dt;
      shock.scale.setScalar(0.3 + blow * 8);
      shock.material.opacity = clamp(1 - blow * 3);
      quake *= Math.exp(-dt * 7);
      marks.forEach((s, i) => { s.ring.scale.setScalar(1 + Math.sin(time * 3 + i) * 0.04); s.ring.rotation.z = time * 0.4; });
    },
    view({ p, mx, my }) {
      const narrow = clamp(1.3 - camera.aspect);
      const push = smooth(0, 0.6, p);
      camera.position.set(mx * 1.2 + (rnd() - 0.5) * quake, lerp(1.2, 1.9, push) - my * 0.7 + (rnd() - 0.5) * quake, lerp(13, 11.4, push) + narrow * 9);
      camera.lookAt(mx * 0.3, lerp(3.6, 3.3, push), 0);
      // a narrow screen needs him nearer the middle
      const want = camera.aspect < 0.9 ? -0.55 : -1.85;
      if (want !== home) { goalX += want - home; home = want; hero.group.position.x = goalX; }
      camera.updateMatrixWorld();
    },
  };
}
