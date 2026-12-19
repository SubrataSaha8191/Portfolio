// The cloak is cloth: a net of points with weight, pulled by the air, laid over his body and dragged along the ground.
// Every shot keeps its own net, so a panel scrolled away and back finds the cloth where it left it.
// The net is coarse; the vertex shader draws a smooth surface through it.
import * as THREE from 'three';
const NU = 37, NV = 27, N = NU * NV, LONG = 1.5, SIZE = .925, W = NU + 2, H = NV + 2, STEP = 1 / 60;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rest = (u, v_) => { // the cut of it, as in tools/sculpt.py, without the folds: those have to happen
  const v = v_ * LONG, V1 = Math.min(v, 1.12), a = (u - .5) * 4.24, s = sm(0, .16, v), bk = Math.cos(a), sn = Math.sin(a);
  return [sn * (.110 + .275 * s + .19 * V1), 1.518 - .063 * sm(0, .2, v) - v * (1.36 + .035 * Math.sin(a * 6) + .022 * Math.sin(a * 13.7 + 1)) + .02 * v * Math.abs(sn), -.035 - bk * (.080 + .130 * s + .26 * V1) + .06 * s * Math.max(0, -bk)]; };
const R = new Float32Array(N * 3); for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) R.set(rest(i / (NU - 1), j / (NV - 1)), (j * NU + i) * 3);
const len = (a, b) => Math.hypot(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2]) * SIZE;
const PIN = 3; // rows sewn to the collar
const C = [], extra = (b) => sm(.25, .75, ((b / NU) | 0) / (NV - 1)), add = (a, b, k, full = 1) => C.push(a, b, len(a, b) * full, k);
for (let j = 0; j < NV; j++) { const loose = 1 + .16 * sm(.12, .5, j / (NV - 1)); for (let i = 0; i < NU; i++) { const a = j * NU + i; // more cloth than the shape needs, so it gathers
  if (i < NU - 1) add(a, a + 1, 1, loose); if (j < NV - 1) add(a, a + NU, 1); if (i < NU - 1 && j < NV - 1) { add(a, a + NU + 1, .35, 1.06); add(a + 1, a + NU, .35, 1.06); } if (i < NU - 2) add(a, a + 2, .05, loose); if (j < NV - 2) add(a, a + NU * 2, .10); } }
const CA = new Uint16Array(C.length / 4), CB = new Uint16Array(CA.length), CL = new Float32Array(CA.length), CK = new Float32Array(CA.length); for (let i = 0; i < CA.length; i++) { CA[i] = C[i * 4]; CB[i] = C[i * 4 + 1]; CL[i] = C[i * 4 + 2]; CK[i] = C[i * 4 + 3]; }
const CX = new Float32Array(CA.length); for (let i = 0; i < CA.length; i++) CX[i] = CB[i] - CA[i] >= NU - 1 ? extra(CB[i]) : 0; // where a longer train finds its length
const REACH = new Float32Array(N); for (let i = 0; i < NU; i++) for (let j = PIN; j < NV; j++) REACH[j * NU + i] = REACH[(j - 1) * NU + i] + len(j * NU + i, (j - 1) * NU + i);
const LIMBS = [['Hips', 'Spine2', .155], ['LeftArm', 'RightArm', .115], ['Spine2', 'Neck', .10], ['LeftUpLeg', 'LeftLeg', .105], ['RightUpLeg', 'RightLeg', .105], ['LeftLeg', 'LeftFoot', .098], ['RightLeg', 'RightFoot', .098], ['LeftFoot', 'LeftToeBase', .080], ['RightFoot', 'RightToeBase', .080], ['LeftArm', 'LeftForeArm', .096], ['RightArm', 'RightForeArm', .096], ['LeftForeArm', 'LeftHand', .086], ['RightForeArm', 'RightHand', .086], ['LeftHand', 'LeftHandMiddle3', .076], ['RightHand', 'RightHandMiddle3', .076]];
const ARMS = 9; // from here on the limbs are arms, left and right in turn: the cloak lies outside them and behind them, never between an arm and his side

