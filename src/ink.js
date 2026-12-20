// The pen. Everything in the book is drawn by this one shader: flat colour, engraver's lines that follow
// the form and keep an even width at any distance, solid black where the light gives out.
// It writes two images at once: the drawing, and a map of surfaces that the press (press.js) inks contours from.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;
export const INK = 0x0b0c0b, BONE = 0xece7d8, MARIGOLD = 0xf6a800, EMBER = 0xff4a1c, STEEL = 0xbfc1ba, GREEN = 0x1d7a3c, VENOM = 0x6dff5a;

export const shared = {
  uTime: { value: 0 }, uPx: { value: 1 },
  uKey: { value: new THREE.Vector3(.5, .7, .5).normalize() }, uRimDir: { value: new THREE.Vector3(-.7, .2, -.6).normalize() },
  uInk: { value: new THREE.Color(INK) }, uPaper: { value: new THREE.Color(BONE) },
  uFogCol: { value: new THREE.Color(BONE) }, uFog: { value: new THREE.Vector2(60, 400) },
  uWind: { value: new THREE.Vector3() }, uRoot: { value: new THREE.Vector3() }, uBack: { value: new THREE.Vector3(0, 0, -1) }, uCloth: { value: null }, uCells: { value: new THREE.Vector2(2, 2) }, uSpread: { value: 0 }, uTrain: { value: .25 }, uFlutter: { value: .03 }, uLift: { value: 0 },
  uLight: { value: new THREE.Vector4(0, -99, 0, 0) }, uLightCol: { value: new THREE.Color(EMBER) }, // one fire at a time
  uPower: { value: 0 }, uLook: { value: new THREE.Vector3(0, 0, 1) }, uLid: { value: 0 },
  uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 1 },
  uPress: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, .05)) }, uPressTo: { value: [new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, -1)] }, // each arm from below the elbow: forearm, wrist, knuckles (w: how thick), and the way the cloth gives
  uLegs: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, .1)) }, // hip, knee, ankle, twice: the skirt of the tunic hangs over them
  uBias: { value: 0 }, uRimCol: { value: new THREE.Color(0x5cff6a) }, uKeyCol: { value: new THREE.Color(0xe6ffe0) }, // pushes a whole shot lighter or darker
};

export const NOISE = /* glsl */`
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p)*.55 + noise(p*2.1+3.1)*.3 + noise(p*4.3+7.7)*.15; }`;

