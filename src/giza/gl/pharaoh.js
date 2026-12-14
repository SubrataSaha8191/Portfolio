// The pharaoh: an original costume built onto a motion-captured skeleton.
// The face is never modelled. Under the nemes there is only shadow, and later, two lit eyes.
import * as THREE from 'three';
import { ink, INK, GOLD, LAPIS, CARNELIAN, lined } from './ink';
import { V, clamp, lerp, smooth, sheet, tube, ball, cloth, aim, clone } from './build';

const TURQ = 0x2f9a8f;
const HY = 1.6; // height of the nose tip in the rest pose
export const HEAD_LAYER = 1; // the first-person camera leaves this layer out

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
function turn(bone, axis, angle) {
  if (Math.abs(angle) < 1e-4) return;
  qa.setFromAxisAngle(axis, angle);
  bone.parent.getWorldQuaternion(qb);
  bone.quaternion.premultiply(qb.clone().invert().multiply(qa).multiply(qb));
  bone.updateMatrixWorld(true);
}

export function createPharaoh(gltf, scene) {
  const paint = (colour, extra) => ink(colour, { rim: 0.7, gap: 4, ...extra });
  const C = {
    skin: ink(0x8f5a3a, { gap: 3.6, angle: 1.45, rim: 0.55 }),
    linen: paint(0xeee3c8, { side: THREE.DoubleSide, inside: 0xa8977a, grain: 0.22 }),
    gold: paint(GOLD, { metal: 1, gap: 3 }),
    lapis: paint(LAPIS, { metal: 0.3 }),
    carnelian: paint(CARNELIAN, { metal: 0.3 }),
    turq: paint(TURQ, { metal: 0.3 }),
    nemes: paint(GOLD, { side: THREE.DoubleSide, stripes: [LAPIS, 46], inside: 0x2a1c10, metal: 0.4 }),
    apron: paint(GOLD, { side: THREE.DoubleSide, stripes: [LAPIS, 30], metal: 0.5 }),
    beard: paint(GOLD, { stripes: [LAPIS, 90], metal: 0.6 }),
    cloak: paint(0x1e2140, { side: THREE.DoubleSide, inside: 0x1e2140, grain: 0.3, rim: 0.85 }),
    leather: paint(0x4e3220, { shade: 0.08 }),
    sole: ink(0x3a2414, { shade: 0.1 }),
    void: new THREE.MeshBasicMaterial({ color: INK }),
    jackal: paint(0x141010, { rim: 0.35, gap: 3.4 }),
    eye: new THREE.MeshBasicMaterial({ color: 0xffd36a }),
  };

  const group = new THREE.Group();
  const model = clone(gltf.scene);
  group.add(model);
  scene.add(group);
  group.updateMatrixWorld(true);

  const all = [];
  model.traverse((o) => { if (o.isBone) all.push(o); });
  const bone = {};
  for (const o of all) bone[o.name.replace(/^mixamorig:?/, '')] ??= o;
  const skeleton = new THREE.Skeleton(all);
  const I = (name) => all.indexOf(bone[name]);
  const identity = new THREE.Matrix4();
  const headParts = [];

  const wear = (geometry, material, line = 2.4, head = false) => {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bind(skeleton, identity);
    mesh.frustumCulled = false;
    if (line) lined(mesh, line);
    group.add(mesh);
    if (head) headParts.push(mesh);
    return mesh;
  };
  const fix = (name, geometry, material, line = 2.2, head = name === 'Head' || name === 'Neck') => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    if (line) lined(mesh, line);
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(bone[name].matrixWorld).invert();
    holder.add(mesh);
    bone[name].add(holder);
    if (head) headParts.push(mesh);
    return mesh;
  };

  // the mannequin keeps only its hands
  const bodies = [];
  model.traverse((o) => { if (o.isSkinnedMesh) bodies.push(o); });
  bodies.forEach((o) => {
    const names = o.skeleton.bones.map((x) => x.name);
    const g = o.geometry.clone();
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, index = g.index.array;
    const isHand = (v) => {
      let best = 0;
      for (let k = 1; k < 4; k++) if (sw.getComponent(v, k) > sw.getComponent(v, best)) best = k;
      return /Hand/.test(names[si.getComponent(v, best)]);
    };
    const keep = [];
    for (let t = 0; t < index.length; t += 3) if (isHand(index[t]) && isHand(index[t + 1]) && isHand(index[t + 2])) keep.push(index[t], index[t + 1], index[t + 2]);
    g.setIndex(keep);
    o.geometry = g;
    o.material = C.skin;
    o.frustumCulled = false;
    if (keep.length) lined(o, 1.5);
  });

  // ── legs: bare, with sandals ─────────────────────────────────
  for (const [side, s] of [['Left', 1], ['Right', -1]]) {
    const x = s * 0.092;
    const leg = (p) => {
      const knee = smooth(0.6, 0.46, p.y), hip = smooth(0.9, 1.02, p.y), foot = smooth(0.14, 0.06, p.y);
      return [[I(`${side}UpLeg`), (1 - knee) * (1 - hip)], [I(`${side}Leg`), knee * (1 - foot)], [I(`${side}Foot`), foot], [I('Hips'), hip]];
    };
    // quads that sweep out above the knee, a lean knee, calves that bulge at the back, a narrow ankle
    wear(tube([[[x, 1.0, 0.01], 0.068, 0.068], [[x, 0.88, 0.016], 0.072, 0.075], [[x, 0.74, 0.02], 0.072, 0.077], [[x, 0.62, 0.016], 0.066, 0.07], [[x, 0.53, 0.008], 0.054, 0.056],
      [[x, 0.46, -0.008], 0.056, 0.064], [[x, 0.38, -0.02], 0.062, 0.074], [[x, 0.3, -0.018], 0.054, 0.062], [[x, 0.2, -0.016], 0.04, 0.044], [[x, 0.12, -0.018], 0.034, 0.038], [[x, 0.07, -0.02], 0.038, 0.044]], { seg: 32, skin: leg }), C.skin);
    const toe = (p) => { const t = smooth(0.06, 0.12, p.z); return [[I(`${side}Foot`), 1 - t], [I(`${side}ToeBase`), t]]; };
    wear(tube([[[x, 0.05, -0.075], 0.01, 0.01], [[x, 0.06, -0.05], 0.046, 0.044], [[x, 0.05, 0.03], 0.048, 0.036], [[x, 0.03, 0.12], 0.044, 0.024], [[x, 0.022, 0.17], 0.016, 0.014]], { axis: 'z', skin: toe }), C.skin, 1.6);
    fix(`${side}Foot`, new THREE.BoxGeometry(0.09, 0.012, 0.24).translate(x, 0.006, 0.06), C.sole, 1.2, false);
    for (const [y, r] of [[0.1, 0.044]]) wear(tube([[[x, y + 0.012, -0.018], r, r * 1.1], [[x, y - 0.012, -0.018], r, r * 1.1]], { skin: leg }), C.gold, 1.2);
  }


  // ── torso: bare chest under a broad collar ─────────────────────
  const spine = (p) => {
    const y = p.y;
    return [[I('Hips'), 1 - smooth(1.03, 1.14, y)], [I('Spine'), smooth(1.03, 1.14, y) * (1 - smooth(1.14, 1.24, y))], [I('Spine1'), smooth(1.14, 1.24, y) * (1 - smooth(1.24, 1.34, y))], [I('Spine2'), smooth(1.24, 1.34, y)]];
  };
  // a V-taper: narrow waist, broad lats and chest, then pecs, a six-pack and obliques pressed out of the surface
  const torso = tube([[[0, 0.96, 0.012], 0.134, 0.1], [[0, 1.06, 0.016], 0.122, 0.094], [[0, 1.16, 0.014], 0.136, 0.102], [[0, 1.27, 0.008], 0.17, 0.114], [[0, 1.36, -0.002], 0.206, 0.128], [[0, 1.44, -0.018], 0.196, 0.106], [[0, 1.53, -0.022], 0.07, 0.062]], { seg: 64, skin: spine });
  {
    const pos = torso.attributes.position;
    const g = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      const front = smooth(0.02, 0.09, z);
      let d = 0;
      for (const sx of [-1, 1]) {
        d += 0.026 * g(x, y, sx * 0.078, 1.365, 0.062, 0.042); // pecs
        d += 0.008 * g(x, y, sx * 0.118, 1.2, 0.03, 0.09); // serratus and obliques
        for (const ay of [1.115, 1.18, 1.245]) d += 0.011 * g(x, y, sx * 0.032, ay, 0.021, 0.021); // six-pack
      }
      d -= 0.007 * g(x, y, 0, 1.18, 0.006, 0.1); // the line down the middle
      d -= 0.004 * g(x, y, 0, 1.318, 0.03, 0.012); // under the pecs
      pos.setZ(v, z + d * front);
      const back = smooth(-0.02, -0.09, z);
      pos.setX(v, x * (1 + 0.08 * back * g(0, y, 0, 1.3, 1, 0.08))); // lats
    }
    torso.computeVertexNormals();
  }
  wear(torso, C.skin);

  // usekh: concentric bands of gold, lapis, carnelian and turquoise
  const bands = [[0.064, 0.084, C.gold], [0.084, 0.104, C.lapis], [0.104, 0.114, C.gold], [0.114, 0.134, C.carnelian], [0.134, 0.144, C.gold]];
  for (const [r0, r1, mat] of bands) {
    wear(sheet(56, 3, (u, v) => {
      const a = u * Math.PI * 2;
      const r = lerp(r0, r1, v);
      const t = (r - 0.064) / 0.15;
      const front = Math.max(0, Math.cos(a));
      const y = 1.53 - t * 0.075 - front * t * 0.07 - Math.abs(Math.sin(a)) * t * 0.03;
      return V(Math.sin(a) * r * 1.22, y, -0.018 + Math.cos(a) * (r * 0.86 + 0.012 + front * 0.03 * t));
    }, (p) => [[I('Spine2'), 1 - smooth(0.12, 0.24, Math.abs(p.x)) * 0.55], [I(p.x > 0 ? 'LeftShoulder' : 'RightShoulder'), smooth(0.12, 0.24, Math.abs(p.x)) * 0.55]]), mat, mat === C.gold ? 0 : 1.1);
  }

  // ── shendyt: pleated linen kilt, gold belt, royal apron ──────────
  const skirt = (p, u, v) => {
    const sideL = smooth(-0.09, 0.09, p.x);
    const hang = smooth(0.0, 0.42, v);
    return [[I('Hips'), 1 - hang * 0.9], [I('LeftUpLeg'), hang * 0.9 * sideL], [I('RightUpLeg'), hang * 0.9 * (1 - sideL)]];
  };
  wear(sheet(65, 12, (u, v) => {
    const a = 0.2 + u * (Math.PI * 2 - 0.4);
    const flare = lerp(1, 1.55, v), pleat = 1 + Math.sin(a * 30) * 0.018 * (0.4 + v);
    const front = Math.max(0, Math.cos(a));
    const length = 0.44 - front * 0.05 + Math.max(0, -Math.cos(a)) * 0.02;
    const room = smooth(0.0, 0.25, v), deep = Math.cos(a) < 0 ? 1 + 0.16 * room : 1;
    return V(Math.sin(a) * 0.166 * flare * pleat * (1 + 0.1 * room), 1.03 - v * length, 0.014 + Math.cos(a) * 0.126 * flare * pleat * deep);
  }, skirt), C.linen);
  wear(tube([[[0, 1.075, 0.016], 0.142, 0.108], [[0, 1.02, 0.016], 0.152, 0.116]], { seg: 36, skin: spine }), C.gold, 1.6);
  wear(sheet(6, 14, (u, v) => V((u - 0.5) * lerp(0.08, 0.15, v), 1.03 - v * 0.42, 0.136 + v * 0.07 + Math.sin(u * Math.PI) * 0.008), skirt), C.apron, 1.6);

  // ── arms: bare, gold bands at the biceps and wrists ──────────────
  for (const [side, s] of [['Left', 1], ['Right', -1]]) {
    const arm = (p) => {
      const x = Math.abs(p.x);
      const shoulder = smooth(0.2, 0.12, x), elbow = smooth(0.39, 0.47, x), wrist = smooth(0.68, 0.73, x);
      return [[I(`${side}Shoulder`), shoulder], [I(`${side}Arm`), (1 - shoulder) * (1 - elbow)], [I(`${side}ForeArm`), elbow * (1 - wrist)], [I(`${side}Hand`), wrist]];
    };
    const ring = (x, ry, rz = ry) => [[s * x, 1.438, -0.048], ry, rz];
    // deltoid, a biceps peak, a forearm that swells below the elbow and narrows to the wrist
    wear(tube([ring(0.08, 0.084, 0.08), ring(0.16, 0.076, 0.072), ring(0.23, 0.062, 0.066), ring(0.29, 0.064, 0.07), ring(0.36, 0.052, 0.056), ring(0.42, 0.045, 0.048),
      ring(0.48, 0.054, 0.05), ring(0.53, 0.054, 0.048), ring(0.6, 0.043, 0.04), ring(0.68, 0.032, 0.03), ring(0.73, 0.03)], { axis: 'x', seg: 32, skin: arm }), C.skin, 1.8);
    wear(tube([ring(0.1, 0.07, 0.06), ring(0.15, 0.092, 0.088), ring(0.21, 0.082, 0.08), ring(0.27, 0.05, 0.05)].map(([c, a, b]) => [[c[0], c[1] + 0.014, c[2] - 0.004], a, b]), { axis: 'x', seg: 28, skin: arm }), C.skin, 1.8);
    for (const [x0, x1, r] of [[0.33, 0.36, 0.058], [0.62, 0.68, 0.045]]) wear(tube([ring(x0, r), ring(x1, r * 0.98)], { axis: 'x', skin: arm }), C.gold, 1.3);
  }

  // ── head: shadow where the face would be ────────────────────────
  fix('Neck', tube([[[0, 1.46, -0.022], 0.05, 0.05], [[0, 1.58, -0.012], 0.046, 0.048]]), C.skin, 1.4);
  // the jackal of the tombs: a black head with a long muzzle and tall ears, lined in gold
  fix('Head', ball(0, HY + 0.035, -0.005, 0.084, 0.104, 0.098), C.jackal, 2);
  fix('Head', tube([[[0, HY + 0.035, 0.05], 0.06, 0.07], [[0, HY + 0.012, 0.11], 0.046, 0.05], [[0, HY - 0.008, 0.18], 0.032, 0.034], [[0, HY - 0.02, 0.24], 0.02, 0.021], [[0, HY - 0.024, 0.262], 0.002, 0.002]], { axis: 'z', seg: 20 }), C.jackal, 2);
  fix('Head', ball(0, HY - 0.014, 0.252, 0.014, 0.011, 0.012), C.void, 1.2);
  fix('Head', tube([[[0, HY - 0.03, 0.04], 0.05, 0.03], [[0, HY - 0.04, 0.12], 0.034, 0.018], [[0, HY - 0.044, 0.22], 0.014, 0.009]], { axis: 'z', seg: 16 }), C.jackal, 1.6);
  fix('Head', new THREE.TorusGeometry(0.058, 0.006, 6, 24).translate(0, HY + 0.03, 0.06), C.gold, 1.2);
  for (const sx of [-1, 1]) {
    fix('Head', new THREE.ConeGeometry(0.036, 0.17, 4, 1).scale(1, 1, 0.45).rotateZ(-sx * 0.16).translate(sx * 0.052, HY + 0.2, -0.01), C.jackal, 1.8);
    fix('Head', new THREE.ConeGeometry(0.022, 0.12, 3, 1).scale(1, 1, 0.3).rotateZ(-sx * 0.16).translate(sx * 0.052, HY + 0.19, 0.008), C.gold, 0);
    fix('Head', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(sx * 0.022, HY + 0.05, 0.09), V(sx * 0.04, HY + 0.058, 0.083), V(sx * 0.06, HY + 0.05, 0.07), V(sx * 0.074, HY + 0.044, 0.052)]), 12, 0.0035, 5), C.gold, 0);
  }
  // the head's rest-pose frame: mask points (like the mouth under the muzzle) follow the head wherever it turns
  const headBind = bone.Head.matrixWorld.clone().invert();
  // the eye glow is built about its own centre and placed at the eye, so swelling it never lifts it off the face
  const eyes = [-0.04, 0.04].map((x) => { const m = fix('Head', ball(0, 0, 0, 0.014, 0.005, 0.004), C.eye, 0); m.position.set(x, HY + 0.047, 0.084); return m; });
  eyes.forEach((e) => { e.scale.setScalar(0.001); });

  // nemes: a striped cap that falls into lappets over the chest and gathers at the back
  const nemes = (p, u, v) => [[I('Head'), 1 - smooth(0.25, 0.75, v)], [I('Spine2'), smooth(0.25, 0.75, v)]];
  wear(sheet(56, 26, (u, v) => {
    const a = 0.72 + u * (Math.PI * 2 - 1.44); // around the back, leaving the face open
    const ca = Math.cos(a);
    const front = smooth(0.0, 0.62, ca);
    const backness = smooth(-0.3, -0.95, ca);
    const k = Math.pow(v, 0.85);
    const bottom = lerp(1.425, 1.24, front) - backness * 0.06;
    const y = lerp(HY + 0.066, bottom, v);
    const rx = lerp(0.104, 0.215, k) * (1 - backness * 0.42 * v) + front * v * 0.01;
    const rz = lerp(0.114, 0.16, k) * (1 - backness * 0.1 * v) + front * k * 0.03;
    const z = -0.008 + ca * rz + front * v * 0.02;
    return V(Math.sin(a) * rx, y, z);
  }, nemes), C.nemes, 2.4, true);
  for (const m of headParts) m.traverse((o) => o.layers.set(HEAD_LAYER));

  // the cloak, hung from the shoulders
  const cape = cloth(11, 15, 1.2, 0.5, 1.9, C.cloak);
  scene.add(cape.mesh);

  // ── motion ────────────────────────────────────────────────
  const mixer = new THREE.AnimationMixer(model);
  const action = (name) => { const act = mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, name)); act.play(); return act; };
  const idle = action('idle'), walk = action('walk');
  const STRIDE = 1.5, gait = { w: 0, on: false };
  // three's mixer writes a bone only when the clip's value changed since last frame. When he stands still the
  // value repeats, the write is skipped, and the corrections laid on top below would pile up frame after frame
  // (arm rising, legs splaying into a T). So each frame starts from last frame's clean clip pose.
  const rig = []; model.traverse((o) => { if (o.isBone) rig.push({ o, q: o.quaternion.clone(), p: o.position.clone(), s: o.scale.clone() }); });
  const restoreClip = () => { for (const b of rig) { b.o.quaternion.copy(b.q); b.o.position.copy(b.p); b.o.scale.copy(b.s); } };
  const keepClip = () => { for (const b of rig) { b.q.copy(b.o.quaternion); b.p.copy(b.o.position); b.s.copy(b.o.scale); } };
  const world = (name, out = V()) => out.setFromMatrixPosition(bone[name].matrixWorld);
  const indexRest = { Left: [1, 2, 3].map((k) => bone[`LeftHandIndex${k}`]?.quaternion.clone()), Right: [1, 2, 3].map((k) => bone[`RightHandIndex${k}`]?.quaternion.clone()) };
  const hipsRest = bone.Hips.quaternion.clone(), hipsRestPos = bone.Hips.position.clone();

  const fwd = V(), back = V(), across = V(), up = V(0, 1, 0), L = V(), R = V(), hips = V(), neck = V(), tmp = V(), top = V(), axis = V(), d1 = V();
  const local = (v, out) => out.set(v[0], v[1], v[2]).applyQuaternion(group.quaternion).normalize();
  // thigh and shin of both legs, as segments the cloak has to stay behind
  const LIMBS = ['Left', 'Right'].flatMap((side) => [[`${side}UpLeg`, `${side}Leg`], [`${side}Leg`, `${side}Foot`]]).map(([a, b]) => ({ a, b, p: V(), q: V() }));
  const near = V(), seg = V();
  const keepOffLegs = (p) => {
    for (const l of LIMBS) {
      seg.copy(l.q).sub(l.p);
      const t = clamp(near.copy(p).sub(l.p).dot(seg) / Math.max(seg.lengthSq(), 1e-6), 0, 1);
      near.copy(l.p).addScaledVector(seg, t);
      const ahead = (p.x - near.x) * fwd.x + (p.z - near.z) * fwd.z;
      const wide = Math.abs((p.x - near.x) * across.x + (p.z - near.z) * across.z);
      if (wide < 0.17 && Math.abs(p.y - near.y) < 0.14 && ahead > -0.14) p.addScaledVector(back, ahead + 0.14);
    }
  };
  const keepOut = (p) => {
    axis.copy(neck).sub(hips);
    const t = clamp(tmp.copy(p).sub(hips).dot(axis) / axis.lengthSq(), -1.4, 1);
    tmp.copy(hips).addScaledVector(axis, t);
    const ahead = (p.x - tmp.x) * fwd.x + (p.z - tmp.z) * fwd.z;
    const wide = Math.abs((p.x - tmp.x) * across.x + (p.z - tmp.z) * across.z);
    const limit = t > 0.55 ? -0.2 : t < 0 ? -0.25 : -0.21;
    if (wide < 0.36 && ahead > limit) p.addScaledVector(back, ahead - limit);
    keepOffLegs(p);
  };
  const pose = (side, arm, fore, w) => {
    if (w < 0.001) return;
    aim(bone[`${side}Arm`], bone[`${side}ForeArm`], local(arm, d1), w);
    aim(bone[`${side}ForeArm`], bone[`${side}Hand`], local(fore, d1), w);
  };
  // two-bone reach: put the grip of a hand on a world point, the elbow bending towards `pole`
  const S = V(), E = V(), G = V(), u = V(), pv = V();
  const reachTo = (side, target, pole, w) => {
    if (w < 0.001) return;
    world(`${side}Arm`, S); world(`${side}ForeArm`, E); world(`${side}Hand`, G);
    const a = S.distanceTo(E);
    const b = E.distanceTo(G) + world(`${side}HandMiddle1`, pv).distanceTo(G) * 0.85;
    u.copy(target).sub(S);
    const d = clamp(u.length(), Math.abs(a - b) + 0.01, a + b - 0.005);
    u.normalize();
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    pv.copy(pole).addScaledVector(u, -pole.dot(u)).normalize();
    E.copy(S).addScaledVector(u, a * cosA).addScaledVector(pv, a * sinA);
    aim(bone[`${side}Arm`], bone[`${side}ForeArm`], d1.copy(E).sub(S).normalize(), w);
    world(`${side}ForeArm`, E);
    aim(bone[`${side}ForeArm`], bone[`${side}Hand`], d1.copy(target).sub(E).normalize(), w);
  };
  const pole = V(), mouth = V(), ptHand = V(), tAxis = V(), tilt = V(0, 1, 0);

  // close the fingers round whatever the hand holds; the axis comes from the hand itself
  const fv = V(), fn = V(), fl = V(), fa = V(), fp = V();
  // turn a hand about its own length until the palm faces `target` (a world direction)
  const twist = (side, target, w, roll = true) => {
    if (w < 0.01) return;
    world(`${side}HandMiddle1`, fv).sub(world(`${side}Hand`, fp)).normalize();
    world(`${side}HandIndex1`, fl).sub(world(`${side}HandPinky1`, fa)).normalize();
    fn.crossVectors(fl, fv).normalize();
    world(`${side}HandThumb1`, fa).sub(fp);
    if (fn.dot(fa) < 0) fn.negate();
    fn.addScaledVector(fv, -fn.dot(fv)).normalize();
    fa.copy(target).addScaledVector(fv, -target.dot(fv));
    if (fa.lengthSq() < 1e-4) return;
    fa.normalize();
    const angle = Math.atan2(fl.crossVectors(fn, fa).dot(fv), fn.dot(fa));
    if (roll) {
      // most of the turn is the forearm rolling about its own length (radius over ulna), so the wrist
      // never wrings like a twisted rag; the hand finishes the rest
      const axisF = world(`${side}Hand`, V()).sub(world(`${side}ForeArm`, V())).normalize();
      turn(bone[`${side}ForeArm`], axisF, angle * w * 0.7);
      return twist(side, target, w, false);
    }
    turn(bone[`${side}Hand`], fv.clone(), angle * w);
    bone[`${side}Hand`].updateMatrixWorld(true);
  };
  const palmNormal = (side, out) => {
    world(`${side}HandMiddle1`, fv).sub(world(`${side}Hand`, fp)).normalize();
    world(`${side}HandIndex1`, fl).sub(world(`${side}HandPinky1`, fa)).normalize();
    out.crossVectors(fl, fv).normalize();
    world(`${side}HandThumb1`, fa).sub(fp);
    if (out.dot(fa) < 0) out.negate();
    return out;
  };
  const curl = (side, amount, only = null) => {
    if (amount < 0.01) return;
    const H = bone[`${side}Hand`];
    world(`${side}HandMiddle1`, fv).sub(world(`${side}Hand`, fp)).normalize();
    world(`${side}HandIndex1`, fl).sub(world(`${side}HandPinky1`, fa)).normalize();
    fn.crossVectors(fl, fv).normalize();
    world(`${side}HandThumb1`, fa).sub(fp);
    if (fn.dot(fa) < 0) fn.negate(); // the palm is on the thumb's side
    // a closing hand brings its fingers together first: line each one up beside the middle finger
    world(`${side}HandMiddle2`, fl).sub(world(`${side}HandMiddle1`, fp)).normalize();
    for (const f of ['Index', 'Ring', 'Pinky']) {
      const b = bone[`${side}Hand${f}1`];
      if (!b || !bone[`${side}Hand${f}2`]) continue;
      world(`${side}Hand${f}2`, fa).sub(world(`${side}Hand${f}1`, fp)).normalize();
      const sp = Math.atan2(fv.crossVectors(fa, fl).dot(fn), fa.dot(fl));
      turn(b, fn.clone(), sp * Math.min(amount, 1) * 0.85);
    }
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) {
      for (let k = 1; k <= 3; k++) {
        const b = bone[`${side}Hand${f}${k}`], c = bone[`${side}Hand${f}${k + 1}`];
        if (!b || !c) continue;
        world(`${side}Hand${f}${k + 1}`, fa).sub(world(`${side}Hand${f}${k}`, fp)).normalize();
        fa.cross(fn).normalize();
        turn(b, fa, amount * (only ? only[f] : 1) * [0.95, 1.0, 0.72][k - 1]);
      }
    }
    for (const k of [2, 3]) {
      const b = bone[`${side}HandThumb${k}`];
      if (b) { world(`${side}HandThumb${k + 1}`, fa).sub(world(`${side}HandThumb${k}`, fp)).normalize(); fa.cross(fn).normalize(); turn(b, fa, amount * (only ? only.thumb : 0.75)); }
    }
    H.updateMatrixWorld(true);
  };
  const palm = { Left: V(), Right: V() };

  return {
    group,
    cloak: cape.mesh,
    // the middle of a closed fist: where a handle or a stem sits
    grip: (side, out = V()) => out.copy(palm[side]),
    // the line of the torch in his right fist: upright, or leaning head first into what he lights
    torchAxis: (out = V()) => out.copy(tilt),
    materials: C,
    head: (out = V()) => world('Head', out),
    hand: (side, out = V()) => world(`${side}Hand`, out),
    bone,
    /**
     * speed: metres per second the body is actually moving
     * torch: right hand holds a torch up    reach: right hand on the wall ahead
     * cup: both hands hold the cup          drink: the cup to the mouth, head back
     * spread: arms out, rising              palm: left hand forward, offering light
     * gaze: head turn in radians            eyes: 0..1 eye fire
     */
    update(dt, time, { speed = 0, wind = 0.25, torch = 0, reach = 0, cup = 0, drink = 0, spread = 0, palm: offer = 0, gaze = 0, eyes: eyeFire = 0, lift = 0, grab = 0, grabAt = null, fist = 0, carryAt = null, carryW = 1, pointAt = null, hideRight = false, travel = null } = {}) {
      restoreClip();
      // steps are tied to the ground he covers: one full cycle (two steps) per STRIDE metres, so his feet
      // never slide, and when the scroll stops he settles into a stand instead of freezing mid-stride
      if (speed > 0.3) gait.on = true; else if (speed < 0.08) gait.on = false;
      gait.w += ((gait.on ? clamp((speed - 0.05) / 0.55, 0.3, 1) : 0) - gait.w) * (1 - Math.exp(-dt * (gait.on ? 4 : 2.2)));
      const w = gait.w * gait.w * (3 - 2 * gait.w);
      walk.setEffectiveWeight(w);
      idle.setEffectiveWeight(1 - w);
      if (travel !== null) {
        const D = walk.getClip().duration;
        walk.time = ((travel / STRIDE) % 1 + 1) % 1 * D;
        walk.setEffectiveTimeScale(0);
      } else walk.setEffectiveTimeScale(clamp(speed / 1.3, 0.6, 1.7));
      mixer.update(dt);
      keepClip();
      group.updateMatrixWorld(true);
      fwd.set(0, 0, 1).applyQuaternion(group.quaternion);
      back.copy(fwd).negate();
      across.set(1, 0, 0).applyQuaternion(group.quaternion);

      // a man's walk: the clip sways its hips and sets one foot in front of the other like a catwalk.
      // Square the pelvis, plant the feet at shoulder width with the toes turned out, carry the arms
      // a little off the body and lean into the stride.
      bone.Hips.quaternion.slerp(hipsRest, 0.5 * w);
      bone.Hips.position.x = lerp(bone.Hips.position.x, hipsRestPos.x, 0.65 * w);
      bone.Hips.updateMatrixWorld(true);
      turn(bone.LeftUpLeg, fwd, 0.075); turn(bone.RightUpLeg, fwd, -0.075);
      turn(bone.LeftUpLeg, up, 0.11); turn(bone.RightUpLeg, up, -0.11);
      turn(bone.LeftArm, fwd, 0.13); turn(bone.RightArm, fwd, -0.13);
      turn(bone.Spine, across, 0.05 * w);
      turn(bone.Spine2, across, -0.03); // chest up, shoulders back

      // torch held out to the right and a little forward, the flame clear of his eyes
      pose('Right', [-0.38, -0.84, 0.39], [-0.12, 0.42, 0.9], torch * (1 - reach) * (1 - cup) * (1 - grab));
      // seen through his eyes the torch is carried at a point in front of the camera, so fist and flame both read
      if (carryAt) reachTo('Right', carryAt, pole.copy(across).multiplyScalar(-0.7).add(V(0, -1, 0)), carryW * torch * (1 - reach) * (1 - cup) * (1 - grab));
      tilt.set(0, 1, 0);
      if (grab > 0.001 && grabAt) {
        // the right hand goes to a point in the world: a torch on a pole, a bracket, a basin. With a torch in
        // his fist he does not let go of it: he leans it head first towards the thing and brings the flame there
        world('RightArm', tmp);
        const lean = grab * torch;
        tAxis.copy(grabAt).sub(tmp).normalize().add(d1.set(0, 0.35, 0)).normalize();
        ptHand.copy(grabAt).addScaledVector(tAxis, -0.36 * torch);
        reachTo('Right', ptHand, pole.copy(across).multiplyScalar(-0.6).add(V(0, -1, 0)), grab);
        tilt.lerp(tAxis, lean).normalize();
      }
      pose('Right', [-0.14, 0.02, 1], [-0.04, 0.2, 1], reach);
      const hold = cup * (1 - drink);
      // the right hand holds the cup by its stem, the left steadies the foot of it
      pose('Right', [-0.26, -0.78, 0.57], [0.36, 0.3, 0.88], hold);
      pose('Left', [0.24, -0.82, 0.52], [-0.42, 0.16, 0.89], hold * 0.85);
      // drinking: elbow down, forearm up, the cup brought to the side of the muzzle
      pose('Right', [-0.1, -0.3, 0.95], [0.72, 0.68, -0.12], drink);
      pose('Right', [-1, 0.5, 0.14], [-1, 0.62, 0.2], spread);
      pose('Left', [1, 0.5, 0.14], [1, 0.62, 0.2], spread * (1 - offer));
      pose('Left', [0.22, -0.02, 1], [0.04, 0.14, 1], offer);
      if (pointAt && offer > 0.001) {
        // he points at the stela that is burning in: the arm out along the line to it, the elbow barely bent
        // the hand goes out in front, a little left of and below his eyes, and the finger aims from there
        world('Head', ptHand);
        d1.copy(pointAt).sub(ptHand).normalize();
        ptHand.addScaledVector(d1, 0.56).addScaledVector(across, 0.32).add(tmp.set(0, -0.1, 0));
        reachTo('Left', ptHand, pole.copy(across).multiplyScalar(0.6).add(V(0, -1, 0)), offer);
        aim(bone.LeftHand, bone.LeftHandIndex1, d1.copy(pointAt).sub(world('LeftHand', tmp)).normalize(), offer);
        twist('Left', V(0, -1, 0).addScaledVector(across, -0.8).normalize(), offer * 0.8); // palm down and in, thumb up
      }
      if (spread > 0.001) {
        // legs hang, toes point down as he rises
        for (const side of ['Left', 'Right']) aim(bone[`${side}Foot`], bone[`${side}ToeBase`], local([0, -0.7, 0.7], d1), spread * 0.8);
      }
      turn(bone.Neck, up, gaze * 0.45);
      turn(bone.Head, up, gaze * 0.55);
      if (drink > 0.001) {
        turn(bone.Neck, across, -drink * 0.12);
        turn(bone.Head, across, -drink * 0.3);
        bone.Head.updateMatrixWorld(true);
        // the mouth sits under the muzzle, where the jaw meets it; it moves with the tilted head
        // the cup's lip goes to the tip of the muzzle, just under the nose, and it is tipped up high, base raised
        mouth.set(0, HY - 0.036, 0.245).applyMatrix4(headBind).applyMatrix4(bone.Head.matrixWorld);
        // the cup (0.3 tall, stem 0.09 below the fist) leans its rim back to his mouth: work out where the fist must be
        tmp.copy(up).addScaledVector(fwd, -1.8 * drink).normalize();
        // people drink from the lower edge of the rim, not the middle of the opening: that edge (the one tipped
        // towards him, 0.097 out from the axis and 0.295 up the cup) is what meets his mouth
        d1.copy(tmp).multiplyScalar(tmp.y).sub(up).normalize(); // straight down, flattened into the plane of the rim
        mouth.addScaledVector(fwd, 0.04).addScaledVector(d1, -0.097).addScaledVector(tmp, -0.295).add(d1.set(0, 0.09, 0)).addScaledVector(across, -0.015);
        reachTo('Right', mouth, pole.copy(across).multiplyScalar(-0.8).add(V(0, -1, 0)), drink);
      }
      if (lift > 0.001) turn(bone.Spine2, across, -lift * 0.12);

      // an upright torch is gripped thumb up, the palm turned in towards his left
      twist('Right', across, torch * (1 - reach) * (1 - cup) * (1 - grab) * (1 - spread));
      // the shaft runs through the hollow of the fist: turn the hand until the line from the little finger's
      // knuckle to the index finger's lies along the torch, then the fingers close round it and nothing crosses
      const grip = torch * (1 - reach) * (1 - cup) * (1 - spread);
      if (grip > 0.01) {
        world('RightHandIndex1', fa).sub(world('RightHandPinky1', fp)).normalize();
        const ang = Math.acos(clamp(fa.dot(tilt), -1, 1));
        if (ang > 1e-3) turn(bone.RightHand, V().crossVectors(fa, tilt).normalize(), ang * grip);
      }
      curl('Right', fist * 1.1);
      if (grip > 0.01) {
        world('RightHandIndex1', fa).sub(world('RightHandPinky1', fp)).normalize();
        tilt.lerp(fa, grip).normalize();
      }
      curl('Left', (0.25 + cup * (1 - drink) * 0.5) * (1 - offer));
      // a pointing hand: index straight, the other three folded into the palm, the thumb over them
      if (offer > 0.001) {
        // the index straightens out of the clip's relaxed curl
        [1, 2, 3].forEach((k, j) => { const b = bone[`LeftHandIndex${k}`]; if (b && indexRest.Left[j]) b.quaternion.slerp(indexRest.Left[j], offer); });
        bone.LeftHand.updateMatrixWorld(true);
      }
      curl('Left', offer * 1.25, { Index: 0, Middle: 1, Ring: 1, Pinky: 1, thumb: 0.9 });
      // the grip is the hollow of the fist: past the knuckles' base and in from them towards the palm
      for (const side of ['Left', 'Right']) {
        world(`${side}Hand`, palm[side]).lerp(world(`${side}HandMiddle1`, fp), 0.7);
        palm[side].addScaledVector(palmNormal(side, fn), 0.034);
      }
      // with the torch in it, the right hand is drawn by the fist modelled round the handle; the mannequin's folds away
      if (hideRight) { bone.RightHand.scale.setScalar(1e-3); bone.RightHand.updateMatrixWorld(true); }
      const e = eyeFire < 0.01 ? 0.001 : eyeFire;
      eyes.forEach((m) => m.scale.set(e, 1 + e * 0.3, 1));

      group.updateMatrixWorld(true);
      world('Hips', hips);
      world('Neck', neck);
      world('LeftArm', L);
      world('RightArm', R);
      for (const l of LIMBS) { world(l.a, l.p); world(l.b, l.q); }
      cape.step(dt, time, (u) => top.copy(R).lerp(L, u * 1.16 - 0.08).addScaledVector(back, 0.12 + Math.sin(u * Math.PI) * 0.07).setY(lerp(R.y, L.y, u) + 0.05), back, keepOut, wind + w * 0.15, lift);
    },
    reset() { cape.reset(); gait.w = 0; gait.on = false; },
  };
}
