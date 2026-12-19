// The Uncrowned. The body moves on captured human motion; everything directed (a reach, a seat, a stare)
// is laid over that, so he is always breathing. Each shot poses him from scratch: no state leaks between panels.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createCape } from './cape';
import { ink, flat, shared, INK, BONE, STEEL, GREEN, EMBER, depthMat } from './ink';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp, TAU = Math.PI * 2;
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), va = V(), vb = V(), vc = V(), O = V();

export async function loadHero(onProgress) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync('/models/hero.min.glb', onProgress);
  const root = new THREE.Group(), model = gltf.scene; root.add(model);
  const mats = {
    iron: ink(0x7d9486, { hi: 0xdcefdc, gloss: .5, metal: 1, clean: .8, rim: 1, dir: [.12, 1, .25], gap: 4.8, contrast: 1 }),
    mask: ink(0x8ea396, { hi: 0xf2fff0, metal: .55, clean: .9, rim: 1, dir: [.12, 1, .25], gap: 4.4, dots: 0, mask: true }),
    gold: ink(0xd8a24a, { gloss: .9, rim: .6, gap: 4.4, hi: 0xffdf9a }),
    trim: ink(0xa9b8a6, { gloss: .7, metal: 1, rim: .6, gap: 4.4, hi: 0xf4fff0 }),
    chest: ink(0x1d4a31, { rim: .8, dir: [.9, .35, .6], gap: 4.6, hi: 0x6fc987, dots: 0, fold: .05, clean: .95, lame: true }),
    hood: ink(0x12482a, { cloth: true, rim: .9, dir: [.9, .35, .6], gap: 4.6, side: THREE.DoubleSide, hi: 0x3fae58, dots: 0, contrast: 1, fold: .12, hood: 1, clean: .8 }),
    cloth: ink(0x12482a, { cloth: true, rim: .9, dir: [1, .1, .8], gap: 4.6, side: THREE.DoubleSide, hi: 0x3fae58, dots: .1, contrast: .9, fold: .45, clean: .6 }),
    tunic: ink(0x0f3c24, { cloth: true, skirt: 1, hi: 0x2f8f48, fold: .35, clean: .8, dots: 0, dir: [1, .1, .8], gap: 5, side: THREE.DoubleSide, rim: .6 }),
    suit: ink(0x2a302d, { dir: [.3, 1, .2], gap: 4.6, rim: .5, dots: 0, hi: 0x59625c, fold: .15, clean: .8 }),
    eye: ink(BONE, { eye: true }),
  };
  model.traverse((o) => { if (o.isMesh) { const n = o.material.name; o.material = mats[n]; o.frustumCulled = false; o.castShadow = n !== 'eye' && n !== 'gold'; } });
  // the file stores positions squeezed into 16 bits: this matrix gives the shader back real metres
  model.updateMatrixWorld(true); model.traverse((o) => { if (o.isSkinnedMesh) { o.material.uniforms.uDq.value.multiplyMatrices(o.skeleton.bones[0].matrixWorld, o.skeleton.boneInverses[0]); if (o.material === mats.cloth) depthMat.uniforms.uDq.value.copy(o.material.uniforms.uDq.value); } });
  let sheet; model.traverse((o) => { if (o.isSkinnedMesh && o.material === mats.cloth) sheet = o; });
  const B = {}; model.traverse((o) => { if (o.isBone) B[o.name.replace(/^mixamorig:?/, '')] = o; });
  const bones = Object.values(B), bindQ = bones.map((b) => b.quaternion.clone()), bindP = bones.map((b) => b.position.clone()), clipQ = bindQ.map((q) => q.clone()), clipP = bindP.map((p) => p.clone());
  const cape = createCape(B, sheet.skeleton, mats.cloth.uniforms.uDq.value); shared.uCloth.value = cape.tex; shared.uCells.value.copy(cape.cells); let sim = 0;
  // the shadow pass draws everything with one material: tell it which piece is the simulated one
  sheet.onBeforeRender = (r, s, c, g, m) => { m.uniforms.uSim.value = sim; m.uniformsNeedUpdate = true; }; sheet.onAfterRender = (r, s, c, g, m) => { if (m === depthMat) { m.uniforms.uSim.value = 0; m.uniformsNeedUpdate = true; } };
  const mixer = new THREE.AnimationMixer(model), act = {}, dur = {};
  for (const c of gltf.animations) { act[c.name] = mixer.clipAction(c); act[c.name].play(); act[c.name].setEffectiveWeight(0); dur[c.name] = c.duration; }

  const rest = B.Head.matrixWorld.clone().invert(), JAW = V(-.092, 1.578, .062).applyMatrix4(rest), BROW = V(-.03, 1.722, .118).applyMatrix4(rest); // where his knuckles meet the plate, held in head space
  // heroic proportions: the rig is a mannequin, he is not
  const broad = 1.72, RAISE = 13.5; root.scale.setScalar(.925);
  const build = () => { B.Head.scale.setScalar(.84); for (const s of ['Left', 'Right']) { B[s + 'Arm'].scale.setScalar(1.24); B[s + 'Hand'].scale.setScalar(1.05); B[s + 'UpLeg'].scale.setScalar(1.14); B[s + 'UpLeg'].position.x *= 1.14; B[s + 'Foot'].scale.setScalar(1.04); B[s + 'Arm'].position.multiplyScalar(broad); } B.Hips.position.y += RAISE; };
  // the mask, its crack and its eyes hang on a bone of their own, so that he can take it off
  const Mask = new THREE.Bone(); Mask.matrixAutoUpdate = Mask.matrixWorldAutoUpdate = false; model.traverse((o) => { if (o.isSkinnedMesh && [mats.mask, mats.gold, mats.eye].includes(o.material)) o.bind(new THREE.Skeleton(o.skeleton.bones.map((b) => b === B.Head ? Mask : b), o.skeleton.boneInverses), o.bindMatrix); });
  // the same plates without a wearer, in metres, for the anvil
  const plate = (() => { let g; model.traverse((o) => { if (o.isSkinnedMesh && o.material === mats.mask) g = o.geometry; }); const n = g.attributes.position.count, P = new Float32Array(n * 3), v = V(); for (let i = 0; i < n; i++) v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mats.mask.uniforms.uDq.value).toArray(P, i * 3); const o = new THREE.BufferGeometry(); o.setIndex(g.index); for (const k of ['normal', 'uv', 'uv1']) if (g.attributes[k]) o.setAttribute(k, g.attributes[k]); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); return o; })();
  const shade = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), null); /* without the mask there is only the dark under the hood */ shade.material = flat('void main(){ oCol = vec4(uInk, 1.); oMap = vec4(.5, .5, .3, vD); }'); shade.matrixAutoUpdate = false; shade.frustumCulled = false; shade.visible = false; const VEIL = new THREE.Matrix4().compose(V(0, 1.625, .030), new THREE.Quaternion(), V(.080, .150, .072)).premultiply(rest); model.parent.add(shade);
  const neckRest = B.Neck.matrixWorld.clone().invert(), COWL = V(-.158, 1.652, .088).applyMatrix4(neckRest); /* the outside of the hood, beside the jaw */ const unrest = rest; const CHIN = V(0, 1.56, .06).applyMatrix4(rest), CHEEK = { Right: V(-.066, 1.605, .104).applyMatrix4(rest), Left: V(.066, 1.605, .104).applyMatrix4(rest) }, backTo = new THREE.Matrix4(), spin = new THREE.Matrix4();
  const pos = (n, out) => out.setFromMatrixPosition(B[n].matrixWorld);
  const turn = (b, axis, ang) => { qa.setFromAxisAngle(axis, ang); b.parent.getWorldQuaternion(qb); qc.copy(qb).invert().multiply(qa).multiply(qb); b.quaternion.premultiply(qc); b.updateMatrixWorld(true); };
  const aimQ = new THREE.Quaternion();
  // swing a bone so that it points at a direction, w of the way
  const aim = (bn, tip, dir, w) => {
    const b = B[bn]; pos(bn, va); pos(tip, vb).sub(va).normalize(); aimQ.setFromUnitVectors(vb, vc.copy(dir).normalize()); qa.identity().slerp(aimQ, w);
    b.parent.getWorldQuaternion(qb); qc.copy(qb).invert().multiply(qa).multiply(qb); b.quaternion.premultiply(qc); b.updateMatrixWorld(true);
  };
  const local = (v) => V(v[0], v[1], v[2]).normalize().applyQuaternion(root.quaternion);
  const S = V(), E = V(), G = V(), u = V(), p = V(), T = V();
  const reach = (a, b, c, target, pole, w) => {
    pos(a, S); pos(b, E); pos(c, G); const l1 = S.distanceTo(E), l2 = E.distanceTo(G); u.copy(target).sub(S); const d = clamp(u.length(), Math.abs(l1 - l2) + .02, l1 + l2 - .004); u.normalize();
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1); p.copy(pole).addScaledVector(u, -pole.dot(u)).normalize();
    E.copy(S).addScaledVector(u, l1 * ca).addScaledVector(p, l1 * Math.sqrt(1 - ca * ca)); const knee = E.clone();
    aim(a, b, E.sub(S), w); pos(b, T); aim(b, c, G.copy(S).addScaledVector(u, d).sub(T), w); return knee;
  };
  const palmN = (s, out) => { pos(s + 'HandMiddle1', va).sub(pos(s + 'Hand', vb)).normalize(); pos(s + 'HandIndex1', out).sub(pos(s + 'HandPinky1', vb)).normalize(); out.cross(va).normalize(); if (s === 'Left') out.negate(); return out; };
  const curl = (s, amt) => {
    const a = Array.isArray(amt) ? amt : [amt * .7, amt, amt, amt, amt];
    const n = palmN(s, V()), fwd = pos(s + 'HandMiddle1', V()).sub(pos(s + 'Hand', vb)).normalize(), ax = V().crossVectors(fwd, n).normalize();
    ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].forEach((f, i) => { if (Math.abs(a[i]) < .01) return; for (let k = 1; k < 4; k++) { const b = B[`${s}Hand${f}${k}`]; if (f === 'Thumb') { if (k > 1) turn(b, ax, a[i] * .55); } else turn(b, ax, a[i] * [.95, 1.05, .7][k - 1]); } });
  };
  const twist = (s, want, w, point) => { // roll the forearm and hand until the palm faces a direction
    for (const [bn, k] of [['ForeArm', .6], ['Hand', 1]]) { if (bn === 'Hand' && point) aim(s + 'Hand', s + 'HandMiddle1', point, w); /* rolling the forearm swung a bent wrist away */ const n = palmN(s, V()), f = pos(s + 'Hand', V()).sub(pos(s + 'ForeArm', vb)).normalize(); if (bn === 'Hand') pos(s + 'HandMiddle1', f).sub(pos(s + 'Hand', vb)).normalize(); const t = V().copy(want).addScaledVector(f, -want.dot(f)).normalize(); const pn = n.clone().addScaledVector(f, -n.dot(f)).normalize(); turn(B[s + bn], f, Math.atan2(vb.crossVectors(pn, t).dot(f), pn.dot(t)) * w * k); }
  };
  // how people actually move: still, then a quick decided change, then still again. never a sine wave.
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
  const settle = (t, k, every, dur) => { // holds a random value, and moves to the next one with a small overshoot
    const i = Math.floor(t / every), at = (rnd(i, k + 5) * .5 + .5) * (every - dur * 1.6), u = clamp((t - i * every - at) / dur, 0, 1.6), e = u >= 1.6 ? 1 : 1 - Math.exp(-5.2 * u) * Math.cos(4.2 * u); const a = rnd(i - 1, k), b = rnd(i, k); return a + (b - a) * (u <= 0 ? 0 : e); };
  const breath = (t) => { const u = ((t / 3.9) % 1 + 1) % 1; return u < .38 ? .5 - .5 * Math.cos(u / .38 * Math.PI) : u < .46 ? 1 : (.5 + .5 * Math.cos((u - .46) / .54 * Math.PI)) ** 1.25; }; // in, a catch, a longer out
  const noise = (t, k) => Math.sin(t * .83 + k) * .5 + Math.sin(t * 1.37 + k * 2.1) * .3 + Math.sin(t * .41 + k * 3.7) * .4;

  return {
    root, mats, bones: B, mixer, plate,
    head: (o = V()) => pos('Head', o).add(V(0, .07, 0)), at: (n, o = V()) => pos(n, o),
    /**
     * clip: {idle:1} weights · t: seconds · x,y,z,yaw: where he stands
     * look: [yaw,pitch] of the head, eyes: [yaw,pitch] · lean: torso pitch · bend: torso yaw
     * R/L: {up:[dir], fore:[dir], palm:[dir], curl, to:[world point], pole:[dir], w}   sit: 0..1 · float: 0..1 · kneel: 0..1
     * wind: [x,y,z] · flutter · lift · power: the fire behind the mask
     */
    pose({ clip = { idle: 1 }, t = 0, x = 0, y = 0, z = 0, yaw = 0, look = [0, 0], eyes = [0, 0], lean = 0, bend = 0, roll = 0, R = null, L = null, sit = 0, seat = .62, kneel = 0, float = 0, wind = [0, 0, -.12], head = null, flutter = .03, lift = 0, spread = 0, train = 0, trail = 0, speed = 0, key = 'x', ground = null, off = 0, bare = false, power = 0, lid = 0, life = 1, rate = 1 } = {}) {
      bones.forEach((b, i) => { b.quaternion.copy(clipQ[i]); b.position.copy(clipP[i]); });
      for (const k in act) { const w = clip[k] ?? 0; act[k].setEffectiveWeight(w); if (w) act[k].time = ((t * rate) % dur[k] + dur[k]) % dur[k]; }
      mixer.update(0); bones.forEach((b, i) => { clipQ[i].copy(b.quaternion); clipP[i].copy(b.position); }); build(); // the mixer only writes what changed: it must find its own last values, or two panels at the same instant lose the pose
      root.position.set(x, y, z); root.rotation.set(0, yaw, 0); root.updateMatrixWorld(true);
      const side = V(1, 0, 0).applyQuaternion(root.quaternion), up = V(0, 1, 0), fwd = V(0, 0, 1).applyQuaternion(root.quaternion);
      const br = breath(t) * life, stand = !sit && !kneel && !float && (clip.idle ?? 0) > .5 && life > 0, walking = (clip.walk ?? 0) + (clip.run ?? 0) > .5;
      const shift = stand ? settle(t, 1, 5.6, 1.5) * life : 0, late = stand ? settle(t - .22, 1, 5.6, 1.5) * life : 0; // which leg carries him; the shoulders hear about it a moment later
      if (stand) { // the pelvis travels over one foot or the other. the feet themselves do not move
        const F = ['Left', 'Right'].map((n) => ({ n, p: pos(n + 'Foot', V()), q: B[n + 'Foot'].getWorldQuaternion(new THREE.Quaternion()) })); const h = B.Hips, w = pos('Hips', V()).addScaledVector(side, shift * .030).addScaledVector(up, -.016 - Math.abs(shift) * .006 + br * .002).addScaledVector(fwd, settle(t, 8, 7.3, 1.8) * .008);
        h.position.copy(h.parent.worldToLocal(w)); h.updateMatrixWorld(true); turn(h, fwd, -shift * .040); turn(h, up, shift * .045);
        for (const o of F) { const k = o.n === 'Left' ? 1 : -1, slack = Math.max(0, -shift * k); reach(o.n + 'UpLeg', o.n + 'Leg', o.n + 'Foot', o.p, fwd.clone().addScaledVector(side, k * (.22 + slack * .25)), 1); const b = B[o.n + 'Foot']; b.parent.getWorldQuaternion(qb); b.quaternion.copy(qb.invert().multiply(o.q)); b.updateMatrixWorld(true); }
      }
      if (sit || kneel || float) {
        const drop = sit ? (1.1 - seat) * sit : kneel * .5; const h = B.Hips; h.parent.getWorldQuaternion(qb); const s = 100; // hips are stored in centimetres
        h.position.y -= drop * s; h.updateMatrixWorld(true);
      }
      if (sit) for (const [s, k] of [['Left', 1], ['Right', -1]]) {
        pos(s + 'UpLeg', T); const foot = T.clone().addScaledVector(fwd, k > 0 ? .50 : .36).addScaledVector(side, k * .11); foot.y = y + .1;
        reach(s + 'UpLeg', s + 'Leg', s + 'Foot', foot, V(0, .55, 0).addScaledVector(fwd, 1).addScaledVector(side, k * .28), sit); aim(s + 'Foot', s + 'ToeBase', V().copy(fwd).addScaledVector(side, k * .22).addScaledVector(up, -.5), sit);
      }
      if (kneel) { const f = pos('LeftUpLeg', V()).addScaledVector(fwd, .42); f.y = y + .1; reach('LeftUpLeg', 'LeftLeg', 'LeftFoot', f, fwd.clone().add(up), kneel); aim('LeftFoot', 'LeftToeBase', fwd.clone().addScaledVector(up, -.5), kneel);
        const g = pos('RightUpLeg', V()).addScaledVector(fwd, -.42); g.y = y + .12; reach('RightUpLeg', 'RightLeg', 'RightFoot', g, fwd.clone().addScaledVector(up, -.4), kneel); }
      if (float) { for (const [s, k] of [['Left', .2], ['Right', -.12]]) { aim(s + 'UpLeg', s + 'Leg', V().copy(up).negate().addScaledVector(fwd, k + .14).addScaledVector(side, s === 'Left' ? .08 : -.08), float); aim(s + 'Leg', s + 'Foot', V().copy(up).negate().addScaledVector(fwd, -.35 - k * .6), float); aim(s + 'Foot', s + 'ToeBase', V().copy(up).negate().addScaledVector(fwd, .5), float); } }
      for (const n of ['Spine', 'Spine1', 'Spine2']) { if (lean) turn(B[n], side, lean / 3); if (bend) turn(B[n], up, bend / 3); if (roll) turn(B[n], fwd, roll / 3); }
      if (walking && !clip.run) { const c = Math.cos(((t * rate - .3) / .96) * TAU); turn(B.Spine2, up, c * .06); turn(B.Spine1, fwd, -c * .022); } // the shoulders answer the hips
      if (stand) { turn(B.Spine, fwd, shift * .030); turn(B.Spine1, fwd, late * .028); turn(B.Spine2, up, -late * .05); }
      const gx = life * (walking ? .35 : 1) * settle(t, 11, 3.4, .42), gy = life * settle(t, 12, 4.3, .46), ex = life * settle(t + .13, 11, 3.4, .16); // the eyes go first, the head follows, the chest follows the head
      turn(B.Spine1, side, -br * .012); turn(B.Spine2, side, -br * .022); turn(B.Spine2, up, (look[0] + gx * .07) * .16);
      turn(B.LeftShoulder, fwd, br * .030 + late * .012); turn(B.RightShoulder, fwd, -br * .030 + late * .012);
      // the neck is loose: it gives back part of every lean so the head stays level, unless the head is being held up
      const tilt = head ?? [0, 0, 0]; turn(B.Neck, up, look[0] * .34 + gx * .05); turn(B.Head, up, look[0] * .50 + gx * .07 + tilt[0]);
      const hx = va.copy(side).applyAxisAngle(up, look[0]).clone(); turn(B.Neck, hx, look[1] * .4 + br * .010); turn(B.Head, hx, look[1] * .6 + gy * .035 + br * .008 + tilt[1]);
      { const fz = fwd.clone().applyAxisAngle(up, look[0]); turn(B.Neck, fz, tilt[2] * .4 - late * .02); turn(B.Head, fz, tilt[2] * .6 + gx * gy * .04 - late * .012); }
      { // the mask: on his face, or on its way down in his hands. forward first, clear of the hood, then down
        const c = CHIN.clone().applyMatrix4(B.Head.matrixWorld), e = (a, b) => { const k = clamp((off - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }; spin.makeRotationAxis(side, e(.28, 1) * .62);
        const f_ = e(.07, .46) * .15 + e(.4, 1) * .06, r_ = e(.30, 1) * -.13; Mask.matrixWorld.makeTranslation(c.x + fwd.x * f_ + side.x * r_, c.y - e(0, .30) * .062 - e(.24, 1) * .358, c.z + fwd.z * f_ + side.z * r_).multiply(spin).multiply(backTo.makeTranslation(-c.x, -c.y, -c.z)).multiply(B.Head.matrixWorld); shade.visible = bare; if (bare) { Mask.matrixWorld.scale(O.set(0, 0, 0)); shade.matrix.copy(root.matrixWorld).invert().multiply(B.Head.matrixWorld).multiply(VEIL); } }
      let leant = null; for (let [s, a] of [['Right', R], ['Left', L]]) {
        if (!a) continue; const w = a.w ?? 1; if (w < .002) continue; const K = s === 'Left' ? 2 : 7, j = (settle(t - .12, K, 4.7, .9) * .030 + br * .012) * life;
        if (a.chin === 3) { // his head, hood and all, leans on the fist: the knuckles stay outside the cloth
          const out = V(-.90, -.38, .22).transformDirection(B.Neck.matrixWorld.clone().multiply(neckRest)), c = COWL.clone().applyMatrix4(B.Neck.matrixWorld).addScaledVector(out, a.gap ?? .040), E = V(...a.elbow).applyQuaternion(root.quaternion).add(root.position), d = c.clone().sub(E).normalize();
          reach(s + 'Arm', s + 'ForeArm', s + 'Hand', c.clone().addScaledVector(d, -.105), E.clone().sub(V().addVectors(c, pos(s + 'Arm', T)).multiplyScalar(.5)), w); pos(s + 'ForeArm', T); a = { ...a, hand: null }; aim(s + 'Hand', s + 'HandMiddle1', c.sub(pos(s + 'Hand', V())), w); leant = s;
        } else if (a.chin) { // the head is heavy: the knuckles go to the jaw, wherever the jaw is, and the elbow takes the weight
          const c = (a.chin === 2 ? BROW : JAW).clone().applyMatrix4(B.Head.matrixWorld), d = a.elbow ? c.clone().sub(V(...a.elbow)).normalize() : local(a.hand ?? [.35, 1, .05]); reach(s + 'Arm', s + 'ForeArm', s + 'Hand', c.addScaledVector(d, -.088), a.elbow ? V(...a.elbow).sub(V().addVectors(c, pos(s + 'Arm', T)).multiplyScalar(.5)) : local(a.pole ?? [-.6, -1, .5]), w);
        } else if (a.to) reach(s + 'Arm', s + 'ForeArm', s + 'Hand', V(...a.to).add(a.exact ? V() : V(j * .5, j * .6, 0)), a.pole ? local(a.pole) : V(s === 'Left' ? .5 : -.5, -1, -.4).applyQuaternion(root.quaternion), w);
        else { const uu = local(a.up), ff = local(a.fore ?? a.up); uu.y += j; uu.addScaledVector(side, -late * .030); uu.addScaledVector(fwd, j * .8); ff.y += j * 1.2; ff.addScaledVector(side, -late * .045).addScaledVector(fwd, settle(t - .25, K, 4.7, 1.1) * .05 * life); aim(s + 'Arm', s + 'ForeArm', uu, w); aim(s + 'ForeArm', s + 'Hand', ff, w); }
        if (a.hand) aim(s + 'Hand', s + 'HandMiddle1', local(a.hand), w); else if (a.chin !== 3) aim(s + 'Hand', s + 'HandMiddle1', pos(s + 'Hand', V()).sub(pos(s + 'ForeArm', T)), w * .8);
        if (a.palm) twist(s, local(a.palm), w, a.hand && local(a.hand));
        if (a.grip > .002) { const k = s === 'Left' ? 1 : -1, q = a.grip, d = V(k * -.62, .52, -.58).normalize().transformDirection(Mask.matrixWorld.clone().multiply(unrest)), n = V(k * .44, -.37, -.81).normalize().transformDirection(Mask.matrixWorld.clone().multiply(unrest)); // fingertips on the cheek plate, the wrist out in front: it has to come round the clasp and the edge of the hood
          const tip = CHEEK[s].clone().applyMatrix4(Mask.matrixWorld).addScaledVector(n, -.034), pole = local([k * 1, -.62, .30]), f = V();
          for (let i = 0; i < 4; i++) { reach(s + 'Arm', s + 'ForeArm', s + 'Hand', V().copy(tip).addScaledVector(d, off * .022 - .150), pole, q); f.copy(pos(s + 'Hand', T)).sub(pos(s + 'ForeArm', V())); f.addScaledVector(n, -f.dot(n)).normalize(); d.addScaledVector(n, -d.dot(n)).normalize(); const g = d.angleTo(f); if (g > .42) d.lerp(f, (g - .42) / g).normalize(); } /* the hand turns about the mask as the arm comes down: the wrist never has to break */
          reach(s + 'Arm', s + 'ForeArm', s + 'Hand', V().copy(tip).addScaledVector(d, off * .022 - .150), pole, q); aim(s + 'Hand', s + 'HandMiddle1', d, q); twist(s, n, q, d); }
      }
      for (const [s, a] of [['Right', R], ['Left', L]]) { const K = s === 'Left' ? 21 : 33, c = a?.curl ?? (walking ? .42 : .30), g = (i) => settle(t - i * .07, K, 4.1, .55) * .07 * life + settle(t, K + i, 6.3, .5) * .035 * life; const hold_ = a?.grip ?? 0; if (hold_ > .002) curl(s, [.55, .34, .30, .34, .46].map((v, i) => THREE.MathUtils.lerp([.66, .8, .92, .97, 1.04][i], v, hold_))); else curl(s, Array.isArray(c) ? c.map((v, i) => v + g(i) * .6) : [c * .7 + g(0) * .5, c * .88 + g(1), c + g(2), c * 1.06 + g(3), c * 1.14 + g(4)]); }
      for (const [s, a] of [['Right', R], ['Left', L]]) { if (a?.exact || a?.grip > .002 || a?.chin) continue; // a wrist folds a long way but hardly tilts sideways: past 22 degrees it is eased back
        const h = pos(s + 'Hand', V()), f = h.clone().sub(pos(s + 'ForeArm', T)).normalize(), m = pos(s + 'HandMiddle1', V()).sub(h).normalize(), ac = pos(s + 'HandIndex1', V()).sub(pos(s + 'HandPinky1', T)); ac.addScaledVector(m, -ac.dot(m)).normalize();
        const e = Math.asin(clamp(f.dot(ac), -1, 1)), over = Math.abs(e) - .26; if (over > 0) { const g = Math.sign(e) * (Math.abs(e) - .26 - .14 * Math.tanh(over / .14)); aim(s + 'Hand', s + 'HandMiddle1', m.multiplyScalar(Math.cos(g)).addScaledVector(ac, Math.sin(g)), 1); } }
      [['Left', 0], ['Right', 3]].forEach(([s, i]) => [['UpLeg', .104], ['Leg', .094], ['Foot', .060]].forEach(([b, r], j) => { pos(s + b, T); shared.uLegs.value[i + j].set(T.x, T.y, T.z, r); }));
      ['Left', 'Right'].forEach((s, i) => { const h = pos(s + 'Hand', V()), e = pos(s + 'ForeArm', V()).lerp(h, .34), k = pos(s + 'HandMiddle1', V()).lerp(pos(s + 'HandMiddle3', T), .5), P = shared.uPress.value; P[i * 3].set(e.x, e.y, e.z, .060); P[i * 3 + 1].set(h.x, h.y, h.z, .058); P[i * 3 + 2].set(k.x, k.y, k.z, .050);
        if (leant === s) shared.uPressTo.value[i].copy(pos('Neck', T)).sub(k).normalize(); else shared.uPressTo.value[i].copy(fwd).multiplyScalar(-.9).addScaledVector(side, i ? -.40 : .40).normalize(); });
      const bl = ((t + 1.3) % 4.7), blink = bl < .16 ? Math.sin(bl / .16 * Math.PI) : 0;
      shared.uLook.value.set(Math.sin(eyes[0] + ex * .16), Math.sin(eyes[1] + gy * .05), 1).normalize(); shared.uLid.value = Math.max(lid, blink * .6); shared.uPower.value = power;
      shared.uWind.value.set(...wind).applyQuaternion(root.quaternion); shared.uRoot.value.copy(root.position); shared.uBack.value.copy(fwd).negate(); shared.uSpread.value = spread; shared.uTrain.value = train; shared.uFlutter.value = flutter; shared.uLift.value = lift;
      sim = sit ? 0 : 1; if (sim) cape.update(key, t, root.position, side, fwd, { wind, spread, lift, speed, trail, train, ground, kneel });
      mats.gold.uniforms.uGlow.value = 0;
    },
  };
}
export { TAU, INK, EMBER, V };
