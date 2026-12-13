import * as THREE from 'three';
import { lined } from './ink';

// A right fist closed round the torch handle, modelled for the grip instead of bent out of the mannequin's
// hand. Local frame: y runs up the handle, the palm lies against its +x side running from the wrist (-z)
// to the knuckles (+z); the fingers come round the front, the far side and back; the thumb closes over the near side.
const R0 = 0.016; // the handle's radius where it is held

export function createFist(skin) {
  const group = new THREE.Group();
  // the hand below is laid out mirror-wise; flipping it front to back makes it a right hand
  // (back of the hand outward, wrist on the near side, fingers round the far side, thumb over the near side)
  const body = new THREE.Group();
  body.scale.z = -1;
  group.add(body);
  const add = (geometry, line = 1.3, to = body) => { const m = new THREE.Mesh(geometry, skin); m.frustumCulled = false; if (line) lined(m, line); to.add(m); return m; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // fingers: a tube round the handle from the knuckle to the tucked tip, index on top, little finger below
  const fingers = [[0.029, 0.0098, 0.3], [0.0095, 0.0104, 0.26], [-0.0095, 0.0098, 0.27], [-0.0268, 0.0086, 0.3]];
  for (const [y, t, a0] of fingers) {
    const R = R0 + t + 0.0012;
    const pts = [];
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI * (a0 + k * (1.74 - a0) / 10); // a right hand: from the knuckles at the front-right, round the far side and left, back across the near side towards the palm
      const tuck = k > 7 ? (k - 7) * 0.0012 : 0;       // the tip presses in towards the palm's heel
      pts.push(V(Math.cos(a) * (R - tuck), y - k * 0.0006, Math.sin(a) * (R - tuck)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    add(new THREE.TubeGeometry(curve, 24, t, 9, false));
    const tip = new THREE.SphereGeometry(t, 10, 8); tip.translate(pts[10].x, pts[10].y, pts[10].z); add(tip, 0);
    // the knuckle: a rounded bump where the finger leaves the palm
    const k = new THREE.SphereGeometry(t * 1.22, 12, 9); k.scale(1, 0.9, 1.05); k.translate(pts[0].x + 0.002, pts[0].y, pts[0].z); add(k, 0);
  }
  // the palm: a thick pad along the handle's +x side, wrist end behind, knuckle end in front
  // the back of the hand: a long rounded pad, fuller towards the knuckles, narrowing to the wrist
  const palmG = new THREE.SphereGeometry(1, 24, 16);
  const pp = palmG.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
    const toward = (z + 1) / 2; // 0 at the wrist end, 1 at the knuckles
    pp.setXYZ(i, x * 0.0135 * (0.85 + 0.3 * toward), y * 0.04 * (0.82 + 0.22 * toward), z * 0.042);
  }
  palmG.computeVertexNormals();
  palmG.translate(R0 + 0.0155, 0.002, -0.012);
  const palm = add(palmG, 1.4);
  // the heel of the hand, rounding the palm's lower back corner
  const heel = new THREE.SphereGeometry(0.02, 12, 9); heel.scale(0.85, 1.1, 1); heel.translate(R0 + 0.014, -0.024, -0.036); add(heel, 0);
  // the thumb: from the top of the palm round the near side of the handle, its tip over the index finger
  const thumb = new THREE.CatmullRomCurve3([V(R0 + 0.016, 0.03, -0.03), V(R0 + 0.006, 0.04, -0.034), V(0.0, 0.043, -0.032), V(-0.016, 0.041, -0.024)]);
  add(new THREE.TubeGeometry(thumb, 16, 0.0102, 9, false));
  const tTip = new THREE.SphereGeometry(0.0102, 10, 8); tTip.translate(-0.016, 0.041, -0.024); add(tTip, 0);
  const tBase = new THREE.SphereGeometry(0.016, 12, 9); tBase.translate(R0 + 0.017, 0.026, -0.03); add(tBase, 0);

  // the wrist: a short tapered link from the palm's back to where the forearm really ends
  // closed, and capped by a ball where it meets the forearm, so no hollow rim ever shows at the cuff
  const wristG = new THREE.CylinderGeometry(0.02, 0.023, 1, 14, 1, false).translate(0, 0.5, 0);
  const wrist = add(wristG, 1.2, group);
  const joint = add(new THREE.SphereGeometry(0.024, 14, 10), 1.2, group);
  const from = V(R0 + 0.014, -0.01, 0.04); // the palm's wrist end, in the mirrored frame
  const DESIGN = Math.atan2(from.z, from.x); // the wrist's bearing round the handle in this design
  const tmp = V(), dir = V(), Y = V(0, 1, 0), inv = new THREE.Matrix4();
  let turn = null; // the fist's bearing round the handle, eased so it never snaps from frame to frame

  return {
    group,
    palm,
    /** wristWorld: where the forearm ends. Turns the fist round the handle to face it and bridges the gap. */
    update(wristWorld) {
      group.rotation.y = 0;
      group.updateMatrixWorld(true);
      inv.copy(group.matrixWorld).invert();
      tmp.copy(wristWorld).applyMatrix4(inv);
      const want = DESIGN - Math.atan2(tmp.z, tmp.x);
      if (turn === null || Math.hypot(tmp.x, tmp.z) < 0.01) turn ??= want; // right over the handle the bearing means nothing: hold it
      else turn += Math.atan2(Math.sin(want - turn), Math.cos(want - turn)) * 0.35;
      group.rotation.y = turn;
      group.updateMatrixWorld(true);
      inv.copy(group.matrixWorld).invert();
      tmp.copy(wristWorld).applyMatrix4(inv);
      dir.copy(tmp).sub(from);
      // the link never stretches past a real wrist's length: beyond that it points at the arm and the ball closes the end
      const len = Math.min(dir.length(), 0.07);
      wrist.position.copy(from);
      wrist.quaternion.setFromUnitVectors(Y, dir.normalize());
      wrist.scale.set(1, Math.max(len, 0.001), 1);
      joint.position.copy(from).addScaledVector(dir, len);
    },
  };
}
