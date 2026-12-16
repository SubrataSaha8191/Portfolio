// One renderer, one connected world, many cameras. The frame is a pure function of the story position.
import * as THREE from 'three';
import { createFist } from './fist';
import { shared, trackViews, NOISE, ink, GOLD } from './ink';
import { loadBody } from './build';
import { createPharaoh, HEAD_LAYER } from './pharaoh';
import { fontsReady } from './glyphs';
import { LAYOUT, CORRIDOR_FIRST, buildPlateau, buildCapstone, buildCorridor, buildHall, buildSanctum, createSky, createTorches, createSand, createMotes } from './sets';
import { arsenal, path, projects } from '../../data/content';
import { heroAt, worldAt, SHOTS, shotAt, MARKS } from '../story';

const WIPE = { lines: 1, sand: 2, flash: 3 };
const CUT_SECONDS = 0.5; // a change of shot plays on the clock, so it always finishes, even if the scroll stops

function compositeMaterial() {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, uType: { value: 0 }, uTime: shared.uTime,
      uPower: shared.uPower, uRes: { value: new THREE.Vector2(1, 1) }, uFlash: { value: 0 }, uPx: shared.uPx, uShake: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tA, tB; uniform float uMix, uType, uTime, uPower, uFlash, uPx, uShake; uniform vec2 uRes;
      varying vec2 vUv;
      ${NOISE}
      vec3 grab(sampler2D t, vec2 uv, float ca){
        vec2 d = uv - .5;
        return vec3(texture2D(t, uv + d * ca).r, texture2D(t, uv).g, texture2D(t, uv - d * ca).b);
      }
      void main(){
        vec2 uv = vUv;
        // heat shimmer once he has drunk
        uv.x += sin(uv.y * 60.0 + uTime * 3.0) * .0007 * uPower;
        // the visitor wakes the power: the frame trembles and splits
        uv += (vec2(hash(vec2(floor(uTime * 30.0), 1.7)), hash(vec2(floor(uTime * 30.0), 8.3))) - .5) * uShake * .005;
        float ca = uPower * .0035 + uFlash * .006 + uShake * .005;
        vec3 col = grab(tA, uv, ca);
        if (uMix > 0.0) {
          vec3 b = grab(tB, uv, ca);
          if (uType < .5) col = mix(col, b, step(.5, uMix));
          else if (uType < 1.5) {
            // out through the dark and in again: the two shots are never on screen together, so nothing ghosts
            col = mix(uMix < .5 ? col : b, vec3(.035, .024, .014), 1.0 - smoothstep(0.0, .5, abs(uMix - .5)));
          } else if (uType < 2.5) {
            // sand: grains blow away from the old frame, burning gold at the edge
            // soft drifts of sand, no pixel-sized grains, with a thin warm edge
            vec2 su = uv * vec2(uRes.x / uRes.y, 1.0);
            float n = noise(su * 2.2) * .6 + noise(su * 5.0 + 3.0) * .3 + uv.x * .1;
            float e = uMix * 1.3 - .15;
            float m = smoothstep(n - .04, n + .04, e);
            float burn = 1.0 - smoothstep(0.0, .03, abs(e - n));
            col = mix(col, b, m) + vec3(1.0, .6, .2) * burn * .5;
          } else {
            col = mix(col, b, step(.5, uMix)) + vec3(1.0, .86, .58) * pow(1.0 - abs(uMix * 2.0 - 1.0), 2.0) * 1.5;
          }
        }
        vec2 d = vUv - .5;
        col *= 1.0 - smoothstep(.42, 1.05, length(d * vec2(1.15, 1.0))) * .6;
        col += (hash(vUv * uRes + fract(uTime * 7.0) * 100.0) - .5) * .045;
        col = mix(col, vec3(1.0, .93, .78), uFlash);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// let the page paint and animate between two heavy build steps (the timeout covers a hidden tab, where frames stop)
const breathe = () => new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 120); });