const VERT = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec2 uv1;
uniform float uTime, uFlutter, uLift, uSpread, uTrain; uniform vec3 uWind, uRoot, uBack; uniform mat4 uDq; uniform vec4 uPress[6]; uniform vec3 uPressTo[2]; uniform float uHood, uSkirt; uniform vec4 uLegs[6]; uniform float uSim; uniform highp sampler2D uCloth; uniform vec2 uCells;
vec4 bs(float f){ float g = 1. - f; return vec4(g * g * g, 3. * f * f * f - 6. * f * f + 4., 3. * g * g * g - 6. * g * g + 4., f * f * f) / 6.; }
vec4 bd(float f){ float g = 1. - f; return vec4(-g * g, 3. * f * f - 4. * f, -3. * g * g + 4. * g, f * f) * .5; }
varying vec3 vN, vR, vW; varying vec2 vA, vB; varying float vD, vCloth, vCut;
void main(){
  vec3 objectNormal = normal; vec3 transformed = position;
  vec3 P = (uDq * vec4(position, 1.)).xyz; vR = P; vA = uv; vB = uv1; vCloth = 0.; vCut = 1.;
  #ifdef USE_SKINNING
    mat4 bx = getBoneMatrix(skinIndex.x), by = getBoneMatrix(skinIndex.y), bz = getBoneMatrix(skinIndex.z), bw = getBoneMatrix(skinIndex.w);
    mat4 sk = skinWeight.x*bx + skinWeight.y*by + skinWeight.z*bz + skinWeight.w*bw;
    transformed = (bindMatrixInverse * sk * bindMatrix * vec4(transformed, 1.)).xyz;
    objectNormal = mat3(bindMatrixInverse * sk * bindMatrix) * objectNormal;
  #endif
  #ifdef USE_INSTANCING
    transformed = (instanceMatrix * vec4(transformed, 1.)).xyz; objectNormal = mat3(instanceMatrix) * objectNormal;
    vR = transformed;
  #endif
  vec4 w = modelMatrix * vec4(transformed, 1.);
  vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
  #if defined(USE_SKINNING) && defined(CLOTH)
  if (uSim > .5) { // a smooth sheet drawn through the simulated net
    vec2 x = vec2(uv1.x, uv.y) * (uCells - 1.), i = min(floor(x), uCells - 2.), f = x - i; vec4 wu = bs(f.x), wv = bs(f.y), du = bd(f.x), dv = bd(f.y); vec3 S = vec3(0.), U = S, V_ = S;
    for (int b = 0; b < 4; b++) for (int a = 0; a < 4; a++) { vec3 q = texelFetch(uCloth, ivec2(i) + ivec2(a, b), 0).xyz; S += q * wu[a] * wv[b]; U += q * du[a] * wv[b]; V_ += q * wu[a] * dv[b]; }
    vec3 nn = normalize(cross(U, V_)), tu = normalize(U); float a = (uv1.x - .5) * 4.24, amp = .013 * smoothstep(.06, .4, uv.y), ph = a * 12. + 1.5 * sin(a * 2.3) + uv.y * 1.6, ph2 = a * 27. - uv.y * 3.; // the fine pleats the net is too coarse for
    w.xyz = uRoot + S + nn * (sin(ph) + .35 * sin(ph2)) * amp; w.y = max(w.y, .006); wn = normalize(nn - tu * (cos(ph) * 12. + .35 * 27. * cos(ph2)) * 4.24 * amp / max(length(U) * (uCells.x - 1.), .9)); vCloth = uv.y * 1.5;
  } else if (uv.y > 0.) {
    float y_ = uv.y * 1.5, k = max(0., y_ - .16) / .84; k = k < 1. ? k * k : 1. + (k - 1.) * 1.15; vCloth = y_;   // it loosens all the way down: the hem moves most
    float a = P.x * 7. + P.z * 5.;
    float g = .6 + .4 * sin(uTime * .9 + P.x * 2.);
    float p1 = a * .8 - uTime * 3.1 + y_ * 5.5, p2 = a * 1.7 - uTime * 5.3 + y_ * 9.;
    float s = sin(p1) * .65 + sin(p2) * .35;
    vec3 push = uWind * k * g;
    w.xyz += push + wn * s * uFlutter * (k * .9 + y_ * .1) * smoothstep(.10, .34, y_) * (1. + length(uWind) * 1.6);
    w.y += uLift * k * (.8 + .4 * sin(a + uTime * 1.3)) + length(uWind.xz) * k * .22 * g;
    vec3 sd = vec3(uBack.z, 0., -uBack.x); float lx = dot(w.xyz - uRoot, sd), wide = smoothstep(-.34, .34, lx) * 2. - 1.;   // the cloak opens to both sides, the edges highest
    w.xyz += (sd * wide * (.75 + .25 * g) + vec3(0., .22 * wide * wide, 0.)) * uSpread * k;
    if (uSpread > .3) { float q = (uSpread - .3) * k, r1 = sin(lx * 2.1 - uTime * 2.0 + y_ * 2.4), r2 = sin(lx * 4.6 + uTime * 2.9 - y_ * 4.); // caught by the wind: slow rollers run out to the edges and lift them
      w.y += q * (.42 * wide * wide + .30 * r1 + .16 * r2) ; w.xyz += uBack * q * (.35 * r1 + .20 * r2) + sd * wide * q * .22 * r2; wn = normalize(wn + sd * q * (1.5 * cos(lx * 2.1 - uTime * 2. + y_ * 2.4) + 1.1 * cos(lx * 4.6 + uTime * 2.9 - y_ * 4.))); }
    { // the floor takes the cloth on a curve, never a crease. what is too long for him runs out behind, folds and all, to a drifting tip
      float d = w.y - .012, R = .22 + uTrain * .20, q = sqrt(d * d + R * R), y2 = .5 * (d + q) - R * .5 * smoothstep(R * 2.2, 0., d), ex = max(0., y2 - d), on = 1. - .5 * (1. + d / q); on = smoothstep(.12, .85, on) * smoothstep(.25, .6, y_);
      vec2 o = w.xz - uRoot.xz; vec2 dir = normalize(normalize(o + 1e-4) * .75 + uBack.xz * (1. + uTrain)), lat = vec2(dir.y, -dir.x); float th = atan(P.x, -P.z), mid = 1. - smoothstep(.15, 1.5, abs(th));
      float run = ex * (1. + uTrain * mid); w.xz += dir * run * smoothstep(.25, .6, y_);
      float f1 = th * 9. + 1.5 * sin(th * 2.3) + run * .9, f2 = run * 6.5 - uTime * 1.5 + th * 2.; float fade = 1. - .55 * smoothstep(.5, 2., run);
      w.y = mix(w.y, max(0., y2) + .012, smoothstep(.25, .6, y_)) + on * ((.5 + .5 * sin(f1)) * (.065 + uTrain * .05) + (.5 + .5 * sin(f2)) * .030 * smoothstep(.1, .6, run)) * fade;
      w.xz += lat * on * (sin(run * 2.6 - uTime * .9) * .07 * run + sin(f1) * .02);
      wn = normalize(mix(wn, vec3(0., 1., 0.), on * .80) - vec3(lat.x, 0., lat.y) * cos(f1) * .95 * on - vec3(dir.x, 0., dir.y) * cos(f2) * .35 * on);
    }
    vec3 tang = normalize(cross(wn, vec3(0,1,0)) + 1e-4);
    wn = normalize(wn + (tang * cos(p1) * 4. + vec3(0,1,0) * cos(p2) * 2.) * uFlutter * min(k, 1.) * 1.6);
  }
  if (uHood > .5) for (int i = 0; i < 6; i++) { if (i == 2 || i == 5) continue; // steel is hard and cloth is not: hood and cape give way to a hand or a forearm, and fold round it
    vec4 A = uPress[i], B = uPress[i + 1]; vec3 to = uPressTo[i / 3], ab = B.xyz - A.xyz; float h = clamp(dot(w.xyz - A.xyz, ab) / dot(ab, ab), 0., 1.), r = mix(A.w, B.w, h); vec3 o = w.xyz - A.xyz - ab * h; float d = length(o), b = dot(o, to), D = d - r;
    if (d > r * 2.6) continue; float wrong = smoothstep(.0, -.5 * r, b) * smoothstep(1.7 * r, 1.15 * r, d), R = .5 * (D + sqrt(D * D + .0006)) + r; vec3 n = normalize(o + to * (.45 * r + 2.2 * max(0., -b)) * max(wrong, smoothstep(r * 1.1, r * .8, d)));
    float on = max(wrong, smoothstep(r + .07, r, d)); vec3 q = A.xyz + ab * h + n * mix(max(d, r), R, smoothstep(0., .02, R - d)); vec3 mv = (q - w.xyz) * on; w.xyz += mv; wn = normalize(wn + n * sign(dot(wn, n) + .001) * min(length(mv) * 9., .5)); }
  if (uSkirt > .5) { // where a thigh lies level the cloth has nothing to hang from but the knee: it falls over it
    float L = smoothstep(-.12, .12, dot(w.xyz - uRoot, vec3(-uBack.z, 0., uBack.x))); vec3 hp = mix(uLegs[3].xyz, uLegs[0].xyz, L), kn = mix(uLegs[4].xyz, uLegs[1].xyz, L); float lv = smoothstep(.35, .85, 1. - (hp.y - kn.y) / distance(hp, kn)), v = clamp(uv.y / .34, 0., 1.), out_ = dot(w.xyz - kn, -uBack);
    w.xyz += lv * (-uBack * .10 * v * step(0., out_ + .25) - vec3(0., .30 * smoothstep(.45, 1., v), 0.));   if (lv > .5) vCut = w.y - (min(hp.y, kn.y) - .09); /* seated, nothing of it is drawn below his knees: a hem hanging there reads as his legs passing through cloth */ }
  if (uSkirt > .5) for (int pass = 0; pass < 2; pass++) for (int i = 0; i < 6; i++) { if (i == 2 || i == 5) continue;
    vec4 A = uLegs[i], B = uLegs[i + 1]; vec3 ab = B.xyz - A.xyz; float h = clamp(dot(w.xyz - A.xyz, ab) / dot(ab, ab), 0., 1.); vec3 o = w.xyz - A.xyz - ab * h; float d = length(o), D = d - mix(A.w, B.w, h);
    float give = (.5 * (D + sqrt(D * D + .0004)) - D) * smoothstep(.06, .0, D) * smoothstep(0., .10, uv.y); w.xyz += normalize(o + wn * .05) * give; }
  #endif
  vW = w.xyz; vN = wn;
  vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
precision highp float;
layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oMap;
varying vec3 vN, vR, vW; varying vec2 vA, vB; varying float vD, vCloth, vCut;
uniform vec3 uRimCol, uKeyCol, uKey, uRimDir, uInk, uPaper, uFogCol, uTint, uHi, uDir, uLightCol, uLook, uGlowCol;
uniform vec2 uFog; uniform vec4 uLight; uniform mat4 uShadowM; uniform sampler2D uShadow, uMap;
uniform float uTime, uPx, uShadowOn, uShade, uGap, uGloss, uRim, uId, uGlow, uPower, uBias, uBlocks, uLid, uContrast, uHasMap, uDots, uMail, uFold, uMetal, uHood, uClean;
${NOISE}
// lines a fixed number of pixels apart whatever the distance; alternate lines thin away as they crowd
float lines(float s, float width, float gap, vec2 c){
  float g = length(vec2(dFdx(s), dFdy(s))) + 1e-7;
  s += (noise(c * .045) - .5) * g * gap * 1.5 + (noise(c * .17 + 9.) - .5) * g * gap * .42;
  float l = log2(g * gap), f = fract(l), p = exp2(floor(l));
  float q = s / p, i = floor(q), d = abs(fract(q) - .5) * p / g;       // pixels from this stroke's centre
  float odd = mod(i, 2.); float half_ = width * gap * .5 * mix(1., 1.0 - f, odd) * (1. + f * (1. - odd));
  half_ *= .72 + .56 * noise(c * .09 + i * 3.7);
  return 1. - smoothstep(half_ - .55, half_ + .55, d);
}
float shade_(vec3 n){
  #ifdef SHADOWS
  if (uShadowOn < .5) return 1.;
  vec4 s = uShadowM * vec4(vW + n * .02, 1.); vec3 c = s.xyz * .5 + .5;
  if (c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1. || c.z > 1.) return 1.;
  vec2 t = 1. / vec2(textureSize(uShadow, 0)); float r = 0.;
  #ifdef MASK
  t *= 3.;
  #endif
 
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, q = sqrt(float(i) + .5) * .95; r += step(c.z - .0030, texture2D(uShadow, c.xy + vec2(cos(a), sin(a)) * q * t).r); }
  return smoothstep(.36, .64, r / 12.);
  #else
  return 1.;
  #endif
}
float s1_(){ return dot(vR, normalize(uDir.yzx + vec3(.35, .5, -.2))) * 5.; }
void main(){
  if (vCut < 0.) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 n = normalize(vN); bool back = dot(n, V) < 0.; if (back) n = -n;
  vec2 c = gl_FragCoord.xy / uPx; vec3 tint = uTint; float tex = 1.; float scar = 0.;
  if (uFold > 0. || uMetal > 0.) { // creases in the cloth, dents and scratches in the iron: relief the mesh is too coarse to hold
    float h; if (uFold > 0.) { float a = vR.x * 24. + vR.z * 19.; float y = vR.y; float f1 = noise(vec2(a + y * 2.2, y * 2.4)), f2 = noise(vec2(a * 2.3 - y * 5., y * 5. + 7.)); h = (1. - abs(f1 * 2. - 1.)) * .62 + (1. - abs(f2 * 2. - 1.)) * .26; h *= uFold * .022; }
    else { h = (noise(vR.xy * 34. + vR.z * 21.) * .7 + noise(vR.zy * 90.) * .3) * .0011 * uMetal * (1. - uClean); vec2 q = vR.xy * 130. + vR.z * 70.; float l = noise(vec2(q.x * .10 + q.y * .9, q.x * .035)); float l2 = noise(vec2(q.x * .8 - q.y * .5, q.y * .03 + 8.)); scar = step(.86, l) * step(.45, noise(vR.yz * 24.)) + step(.89, l2) * step(.5, noise(vR.xy * 19.)); }
    vec3 px = dFdx(vW), py = dFdy(vW); vec3 r1 = cross(py, n), r2 = cross(n, px); float dt = dot(px, r1); vec3 gr = sign(dt) * (dFdx(h) * r1 + dFdy(h) * r2); n = normalize(abs(dt) * n - gr);
  }
  if (uHasMap > .5) { vec4 m = texture2D(uMap, vA); tint = mix(tint, m.rgb, m.a); }

  #ifdef EYE
  {
    vec3 e = normalize(vR - vec3(sign(vR.x) * .040, 1.661, .0520));
    float a = acos(clamp(dot(e, normalize(uLook)), -1., 1.));
    vec3 up = e - normalize(uLook) * dot(e, normalize(uLook)); float th = atan(up.y, up.x);
    float lid = smoothstep(.08, .15, e.y - .12 + uLid * .9 + e.x * sign(vR.x) * -.18 + .06) + 0.; lid = max(lid, 1. - smoothstep(-.40, -.34, e.y - uLid * .2));
    float ring = sin(th * 46. + noise(vec2(th * 8., 2.)) * 5.) * .5 + .5;
    // asleep: a black well, and at the back of it the few scratches of light that say somebody is looking out
    vec2 g = e.xy - normalize(uLook).xy * .8; float arc = length(g * vec2(1., 1.5) + vec2(0., .10)); float scr = noise(vec2(arc * 34., th * 2.6)); float w = fwidth(scr) + .02;
    float gl = smoothstep(.60, .60 + w, scr) * smoothstep(.62, .40, length(g * vec2(.9, 1.4))) * step(.17, length(g));
    vec3 col = mix(uInk * .6, vec3(.40, .42, .16), gl); col = mix(col, vec3(.80, .78, .42), gl * step(.74, scr));
    vec3 burn = mix(uGlowCol, vec3(.96, 1., .86), smoothstep(.62, .34, a + (noise(e.xy * 9. + uTime * 2.) - .5) * .2)); col = mix(col, burn, smoothstep(.3, .9, uPower));
    oCol = vec4(col, 1.); oMap = vec4(n.xy * .5 + .5, .9, vD); return;
  }
  #endif

  float seam = 0., bevel = 0., ptone = 0.;
  float lameInk = 0., lameLit = 0.; bool lame = false;
  #ifdef LAME
  { // the breastplate: rows of small square plates, each with a smaller square struck into it, laced between riveted bands
    float ax = abs(vR.x), H = .0500, W = .0470; vec2 g = vec2(vR.x / W, (vR.y - 1.052) / H); float hi_ = 1.435 - ax * .16; float px = fwidth(vR.y) + fwidth(vR.x) * .5 + 1e-5, w = .0009 + px * .45;
    if (vR.z > .02 && ax < .1545 && vR.y < hi_) { lame = true;
      if (ax > .1410) { float q = abs(ax - .14775); n = normalize(n + vec3(sign(vR.x) * (ax - .14775) * 60., 0., .2)); ptone = .16; lameInk = smoothstep(w + px, w, abs(q - .0065)); float rv = length(vec2(q, (fract(vR.y / .025) - .5) * .025)); lameInk = max(lameInk, smoothstep(px, 0., abs(rv - .0028) - .0004)); lameLit = smoothstep(px, 0., rv - .0020); }
      else { vec2 i = floor(g), f = (fract(g) - .5) * vec2(W, H); float band = .5 * H - abs(f.y); vec2 e = vec2(.5 * W - .0030, .5 * H - .0075) - abs(f); float d = min(e.x, e.y); vec2 side = e.x < e.y ? vec2(sign(f.x), 0.) : vec2(0., sign(f.y));
        if (d < 0.) { ptone = -.10; n = normalize(n + vec3(0., (fract(g.y + .5) - .5) * 1.4, 0.)); float rv = length(vec2(abs(abs(f.x) - W * .25), band - .0002)); lameLit = smoothstep(px, 0., rv - .0016) * .8; }
        else { ptone = (hash(i + 31.) - .5) * .20 + .06; float bev = step(d, .0032); n = normalize(n + vec3(side, .1) * .75 * bev); float d2 = min(.0118 - abs(f.x), .0105 - abs(f.y)); float in_ = step(0., d2); vec2 s2 = (.0118 - abs(f.x)) < (.0105 - abs(f.y)) ? vec2(sign(f.x), 0.) : vec2(0., sign(f.y)); n = normalize(n - vec3(s2, 0.) * .8 * in_ * step(d2, .0026)); ptone -= in_ * .10;
          float dm = abs(f.x) + abs(f.y) - .0052; ptone += step(dm, 0.) * .26; lameInk = max(smoothstep(w * .8 + px, w * .8, abs(d2)), smoothstep(w * .7 + px, w * .7, abs(dm)));
          lameLit = step(side.y, .5) * step(abs(d - .0016), .0008) * step(f.y, .0) * 0. + step(.5, side.y) * smoothstep(px, 0., abs(d - .0014) - .0005); }
        lameInk = max(lameInk, smoothstep(w + px, w, abs(d))); }
      float far = smoothstep(.0052, .0022, px); lameInk *= far; lameLit *= far; } }
  #endif
  if (uBlocks > 0.) {
    vec3 an = abs(n); vec2 q = an.y > .7 ? vW.xz : an.x > an.z ? vW.zy : vW.xy;
    float row = floor(q.y / uBlocks); float run = q.x / (uBlocks * 2.1) + row * .5; vec2 f = vec2(fract(run), fract(q.y / uBlocks));
    float g = min(min(f.x, 1. - f.x) * uBlocks * 2.1, min(f.y, 1. - f.y) * uBlocks);
    tex = smoothstep(.0, .03 + .04 * noise(q * 3.), g) * (.86 + .28 * hash(vec2(row, floor(run))));
  }
  if (uMail > 0.) { // riveted mail: rows of half rings
    vec3 an = abs(n); vec2 q = (an.y > .75 ? vR.xz : an.x > an.z ? vR.zy : vR.xy) * uMail; float row = floor(q.y); vec2 f = vec2(fract(q.x + mod(row, 2.) * .5) - .5, fract(q.y));
    float rr = length(vec2(f.x, f.y - .1)); float far = smoothstep(.45, .2, fwidth(q.x) + fwidth(q.y)); tex = mix(.75, smoothstep(.09, .16, abs(rr - .52)) * .8 + .2, far); tint = mix(tint, uHi, far * step(.30, f.y) * step(abs(rr - .36), .07) * .55);
  }
  float nl = dot(n, uKey), sh = shade_(n);
  float ao = mix(1., vA.x, uContrast);
  float key = smoothstep(-.25, .95, nl) * mix(.16, 1., sh * smoothstep(-.02, .12, nl)) * mix(.35, 1., ao) * mix(.6, 1., tex);
  float L = key + uBias - uShade + ptone;
  vec3 fl = uLight.xyz - vW; float fd = length(fl);
  float fire = uLight.w * max(dot(n, fl / fd) * .85 + .15, 0.) / (1. + fd * fd * .22) * mix(.3, 1., ao);
  L += fire * .9;
  float grain = noise(vR.xy * 31. + vR.z * 17.) * .10 + noise(c * .03) * .10 - .1; grain *= 1. - uClean; L += grain;

  // the three flats: highlight, colour, black
  vec3 low = tint * vec3(.34, .42, .50); vec3 col;
  // four flats cut with a dry brush: black, shadow, colour, light
  float bs = (noise(vec2(s1_() * 1.0, dot(vR, uDir.zxy) * 26.)) - .5) * .10; 
  #ifdef MASK
  bs = 0.; L -= grain;
  #endif
  float T = L + bs;
  #ifdef MASK
  { // polished plate: dead flat tones and hard, straight reflections. nothing on it is brushed or hatched
    float px = fwidth(T) + .004; vec3 steel = tint, dim = tint * vec3(.50, .56, .57), deep = tint * vec3(.23, .29, .28);
    col = mix(uInk, deep, smoothstep(-.06, -.06 + px, T)); col = mix(col, dim, smoothstep(.20, .20 + px, T)); col = mix(col, steel, smoothstep(.40, .40 + px, T)); col = mix(col, uHi * uKeyCol, smoothstep(.80, .80 + px, T));
    vec3 rv = reflect(-V, n); float e = rv.y + rv.x * .28 + (vR.y - 1.66) * 1.6 + vR.x * .9 + (vB.y - .5) * .22, pe = fwidth(e) + .004, lit = smoothstep(.12, .16, L);
    col = mix(col, mix(steel, uHi * uKeyCol, lit), step(.3, vB.x) * step(.1, n.y + lit) * .8);
    #define BAND(a, b) (smoothstep(a, a + pe, e) - smoothstep(b, b + pe, e))
    col = mix(col, deep, BAND(-.10, .045) * lit); col = mix(col, uHi * uKeyCol, BAND(.045, .085) * lit); col = mix(col, uHi * uKeyCol, BAND(.50, .62) * lit); col = mix(col, uHi * uKeyCol, BAND(.655, .675) * lit); col = mix(col, dim, BAND(-.62, -.46) * lit);
    if (abs(vB.x - .2) < .06) { col = mix(uInk, mix(uGlowCol, vec3(.96, 1., .86), .35), smoothstep(.25, .9, uPower + (noise(vR.xy * 160. + uTime * 1.5) - .5) * .5 * uPower)); } /* open to the dark inside; when he wakes, the light gets out */
  }
  #else
  if (uFold > 0. || uMetal > 0.) {
    col = mix(uInk, low, smoothstep(.13, .155, T)); col = mix(col, tint, smoothstep(.36, .39, T)); col = mix(col, uHi * uKeyCol, smoothstep(.74, .77, T) * (uMetal > 0. ? .5 : .8 * smoothstep(.15, .6, vR.y)));
    if (uMetal > 0.) { vec3 rv = reflect(-V, n); float e = rv.y * .8 + dot(rv, uKey) * .45 + bs * .6; float lit = smoothstep(.15, .2, L);
      col = mix(col, uInk, (smoothstep(.0, .02, e + .02) - smoothstep(.16, .18, e)) * .74 * lit * uMetal); col = mix(col, uKeyCol * vec3(.96, .99, .95), smoothstep(.66, .69, e) * lit); col = mix(col, low * 1.5, (1. - smoothstep(-.42, -.40, e)) * lit); }
  } else { col = mix(uInk, low, smoothstep(.10, .13, T)); col = mix(col, tint, smoothstep(.36, .39, T)); col = mix(col, uHi * uKeyCol, smoothstep(.80, .83, T) * .7); }
  #endif
  float spec = pow(max(dot(reflect(-uKey, n), V), 0.), 14.) * sh + max(0., nl) * .16 * sh;
  if (uMetal + uFold <= 0.) col = mix(col, uHi, smoothstep(.42, .46, (uMetal + uFold > 0. ? 0. : 1.) * spec * uGloss + vB.x * .18 * uGloss + grain * .6) * step(.2, L));
  col = mix(col, uLightCol * 1.1, smoothstep(.20, .23, fire) * .55 * step(.3, L));
  float s1 = dot(vR, uDir) * 100.; vec3 d2 = normalize(uDir.yzx + vec3(.35, .5, -.2)); float s2 = dot(vR, d2) * 100.;
  float dark = (1. - smoothstep(.10, .46, L)) * .72;
  float m = lines(s1, dark * 1.02, uGap, c) * step(.03, dark);
  m = max(m, lines(s2, (dark - .6) * 1.5, uGap * 1.1, c.yx) * step(.62, dark));
  m = max(m, smoothstep(.12, .05, L));
  if (vA.x < .02) m = 1.; if (uHood > .5 && back) m = 1.;
  // stipple where colour turns to light
  vec2 cell = floor(c / 5.), cf = fract(c / 5.) - .5; float hh = hash(cell); cf += (vec2(hash(cell + 7.), hash(cell + 19.)) - .5) * .5;
  m = max(m, uDots * step(.62, hh) * (1. - smoothstep(.14, .24, length(cf * vec2(1., 1.3)) + (1. - smoothstep(.62, .3, L)) * .3 + .12 * noise(c * .05))));
  #ifdef MASK
  m = vA.x < .02 ? 1. : 0.;
  #endif
  float fog = smoothstep(uFog.x, uFog.y, vD);
  col = mix(col, uInk, clamp(m, 0., 1.) * (1. - fog * .75));

  if (lame) { col = max(col, tint * (.52 + ptone * 1.3)); col = mix(col, mix(tint * 1.5, uHi * uKeyCol, smoothstep(.05, .12, L)), lameLit * .85); col = mix(col, uInk, lameInk); }
  // a cut of light down the shadow side
  #ifdef MASK
  #endif
  float fr = 1. - clamp(dot(n, V), 0., 1.);
  float rim = smoothstep(.40, .44, fr * (.35 + .85 * max(dot(n, uRimDir), 0.)) * step(.05, dot(n, uRimDir)) * mix(.5, 1., ao) * (1. + uPower * .22) + bs * .5) * uRim;
  if (uFold > .4 && gl_FrontFacing) { rim = 0.; col = mix(uInk, low * .75, smoothstep(.30, .33, L)); } // the lining keeps its dark
  if (uFold > 0.) rim *= smoothstep(.10, .45, vR.y); // cloth lying on the ground has no edge for the light to catch
  col = mix(col, uRimCol, rim);
  #ifdef MASK
  if (uGlow > 0.) { // steel out of the fire: white at the brow where the blows fall, then yellow, orange, cherry, and cold grey at the chin. the plates keep their light and shade
    float h = uGlow * 1.45 - length((vR.xy - vec2(0., 1.725)) * vec2(1.15, 1.)) * 4.6 + (vB.y - .5) * .14, ph = fwidth(h) + .01, sh_ = .52 + .48 * smoothstep(.04, .55, L);
    vec3 f = mix(vec3(.42, .04, .02), vec3(.86, .15, .03), smoothstep(.22, .22 + ph, h)); f = mix(f, vec3(1., .42, .07), smoothstep(.46, .46 + ph, h)); f = mix(f, vec3(1., .74, .26), smoothstep(.72, .72 + ph, h)); f = mix(f, vec3(1., .94, .68), smoothstep(.94, .94 + ph, h));
    col = mix(col, f * sh_, smoothstep(.02, .10, h) * step(.02, vA.x)); if (abs(vB.x - .2) < .06) col = mix(col, uInk, .85); }
  #else
  if (uGlow > 0.) col = mix(col, uGlowCol * (1.05 + .12 * sin(uTime * 5. + vR.y * 60.)), uGlow * smoothstep(.0, .5, .4 + noise(vR.xy * 90. + uTime) ));
  #endif
  col = mix(col, uFogCol, fog);
  oCol = vec4(col, 1.);
  vec3 vn = normalize(mat3(viewMatrix) * n);
  oMap = vec4(vn.xy * .5 + .5, fract(uId + vB.y), vD);
}`;

let ids = 0;
/** tint: flat colour · hi: highlight · dir: which way the engraver's lines stack · gloss: metal · blocks: masonry course in metres */
export function ink(tint, { hi = BONE, dir = [0.05, 1, 0.12], gap = 5.2, lame = false, shade = 0, gloss = 0, rim = 0, glow = 0, glowCol = VENOM, blocks = 0, contrast = 1, side = THREE.FrontSide, map = null, dots = .6, eye = false, mask = false, mail = 0, fold = 0, metal = 0, hood = 0, skirt = 0, clean = 0, cloth = false, id = null } = {}) {
  const m = new THREE.ShaderMaterial({
    side, glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, defines: { SHADOWS: 1, ...(eye ? { EYE: 1 } : {}), ...(mask ? { MASK: 1 } : {}), ...(lame ? { LAME: 1 } : {}), ...(cloth ? { CLOTH: 1 } : {}) },
    uniforms: { ...shared, uTint: { value: new THREE.Color(tint) }, uHi: { value: new THREE.Color(hi) }, uDir: { value: new THREE.Vector3(...dir).normalize() }, uGap: { value: gap }, uShade: { value: shade }, uGloss: { value: gloss }, uRim: { value: rim }, uGlow: { value: glow }, uGlowCol: { value: new THREE.Color(glowCol) }, uBlocks: { value: blocks }, uContrast: { value: contrast }, uMap: { value: map }, uHasMap: { value: map ? 1 : 0 }, uDots: { value: dots }, uMail: { value: mail }, uFold: { value: fold }, uHood: { value: hood }, uSkirt: { value: skirt }, uClean: { value: clean }, uMetal: { value: metal }, uSim: { value: 0 }, uDq: { value: new THREE.Matrix4() }, uId: { value: id ?? (++ids * .382) % 1 } },
  });
  return m;
}

// flat shapes: skies, suns, fire. No contour is drawn inside them.
export function flat(frag, uniforms = {}, opts = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, ...opts, uniforms: { ...shared, ...uniforms },
    vertexShader: `varying vec2 vUv; varying vec3 vW; varying float vD; void main(){ vUv = uv; vec4 p = vec4(position, 1.);
      #ifdef USE_INSTANCING
      p = instanceMatrix * p;
      #endif
      vec4 w = modelMatrix * p; vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `precision highp float; layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oMap; varying vec2 vUv; varying vec3 vW; varying float vD;
      uniform float uTime, uPx, uPower; uniform vec3 uInk, uPaper; ${NOISE} ${frag}`,
  });
}

export const depthMat = new THREE.ShaderMaterial({ defines: { CLOTH: 1 }, vertexShader: VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: { ...shared, uSim: { value: 0 }, uDq: { value: new THREE.Matrix4() } }, side: THREE.DoubleSide });
