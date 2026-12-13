// One WebGL renderer draws every panel; each panel is an ordinary 2D canvas that receives a copy.
import * as THREE from 'three';
import { shared } from './ink';

export const DPR = () => Math.min(window.devicePixelRatio || 1, 1.25);

let renderer;
const views = new WeakMap();

export function paint(set, canvas, env, { heroOnly = false, view } = {}) {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
  }
  const w = canvas.width, h = canvas.height;
  const gl = renderer.domElement;
  if (gl.width < w || gl.height < h) renderer.setSize(Math.max(gl.width, w), Math.max(gl.height, h), false);
  // ink outlines are measured in screen pixels, so they need to know the size of this panel
  let sized = views.get(set);
  if (!sized) {
    sized = [];
    set.scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.uniforms?.uView) sized.push(m.uniforms); });
    views.set(set, sized);
  }
  for (const u of sized) u.uView.value.set(w, h);
  shared.uPx.value = env.dpr;
  shared.uTime.value = env.time;

  const { camera, scene } = set;
  camera.aspect = w / h;
  // tall panels need a wider lens to hold the same subject
  camera.zoom = Math.min(1, (w / h) * 0.6 + 0.34);
  set.view({ ...env, view });
  camera.updateProjectionMatrix();

  const hidden = heroOnly ? scene.children.filter((o) => o.visible && !o.userData.hero) : [];
  hidden.forEach((o) => { o.visible = false; });
  renderer.setViewport(0, 0, w, h);
  renderer.setScissor(0, 0, w, h);
  renderer.setScissorTest(true);
  renderer.clear();
  renderer.render(scene, camera);
  hidden.forEach((o) => { o.visible = true; });

  const g = canvas.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.drawImage(gl, 0, gl.height - h, w, h, 0, 0, w, h);
}
