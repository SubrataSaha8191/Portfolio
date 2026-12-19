// The press: renders a shot, inks its contours, and prints it into a panel on the page.
import * as THREE from 'three';
import { shared, depthMat, NOISE } from './ink';

const SHADOW = 2048;
export function createPress(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance', stencil: false });
  gl.debug.checkShaderErrors = import.meta.env.DEV; // asking for errors makes the page wait for the compiler
  gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.autoClear = false; gl.setClearColor(0, 0);
  gl.shadowMap.enabled = false;
  const sun = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 60);
  const shadow = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: new THREE.DepthTexture(SHADOW, SHADOW, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  shared.uShadow.value = shadow.depthTexture;
  let samples = 4, dpr = 1, W = 1, H = 1;
  const pool = new Map();
  const target = (key, w, h) => { // w, h: the largest this shot will ever be. A panel that grows draws into a corner of it instead of rebuilding it every frame
    let t = pool.get(key);
    if (t && (t.samples !== samples)) { t.dispose(); pool.delete(key); t = null; }
    if (!t) {
      t = new THREE.WebGLRenderTarget(w, h, { count: 2, samples, depthBuffer: true });
      t.textures[1].type = THREE.HalfFloatType; t.textures.forEach((x) => { x.minFilter = x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; });
      t.textures[1].minFilter = t.textures[1].magFilter = THREE.NearestFilter; pool.set(key, t);
    }
    if (t.width !== w || t.height !== h) t.setSize(w, h);
    return t;
  };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), null); quad.frustumCulled = false;
  const page = new THREE.Scene(); page.add(quad); const eye = new THREE.OrthographicCamera(0, 1, 0, -1, -1, 1);
  const print = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uInk: shared.uInk, uPaper: shared.uPaper, uTime: shared.uTime,
      tCol: { value: null }, tMap: { value: null }, uRes: { value: new THREE.Vector2() }, uView: { value: new THREE.Vector2() }, uUse: { value: new THREE.Vector2(1, 1) }, uRect: { value: new THREE.Vector4() }, uPage: { value: new THREE.Vector2() },
      uQ0: { value: new THREE.Vector4() }, uQ1: { value: new THREE.Vector4() }, // how far each corner is pulled in, px: tl, tr / br, bl
      uLine: { value: 1.5 }, uFrame: { value: 3 }, uOpen: { value: 1 }, uTilt: { value: new THREE.Vector2() }, uPxr: { value: 1 }, uWipe: { value: 0 }, uShock: { value: 0 }, uSeed: { value: 0 }, uDim: { value: 0 },
    },
    vertexShader: /* glsl */`
      uniform vec4 uRect, uQ0, uQ1; uniform vec2 uPage, uTilt; varying vec2 vP; varying vec2 vU;
      void main(){
        vec2 u = uv; u.y = 1. - u.y; float m = 10.;
        vec2 p = u * uRect.zw + (u * 2. - 1.) * m;                         // a margin for the frame's wobble
        vP = p; vU = u; vec2 q = (p / uRect.zw - .5);
        float w = 1. + dot(q, uTilt) * .22; vec2 s = uRect.xy + uRect.zw * .5 + q * uRect.zw;
        vec2 n = s / uPage * 2. - 1.; gl_Position = vec4(n.x * w, -n.y * w, 0., w);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tCol, tMap; uniform vec2 uRes, uView, uUse; uniform vec4 uRect, uQ0, uQ1; uniform vec3 uInk, uPaper; uniform float uLine, uFrame, uOpen, uTime, uPxr, uWipe, uShock, uSeed, uDim; varying vec2 vP, vU;
      ${NOISE}
      vec2 K(vec2 u){ return clamp(u, .5 / uRes, 1. - .5 / uRes) * uUse; } // the part of the buffer in use
      float side(vec2 p, vec2 a, vec2 b){ vec2 e = normalize(b - a); return dot(p - a, vec2(-e.y, e.x)); }
      void main(){
        vec2 wob = vec2(noise(vP * .022 + uSeed), noise(vP * .022 + 40. + uSeed)) * 3.4 + vec2(noise(vP * .12 + uSeed), noise(vP * .12 + 70.)) * 1.3 - 2.3;
        vec2 p = vP + wob * step(.01, uFrame); vec2 s = uRect.zw;
        vec2 tl = uQ0.xy, tr = vec2(s.x - uQ0.z, uQ0.w), br = s - uQ1.xy, bl = vec2(uQ1.z, s.y - uQ1.w);
        float d = min(min(side(p, tl, tr), side(p, tr, br)), min(side(p, br, bl), side(p, bl, tl)));
        // the panel is inked open from the middle, in strokes
        if (uOpen < 1.) { float st = noise(vec2(vP.y * .16, uSeed * 7.)) * .5 + noise(vec2(vP.y * .02, 3.)) * .5; float x = abs(vU.x - .5) * 2.; d = min(d, (uOpen * 1.7 - x - st * .7) * s.x * .4); }
        if (d < -.8) discard;
        vec2 uv = vP / s; uv = vec2(uv.x, 1. - uv.y); uv = .5 + (uv - .5) * (1. - .09 * (1. - uOpen)); // the picture settles back as it is inked
        if (uShock > 0.) { vec2 k = uv - .5; uv += k * sin(length(k) * 34. - uTime * 30.) * uShock * .02; }
        vec2 px = 1. / uRes; vec2 c = vP;
        vec2 j = (vec2(noise(c * .07), noise(c * .07 + 33.)) - .5) * 1.3 * uPxr * px;      // the hand is never perfectly steady
        vec4 col = texture2D(tCol, K(uv)); vec4 m0 = texture2D(tMap, K(uv + j));
        float w = uLine * uPxr * (.65 + .7 * noise(c * .035 + 5.)); float e = 0.; float bd = 0.;
        vec2 o[4]; o[0] = vec2(1, 0); o[1] = vec2(0, 1); o[2] = vec2(.7, .7); o[3] = vec2(.7, -.7);
        for (int i = 0; i < 4; i++) {
          vec4 a = texture2D(tMap, K(uv + j + o[i] * px * w)), b = texture2D(tMap, K(uv + j - o[i] * px * w));
          float dd = abs(a.w + b.w - 2. * m0.w) / max(min(min(a.w, b.w), m0.w), .02); dd *= smoothstep(.25, .6, abs(a.w + b.w - 2. * m0.w) / (abs(a.w - m0.w) + abs(b.w - m0.w) + 1e-5)); /* ground seen edge-on falls away fast, but it is not an edge */ bd = max(bd, dd);
          float nn = length(a.xy - b.xy); float ii = step(.01, abs(a.z - b.z)) * step(.20, nn + dd * 6.);
          e = max(e, max(smoothstep(.018, .05, dd), max(smoothstep(.38, .62, nn) * .95, ii)));
        }
        e *= step(m0.w, 900.) ; e *= 1. - smoothstep(60., 260., m0.w) * .6;
        col.rgb = mix(col.rgb, uInk, e);
        float g = hash(floor(c * .9)) ; col.rgb += (g - .5) * .022;                               // newsprint
        col.rgb = mix(col.rgb, uInk, uDim);
        if (uWipe > 0.) { float l = vP.x / 5.; float h = noise(vec2(l, 1.)) * .55 + noise(vec2(l * .13, 4.)) * .45; float y = 1. - vU.y; col.rgb = mix(col.rgb, uInk, smoothstep(-.02, .02, uWipe * 1.9 - y - h * .8)); }
        float fw = uFrame * (.75 + .55 * noise(vP * .03 + 9.));
        col.rgb = mix(uInk, col.rgb, smoothstep(fw - .6, fw + .6, d + step(uFrame, .01) * 9.));
        gl_FragColor = vec4(col.rgb, smoothstep(-.8, .2, d));
      }`,
  });
  quad.material = print;
  const box = new THREE.Vector3(), M = new THREE.Matrix4();
  return {
    gl, print,
    resize(w, h, ratio, aa) { W = w; H = h; dpr = ratio; samples = aa; gl.setPixelRatio(ratio); gl.setSize(w, h, false); print.uniforms.uPage.value.set(w, h); },
    begin() { gl.setRenderTarget(null); gl.clear(true, true, false); },
    /** draw one shot into one rectangle of the page */
    shot(key, scene, camera, r, look) {
      const scale = look.scale ?? 1, w = Math.max(8, Math.round(r.w * dpr * scale)), h = Math.max(8, Math.round(r.h * dpr * scale));
      camera.aspect = r.w / r.h; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      shared.uPx.value = dpr * scale; scene.updateMatrixWorld();
      if (look.shadow) {
        const R = look.shadow.r; box.copy(look.shadow.at); sun.left = sun.bottom = -R; sun.right = sun.top = R; sun.far = R * 6; sun.position.copy(box).addScaledVector(shared.uKey.value, R * 3); sun.lookAt(box); sun.updateProjectionMatrix(); sun.updateMatrixWorld();
        shared.uShadowM.value.multiplyMatrices(sun.projectionMatrix, M.copy(sun.matrixWorld).invert());
        const bg = scene.background; scene.background = null; scene.overrideMaterial = depthMat; const hid = []; scene.traverse((o) => { if (o.visible && o.isMesh && !o.castShadow) { o.visible = false; hid.push(o); } });
        shared.uShadow.value = null; gl.setRenderTarget(shadow); gl.clear(true, true, false); gl.render(scene, sun); hid.forEach((o) => { o.visible = true; }); scene.overrideMaterial = null; scene.background = bg; shared.uShadow.value = shadow.depthTexture; shared.uShadowOn.value = 1;
      } else shared.uShadowOn.value = 0;
      const tw = look.full ? Math.max(w, Math.round(W * dpr * scale)) : w, th = look.full ? Math.max(h, Math.round(H * dpr * scale)) : h; const t = target(key, tw, th); t.viewport.set(0, 0, w, h); print.uniforms.uUse.value.set(w / tw, h / th); gl.setRenderTarget(t); gl.clear(true, true, false); gl.render(scene, camera); gl.setRenderTarget(null);
      const u = print.uniforms; u.tCol.value = t.textures[0]; u.tMap.value = t.textures[1]; u.uRes.value.set(w, h); u.uPxr.value = dpr * scale; u.uRect.value.set(r.x, r.y, r.w, r.h);
      const q = look.cut ?? [0, 0, 0, 0, 0, 0, 0, 0]; u.uQ0.value.set(q[0], q[1], q[2], q[3]); u.uQ1.value.set(q[4], q[5], q[6], q[7]);
      u.uFrame.value = look.frame ?? 3; u.uLine.value = look.line ?? 1.1; u.uOpen.value = look.open ?? 1; u.uTilt.value.set(look.tx ?? 0, look.ty ?? 0); u.uWipe.value = look.wipe ?? 0; u.uShock.value = look.shock ?? 0; u.uSeed.value = look.seed ?? 0; u.uDim.value = look.dim ?? 0;
      gl.render(page, eye);
    },
    /** hand the programs these scenes will need to the compiler one at a time, and wait for each without standing in anyone's way */
    async warm(list, camera, next) {
      const t = new THREE.WebGLRenderTarget(8, 8, { count: 2 }); t.textures[1].type = THREE.HalfFloatType; let n = 0;
      const one = async (o, to, eye_, scene) => { gl.setRenderTarget(to); gl.compile({ traverse: (f) => f(o), traverseVisible() {} }, eye_, scene); gl.setRenderTarget(null); if (gl.info.programs.length === n) return; n = gl.info.programs.length; do await next(); while (!gl.info.programs.every((p) => p.isReady())); };
      await one(quad, null, eye, page);
      for (const scene of list) { const all = []; scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) all.push(o); }); for (const o of all) { await one(o, t, camera, scene); if (o.castShadow) await one(Object.create(o, { material: { value: depthMat } }), shadow, sun, scene); /* the shadow pass draws the same shapes with one material */ } }
      t.dispose();
    },
    /** wait until everything asked for so far has really been drawn */
    settle() { const c = gl.getContext(); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, new Uint8Array(4)); },
    release(key) { const t = pool.get(key); if (t) { t.dispose(); pool.delete(key); } },
  };
}
