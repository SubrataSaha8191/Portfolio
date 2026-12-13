// The hooded wanderer: an original costume built to fit a motion-captured skeleton.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ink, INK, lined } from './ink';

const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

let pending;
export const loadBody = () => (pending ??= new GLTFLoader().loadAsync('/models/figure.glb'));

// ── building blocks ─────────────────────────────────────────
// a surface from a grid of points; `skin(i, j)` gives [[bone, weight], ...]
function sheet(cols, rows, point, skin) {
  const pos = [], idx = [], bones = [], weights = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const p = point(i / (cols - 1), j / (rows - 1));
      pos.push(p.x, p.y, p.z);
      if (skin) {
        const w = skin(p, i / (cols - 1), j / (rows - 1)).filter((e) => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4);
        const total = w.reduce((s, e) => s + e[1], 0) || 1;
        for (let k = 0; k < 4; k++) { bones.push(w[k]?.[0] ?? 0); weights.push((w[k]?.[1] ?? 0) / total); }
      }
    }
  }
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  // face the triangles away from the middle of each row, whichever way the surface was described
  let out = 0;
  const P = (k) => V(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
  const mids = Array.from({ length: rows }, (_, j) => { const m = V(); for (let i = 0; i < cols; i++) m.add(P(j * cols + i)); return m.divideScalar(cols); });
  for (let t = 0; t < idx.length; t += 3) {
    const p0 = P(idx[t]), p1 = P(idx[t + 1]), p2 = P(idx[t + 2]);
    const centre = p0.clone().add(p1).add(p2).divideScalar(3);
    const normal = p1.sub(p0).cross(p2.sub(p0));
    out += normal.dot(centre.sub(mids[Math.floor(idx[t] / cols)]));
  }
  if (out < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (skin) {
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  }
  g.setIndex(idx);
  g.computeVertexNormals();
  // join the normals along a closed seam
  const n = g.attributes.normal, a = V(), b = V();
  for (let j = 0; j < rows; j++) {
    const l = j * cols, r = l + cols - 1;
    if (Math.hypot(pos[l * 3] - pos[r * 3], pos[l * 3 + 1] - pos[r * 3 + 1], pos[l * 3 + 2] - pos[r * 3 + 2]) > 1e-4) continue;
    a.fromBufferAttribute(n, l).add(b.fromBufferAttribute(n, r)).normalize();
    n.setXYZ(l, a.x, a.y, a.z);
    n.setXYZ(r, a.x, a.y, a.z);
  }
  return g;
}

// rings threaded along a path: [centre, radius across, radius deep]
function tube(rings, { axis = 'y', seg = 28, fold = 0, folds = 7, arc = Math.PI * 2, from = -Math.PI, skin } = {}) {
  const curve = (k) => {
    const s = k * (rings.length - 1), i = Math.min(Math.floor(s), rings.length - 2), t = s - i;
    const [c0, a0, b0] = rings[i], [c1, a1, b1] = rings[i + 1];
    return [c0.map((v, n) => lerp(v, c1[n], t)), lerp(a0, a1, t), lerp(b0, b1, t)];
  };
  return sheet(seg + 1, (rings.length - 1) * 4 + 1, (u, v) => {
    const a = from + u * arc;
    const [c, rx, rz] = curve(v);
    const f = 1 + Math.sin(a * folds + v * 5) * fold;
    if (axis === 'x') return V(c[0], c[1] + Math.cos(a) * rx * f, c[2] + Math.sin(a) * rz * f);
    if (axis === 'z') return V(c[0] + Math.sin(a) * rx * f, c[1] + Math.cos(a) * rz * f, c[2]);
    return V(c[0] + Math.sin(a) * rx * f, c[1], c[2] + Math.cos(a) * rz * f);
  }, skin);
}

const ball = (x, y, z, rx, ry, rz) => new THREE.SphereGeometry(1, 24, 18).scale(rx, ry, rz).translate(x, y, z);

// verlet cloth hung from a moving edge
function cloth(cols, rows, length, width, taper, material) {
  const geometry = new THREE.PlaneGeometry(1, 1, cols - 1, rows - 1);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  lined(mesh, 2.4);
  const n = cols * rows;
  const pos = Array.from({ length: n }, () => V());
  const old = Array.from({ length: n }, () => V());
  const links = [];
  const restY = length / (rows - 1);
  const restX = (r) => (width * lerp(1, taper, r / (rows - 1))) / (cols - 1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c) links.push([i, i - 1, restX(r)]);
      if (r) links.push([i, i - cols, restY]);
      if (r && c) links.push([i, i - cols - 1, Math.hypot(restY, restX(r))]);
      if (r && c < cols - 1) links.push([i, i - cols + 1, Math.hypot(restY, restX(r))]);
    }
  }
  const d = V();
  let placed = false;
  return {
    mesh,
    step(dt, time, top, back, keepOut, wind, lift) {
      if (!placed) {
        placed = true;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          pos[i].copy(top(c / (cols - 1))).addScaledVector(back, r * 0.035).y -= r * restY;
          old[i].copy(pos[i]);
        }
      }
      const h = Math.min(dt, 1 / 40) / 2;
      for (let s = 0; s < 2 && h > 0; s++) {
        for (let i = cols; i < n; i++) {
          const p = pos[i];
          d.copy(p).sub(old[i]).multiplyScalar(0.972);
          old[i].copy(p);
          p.add(d);
          p.y -= (7 - lift * 20) * h * h;
          const gust = wind * (0.65 + 0.35 * Math.sin(time * 3.4 + (i % cols) * 0.8 + Math.floor(i / cols) * 0.5));
          p.addScaledVector(back, (1.1 + gust * 8) * h * h);
          p.x += Math.sin(time * 2.6 + i * 0.6) * gust * 2.2 * h * h;
          p.y += gust * gust * 2.4 * h * h;
        }
        for (let c = 0; c < cols; c++) { pos[c].copy(top(c / (cols - 1))); old[c].copy(pos[c]); }
        for (let k = 0; k < 3; k++) {
          for (const [i, j, rest] of links) {
            d.copy(pos[i]).sub(pos[j]);
            const l = d.length() || 1;
            d.multiplyScalar((l - rest) / l);
            if (j < cols) pos[i].sub(d);
            else if (i < cols) pos[j].add(d);
            else { pos[i].addScaledVector(d, -0.5); pos[j].addScaledVector(d, 0.5); }
          }
          for (let i = cols; i < n; i++) keepOut(pos[i]);
        }
      }
      const out = geometry.attributes.position;
      pos.forEach((p, i) => out.setXYZ(i, p.x, p.y, p.z));
      out.needsUpdate = true;
      geometry.computeVertexNormals();
    },
    reset() { placed = false; },
  };
}

