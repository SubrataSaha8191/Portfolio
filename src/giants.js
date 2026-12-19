// What answers him when he wakes: five iron giants, climbing out of the ground behind him.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ink, flat } from './ink';
import { fireMat } from './sets';

const { clamp, lerp } = THREE.MathUtils, TALL = 10.4, smooth = (k) => k * k * (3 - 2 * k);
const put = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g = (g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))); const n = g.attributes.position.count, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) uv[i * 2] = 1; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
/** the gaps between the plates are simply black */
const dark = (g) => { g.attributes.uv.array.fill(0); return g; };
/** a plate with softened edges; a, b: how much narrower it is at the foot, across and in depth */
const plate = (w, h, d, a = 1, b = a, r = .14) => { const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / h + .5; p.setX(i, p.getX(i) * lerp(a, 1, k)); p.setZ(i, p.getZ(i) * lerp(b, 1, k)); } return g; };
const tube = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n), ball = (r) => new THREE.SphereGeometry(r, 26, 18), ring = (r, t) => new THREE.TorusGeometry(r, t, 8, 30);
const both = (f) => [...f(-1), ...f(1)];

function shapes() {
  const body = mergeGeometries([
    ...both((s) => [
      put(plate(1.15, .62, 1.95, 1.12), s * 1.0, .31, .28), put(plate(.95, .34, .7, 1.1), s * 1.0, .70, .72), // foot, toe cap
      put(plate(1.22, 2.25, 1.30, .80), s * .98, 1.90, 0), put(plate(.62, 1.75, .30, .7), s * .98, 2.0, .62), put(ring(.56, .11), s * .98, .86, 0, Math.PI / 2), // greave
      put(ball(.60), s * .95, 3.16, .05), put(plate(.86, .80, .42, .55, .8), s * .95, 3.22, .52), // knee
      put(tube(.74, .56, 1.75), s * .86, 4.15, 0), put(plate(.98, 1.35, .42, .72, .9), s * .90, 4.30, .52, -.04), // thigh
      put(plate(.95, 1.25, .34, .70), s * .98, 4.92, .62, -.16, s * .22), // the plates that hang from the belt
      put(plate(1.52, 1.10, .52, .74, .9, .2), s * .80, 7.62, .80, .10, s * .20), put(plate(1.08, .30, .42, .9), s * .62, 6.62, .74, .02, s * .14), put(plate(.96, .30, .40, .9), s * .54, 6.22, .70, .02, s * .12), // breast and ribs
      put(tube(.15, .15, 1.9, 10), s * 1.02, 8.05, -.86, .25), put(ball(.95), s * .80, 8.22, -.20, 0, 0, s * -.35, 1.25, .62, .95), // pipes of the back, shoulders up to the neck
    ]),
    put(plate(2.35, .95, 1.42, .78), 0, 4.95), put(plate(.70, 1.35, .36, .5), 0, 4.62, .72), // hips
    ...[5.45, 5.75, 6.05].map((y, i) => put(tube(.98 + i * .07, .94 + i * .07, .20, 26), 0, y, 0, 0, 0, 0, 1.12, 1, .84)), dark(put(tube(.98, .90, 1.2, 26), 0, 5.75, 0, 0, 0, 0, 1.1, 1, .82)), dark(put(plate(.34, 1.30, .20, .5), 0, 7.35, .92)),
    put(plate(3.35, 2.15, 1.75, .66, .82, .34), 0, 7.22), put(tube(.60, .72, .34), 0, 8.42), dark(put(tube(.46, .56, .9), 0, 8.50, .10)),
    ...[-.52, -.26, 0, .26, .52].map((x) => put(tube(.035, .035, .62, 6), x, 8.52, .56, -.30)),
  ]);
  const head = mergeGeometries([ // set low between the shoulders; its own origin is the top of the neck
    put(ball(.74), 0, .66, -.06, 0, 0, 0, .98, 1.06, 1.08), put(plate(1.12, .74, .98, .62, .80, .18), 0, .02, .14), put(plate(.52, .34, .30, .7), 0, -.26, .56, -.2), // skull, jaw, chin
    dark(put(plate(1.16, .34, .50, 1, 1, .08), 0, .50, .40)), // the slot it looks out of
    put(plate(1.26, .26, .56, .92, .86, .10), 0, .77, .42, .34), put(plate(.26, .74, .30, .60, .7, .07), 0, .34, .60, -.08), // brow, nose
    ...both((s) => [put(tube(.26, .30, .22), s * .72, .40, -.05, 0, 0, Math.PI / 2), put(plate(.36, .70, .46, .55), s * .46, .02, .46, 0, s * .5, s * -.06), dark(put(plate(.05, .50, .05, 1, 1, .02), s * .20, -.02, .72, 0, s * .2))]),
  ]);
  const arm = (s) => mergeGeometries([ // hangs from the shoulder
    put(ball(1.02), s * .12, .10, 0, 0, 0, s * -.25, 1.02, .86, 1.0), put(ring(.84, .12), s * .20, -.26, 0, Math.PI / 2, s * .28), put(plate(1.30, .42, 1.50, .9, .9, .16), s * .20, .72, 0, 0, 0, s * -.30), // pauldron
    dark(put(tube(.46, .40, 1.9), s * .18, -1.15)), put(plate(.96, 1.15, 1.0, .84, .84, .2), s * .24, -1.02), put(plate(.46, 1.20, .84, .8), s * .48, -1.15), put(ball(.50), s * .20, -2.12), put(tube(.26, .26, 1.12), s * .20, -2.12, 0, 0, 0, Math.PI / 2), // elbow, with its axle
    put(plate(1.02, 1.95, 1.12, 1.16, 1.14, .2), s * .22, -3.22, .10, -.10), put(plate(.40, 1.65, .72, 1.2), s * .74, -3.20, .10, -.10), put(ring(.60, .12), s * .22, -4.16, .20, Math.PI / 2 - .1), // gauntlet
    ...[-.34, 0, .34].map((z) => put(tube(.10, .13, .34, 8), s * 1.00, -2.80, z + .06, 0, 0, s * -1.3)), // rivets along it
    put(plate(.92, .92, .98, .9, .9, .2), s * .20, -4.72, .24), ...[-.36, -.12, .12, .36].map((z) => put(plate(.36, .50, .22, .9, .9, .08), s * -.26, -4.96, .24 + z)), put(plate(.34, .62, .30, .8, .8, .09), s * -.12, -4.50, .78, 0, 0, s * .3), // a closed fist
  ]);
  return { body, head, arms: [arm(-1), arm(1)] };
}