export function createCape(bones, skeleton, dq) {
  const tex = new THREE.DataTexture(new Float32Array(W * H * 4), W, H, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const nets = new Map(), back = dq.clone().invert(), sewn = ['Spine2', 'LeftShoulder', 'RightShoulder'].map((n) => ({ b: bones[n], inv: skeleton.boneInverses[skeleton.bones.indexOf(bones[n])].clone().multiply(back), m: new THREE.Matrix4() }));
  const goal = new Float32Array(N * 3), caps = new Float32Array(LIMBS.length * 7), near = new Float32Array(LIMBS.length * 4), // each limb, and the ball it fits in
    nrm = new Float32Array(N * 3), a = new THREE.Vector3();
  const sew = (root, knelt = 0) => { for (const s of sewn) s.m.multiplyMatrices(s.b.matrixWorld, s.inv); const last = NU * 8;
    for (let i = 0; i < N; i++) { const x = R[i * 3], y = R[i * 3 + 1], z = R[i * 3 + 2], v = ((i / NU) | 0) / (NV - 1) * LONG, k = i < last ? .55 * (1 - sm(.2, .6, v)) * sm(.02, .12, v) * sm(.08, .2, Math.abs(x)) : 0; let X = 0, Y = 0, Z = 0;
      for (let q = 0; q < 3; q++) { const w = q === 0 ? 1 - k : (q === 1) === (x > 0) ? k : 0; if (w < 1e-4) continue; const e = sewn[q].m.elements; X += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]); }
      goal[i * 3] = X - root.x; goal[i * 3 + 1] = Y - root.y; goal[i * 3 + 2] = Z - root.z; }
    LIMBS.forEach(([p, q, r], i) => { a.setFromMatrixPosition(bones[p].matrixWorld).sub(root); caps[i * 7] = a.x; caps[i * 7 + 1] = a.y; caps[i * 7 + 2] = a.z; a.setFromMatrixPosition(bones[q].matrixWorld).sub(root); caps[i * 7 + 3] = a.x - caps[i * 7]; caps[i * 7 + 4] = a.y - caps[i * 7 + 1]; caps[i * 7 + 5] = a.z - caps[i * 7 + 2]; if (knelt && i > 4 && i < 9) { r += .035 * knelt; const k = (i < 7 ? .16 : .55) * knelt; if (i < 7) for (let c = 3; c < 6; c++) caps[i * 7 + c] *= 1 + k; else for (let c = 0; c < 3; c++) { caps[i * 7 + c] -= caps[i * 7 + 3 + c] * k; caps[i * 7 + 3 + c] *= 1 + k; } } /* kneeling, the heel stands up behind the ankle and the cloth has to lie over it */
      caps[i * 7 + 6] = r;
      const d = i * 7; for (let k = 0; k < 3; k++) near[i * 4 + k] = caps[d + k] + caps[d + 3 + k] * .5; near[i * 4 + 3] = (Math.hypot(caps[d + 3], caps[d + 4], caps[d + 5]) * .5 + r * (i < ARMS ? 1 : 1.5)) ** 2; }); };
  const step = (n, e, t, u = 1) => { // u: how far the body has come since the last frame
    const P = n.p, O = n.o, G = n.g; for (let i = 0; i < N * 3; i++) G[i] += (goal[i] - G[i]) * u;
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const q = (j * NU + i) * 3, l = (j * NU + Math.max(0, i - 1)) * 3, r = (j * NU + Math.min(NU - 1, i + 1)) * 3, o = (Math.max(0, j - 1) * NU + i) * 3, d = (Math.min(NV - 1, j + 1) * NU + i) * 3; const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[d] - P[o], by = P[d + 1] - P[o + 1], bz = P[d + 2] - P[o + 2]; const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, L = 1 / (Math.hypot(x, y, z) + 1e-9); nrm[q] = x * L; nrm[q + 1] = y * L; nrm[q + 2] = z * L; }
    for (let i = PIN * NU; i < N; i++) { const q = i * 3, x = P[q], y = P[q + 1], z = P[q + 2], vx = x - O[q], vy = y - O[q + 1], vz = z - O[q + 2]; const lx = x * e.side.x + z * e.side.z, open = Math.max(-1, Math.min(1, lx * 2.4)) * e.spread;
      const gust = 1 + .30 * Math.sin(t * 1.25 + x * 1.6 + z * .9) + .22 * Math.sin(t * 2.9 - y * 3.1 + x * 2.7) + .12 * Math.sin(t * 6.1 + y * 5. + z * 4.), curl = e.force * (.16 * Math.sin(t * 2.1 + y * 4.2 - z * 2.3) + .10 * Math.sin(t * 4.7 + x * 5.1 + y * 2.));
      const wx = e.wind.x * gust + e.side.x * (open + curl) - vx * 60, wy = e.wind.y * gust + curl * .7 - vy * 60, wz = e.wind.z * gust + e.side.z * (open + curl) - vz * 60; const f = (wx * nrm[q] + wy * nrm[q + 1] + wz * nrm[q + 2]) * 2.3, s = STEP * STEP;
      let mx = vx * .988 + (f * nrm[q] + wx * .22) * s, my = vy * .988 + (f * nrm[q + 1] + wy * .22 - 9.8) * s, mz = vz * .988 + (f * nrm[q + 2] + wz * .22) * s; const m = Math.hypot(mx, my, mz); if (m > .16) { mx *= .16 / m; my *= .16 / m; mz *= .16 / m; }
      O[q] = x; O[q + 1] = y; O[q + 2] = z; P[q] = x + mx; P[q + 1] = y + my; P[q + 2] = z + mz; }
    for (let i = 0; i < PIN * NU * 3; i++) { O[i] = P[i]; P[i] = G[i]; }
    for (let j = PIN; j < PIN + 4; j++) { const k = .42 * (1 - (j - PIN) / 4); for (let q = j * NU * 3; q < (j + 1) * NU * 3; q++) P[q] += (G[q] - P[q]) * k; } // it sits on the shoulders before it falls
    const M = CA.length, hold = PIN * NU;
    for (let it = 0; it < 7; it++) {
      for (let c_ = 0; c_ < M; c_++) { const c = it & 1 ? M - 1 - c_ : c_, i = CA[c], j = CB[c]; if (j < hold) continue; const p = i * 3, q = j * 3, x = P[q] - P[p], y = P[q + 1] - P[p + 1], z = P[q + 2] - P[p + 2], d = Math.sqrt(x * x + y * y + z * z) + 1e-9, l = CL[c] * (1 + CX[c] * e.train); const fixed = i < hold, k = (d - l) / d * CK[c] * (fixed ? 1 : .5) * (d < l && CK[c] === 1 ? .55 : 1);
        P[q] -= x * k; P[q + 1] -= y * k; P[q + 2] -= z * k; if (!fixed) { P[p] += x * k; P[p + 1] += y * k; P[p + 2] += z * k; } }
      for (let i = hold; i < N; i++) { const q = i * 3, p = ((PIN - 1) * NU + i % NU) * 3, x = P[q] - P[p], y = P[q + 1] - P[p + 1], z = P[q + 2] - P[p + 2], d = Math.hypot(x, y, z), L = REACH[i] * 1.02 * (1 + e.train * .7 * extra(i)); if (d > L) { const k = L / d; P[q] = P[p] + x * k; P[q + 1] = P[p + 1] + y * k; P[q + 2] = P[p + 2] + z * k; } }
      if (it === 2 || it === 4 || it === 6) for (let i = hold; i < N; i++) { const q = i * 3; for (let c = 0; c < caps.length; c += 7) { const X = P[q], Y = P[q + 1], Z = P[q + 2], m = c / 7 * 4, bx = X - near[m], by = Y - near[m + 1], bz = Z - near[m + 2]; if (bx * bx + by * by + bz * bz > near[m + 3]) continue; const x = X - caps[c], y = Y - caps[c + 1], z = Z - caps[c + 2], dx = caps[c + 3], dy = caps[c + 4], dz = caps[c + 5], h = Math.max(0, Math.min(1, (x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz + 1e-9))), ex = x - dx * h, ey = y - dy * h, ez = z - dz * h, d = Math.sqrt(ex * ex + ey * ey + ez * ez) + 1e-9, r = caps[c + 6]; if (c < ARMS * 7) { if (d < r) { const k = r / d - 1; P[q] += ex * k; P[q + 1] += ey * k; P[q + 2] += ez * k; } continue; }
          const sd = (c / 7 - ARMS) & 1 ? -.88 : .88, ox = e.side.x * sd - e.fwd.x * .47, oz = e.side.z * sd - e.fwd.z * .47, b = ex * ox + ez * oz; if (d >= r && (b > -.2 * r || d > 1.5 * r)) continue;
          const bias = r * (.35 + 1.7 * Math.max(0, Math.min(1.5, -b / r))), nx = ex + ox * bias, nz = ez + oz * bias, l = r / (Math.hypot(nx, ey, nz) + 1e-9), px = nx * l - ex, py = ey * l - ey, pz = nz * l - ez; P[q] += px; P[q + 1] += py; P[q + 2] += pz; O[q] += px * .8; O[q + 1] += py * .8; O[q + 2] += pz * .8; }
        let fl = e.floor; if (e.steps) { const gx = Math.abs(P[q] + e.root.x), gz = P[q + 2] + e.root.z; fl = -9; for (const [hw, z0, z1, top] of e.steps) if (gx < hw + .05 && gz > z0 - .05 && gz < z1 + .05 && top > fl) fl = top; fl += .03 - e.root.y; } // a stair is several floors
        if (P[q + 1] < fl) { P[q + 1] = fl; if (it === 6) { const still = e.ground.x === 0 && e.ground.z === 0 && Math.hypot(P[q] - O[q], P[q + 2] - O[q + 2]) < .004; if (still) { P[q] = O[q] + (P[q] - O[q]) * .12; P[q + 2] = O[q + 2] + (P[q + 2] - O[q + 2]) * .12; } // at rest, its weight keeps it where it lies
          O[q] += (P[q] - e.ground.x * STEP - O[q]) * .42; O[q + 2] += (P[q + 2] - e.ground.z * STEP - O[q + 2]) * .42; O[q + 1] = fl; } } } // the ground holds on to it, and the ground moves when he does
    } };
  const env = { wind: new THREE.Vector3(), side: new THREE.Vector3(), fwd: new THREE.Vector3(), ground: new THREE.Vector3(), spread: 0, floor: 0, force: 0, train: 0 }, vel = new THREE.Vector3();
  const write = (P) => { const D = tex.image.data, get = (i, j, k) => P[(j * NU + i) * 3 + k]; // one ghost row all round, so that the curve runs to the very edge
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = Math.max(0, Math.min(NU - 1, i - 1)), y = Math.max(0, Math.min(NV - 1, j - 1)), x2 = i === 0 ? 1 : i === W - 1 ? NU - 2 : x, y2 = j === 0 ? 1 : j === H - 1 ? NV - 2 : y, o = (j * W + i) * 4; for (let k = 0; k < 3; k++) D[o + k] = x2 !== x || y2 !== y ? 2 * get(x, y, k) - get(x2, y2, k) : get(x, y, k); } tex.needsUpdate = true; };
  return {
    tex, cells: new THREE.Vector2(NU, NV),
    /** key: which net · t: its clock · speed: metres a second along his facing · trail: he has only just stopped walking */
    update(key, t, root, side, fwd, { wind, spread, lift, speed, trail, train, ground, kneel }) {
      env.steps = ground; env.root = root;
      sew(root, kneel); env.side.copy(side); env.fwd.copy(fwd); env.floor = .014 - root.y; env.spread = spread * 8; env.train = train; env.ground.copy(fwd).multiplyScalar(-speed);
      env.wind.copy(side).multiplyScalar(wind[0] * 3.4).addScaledVector(fwd, wind[2] * 3.4 - speed * .9); env.wind.y = wind[1] * 3.4 + lift * 5; env.force = env.wind.length() + env.spread * .5;
      let n = nets.get(key); if (n && t < n.t - .01) { nets.delete(key); n = null; }
      if (!n) { n = { p: goal.slice(), o: goal.slice(), g: goal.slice(), t, acc: 0, age: 0 }; nets.set(key, n); const r = trail ? 130 : 70; // he has always been wearing it
        if (trail) { vel.copy(env.wind); env.wind.copy(fwd).multiplyScalar(-2.2); env.ground.copy(fwd).multiplyScalar(-trail); for (let i = 0; i < r; i++) step(n, env, t - (r - i) * STEP); env.wind.copy(vel); env.ground.set(0, 0, 0); } for (let i = 0; i < (trail ? 30 : r); i++) step(n, env, t - ((trail ? 30 : r) - i) * STEP); }
      const dt = Math.min(.05, Math.max(0, t - n.t)); n.t = t; n.age += dt; n.acc += dt; const k = Math.floor(n.acc / STEP + 1e-6), was = n.q ??= n.p.slice(); for (let i = 0; i < k; i++) { if (i === k - 1) was.set(n.p); step(n, env, t - (k - 1 - i) * STEP, 1 / (k - i)); } n.acc -= k * STEP;
      // the net moves sixty times a second, the screen maybe a hundred and forty-four: draw what lies between the last two steps
      const f = Math.min(1, n.acc / STEP), P = n.p, S = n.s ??= new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) S[i] = was[i] + (P[i] - was[i]) * f; for (let i = 0; i < PIN * NU * 3; i++) S[i] = goal[i]; write(S);
    },
  };
}
