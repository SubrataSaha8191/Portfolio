// The drawing style: flat painted colour lit only by the moon and by torches, cel-banded,
// with engraver's hatching wherever the light gives out, and an ink line round every form.
// Anything no light reaches stays black, so a torch is what reveals the walls.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false; // colours reach the page exactly as written

export const INK = 0x0d0906, SAND = 0xe9d6ac, GOLD = 0xe0a63a, LAPIS = 0x1d3b8c, CARNELIAN = 0xa8321c;
export const MAX_TORCHES = 8;

// uniforms every material reads, updated once a frame
export const shared = {
  uPx: { value: 1 },
  uDetail: { value: 0 }, // 1 in first person: close surfaces get chisel marks, pits, cracks and soft light
  uTime: { value: 0 },
  uTorch: { value: Array.from({ length: MAX_TORCHES }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uTorchCol: { value: new THREE.Color(0xffa040) },
  uAmb: { value: 1 },
  uAmbIn: { value: 0 }, // sky light that reaches inside the pyramid (none, until the hall's moon slit)
  uMoonDir: { value: new THREE.Vector3(-0.35, 0.62, -0.7).normalize() },
  uMoonCol: { value: new THREE.Color(0x9fb0d8) },
  uFogCol: { value: new THREE.Color(0x0b0d18) },
  uFog: { value: new THREE.Vector2(20, 140) },
  uPower: { value: 0 },
};

export const NOISE = `
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
`;

const VERTEX = (body) => `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vN; varying vec3 vWN; varying vec3 vO; varying vec3 vW; varying float vDepth; varying vec3 vView; varying vec2 vUv;
  uniform float uW; uniform vec2 uView;
  void main(){
    vO = position; vUv = uv;
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    #ifdef USE_INSTANCING
      transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz;
      objectNormal = mat3(instanceMatrix) * objectNormal;
    #endif
    vec4 world = modelMatrix * vec4(transformed, 1.0);
    vW = world.xyz;
    vWN = normalize(mat3(modelMatrix) * objectNormal);
    vec4 mv = viewMatrix * world;
    vDepth = -mv.z; vView = -mv.xyz;
    vN = normalize(normalMatrix * objectNormal);
    gl_Position = projectionMatrix * mv;
    ${body}
  }`;

/**
 * tint      base colour          map       optional painted texture (multiplied in)
 * stripes   [colour, frequency]  stripes along the object's height (nemes, beard)
 * blocks    [course, length]     masonry joints drawn from world position
 * glow      0..1 self-lit, ignores darkness (gold that has been "awakened")
 * metal     0..1 adds a hard highlight band and a gold rim when power rises
 */
export function ink(tint, {
  shade = 0, angle = 0.95, gap = 4.4, line = INK, side = THREE.FrontSide,
  rim = 0, rimColour = GOLD, inside = null, grain = 0, map = null,
  stripes = null, blocks = null, glow = 0, metal = 0, fog = true, ripples = 0,
} = {}) {
  const m = new THREE.ShaderMaterial({
    side,
    uniforms: {
      ...shared,
      uW: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) },
      uTint: { value: new THREE.Color(tint) }, uLine: { value: new THREE.Color(line) },
      uRimColour: { value: new THREE.Color(rimColour) }, uInside: { value: new THREE.Color(inside ?? tint) },
      uShade: { value: shade }, uAngle: { value: angle }, uGap: { value: gap },
      uRim: { value: rim }, uGrain: { value: grain }, uGlow: { value: glow }, uMetal: { value: metal },
      uMap: { value: map }, uHasMap: { value: map ? 1 : 0 },
      uStripe: { value: new THREE.Color(stripes ? stripes[0] : 0) }, uStripeF: { value: stripes ? stripes[1] : 0 },
      uBlocks: { value: new THREE.Vector2(...(blocks ?? [0, 0])) },
      uUseFog: { value: fog ? 1 : 0 }, uRipple: { value: ripples },
      uIndoor: { value: 0 }, uReveal: { value: 1 }, uBlank: { value: new THREE.Color(tint) },
    },
    vertexShader: VERTEX(''),
    fragmentShader: `
      uniform vec3 uTint, uLine, uRimColour, uInside, uStripe, uTorchCol, uMoonCol, uFogCol, uMoonDir, uBlank;
      uniform float uDetail, uShade, uAngle, uGap, uPx, uRim, uGrain, uGlow, uMetal, uHasMap, uStripeF, uAmb, uAmbIn, uIndoor, uPower, uTime, uUseFog, uReveal, uRipple;
      uniform vec2 uBlocks, uFog;
      uniform vec4 uTorch[${MAX_TORCHES}];
      uniform sampler2D uMap;
      varying vec3 vN; varying vec3 vWN; varying vec3 vO; varying vec3 vW; varying float vDepth; varying vec3 vView; varying vec2 vUv;
      ${NOISE}
      float strokes(vec2 c, float angle, float gap, float amount){
        float along = c.x * sin(angle) - c.y * cos(angle);
        float run = (c.x * cos(angle) + c.y * sin(angle)) / gap + noise(vec2(along * .035, 3.0)) * .9;
        float wave = abs(fract(run) - .5) * 2.0;
        float reach = amount + (noise(vec2(along * .1, floor(run) * 7.3)) - .5) * .5 * step(.02, amount);
        return (1.0 - smoothstep(reach - .16, reach + .16, wave)) * step(.05, reach);
      }
      void main(){
        float face = gl_FrontFacing ? 1.0 : -1.0;
        vec3 n = normalize(vWN) * face;
        vec2 c = gl_FragCoord.xy / uPx;

        vec3 base = gl_FrontFacing ? uTint : uInside;
        if (uStripeF > 0.0) base = mix(base, uStripe, step(.5, fract(vO.y * uStripeF)));
        if (uHasMap > .5) {
          vec4 t = texture2D(uMap, vUv);
          // a stela can be blank stone that the carving burns into
          float edge = noise(vUv * 18.0) * .35 + vUv.y * .65;
          float shown = smoothstep(edge - .04, edge + .04, uReveal * 1.08);
          base *= mix(uBlank, t.rgb, shown);
          float burn = (1.0 - smoothstep(0.0, .05, abs(uReveal * 1.08 - edge))) * step(.01, uReveal) * step(uReveal, .99);
          base += vec3(1.0, .62, .18) * burn * 2.5;
        }

        // first person: what is close enough to touch is drawn as it really is
        float near = uDetail * (1.0 - smoothstep(3.5, 10.0, vDepth));
        if (near > .01) {
          vec2 p2 = abs(n.y) > .7 ? vW.xz : abs(n.x) > abs(n.z) ? vW.zy : vW.xy;
          float hgt = 0.0, bump = 0.0;
          if (uBlocks.x > 0.0 || uGrain > 0.0) {
            // chisel-dressed stone: broad dents, fine tooling, pits and the odd crack
            hgt = noise(p2 * 2.6) * .55 + noise(p2 * 7.5 + 4.1) * .3 + noise(p2 * 19.0 + 9.7) * .15;
            bump = .012;
            float pit = smoothstep(.86, .93, noise(p2 * 24.0 + 2.3));
            base *= 1.0 - pit * .18;
            hgt -= pit * .25;
            if (uBlocks.x > 0.0) {
              float course = vW.y / uBlocks.x, row = floor(course);
              float run = (abs(n.x) > abs(n.z) ? vW.z : vW.x) / uBlocks.y + row * .5;
              base *= .9 + hash(vec2(row, floor(run))) * .18; // every block cut from a different bed
              float edge = min(min(fract(course), 1.0 - fract(course)) * uBlocks.x, min(fract(run), 1.0 - fract(run)) * uBlocks.y);
              base *= mix(.62, 1.0, smoothstep(.0, .07, edge)); // worn, sunken joints
              hgt -= (1.0 - smoothstep(.0, .05, edge)) * .5;
            }
          } else if (uHasMap > .5) {
            // carved relief: the painting's dark lines are cut into the stone
            vec3 tc = texture2D(uMap, vUv).rgb;
            hgt = dot(tc, vec3(.33)) + noise(p2 * 12.0) * .08;
            bump = .008;
          } else {
            hgt = noise(p2 * 12.0) * .7 + noise(p2 * 30.0) * .3;
            bump = .004;
          }
          vec3 dpx = dFdx(vW), dpy = dFdy(vW);
          vec3 r1 = cross(dpy, n), r2 = cross(n, dpx);
          float det = dot(dpx, r1);
          vec3 sg = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
          n = normalize(mix(n, normalize(abs(det) * n - sg * bump * 3.0), near));
        }

        // light: moon and sky, then every nearby torch
        float moon = max(dot(n, uMoonDir), 0.0);
        float amb = mix(uAmb, uAmbIn, uIndoor); // walls inside the stone never see the moon
        float light = amb * (moon * .85 + .22);
        vec3 warm = vec3(0.0);
        for (int i = 0; i < ${MAX_TORCHES}; i++) {
          vec4 t = uTorch[i];
          if (t.w <= 0.0) continue;
          vec3 L = t.xyz - vW; float d = length(L);
          float att = t.w / (1.0 + d * d * .11);
          float k = att * (max(dot(n, L / d), 0.0) * .8 + .2);
          light += k; warm += uTorchCol * k;
        }
        float lit = light;
        float tone = lit > .95 ? 1.16 : lit > .45 ? 1.0 : lit > .18 ? .7 : lit > .06 ? .42 : .12;
        // up close the bands give way to continuous light
        if (near > .01) tone = mix(tone, clamp(pow(lit, .8) * 1.08, .1, 1.25), near * .75);
        vec3 tintLight = mix(uMoonCol, vec3(1.0), .45) * amb * (moon * .85 + .22) + warm;
        tintLight /= max(light, 1e-3);
        vec3 col = base * tone * mix(vec3(1.0), tintLight, .55);

        // metal: a hard bright band where light meets it head on
        if (uMetal > 0.0) {
          vec3 vd = normalize(vView);
          float spec = pow(max(dot(normalize(vN) * face, vd), 0.0), 6.0);
          col = mix(col, vec3(1.0, .9, .62), step(.72, spec * min(lit, 1.2)) * uMetal);
        }

        // engraving: hatch the shadows, cross-hatch the deep ones, lose the rest to ink
        float dark = clamp((.42 - lit) * 1.7 + uShade, 0.0, 1.0) * (1.0 - near * .6); // up close, light does the shading
        float mark = strokes(c, uAngle, uGap, dark);
        if (dark > .55) mark = max(mark, strokes(c, uAngle + 1.25, uGap * 1.2, (dark - .55) * 1.4));
        if (uGrain > 0.0 && near < .5) mark = max(mark, strokes(c, 1.56, 7.0, uGrain * min(lit, 1.0)) * step(.66, noise(vO.xy * 2.3 + vO.z * 1.7)));
        if (uBlocks.x > 0.0) {
          float course = vW.y / uBlocks.x;
          float row = floor(course);
          float run = (abs(n.x) > abs(n.z) ? vW.z : vW.x) / uBlocks.y + row * .5;
          float joint = max(step(fract(course), .035), step(fract(run), .025 * uBlocks.x / uBlocks.y * 2.0));
          mark = max(mark, joint * .85 * step(.04, lit));
        }
        if (uRipple > 0.0) {
          // wind ripples in the sand: wavy lines that thin out with distance
          float w = vW.z * 1.6 + vW.x * .35 + noise(vW.xz * .18) * 4.0 + noise(vW.xz * .9) * .6;
          float line = 1.0 - smoothstep(.0, .09, abs(fract(w) - .5) - .38);
          float near = 1.0 - smoothstep(25.0, 90.0, vDepth);
          mark = max(mark, line * .55 * near * uRipple);
          col *= 1.0 + (noise(vW.xz * 2.5) - .5) * .12;
        }
        if (near > .01 && uHasMap < .5 && (uBlocks.x > 0.0 || uGrain > 0.0)) {
          vec2 p2 = abs(n.y) > .7 ? vW.xz : abs(vWN.x) > abs(vWN.z) ? vW.zy : vW.xy;
          float ridge = 1.0 - abs(noise(p2 * 2.6 + 1.3) * 2.0 - 1.0);
          float crack = smoothstep(.978, .994, ridge) * step(.62, noise(p2 * .6 + 5.0));
          mark = max(mark, crack * .5 * near);
        }
        col = mix(col, uLine, clamp(mark, 0.0, 1.0));

        // rim light: gold once the power is in him
        float edgeV = 1.0 - clamp(dot(normalize(vN) * face, normalize(vView)), 0.0, 1.0);
        float rimAmt = max(uRim * step(.04, lit), uPower * uRim * 1.2);
        col = mix(col, uRimColour * (1.0 + uPower * .6), step(.64, edgeV) * rimAmt);

        col = mix(col, base * 1.25 + uRimColour * .25, uGlow);
        if (uUseFog > .5) col = mix(col, uFogCol, smoothstep(uFog.x, uFog.y, vDepth));
        // the drink makes everything burn a little hotter
        col = mix(col, col * vec3(1.1, 1.0, .86), uPower * .4);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  return m;
}

// the ink line: back faces pushed out by a few screen pixels
export function outline(width = 2.2, colour = INK) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uW: { value: width }, uView: { value: new THREE.Vector2(1, 1) }, uColor: { value: new THREE.Color(colour) } },
    vertexShader: VERTEX(`
      vec3 cn = normalize(mat3(projectionMatrix) * vN);
      gl_Position.xy += normalize(cn.xy + 1e-5) * uW * 2.0 / uView * gl_Position.w;`),
    fragmentShader: 'uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }',
  });
}

export function lined(mesh, width = 2.2) {
  const material = outline(width);
  let line;
  if (mesh.isSkinnedMesh) {
    line = new THREE.SkinnedMesh(mesh.geometry, material);
    line.bind(mesh.skeleton, mesh.bindMatrix);
  } else if (mesh.isInstancedMesh) {
    line = new THREE.InstancedMesh(mesh.geometry, material, mesh.count);
    line.instanceMatrix = mesh.instanceMatrix;
  } else line = new THREE.Mesh(mesh.geometry, material);
  line.frustumCulled = false;
  line.userData.line = true;
  mesh.add(line);
  return mesh;
}

// every material that draws ink lines needs the size of the screen
export function trackViews(root) {
  const list = [];
  root.traverse((o) => { for (const m of [o.material].flat()) if (m?.uniforms?.uView) list.push(m.uniforms.uView); });
  return list;
}

// flame: a billboard of moving noise, added on top of whatever is behind it
export function flameMaterial() {
  // premultiplied: the body of the flame is solid paint, the light around it adds
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: shared.uTime, uSeed: { value: Math.random() * 10 }, uHeat: { value: 0 }, uPower: shared.uPower },
    vertexShader: `
      varying vec2 vUv; uniform float uHeat;
      void main(){
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
        mv.xy += (uv - vec2(.5, .12)) * s * (.25 + uHeat * .75);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime, uSeed, uHeat, uPower;
      ${NOISE}
      float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 3.1) * .3 + noise(p * 4.3 + 7.7) * .15; }
      // the old landing-page fire, liquid tongues in layered bands, recoloured to burn like real fire
      const vec3 EDGE = vec3(.10, .015, .005);
      const vec3 DEEP = vec3(.62, .06, .02);
      const vec3 MID  = vec3(.96, .30, .04);
      const vec3 HOT  = vec3(1.0, .64, .16);
      const vec3 CORE = vec3(1.0, .93, .72);
      float band(float v, float at){ float aa = max(fwidth(v) * 1.8, .02); return smoothstep(at - aa, at + aa, v); }
      void main(){
        if (uHeat <= 0.0) discard;
        float t = mod(uTime, 900.0) * 1.15 + uSeed;
        vec2 q = vec2((vUv.x - .5) * 2.6, (vUv.y - .12) * 3.2);
        float h = max(q.y, 0.0);
        vec2 flow = vec2(q.x * 2.1, q.y * 1.5 - t * 2.4);
        vec2 warp = vec2(fbm(flow + 3.7), fbm(flow + 11.3)) - .5;
        vec2 w = q + warp * vec2(.42, .3) * (.25 + h * .7);
        w.x -= sin(w.y * 2.2 - t * 3.0) * .11 * h;
        float width = .62 * smoothstep(-.42, .3, w.y) * (1.0 - smoothstep(.45, 2.2, w.y) * .88) + .04;
        float v = 1.0 - abs(w.x) / width;
        v = min(v, (w.y + .3) * 3.0);
        v = min(v, (2.45 - w.y) * 1.3);
        v += (fbm(vec2(w.x * 3.0, w.y * 1.7 - t * 3.6)) - .5) * (.3 + h * .85);

        // colours that flow upward through the body
        float body = fbm(vec2(w.x * 3.4 + 7.0, w.y * 2.0 - t * 3.2));
        float core = v - h * .72 - abs(q.x) * .35 + (body - .5) * .5;
        vec3 col = EDGE;
        col = mix(col, DEEP, band(v, .05));
        col = mix(col, MID, band(v + (body - .5) * .5, .2));
        col = mix(col, HOT, band(core, .28));
        col = mix(col, CORE, band(core, .56));
        float a = band(v, -.06);
        // heat haze of light around the body
        vec3 light = MID * exp(-max(-v, 0.0) * 2.4) * smoothstep(3.0, .1, q.y) * .32 * (1.0 - a);

        // embers rising off the tips
        vec2 g = vec2(q.x * 6.5, q.y * 5.0 - t * 4.0);
        vec2 id = floor(g), f = fract(g) - .5;
        float r = hash(id + floor(uSeed * 13.0));
        float life = fract(r * 7.3 + t * .6);
        float spark = step(.9, r) * (1.0 - smoothstep(.05, .14, length(f + vec2(sin(t * 3.0 + r * 30.0) * .2, 0.0)))) * smoothstep(.6, 1.6, q.y) * (1.0 - smoothstep(2.6, 3.4, q.y));
        light += HOT * spark * (1.0 - life) * 1.4;

        col = mix(col, col * vec3(1.06, 1.0, .82), uPower * .4);
        float fade = smoothstep(0.0, .25, uHeat);
        gl_FragColor = vec4((col * a + light) * fade, a * fade);
      }`,
  });
}

// the burning head of a torch: charred cloth with live embers glowing in the cracks
export function emberMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uSeed: { value: Math.random() * 10 }, uHeat: { value: 0 } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `
      varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uTime, uSeed, uHeat;
      ${NOISE}
      void main(){
        float t = uTime * .6 + uSeed;
        float n = noise(vP.xz * 70.0 + vec2(vP.y * 40.0, t)) * .6 + noise(vP.xz * 160.0 - t * 1.3) * .4;
        float crack = smoothstep(.5, .66, n) * .85 + .15 * smoothstep(.3, .5, n);
        float flick = .8 + .2 * sin(uTime * 13.0 + uSeed * 5.0) * sin(uTime * 7.3 + vP.x * 90.0);
        vec3 ember = mix(vec3(.75, .08, .02), vec3(1.0, .62, .18), smoothstep(.62, .9, n));
        float lit = clamp(dot(vN, vV), 0.0, 1.0);
        vec3 char = vec3(.07, .04, .025) * (.5 + lit * .6);
        gl_FragColor = vec4(mix(char, ember * flick * 1.3, crack * uHeat), 1.0);
      }`,
  });
}

// a soft round glow for halos and the light around fire
export function glowMaterial(colour = 0xff9a3c, strength = 0.6) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(colour) }, uAmt: { value: 0 }, uStrength: { value: strength } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv;
      vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      mv.xy += (uv - .5) * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
      gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uCol; uniform float uAmt, uStrength;
      void main(){ float d = length(vUv - .5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.2) * uAmt * uStrength;
        if (a < .002) discard; gl_FragColor = vec4(uCol * a, 1.0); }`,
  });
}