// x, z, how big, which way he faces, when he comes, how deep the ground still holds him
const HOST = [[-5.5, -8.6, 1.04, .34, 0, 3.1], [5.9, -9.8, 1.10, -.34, .10, 3.2], [-13.5, -25, 1.25, .26, .24, 2.6], [12.6, -28, 1.35, -.24, .32, 2.6], [-4.6, -46, 1.5, .05, .40, 2]], LAST = .42;
export function giants() {
  const g = new THREE.Group(), { body, head, arms } = shapes(), iron = ink(0x182b20, { hi: 0x4f8a62, metal: .12, clean: .35, rim: 1, shade: .16, dots: 0, gap: 5, dir: [.12, 1, .2] });
  const lit = flat('uniform float uA; void main(){ float r = length(vUv - .5) * 2.; if (r > 1. || uA < .02) discard; oCol = vec4(mix(vec3(.20, 1., .34), vec3(.92, 1., .88), smoothstep(.75, .30, r)) * uA, 1.); oMap = vec4(.5, .5, .7, vD); }', { uA: { value: 0 } });
  const list = HOST.map(([x, z, k, yaw, at, deep], i) => {
    const o = new THREE.Group(), glow = lit.clone(), add = (geo, mat, parent = o) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; parent.add(m); return m; }; Object.assign(glow.uniforms, lit.uniforms, { uA: { value: 0 } });
    add(body, iron); const h = add(head, iron); h.position.set(0, 8.62, .34); const A = arms.map((a, j) => { const m = add(a, iron); m.position.set((j ? 1 : -1) * 1.92, 7.95, 0); return m; });
    for (const s of [-1, 1]) { const e = add(new THREE.PlaneGeometry(.25, .115), glow, h); e.position.set(s * .31, .49, .665); e.rotation.set(0, 0, s * .22); } const core = add(new THREE.PlaneGeometry(.13, 1.05), glow); core.position.set(0, 7.35, 1.035);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.6).translate(0, 1.9, 0), g.userData.fire ??= fireMat(0x1fae45, 0x6dff7d)); f.frustumCulled = false; g.add(f); o.scale.setScalar(k); o.rotation.y = yaw; g.add(o); return { o, h, A, glow, f, x, z, k, yaw, at, deep, i };
  });
  let up = 0, last = null; g.visible = false;
  /** want: he calls them (1) or lets them go (0). they take their own time, whatever the reader does */
  g.userData.tick = (t, want, cam, wide) => {
    const dt = last == null ? 0 : clamp(t - last, 0, .05); last = t; up = clamp(up + (want ? dt / 4.6 : -dt / 2.2), 0, 1); g.visible = want > 0 || up > 0; if (!g.visible) return up;
    for (const n of list) { const u = clamp((up - n.at * .9) / (1 - LAST), 0, 1), e = smooth(u), X = n.x * (wide ? 1 : .66), busy = Math.sin(Math.PI * u) ** .5, heave = Math.sin(u * 19 + n.i) * .10 * busy; // hauls itself out in heaves
      n.o.position.set(X + Math.sin(t * 37 + n.i * 2) * .035 * busy, -n.deep - (1 - e) * (TALL * n.k * 1.06 - n.deep) + heave, n.z); n.o.rotation.x = (1 - e) * .10 + Math.sin(t * .5 + n.i) * .006;
      const wake = smooth(clamp((u - .72) / .22, 0, 1)), flick = u < .96 && u > .72 ? .6 + .4 * Math.sign(Math.sin(t * 41 + n.i * 3)) * (1 - wake) : 1; n.glow.uniforms.uA.value = wake * flick;
      n.h.rotation.set(lerp(.55, .10, smooth(clamp((u - .62) / .38, 0, 1))), Math.sin(t * .31 + n.i * 1.7) * .10 - n.yaw * .35, 0); n.A.forEach((a, j) => { const s = j ? 1 : -1; a.rotation.set(lerp(-.50, -.06, e) + Math.sin(t * .6 + n.i + j) * .02, 0, s * lerp(.34, .13, e)); });
      n.f.visible = u > .01 && u < .995; n.f.position.set(X, -.6, n.z + 1.7 * n.k); n.f.scale.setScalar(n.k * Math.min(1, u * 8) * smooth(clamp((1 - u) * 3, 0, 1)) + 1e-4); n.f.rotation.y = Math.atan2(cam.position.x - X, cam.position.z - n.z); }
    return up;
  };
  return g;
}