export async function createWorld(canvas, { onProgress = () => {} } = {}) {
  let gl2 = true;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  } catch (err) {
    return null;
  }
  gl2 = renderer.capabilities.isWebGL2;
  renderer.autoClear = true;
  renderer.setClearColor(0x050403, 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  // progress: fonts, the body, then each place as it is built
  let done = 0;
  const steps = 8;
  const tick = (n = 1) => { done += n; onProgress(Math.min(done / steps, 1)); };
  const [gltf] = await Promise.all([
    loadBody((e) => { if (e.total) onProgress(Math.min((done + e.loaded / e.total) / steps, 1)); }),
    fontsReady(),
  ]);
  tick(2);

  const scene = new THREE.Scene();
  const torches = createTorches();
  const sky = createSky();
  scene.add(sky);
  await breathe();
  const plateau = buildPlateau();
  scene.add(plateau);
  // two standing torches at the door
  const pole = ink(0x3e2614, { shade: 0.1 });
  const entrance = [-1, 1].map((s) => {
    const t = torches.add(scene, s * 2.25, 1.75, -1.0, { group: 'entrance', size: 1.1 });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.75, 6).translate(0, -0.875, 0), pole);
    t.holder.add(stick);
    return t;
  });
  // the opening he climbs out of at the summit
  const opening = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050302 }));
  opening.position.set(0, LAYOUT.pyramid.top + 0.02, LAYOUT.pyramid.half);
  plateau.add(opening);
  tick();
  await breathe();
  const corridor = buildCorridor(torches, path);
  scene.add(corridor.group);
  tick();
  await breathe();
  const hall = buildHall(torches, arsenal);
  scene.add(hall.group);
  tick();
  await breathe();
  const sanctum = buildSanctum(torches, projects);
  scene.add(sanctum.group);
  const capstone = buildCapstone();
  scene.add(capstone);
  const sand = createSand();
  scene.add(sand);
  const motes = createMotes();
  scene.add(motes);

  await breathe();
  const hero = createPharaoh(gltf, scene);
  await breathe();
  // the far end of the gallery is dark until the hall is built, so no sky or sand shows through it
  const endCap = new THREE.Mesh(new THREE.PlaneGeometry(LAYOUT.corridor.half * 2 + 0.4, LAYOUT.corridor.wall + 2), new THREE.MeshBasicMaterial({ color: 0x050302 }));
  endCap.position.set(0, (LAYOUT.corridor.wall + 2) / 2 - 0.3, LAYOUT.corridor.z1 - 0.02);
  endCap.rotation.y = Math.PI;
  scene.add(endCap);
  // the last metres of the gallery floor sink into the dark, so the black wall ahead has no lit edge
  const endFade = new THREE.Mesh(new THREE.PlaneGeometry(LAYOUT.corridor.half * 2 + 0.2, 7).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main(){ gl_FragColor = vec4(0.02, 0.012, 0.008, smoothstep(0.0, 0.85, 1.0 - vUv.y)); }',
  }));
  endFade.position.set(0, 0.012, LAYOUT.corridor.z1 - 3.5);
  endFade.renderOrder = 2;
  scene.add(endFade);
  // everything built inside the pyramid is lit by fire alone; the hero's materials follow where he stands
  const markIndoor = (root) => root.traverse((o) => { const m = o.material; if (m?.uniforms?.uIndoor) m.uniforms.uIndoor.value = 1; });
  [corridor.group, hall.group, sanctum.group].forEach(markIndoor);
  const heroMats = [];
  hero.group.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (m?.uniforms?.uIndoor && !heroMats.includes(m)) heroMats.push(m); }); });
  const handTorch = torches.add(scene, 0, 0, 0, { group: 'hand', size: 0.85, mount: 'hand' });
  // the fist round the handle: it rides with the torch, so the hand and the wood can never pass through each other
  const fist = createFist(hero.materials.skin);
  fist.group.position.y = -0.14;
  handTorch.holder.add(fist.group);
  const aura = torches.add(scene, 0, 0, 0, { group: 'aura', mount: 'none', size: 1 });
  // the visitor's own light: an unseen flame that follows the cursor through the dark rooms
  const lamp = torches.add(scene, 0, 0, 0, { group: 'lamp', mount: 'none', size: 0.75 });
  lamp.flame.visible = false; lamp.glow.visible = false;
  aura.flame.visible = false;
  aura.glow.visible = false;
  tick();

  const views = trackViews(scene);
  const camA = new THREE.PerspectiveCamera(45, 1, 0.08, 4200);
  if (location.search.includes("dbg")) window.__giza = { scene, camA, THREE, LAYOUT, renderer };
  const camB = camA.clone();

  // phones: fewer samples and pixels, one fixed sharpness, so they hold their frame rate
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const rtOpts = { samples: gl2 ? (touch ? 2 : 4) : 0, type: THREE.UnsignedByteType, depthBuffer: true };
  const rtA = new THREE.WebGLRenderTarget(1, 1, rtOpts);
  const rtB = new THREE.WebGLRenderTarget(1, 1, rtOpts);
  const composite = compositeMaterial();
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), composite);
  quad.frustumCulled = false;
  const post = new THREE.Scene();
  post.add(quad);
  const orthoCam = new THREE.Camera();

  // ── sizing and quality ───────────────────────────────────
  let quality = 1, sharp = false; // sharp: first person, where only the hands are drawn, so the pixels go to the world
  let width = 1, height = 1;
  let sized = '';
  const resize = () => {
    // the canvas is 100vh, which a phone's address bar does not change; only rebuild the buffers when something really did
    width = canvas.clientWidth || window.innerWidth; height = canvas.clientHeight || window.innerHeight;
    const cap = touch ? 1.25 : sharp ? 2 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, cap) * (sharp && !touch ? Math.max(quality, 0.9) : quality);
    const key = `${width}x${height}@${dpr}`;
    if (key === sized) return;
    sized = key;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    rtA.setSize(w, h); rtB.setSize(w, h);
    shared.uPx.value = dpr;
    composite.uniforms.uRes.value.set(w, h);
    for (const v of views) v.value.set(w, h);
    camA.aspect = camB.aspect = width / height;
  };
  resize();
  const frameTimes = [];
  const adapt = (ms) => {
    frameTimes.push(ms);
    if (frameTimes.length < 50) return;
    const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
    frameTimes.length = 0;
    const floor = touch ? 0.65 : 0.75;
    if (avg > (touch ? 21 : 25) && quality > floor) { quality = Math.max(floor, quality - 0.15); resize(); }
    else if (avg < 13 && quality < 1) { quality = Math.min(1, quality + 0.1); resize(); }
  };

  // ── per frame ────────────────────────────────────────────
  const last = { pos: new THREE.Vector3(0, 0, -30), speed: 0, travel: 0, vel: new THREE.Vector3(), off: 0 };
  const eye = new THREE.Vector3(), eyeOff = new THREE.Vector3(); let eyeSet = false; let carryW = 0; const fistW = new THREE.Vector3(); const torchAx = new THREE.Vector3(), swayE = new THREE.Euler(), swayQ = new THREE.Quaternion(); const pointV = new THREE.Vector3(); // his eyes, steadied the way a walker steadies his gaze
  const h = { p: new THREE.Vector3(), head: new THREE.Vector3(), cup: new THREE.Vector3(), yaw: 0, hand: (side) => hero.hand(side) };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), fwd = new THREE.Vector3();
  const cupRest = hall.cup.position.clone();

  const look = { x: 0, y: 0 };
  // no camera may stand inside stone: hold it within the gallery, the hall and the sanctum
  const { corridor: CO, hall: HA, sanctum: SA } = LAYOUT;
  const confine = (p, at) => {
    if (at >= MARKS.way || at < MARKS.threshold) return p;
    if (p.z > CO.z0 + 0.3 && p.z < CO.z1 && Math.abs(p.x) < CO.half + 2) { p.x = Math.max(-CO.half + 0.18, Math.min(CO.half - 0.18, p.x)); p.y = Math.max(0.25, Math.min(CO.wall - 0.5, p.y)); }
    else if (p.z >= HA.z0 && p.z < HA.z1) { p.x = Math.max(-HA.half + 0.4, Math.min(HA.half - 0.4, p.x)); p.y = Math.max(0.25, Math.min(HA.height - 0.6, p.y)); p.z = Math.max(HA.z0 + 0.3, p.z); }
    else if (p.z >= SA.z0 && p.z < SA.z1) { p.x = Math.max(-SA.half + 0.4, Math.min(SA.half - 0.4, p.x)); p.y = Math.max(0.25, Math.min(SA.height - 0.5, p.y)); p.z = Math.min(SA.z1 - 0.4, p.z); }
    return p;
  };
  const place = (cam, shot, t, heroState) => {
    const v = shot.cam(Math.min(Math.max(t, 0), 1), h);
    if (v.pov) {
      // through his eyes: the head bone, turned by his gaze
      const head = tmp.copy(eye);
      const yaw = heroState.yaw + heroState.gaze;
      fwd.set(Math.sin(yaw) * Math.cos(v.pitch), Math.sin(v.pitch), Math.cos(yaw) * Math.cos(v.pitch));
      cam.position.copy(head).addScaledVector(fwd, 0.16).add(tmp2.set(0, 0.07, 0));
      cam.lookAt(tmp2.copy(cam.position).add(fwd));
      cam.layers.disable(HEAD_LAYER);
      // through his eyes the visitor turns his head
      cam.rotateY(-look.x * 0.3); cam.rotateX(look.y * 0.16);
    } else {
      cam.position.copy(confine(v.pos, shot.at));
      cam.lookAt(v.look);
      cam.rotateY(-look.x * 0.06); cam.rotateX(look.y * 0.035); // a director's camera, nudged by the cursor
      cam.layers.enable(HEAD_LAYER);
    }
    cam.fov = v.fov ?? 45;
    cam.updateProjectionMatrix();
  };

  // a torch catches when the fire running along its channel reaches it
  const igniteAlong = (lights, front, from, to) => {
    const fz = from + (to - from) * front;
    for (const t of lights) t.heat = front > 0 ? Math.min(Math.max((fz - t.holder.position.z + 0.3) * 1.6, 0), 1) : 0;
  };

  const ndc = new THREE.Vector3(), carry = new THREE.Vector3(), Y_UP = new THREE.Vector3(0, 1, 0);
  const sway = { v: new THREE.Vector3(), s: new THREE.Vector3(), last: new THREE.Vector3() };
  const cut = { shot: -1, from: null, t: 0 };
  function frame(s, dt, time, { still = false, pointer = null, charge = 0 } = {}) {
    look.x = pointer && !still ? pointer.x : 0; look.y = pointer && !still ? pointer.y : 0;
    shared.uTime.value = still ? 0 : time;
    const hs = heroAt(s), ws = worldAt(s);

    // what is drawn at all
    plateau.visible = ws.show.plateau; sky.visible = ws.show.plateau;
    corridor.group.visible = s > 6 && ws.show.corridor;
    endCap.visible = endFade.visible = corridor.group.visible && !ws.show.hall; // nothing beyond the gallery until the hall exists
    hall.group.visible = ws.show.hall;
    sanctum.group.visible = ws.show.sanctum;
    capstone.visible = ws.show.capstone;
    sand.visible = ws.show.sand;
    entrance.forEach((t) => { t.holder.visible = ws.show.plateau || s < 10; });

    // the body
    hero.group.position.copy(hs.pos);
    const moved = tmp.copy(hs.pos).sub(last.pos);
    moved.y = 0;
    const jump = moved.length() > 3;
    const raw = jump || !hs.walking ? 0 : moved.length() / Math.max(dt, 1e-3);
    last.speed += (Math.min(raw, 3) - last.speed) * (1 - Math.exp(-dt * 4)); // calm: one flick of the wheel is not a sprint
    const ds = moved.length();
    // a man walks the way he is going: when the path slides him sideways (to the pole, to the basin),
    // his body turns into the step instead of crabbing; scrolling back he walks backwards, still facing on
    if (jump || still) { last.vel.set(0, 0, 0); last.off = 0; }
    else if (dt > 0) {
      last.vel.lerp(tmp2.copy(moved).divideScalar(Math.max(dt, 1e-3)), 1 - Math.exp(-dt * 5));
      let want = 0;
      const v = last.vel.length();
      if (hs.walking && v > 0.05) {
        const fx = Math.sin(hs.yaw), fz = Math.cos(hs.yaw);
        const back = last.vel.x * fx + last.vel.z * fz < 0 ? -1 : 1;
        let a = Math.atan2(last.vel.x * back, last.vel.z * back) - hs.yaw;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        const k = Math.min(Math.max((v - 0.12) / 0.45, 0), 1);
        want = Math.max(-1.05, Math.min(1.05, a)) * k * k * (3 - 2 * k);
      }
      last.off += (want - last.off) * (1 - Math.exp(-dt * 3));
    }
    const bodyYaw = hs.yaw + last.off;
    hero.group.rotation.y = bodyYaw;
    // the walk follows the distance covered; it runs backwards only when he is clearly going backwards
    const along = moved.x * Math.sin(bodyYaw) + moved.z * Math.cos(bodyYaw);
    if (!jump && hs.walking) last.travel += ds * (along < -0.3 * ds ? -1 : 1);
    last.pos.copy(hs.pos);
    if (jump) hero.reset();
    // indoors is where he is, not where the story's chapter starts
    const indoor = ws.region === 'summit' ? 0 : Math.min(Math.max((hs.pos.z + 0.4) / 2.4, 0), 1);
    heroMats.forEach((m) => { m.uniforms.uIndoor.value = indoor; });
    shared.uAmbIn.value = ws.ambIn;
    const povNow = SHOTS[shotAt(s)].cam(0, h).pov ? 1 : 0;
    // hold: outside the wind rises, inside the fire roars, after the cup the power answers
    const mode = indoor < 0.5 ? 'wind' : ws.power > 0.3 ? 'power' : 'fire';
    if (mode === 'wind') hs.wind = (hs.wind ?? 0.25) + charge * 0.9;
    if (mode === 'power') { hs.eyes = Math.max(hs.eyes ?? 0, ws.power) + charge * 0.9; hs.lift = Math.max(hs.lift ?? 0, charge * 0.35); hero.group.position.y += charge * charge * 0.3; }
    if (!!povNow !== sharp && !still) { sharp = !!povNow; resize(); }
    shared.uDetail.value += ((povNow ? 1 : 0) - shared.uDetail.value) * (still ? 1 : Math.min(dt * 5, 1));
    // through his eyes, the torch is carried low and to the right of what he sees
    // the stela he points at: the one burning in now, else the last one written
    const pointTarget = () => {
      let at = -1;
      ws.reveal.forEach((r, i) => { if (r > 0.02) at = i; });
      return at < 0 ? null : sanctum.stelae[at].holder.localToWorld(pointV.set(0, 1.9, 0));
    };
    // the arm eases between the carried pose and the third-person pose instead of snapping at a cut
    carryW = jump || still ? povNow : carryW + (povNow - carryW) * Math.min(dt * 6, 1);
    let carryAt = null;
    if (carryW > 0.01 && ws.heroTorch > 0.01 && eyeSet) {
      const yaw = hs.yaw + (hs.gaze ?? 0);
      // the torch follows the visitor's cursor a little, the way a hand follows the eye
      const rx = 0.22 + look.x * 0.16, up = -0.15 + look.y * 0.1;
      // measured from where his body is now (eye offset from the body), so a seek cannot leave the hand reaching for an old spot
      carryAt = carry.copy(hs.pos).add(eyeOff).add(tmp2.set(Math.sin(yaw) * 0.66 - Math.cos(yaw) * rx, up, Math.cos(yaw) * 0.66 + Math.sin(yaw) * rx));
    }
    // a flame half a metre from his eyes would fill the frame: in his view it is drawn small, without its halo
    handTorch.glow.visible = !povNow;
    handTorch.flame.scale.set(0.425 * (povNow ? 0.42 : 1), 0.85 * (povNow ? 0.42 : 1), 1);
    hero.update(still ? 0 : Math.min(dt, 0.05), time, { ...hs, gaze: (hs.gaze ?? 0) + (povNow ? 0 : -look.x * 0.35), carryAt, carryW, pointAt: pointTarget(), hideRight: ws.heroTorch > 0.01, travel: last.travel, speed: last.speed, fist: Math.max(ws.heroTorch > 0.01 ? 1 : 0, hs.torch ?? 0, hs.cupHeld ? 1 : 0, hs.grab * 0.4) });

    h.p.copy(hero.group.position);
    hero.head(h.head);
    // the eye keeps the head's height and place but loses the jolt of each footfall
    // smooth only the head's sway about the body, never its travel, so the eye cannot fall behind into the collar
    tmp.copy(h.head).sub(h.p);
    if (!eyeSet || jump || still) { eyeOff.copy(tmp); eyeSet = true; }
    else { const k = 1 - Math.exp(-dt * 8), ky = 1 - Math.exp(-dt * 3.5); eyeOff.x += (tmp.x - eyeOff.x) * k; eyeOff.z += (tmp.z - eyeOff.z) * k; eyeOff.y += (tmp.y - eyeOff.y) * ky; }
    eye.copy(h.p).add(eyeOff);
    h.yaw = hs.yaw;

    // things in his hands
    // the handle sits in his fist: the bowl rides 0.14 m above the grip
    // the torch never leaves his fist: the bowl rides 0.14 m up the torch's own line from the grip
    const tAx = hero.torchAxis(torchAx);
    hero.grip('Right', handTorch.holder.position).addScaledVector(tAx, 0.14);
    handTorch.heat = ws.heroTorch;
    handTorch.holder.visible = ws.heroTorch > 0.01;
    // the torch head lags and swings as the hand moves, then settles
    if (!still && dt > 0) {
      sway.v.copy(handTorch.holder.position).sub(sway.last).divideScalar(Math.max(dt, 1e-3));
      if (sway.v.length() > 6) sway.v.set(0, 0, 0);
      sway.s.lerp(sway.v, 1 - Math.exp(-dt * 6));
    }
    swayE.set(Math.max(-0.4, Math.min(0.4, -sway.s.z * 0.12)), 0, Math.max(-0.4, Math.min(0.4, sway.s.x * 0.12)));
    handTorch.holder.quaternion.setFromUnitVectors(Y_UP, tAx).multiply(swayQ.setFromEuler(swayE));
    sway.last.copy(handTorch.holder.position);
    if (handTorch.holder.visible) { handTorch.holder.updateMatrixWorld(true); fist.update(hero.hand('Right', fistW)); }
    if (hs.cupHeld) {
      // the stem in his right fist; tipped towards him as he drinks
      hero.grip('Right', hall.cup.position).add(tmp.set(0, -0.09, 0));
      // the cup tips its rim towards the end of his muzzle
      const towardFace = tmp2.set(-Math.sin(hs.yaw), 0, -Math.cos(hs.yaw));
      const upAxis = tmp.set(0, 1, 0).addScaledVector(towardFace, 1.8 * hs.drink).normalize();
      hall.cup.quaternion.setFromUnitVectors(Y_UP, upAxis);
    } else { hall.cup.position.copy(cupRest); hall.cup.rotation.set(0, 0, 0); }
    hall.cup.userData.halo.material.uniforms.uAmt.value = s < 27.4 ? 0.8 + Math.sin(time * 2) * 0.15 : 0;
    hall.cup.userData.elixir.visible = s < 27.4;
    h.cup.copy(hall.cup.position);

    // fire
    entrance[1].heat = ws.heat.entrance;
    entrance[0].heat = ws.heat.poleTaken ? 0 : ws.heat.entrance; // he carries this one in
    const cf = ws.heat.corridorFront;
    igniteAlong(corridor.lights, cf, CORRIDOR_FIRST, LAYOUT.corridor.z1);
    corridor.channels.forEach((c) => { c.material.uniforms.uFront.value = cf; });
    hall.basin.heat = ws.heat.basin;
    hall.across.material.uniforms.uFront.value = ws.heat.across;
    hall.channels.forEach((c) => { c.material.uniforms.uFront.value = ws.heat.hallFront; });
    igniteAlong(hall.lights, ws.heat.hallFront, LAYOUT.hall.basin[2] + 0.5, LAYOUT.hall.z1 - 3);
    hall.lights.forEach((t) => { t.heat *= ws.heat.hallBoost; });
    if (mode === 'fire' && charge > 0) for (const t of torches.list) if (t !== lamp && t !== aura) t.heat *= 1 + charge * 0.75;
    hall.braziers[1].heat = ws.heat.brazierL;
    hall.braziers[0].heat = ws.heat.brazierR;
    sanctum.stelae.forEach((st, i) => {
      st.light.heat = ws.heat.sanctum[i];
      st.material.uniforms.uReveal.value = ws.reveal[i];
    });
    aura.holder.position.copy(h.head).add(tmp.set(0, -0.3, 0));
    aura.heat = ws.power * (ws.region === 'summit' ? 0.08 : 0.45) + (mode === 'power' ? charge * 0.6 : 0); // no fire under his chin in daylight
    sanctum.beam.material.uniforms.uStrength.value = ws.beam * 0.55;
    hall.doors.forEach((d, i) => { d.position.x = (i ? 1 : -1) * ws.doors * 2.3; });

    // air and light
    shared.uAmb.value = ws.amb;
    shared.uPower.value = Math.min(ws.power + (mode === 'power' ? charge * 0.22 : 0), 1.2);
    shared.uFogCol.value.setHex(ws.fog[0]);
    shared.uFog.value.set(ws.fog[1], ws.fog[2]);
    if (ws.region === 'summit') {
      shared.uMoonDir.value.set(0.75, 0.32, 0.66).normalize();
      shared.uMoonCol.value.setHex(0xffc890);
      shared.uTorchCol.value.setHex(0xffb050);
    } else {
      shared.uMoonDir.value.set(-0.6, 0.45, 0.66).normalize();
      shared.uMoonCol.value.setHex(0x9fb0d8);
      shared.uTorchCol.value.setHex(ws.power > 0.2 ? 0xffb54a : 0xff9a3c);
    }
    sky.material.uniforms.uDawn.value = ws.dawn;
    capstone.position.set(0, LAYOUT.pyramid.top + 6.2 + Math.sin(time * 0.9) * 0.15, LAYOUT.pyramid.half);
    capstone.rotation.y = time * 0.15;
    capstone.userData.eye.material.uniforms.uAmt.value = ws.capstoneEye * 0.8;
    sand.material.uniforms.uCentre.value.copy(h.p);
    motes.material.uniforms.uCentre.value.copy(h.p);
    const moteAmt = ws.motes + (mode === 'power' ? charge * 1.4 : 0);
    motes.material.uniforms.uAmt.value = moteAmt;
    motes.visible = moteAmt > 0.01;
    sand.material.uniforms.uAmt.value = 1 + (mode === 'wind' ? charge * 2.5 : 0);
    composite.uniforms.uShake.value = mode === 'power' ? charge * charge : 0;

    // cameras, and the cut between two of them
    const i = shotAt(s);
    const shot = SHOTS[i];
    const local = (sh) => (s - sh.at) / (sh.to - sh.at);
    place(camA, shot, local(shot), hs);
    let mix = 0, type = 0, other = null;
    if (i !== cut.shot) {
      cut.from = cut.shot >= 0 && !still && SHOTS[i].cut ? SHOTS[cut.shot] : null;
      cut.t = 0; cut.shot = i;
    }
    if (cut.from) {
      cut.t += Math.min(dt, 0.05) / CUT_SECONDS;
      if (cut.t >= 1) cut.from = null;
      else { other = cut.from; mix = cut.t; type = WIPE[SHOTS[i].cut]; }
    }
    // the visitor's light, a couple of metres into the scene under the cursor
    const dark = indoor > 0.5 && ws.region !== 'summit' && pointer;
    lamp.heat += ((dark ? 0.6 + (mode === 'fire' ? charge * 0.5 : 0) : 0) - lamp.heat) * Math.min(dt * 6, 1);
    if (lamp.heat > 0.01 && pointer) { // the light keeps fading after a finger lifts, when there is no pointer left to follow
      ndc.set(pointer.x, pointer.y, 0.5).unproject(camA).sub(camA.position).normalize();
      lamp.holder.position.copy(camA.position).addScaledVector(ndc, 2.3).add(tmp.set(0, -0.35, 0));
    }
    torches.apply(camA, time);

    if (other && mix > 0 && mix < 1) {
      // A is the shot being left, B the one arriving
      place(camA, other, local(other), hs);
      place(camB, shot, local(shot), hs);
      // a dip through the dark shows one shot at a time, so only that one is drawn
      if (type !== WIPE.lines || mix < 0.5) { renderer.setRenderTarget(rtA); renderer.render(scene, camA); }
      if (type !== WIPE.lines || mix >= 0.5) { renderer.setRenderTarget(rtB); renderer.render(scene, camB); }
      composite.uniforms.uMix.value = mix;
      composite.uniforms.uType.value = type;
    } else {
      renderer.setRenderTarget(rtA); renderer.render(scene, camA);
      composite.uniforms.uMix.value = 0;
    }
    composite.uniforms.tA.value = rtA.texture;
    composite.uniforms.tB.value = rtB.texture;
    // a white-gold flash as the eyes catch, and as the final push reaches his face
    const end = SHOTS[SHOTS.length - 1];
    composite.uniforms.uFlash.value = Math.max(
      Math.max(0, 1 - Math.abs(s - MARKS.eyes) / 0.12) * 0.55,
      Math.min(Math.max((s - (end.to - 0.35)) / 0.3, 0), 1),
    );
    renderer.setRenderTarget(null);
    renderer.render(post, orthoCam);
    if (!still && dt > 0 && dt < 0.25) adapt(dt * 1000);
  }

  const modeAt = (s) => { const ws = worldAt(s); const z = heroAt(s).pos.z; return ws.region === 'summit' || z < 0.8 ? 'wind' : ws.power > 0.3 ? 'power' : 'fire'; };
  // warm up behind the preloader: compile every shader and send every texture to the card now,
  // so no chamber makes the film hitch the first time it is walked into
  const warm = async () => {
    const hidden = [], culled = [];
    scene.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
    });
    try {
      await renderer.compileAsync(scene, camA);
      await renderer.compileAsync(post, orthoCam);
      const textures = new Set();
      scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const u of Object.values(m.uniforms ?? {})) if (u?.value?.isTexture && u.value.image) textures.add(u.value); });
      let n = 0;
      for (const t of textures) { renderer.initTexture(t); if (++n % 4 === 0) await breathe(); }
      await breathe();
      renderer.setRenderTarget(rtA); renderer.render(scene, camA);
      renderer.setRenderTarget(null);
    } finally {
      hidden.forEach((o) => { o.visible = false; });
      culled.forEach((o) => { o.frustumCulled = true; });
    }
  };
  await warm();
  tick();

  return { frame, resize, renderer, modeAt, get quality() { return quality; } };
}
