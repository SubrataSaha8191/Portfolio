// Geometry helpers carried over from the ronin build: skinned sheets, tubes, verlet cloth and bone aiming.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
export { clone };
import { lined } from './ink';

export const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

let pending;
export const loadBody = (onProgress) => (pending ??= new GLTFLoader().loadAsync('/models/figure.glb', onProgress));

// ── building blocks ─────────────────────────────────────────
// a surface from a grid of points; `skin(i, j)` gives [[bone, weight], ...]
export function sheet(cols, rows, point, skin) {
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
export function tube(rings, { axis = 'y', seg = 28, fold = 0, folds = 7, arc = Math.PI * 2, from = -Math.PI, skin } = {}) {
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

export const ball = (x, y, z, rx, ry, rz) => new THREE.SphereGeometry(1, 24, 18).scale(rx, ry, rz).translate(x, y, z);

// verlet cloth hung from a moving edge
export function cloth(cols, rows, length, width, taper, material) {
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
  const d = V(), carry = V(), delta = [0, 0, 0];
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
        carry.copy(top(0.5));
      }
      // the cloak travels with him: shift every point by how far his shoulders moved, so only the swing is simulated
      // and a fast walk (or a long scroll) never leaves the cloth trailing metres behind him
      top(0.5).sub(carry).toArray(delta);
      if (Math.hypot(delta[0], delta[1], delta[2]) < 5) for (let i = cols; i < n; i++) { pos[i].x += delta[0] * 0.97; pos[i].y += delta[1] * 0.97; pos[i].z += delta[2] * 0.97; old[i].x += delta[0] * 0.97; old[i].y += delta[1] * 0.97; old[i].z += delta[2] * 0.97; }
      carry.copy(top(0.5));
      const h = Math.min(dt, 1 / 40) / 2;
      for (let s = 0; s < 2 && h > 0; s++) {
        for (let i = cols; i < n; i++) {
          const p = pos[i];
          d.copy(p).sub(old[i]).multiplyScalar(0.972);
          old[i].copy(p);
          p.add(d);
          p.y -= (7 - Math.min(lift, 1) * 0.5) * h * h; // floating, it still hangs: it drifts but never flies up over him
          // the wind streams the cloak out behind him and lifts its hem, but never tears it off his shoulders
          const gust = Math.min(wind, 1.1 - Math.min(lift, 1) * 0.85) * (0.65 + 0.35 * Math.sin(time * 3.4 + (i % cols) * 0.8 + Math.floor(i / cols) * 0.5));
          p.addScaledVector(back, (1.1 + gust * 6) * h * h);
          p.x += Math.sin(time * 2.6 + i * 0.6) * gust * 1.1 * h * h;
          p.y += gust * gust * 1.1 * h * h;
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
          // a cloak hangs from the shoulders: never let it fold up over the head unless he is rising
          if (lift < 0.3) for (let i = cols; i < n; i++) { const cap = pos[i % cols].y - Math.floor(i / cols) * 0.02; if (pos[i].y > cap) pos[i].y = cap; }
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
export function aim(bone, child, dir, weight = 1) {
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