// turn a bone so that it points along a world direction
const a = V(), b = V(), q = new THREE.Quaternion(), qw = new THREE.Quaternion(), qp = new THREE.Quaternion(), id = new THREE.Quaternion();
function aim(bone, child, dir, weight = 1) {
  if (weight <= 0.001) return;
  bone.updateWorldMatrix(true, false);
  child.updateWorldMatrix(false, false);
  a.setFromMatrixPosition(bone.matrixWorld);
  b.setFromMatrixPosition(child.matrixWorld).sub(a).normalize();
  q.setFromUnitVectors(b, dir);
  if (weight < 1) q.slerp(id, 1 - weight);
  bone.getWorldQuaternion(qw);
  bone.parent.getWorldQuaternion(qp);
  bone.quaternion.copy(qp.invert().multiply(q).multiply(qw));
  bone.updateMatrixWorld(true);
}

const GUARD = { arm: [0.34, -0.86, 0.22], fore: [-0.3, 0.66, 0.68] };
const WIND = { arm: [0.52, -0.42, -0.74], fore: [-0.12, 0.05, 1] };

// ── the wanderer ────────────────────────────────────────────
export function createHero(gltf, scene, { fog } = {}) {
  const paint = (colour, extra) => ink(colour, { rim: 0.9, fog, far: 160, gap: 4, ...extra });
  const C = {
    cloak: paint(0x8a2a1c, { side: THREE.DoubleSide, inside: 0x39406a, shade: 0.05, grain: 0.34 }),
    coat: paint(0xd9cdb4, { side: THREE.DoubleSide, inside: 0x6a5a58, grain: 0.4 }),
    tunic: paint(0x4a4560, { shade: 0.12 }),
    leather: paint(0x7a4a33, { shade: 0.08, grain: 0.3 }),
    strap: paint(0x7a4a33, { side: THREE.DoubleSide }),
    dark: paint(0x2e2634, { shade: 0.1 }),
    sash: paint(0xc33c1c, { side: THREE.DoubleSide }),
    metal: paint(0xcfa45a, { gap: 3, shade: 0.06 }),
    skin: ink(0xd6a07a, { fog, far: 160, gap: 3.4, angle: 1.45, shade: -0.04, stubble: true, rim: 0.6 }),
    lip: ink(0xa4584c, { fog, far: 160, gap: 3 }),
    void: new THREE.MeshBasicMaterial({ color: INK }),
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

  const wear = (geometry, material, line = 2.6) => {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bind(skeleton, identity);
    mesh.frustumCulled = false;
    if (line) lined(mesh, line);
    group.add(mesh);
    return mesh;
  };
  // something rigid fixed to one bone, modelled where it sits in the rest pose
  const fix = (name, geometry, material, line = 2.4) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    if (line) lined(mesh, line);
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(bone[name].matrixWorld).invert();
    holder.add(mesh);
    bone[name].add(holder);
    return mesh;
  };

  // keep only the hands of the mannequin, as gloves
  const hands = [];
  model.traverse((o) => { if (o.isSkinnedMesh) hands.push(o); });
  for (const mesh of hands) {
    const names = mesh.skeleton.bones.map((x) => x.name);
    const g = mesh.geometry.clone();
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, index = g.index.array;
    const isHand = (v) => {
      let best = 0;
      for (let k = 1; k < 4; k++) if (sw.getComponent(v, k) > sw.getComponent(v, best)) best = k;
      return /Hand/.test(names[si.getComponent(v, best)]);
    };
    const keep = [];
    for (let t = 0; t < index.length; t += 3) if (isHand(index[t]) && isHand(index[t + 1]) && isHand(index[t + 2])) keep.push(index[t], index[t + 1], index[t + 2]);
    g.setIndex(keep);
    mesh.geometry = g;
    mesh.material = C.leather;
    mesh.frustumCulled = false;
    if (keep.length) lined(mesh, 1.6);
  }

  // legs and boots
  for (const [side, s] of [['Left', 1], ['Right', -1]]) {
    const x = s * 0.092;
    const leg = (p) => {
      const knee = smooth(0.6, 0.46, p.y), hip = smooth(0.9, 1.02, p.y), foot = smooth(0.14, 0.06, p.y);
      return [[I(`${side}UpLeg`), (1 - knee) * (1 - hip)], [I(`${side}Leg`), knee * (1 - foot)], [I(`${side}Foot`), foot], [I('Hips'), hip]];
    };
    wear(tube([[[x, 1.02, 0.01], 0.1, 0.1], [[x, 0.85, 0.01], 0.092, 0.095], [[x, 0.55, 0.008], 0.062, 0.066], [[x, 0.42, 0], 0.06, 0.066]], { fold: 0.05, folds: 5, skin: leg }), C.tunic);
    wear(tube([[[x, 0.5, 0.01], 0.078, 0.084], [[x, 0.46, 0], 0.066, 0.072], [[x, 0.3, -0.012], 0.068, 0.078], [[x, 0.14, -0.018], 0.052, 0.06], [[x, 0.05, -0.02], 0.058, 0.068]], { skin: leg }), C.leather);
    const toe = (p) => { const t = smooth(0.06, 0.12, p.z); return [[I(`${side}Foot`), 1 - t], [I(`${side}ToeBase`), t]]; };
    wear(tube([[[x, 0.055, -0.085], 0.01, 0.01], [[x, 0.062, -0.06], 0.055, 0.058], [[x, 0.055, 0.03], 0.058, 0.052], [[x, 0.035, 0.12], 0.052, 0.036], [[x, 0.028, 0.175], 0.02, 0.02]], { axis: 'z', skin: toe }), C.dark);
    for (const [y, r] of [[0.44, 0.072], [0.25, 0.076]]) wear(tube([[[x, y + 0.022, -0.006], r, r * 1.1], [[x, y - 0.022, -0.006], r, r * 1.1]], { skin: leg }), C.dark, 1.6);
  }

  // torso
  const spine = (p) => {
    const y = p.y;
    return [[I('Hips'), 1 - smooth(1.03, 1.14, y)], [I('Spine'), smooth(1.03, 1.14, y) * (1 - smooth(1.14, 1.24, y))], [I('Spine1'), smooth(1.14, 1.24, y) * (1 - smooth(1.24, 1.34, y))], [I('Spine2'), smooth(1.24, 1.34, y)]];
  };
  wear(tube([[[0, 0.94, 0.012], 0.15, 0.11], [[0, 1.08, 0.018], 0.135, 0.102], [[0, 1.22, 0.012], 0.158, 0.114], [[0, 1.36, -0.004], 0.188, 0.126], [[0, 1.45, -0.022], 0.16, 0.098], [[0, 1.52, -0.022], 0.066, 0.064]], { seg: 36, fold: 0.022, folds: 9, skin: spine }), C.tunic);
  // crossed straps and belt
  for (const s of [1, -1]) {
    wear(sheet(2, 22, (u, v) => {
      const x = s * lerp(0.15, -0.13, v) + (u - 0.5) * 0.045, y = lerp(1.43, 1.06, v);
      const z = 0.028 + Math.sqrt(Math.max(0, 1 - (x / 0.215) ** 2)) * lerp(0.112, 0.102, v);
      return V(x, y + (u - 0.5) * s * 0.025, z);
    }, spine), C.strap, 0);
  }
  wear(tube([[[0, 1.085, 0.018], 0.15, 0.116], [[0, 1.02, 0.018], 0.158, 0.12]], { seg: 36, skin: spine }), C.leather);
  wear(tube([[[0, 1.115, 0.018], 0.146, 0.114], [[0, 1.08, 0.018], 0.152, 0.12]], { seg: 36, fold: 0.04, folds: 13, skin: spine }), C.sash, 1.6);
  fix('Hips', new THREE.TorusGeometry(0.036, 0.011, 8, 20).translate(0, 1.052, 0.142), C.metal, 1.6);
  for (const x of [-0.12, 0.11]) fix('Hips', new THREE.BoxGeometry(0.07, 0.085, 0.045).translate(x, 0.98, 0.115), C.leather);

  // coat skirt: split at the front, following each thigh
  const skirt = (p, u, v) => {
    const sideL = smooth(-0.09, 0.09, p.x);
    const hang = smooth(0.02, 0.55, v), shin = smooth(0.6, 1, v);
    return [[I('Hips'), 1 - hang * 0.82], [I('LeftUpLeg'), hang * 0.82 * sideL * (1 - shin * 0.45)], [I('RightUpLeg'), hang * 0.82 * (1 - sideL) * (1 - shin * 0.45)], [I('LeftLeg'), shin * 0.37 * sideL], [I('RightLeg'), shin * 0.37 * (1 - sideL)]];
  };
  wear(sheet(49, 17, (u, v) => {
    const a = 0.34 + u * (Math.PI * 2 - 0.68);
    const behind = Math.max(0, -Math.cos(a));
    const flare = lerp(1, 1.75, v), pleat = 1 + Math.sin(a * 11) * 0.085 * v + Math.sin(a * 4 + 1) * 0.04 * v;
    const length = 0.46 + behind * behind * 0.16 + (Math.abs(a - Math.PI) < 0.35 ? -0.06 : 0);
    return V(Math.sin(a) * 0.16 * flare * pleat, 1.05 - v * length, 0.015 + Math.cos(a) * 0.125 * flare * pleat);
  }, skirt), C.coat);
  // ember trim down both front edges, and a hanging sash
  for (const [u0, s] of [[0.34, 1], [-0.34, -1]]) {
    wear(sheet(2, 16, (u, v) => {
      const a = u0 + s * u * 0.11, flare = lerp(1, 1.75, v);
      return V(Math.sin(a) * 0.163 * flare, 1.05 - v * 0.46, 0.017 + Math.cos(a) * 0.128 * flare);
    }, (p, u, v) => skirt(p, u, v)), C.sash, 0);
  }
  wear(sheet(5, 14, (u, v) => V((u - 0.5) * lerp(0.1, 0.13, v) + Math.sin(v * 7) * 0.006, 1.07 - v * 0.52, 0.142 + v * 0.085 + Math.sin(u * 9) * 0.006), skirt), C.sash);

  // arms: loose sleeves into laced bracers, a plate on the left shoulder
  for (const [side, s] of [['Left', 1], ['Right', -1]]) {
    const arm = (p) => {
      const x = Math.abs(p.x);
      const shoulder = smooth(0.2, 0.12, x), elbow = smooth(0.39, 0.47, x), wrist = smooth(0.68, 0.73, x);
      return [[I(`${side}Shoulder`), shoulder], [I(`${side}Arm`), (1 - shoulder) * (1 - elbow)], [I(`${side}ForeArm`), elbow * (1 - wrist)], [I(`${side}Hand`), wrist]];
    };
    const ring = (x, ry, rz = ry) => [[s * x, 1.438, -0.048], ry, rz];
    wear(tube([ring(0.09, 0.08), ring(0.18, 0.076), ring(0.3, 0.056), ring(0.43, 0.05), ring(0.5, 0.062), ring(0.56, 0.05)], { axis: 'x', fold: 0.05, folds: 6, skin: arm }), C.coat);
    wear(tube([ring(0.53, 0.05), ring(0.62, 0.043), ring(0.7, 0.032), ring(0.72, 0.034)], { axis: 'x', skin: arm }), C.leather);
    for (const x of [0.56, 0.63, 0.695]) wear(tube([ring(x - 0.008, 0.055 - (x - 0.56) * 0.12), ring(x + 0.008, 0.054 - (x - 0.56) * 0.12)], { axis: 'x', skin: arm }), x < 0.6 ? C.sash : C.metal, 1.2);
    if (s > 0) for (let i = 0; i < 3; i++) wear(tube([ring(0.1 + i * 0.055, 0.1 - i * 0.008, 0.094 - i * 0.008), ring(0.2 + i * 0.055, 0.086 - i * 0.008)], { axis: 'x', arc: Math.PI * 1.25, from: -Math.PI * 0.62, skin: arm }), i === 1 ? C.metal : C.dark, 2);
  }

  // ── head: a lower face in the light, everything above it lost under the hood
  const HY = 1.6; // height of the nose tip
  const profile = [ // [height, half width, front, back]
    [HY - 0.079, 0.006, 0.052, 0.02], [HY - 0.068, 0.032, 0.076, 0.0], [HY - 0.052, 0.047, 0.078, -0.04], [HY - 0.033, 0.06, 0.074, -0.06],
    [HY - 0.012, 0.067, 0.077, -0.07], [HY + 0.008, 0.07, 0.076, -0.076], [HY + 0.035, 0.071, 0.07, -0.08], [HY + 0.07, 0.072, 0.074, -0.082],
    [HY + 0.1, 0.05, 0.045, -0.06], [HY + 0.11, 0.004, -0.01, -0.02],
  ];
  const slice = (y) => {
    let i = 0;
    while (i < profile.length - 2 && y > profile[i + 1][0]) i++;
    const [y0, ...p0] = profile[i], [y1, ...p1] = profile[i + 1];
    const t = clamp((y - y0) / (y1 - y0));
    return p0.map((v, n) => lerp(v, p1[n], t));
  };
  const nose = (x, y) => {
    const t = clamp((y - (HY - 0.008)) / 0.058);
    const ridge = y < HY ? smooth(HY - 0.016, HY - 0.002, y) : 1 - t * 0.72;
    return 0.033 * ridge * Math.exp(-((x / lerp(0.015, 0.0095, t)) ** 2));
  };
  const front = (x, y) => {
    const [w, f] = slice(y);
    const u = clamp(x / Math.max(w, 1e-4), -1, 1);
    let z = f * Math.pow(Math.max(0, 1 - Math.abs(u) ** 2.6), 0.5);
    z += nose(x, y);
    z += 0.007 * Math.exp(-((x / 0.022) ** 2) - (((y - (HY - 0.026)) / 0.006) ** 2)); // upper lip
    z += 0.006 * Math.exp(-((x / 0.019) ** 2) - (((y - (HY - 0.04)) / 0.006) ** 2)); // lower lip
    z -= 0.004 * Math.exp(-((x / 0.026) ** 2) - (((y - (HY - 0.033)) / 0.0032) ** 2)); // between them
    return z;
  };
  const faceGeometry = sheet(61, 70, (u, v) => {
    const y = lerp(HY - 0.079, HY + 0.168, v);
    const [w, , back] = slice(y);
    const t = u * 2 - 1; // -1..1 runs round the head, front at 0
    if (Math.abs(t) <= 0.5) { const x = Math.sin(t * Math.PI) * w; return V(x, y, front(x, y)); }
    const a2 = t * Math.PI;
    return V(Math.sin(a2) * w, y, -Math.cos(a2) * back);
  });
  fix('Head', faceGeometry, C.skin, 1.5);
  const line = (points, radius, material) => fix('Head', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, lift = 0]) => V(x, y, front(x, y) + lift))), 24, radius, 6), material, 0);
  const lips = (dy, bend) => [-0.027, -0.017, -0.007, 0, 0.007, 0.017, 0.027].map((x) => [x, HY + dy + (Math.abs(x) - 0.012) * bend, 0.0008]);
  line(lips(-0.027, -0.09), 0.0028, C.lip);
  line(lips(-0.0395, 0.14).slice(1, -1), 0.0036, C.lip);
  line([-0.03, -0.022, -0.012, -0.004, 0, 0.004, 0.012, 0.022, 0.03].map((x) => [x, HY - 0.0325 + (x * x) * 3.2 - 0.0008 * Math.exp(-((x / 0.005) ** 2)), 0.0018]), 0.0015, C.void);
  for (const x of [-0.0085, 0.0085]) fix('Head', ball(x, HY - 0.0085, front(x, HY - 0.006) - 0.002, 0.0042, 0.0026, 0.004), C.void, 0);
  // the shadow of the hood falls across the upper face
  const shadeY = HY + 0.014;
  fix('Head', sheet(41, 14, (u, v) => {
    const y = lerp(shadeY + Math.abs(u - 0.5) * 0.028, HY + 0.11, v);
    const [w] = slice(y);
    const x = (u - 0.5) * 2 * w * 1.04;
    return V(x, y, front(x * 0.96, y) + 0.004);
  }), new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide }), 0);
  for (const x of [-0.027, 0.027]) {
    const eye = fix('Head', ball(x, HY + 0.043, front(x, HY + 0.043) + 0.007, 0.011, 0.0022, 0.003), new THREE.MeshBasicMaterial({ color: 0xff7a30 }), 0);
    eye.visible = false;
  }
  fix('Neck', tube([[[0, 1.46, -0.022], 0.052, 0.052], [[0, 1.575, -0.01], 0.047, 0.048]]), C.skin, 1.5);

  // the hood: a deep cowl with a drooping peak
  const hoodPoint = (u, v) => {
    const th = (u * 2 - 1) * 2.5, c = Math.cos(th), s = Math.sin(th);
    const peak = Math.pow(Math.max(0, c), 10);
    const rim = V(s * 0.108, 1.566 + c * (c > 0 ? 0.09 : 0.1) - peak * 0.012, 0.082 + Math.max(0, c) * 0.028 + peak * 0.042);
    const crown = V(s * 0.172, 1.612 + c * 0.31, 0.012 + peak * 0.035);
    const nape = V(s * 0.012, 1.575 + c * 0.012, -0.152);
    const fold = 1 + Math.sin(th * 9 + v * 6) * 0.028 * v;
    const k = 1 - v;
    const p = rim.multiplyScalar(k * k).add(crown.multiplyScalar(2 * k * v)).add(nape.multiplyScalar(v * v));
    p.x *= fold;
    return p;
  };
  const hoodMat = paint(0x39406a, { side: THREE.DoubleSide, inside: 0x140d18, shade: 0.04, grain: 0.34 });
  fix('Head', sheet(49, 22, hoodPoint), hoodMat, 2.6);
  fix('Head', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 33 }, (_, i) => hoodPoint(i / 32, 0.008))), 64, 0.0075, 6), C.sash, 1.4);
  // the hood's skirt over the shoulders
  const mantle = (p) => [[I('Spine2'), 1 - smooth(0.12, 0.24, Math.abs(p.x)) * 0.6], [I(p.x > 0 ? 'LeftShoulder' : 'RightShoulder'), smooth(0.12, 0.24, Math.abs(p.x)) * 0.6]];
  wear(sheet(49, 9, (u, v) => {
    const a = 0.42 + u * (Math.PI * 2 - 0.84);
    const behind = Math.max(0, -Math.cos(a));
    const drop = v * v * (0.02 * Math.sin(a * 7)) ;
    return V(Math.sin(a) * lerp(0.082, 0.262, Math.pow(v, 0.8)), 1.535 - v * (0.165 + behind * 0.1) + drop, -0.015 + Math.cos(a) * lerp(0.082, 0.162, Math.pow(v, 0.8)));
  }, mantle), hoodMat);
  fix('Spine2', new THREE.OctahedronGeometry(0.028).scale(1, 1.3, 0.5).translate(0, 1.46, 0.125), C.metal, 1.6);

  const cape = cloth(11, 15, 1.12, 0.46, 2.0, C.cloak);
  scene.add(cape.mesh);

  // ── motion ────────────────────────────────────────────────
  const mixer = new THREE.AnimationMixer(model);
  const action = (name) => { const act = mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, name)); act.play(); return act; };
  const idle = action('idle'), walk = action('walk');
  const world = (name, out = V()) => out.setFromMatrixPosition(bone[name].matrixWorld);

  const fwd = V(), back = V(), across = V(), L = V(), R = V(), hips = V(), neck = V(), tmp = V(), top = V(), axis = V(), d1 = V(), d2 = V(), target = V();
  const local = (v, mirror, out) => out.set(v[0] * mirror, v[1], v[2]).applyQuaternion(group.quaternion).normalize();
  const keepOut = (p) => {
    axis.copy(neck).sub(hips);
    const t = clamp(tmp.copy(p).sub(hips).dot(axis) / axis.lengthSq(), -1.4, 1);
    tmp.copy(hips).addScaledVector(axis, t);
    const ahead = (p.x - tmp.x) * fwd.x + (p.z - tmp.z) * fwd.z;
    const wide = Math.abs((p.x - tmp.x) * across.x + (p.z - tmp.z) * across.z);
    const limit = t > 0.55 ? -0.175 : t < 0 ? -0.24 : -0.19;
    if (wide < 0.34 && ahead > limit) p.addScaledVector(back, ahead - limit);
  };

  let punchT = -1, punchSide = 1, guard = 0;
  return {
    group,
    cloak: cape.mesh,
    head: (out = V()) => world('Head', out),
    hand: (side, out = V()) => world(`${side}Hand`, out),
    // returns true on the frame a punch lands
    update(dt, time, { speed = 0, wind = 0.25, fight = 0, crouch = 0, dive = 0, spread = 0 } = {}) {
      const w = clamp(speed / 1.2);
      walk.setEffectiveWeight(w);
      idle.setEffectiveWeight(1 - w);
      walk.setEffectiveTimeScale(clamp(speed / 1.4, 0.7, 1.8));
      mixer.update(dt);
      group.updateMatrixWorld(true);
      fwd.set(0, 0, 1).applyQuaternion(group.quaternion);
      back.copy(fwd).negate();
      across.set(1, 0, 0).applyQuaternion(group.quaternion);

      // crouched on a ledge: one knee up, weight forward
      if (crouch > 0.001) {
        bone.Hips.parent.updateWorldMatrix(true, false);
        world('Hips', tmp).y -= crouch * 0.5;
        bone.Hips.position.copy(bone.Hips.parent.worldToLocal(tmp));
        bone.Hips.updateMatrixWorld(true);
        for (const [side, s, thigh, shin] of [['Left', 1, [0.22, 0.02, 1], [0.02, -1, -0.12]], ['Right', -1, [-0.26, -0.55, 0.8], [-0.03, -0.42, -0.92]]]) {
          aim(bone[`${side}UpLeg`], bone[`${side}Leg`], local(thigh, 1, d1), crouch);
          aim(bone[`${side}Leg`], bone[`${side}Foot`], local(shin, 1, d1), crouch);
          aim(bone[`${side}Foot`], bone[`${side}ToeBase`], local([s * 0.1, -0.35, 1], 1, d1), crouch);
          aim(bone[`${side}Arm`], bone[`${side}ForeArm`], local(s > 0 ? [0.3, -0.62, 0.72] : [-0.42, -0.9, 0.1], 1, d1), crouch);
          aim(bone[`${side}ForeArm`], bone[`${side}Hand`], local(s > 0 ? [-0.42, -0.35, 0.83] : [0.05, -0.85, 0.52], 1, d1), crouch);
        }
        aim(bone.Spine, bone.Spine2, local([0, 0.92, 0.4], 1, d1), crouch);
      }
      // arms out as he falls
      if (spread > 0.001) {
        for (const [side, s] of [['Left', 1], ['Right', -1]]) {
          aim(bone[`${side}Arm`], bone[`${side}ForeArm`], local([s, 0.16, -0.12], 1, d1), spread);
          aim(bone[`${side}ForeArm`], bone[`${side}Hand`], local([s, 0.22, 0.04], 1, d1), spread);
        }
      }

      guard = lerp(guard, fight, 1 - Math.exp(-dt * 8));
      let landed = false;
      if (punchT >= 0) {
        const before = punchT;
        punchT += dt;
        landed = before < 0.19 && punchT >= 0.19;
        if (punchT > 0.62) punchT = -1;
      }
      const t = punchT;
      const load = t < 0 ? 0 : smooth(0, 0.11, t) * (1 - smooth(0.11, 0.2, t));
      const hit = t < 0 ? 0 : smooth(0.11, 0.19, t) * (1 - smooth(0.34, 0.62, t));
      if (load + hit > 0.001) {
        qw.setFromAxisAngle(d2.set(0, 1, 0), punchSide * (hit * 0.55 - load * 0.45));
        bone.Spine2.parent.getWorldQuaternion(qp);
        bone.Spine2.quaternion.premultiply(qp.clone().invert().multiply(qw).multiply(qp));
        bone.Spine2.updateMatrixWorld(true);
      }
      for (const [side, s] of [['Right', 1], ['Left', -1]]) {
        const mine = punchSide === s;
        const weight = Math.max(guard, mine ? Math.max(load, hit) : 0);
        if (weight < 0.01) continue;
        const real = side === 'Right' ? -1 : 1;
        local(GUARD.arm, real, d1);
        local(GUARD.fore, real, d2);
        if (mine && load > 0) { d1.lerp(local(WIND.arm, real, tmp), load).normalize(); d2.lerp(local(WIND.fore, real, tmp), load).normalize(); }
        if (mine && hit > 0) {
          axis.copy(target).sub(world(`${side}Arm`, tmp)).normalize();
          d1.lerp(axis, hit).normalize();
          d2.lerp(axis, hit).normalize();
        }
        aim(bone[`${side}Arm`], bone[`${side}ForeArm`], d1, weight);
        aim(bone[`${side}ForeArm`], bone[`${side}Hand`], d2, weight);
      }

      group.updateMatrixWorld(true);
      world('Hips', hips);
      world('Neck', neck);
      world('LeftArm', L);
      world('RightArm', R);
      cape.step(dt, time, (u) => top.copy(R).lerp(L, u * 1.2 - 0.1).addScaledVector(back, 0.105 + Math.sin(u * Math.PI) * 0.075).setY(lerp(R.y, L.y, u) + 0.055), back, keepOut, wind + w * 0.35, dive);
      return landed;
    },
    punch(point) {
      if (punchT >= 0 && punchT < 0.3) return false;
      punchSide = -punchSide;
      punchT = 0;
      target.copy(point);
      return true;
    },
    reset() { cape.reset(); },
  };
}
