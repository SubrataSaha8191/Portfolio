// The way in, drawn by hand on the graphics card.
// Before the reader enters: some four thousand blank pages fly out of the dark and gather into a crown that will not hold together.
// After: the crown breaks, its pages are printed, and moving scenes strike one after another, until a pull back shows that every scene is inside a letter of a name.
// Plain WebGL2 with no library, so that it can live in a worker and never wait for the page that is being built beside it.
const WIDE = 10, FOV = 40 * Math.PI / 180, THICK = .62, CW = 800, CH = 450, CLIPS = 10, BEATS = 8, FOCUS = [.52, .40, .44, .53, .60, .47, .58, .47, .50, .53], EVEN = [0.86, 1.10, 1.00, 0.81, 0.78, 1.18, 1.14, 0.72, 1.48, 1.31]; // how wide the scenes are, how many, where in each of them he stands, and what brings them all to one brightness: at this speed they must not flash
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const io3 = (k) => (k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2), out3 = (k) => 1 - (1 - k) ** 3, sine = (k) => .5 - .5 * Math.cos(Math.PI * k), soft5 = (k) => k * k * k * (k * (6 * k - 15) + 10), line = (k) => k;

const COMMON = `#version 300 es
precision highp float; precision highp sampler2D; precision highp sampler2DArray;
uniform float uT; const vec3 INK = vec3(.024, .035, .024), BONE = vec3(.918, .984, .894), LIGHT = vec3(.302, 1., .408), MOSS = vec3(.110, .420, .227);
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`;
// ── the loose pages, and the crown they make ──
const TILE_V = COMMON + `
layout(location=0) in vec2 q; layout(location=1) in vec4 a0; layout(location=2) in vec4 a1; layout(location=3) in vec4 a2; layout(location=4) in vec4 a3;
uniform mat4 uVP, uM; uniform float uK, uBurst, uRush, uShock, uShake, uEyeZ, uScale, uUp; uniform vec4 uMouse;
out vec2 vUv, vSize; out vec3 vN, vC; out float vRnd, vPage, vFog, vNear, vSet, vGem, vFlash;
mat3 turn(vec3 a, float t){ float c = cos(t), s = sin(t), o = 1. - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
void main(){
  // the storm: a long tunnel of paper, always coming
  float z = mod(a0.z * 62. + uRush * a0.w, 62.), a = a0.x + uT * .12 * a0.w + z * .035, r = (a0.y + .9) * (1. + .25 * sin(z * .2 + a0.x * 3.));
  vec3 pA = vec3(cos(a) * r, sin(a) * r * .72, z - 52.), nA = normalize(vec3(-cos(a) * .7, -sin(a) * .7, .7)); vec2 sA = vec2(1.6, 1.) * (.34 + a3.y * a3.y * .62);
  // the crown
  vec3 c = a1.xyz, n = a2.xyz, out_ = normalize(vec3(c.x, 0., c.z)); float th = atan(c.z, c.x);
  float late = clamp(c.y / 3. * .6 + a3.y * .4, 0., 1.), k = clamp(uK * 1.7 - late * .7, 0., 1.), e = k * k * (3. - 2. * k), mid = sin(3.14159 * e);
  // it never quite holds: a slow wind goes round it, and takes pages with it, and gives them back
  float w = fract(th / 6.28318 - uT * .058), gone = smoothstep(.0, .07, w) * smoothstep(.26, .09, w) * step(a3.y, .16 + c.y * .13) * e * (1. - uBurst), g2 = gone * gone * (3. - 2. * gone);
  vec3 side = vec3(-out_.z, 0., out_.x); vec3 drift = (out_ * (.5 + 1.1 * a3.y) - side * (.6 + 1.5 * a0.w) + vec3(0., .5 + 1.7 * hash(a0.xz), 0.)) * g2;
  vec3 pB = (c + drift + out_ * uShake * .05 * sin(uT * 61. + a3.y * 40.)) * uScale; pB.y += uUp;
  float near = 0.; { vec4 h = uM * vec4(pB, 1.); vec2 d = h.xy - uMouse.xy; near = exp(-dot(d, d) / .55) * uMouse.z * e * step(0., (mat3(uM) * n).z); } pB += out_ * near * (.28 + .5 * a3.y) * uScale;
  vec3 p = mix(pA, pB, e); vec3 away = normalize(vec3(c.x + (hash(a0.xz) - .5) * 3., c.y - 1.4 + (hash(a0.zx) - .5) * 3., c.z + 1.4)); p += away * mid * uBurst * (4. + 5. * a3.y);
  vec2 s = mix(sA, a2.w * vec2(1.06, .94) * uScale, e); s *= 1. + .9 * g2 * a3.y + near * .25; float set = smoothstep(.75, 1., e) * (1. - g2) * (1. - near * .6), loose = 1. - set; vec3 nn = normalize(mix(nA, n, e));
  vec3 ax = normalize(vec3(hash(a0.xy) - .5, hash(a0.yz) - .5, hash(a0.zw) - .5) + 1e-3); mat3 R = turn(ax, (e < .5 ? 1. : smoothstep(0., .25, loose)) * loose * (uT * (.5 + a0.w * .8) + a0.z * 30.) * .8 + g2 * 2.6 + mid * 4. + near * .7);
  vec3 X = normalize(cross(vec3(0, 1, 0), nn) + vec3(1e-4, 0., 0.)), Y = cross(nn, X); mat3 B = mat3(X, Y, nn); vec4 wp = uM * vec4(p + B * (R * vec3(q * s, 0.)), 1.); gl_Position = uVP * wp;
  vN = mat3(uM) * (B * R[2]); vC = c; vUv = q + .5; vSize = s; vRnd = a3.y; vPage = a3.x; vSet = set; vGem = a3.z; float dist = uEyeZ - wp.z; vFog = mix(smoothstep(46., 12., dist), 1., e); vNear = smoothstep(.5, 2.2, dist);
  vFlash = exp(-pow((c.y - uShock * 4.2) / .22, 2.)) * step(.001, uShock) * (1. - uShock) * e;
}`;
const TILE_F = COMMON + `
in vec2 vUv, vSize; in vec3 vN, vC; in float vRnd, vPage, vFog, vNear, vSet, vGem, vFlash; out vec4 o; uniform sampler2DArray tPages; uniform float uPrint, uGlowing;
void main(){
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.); vec2 u = vUv, b = min(u, 1. - u) * vSize, px = fwidth(u) * vSize; float m = min(vSize.x, vSize.y), edge = min(b.x, b.y), aa = max(px.x, px.y) + 1e-5;
  // a blank page: paper, with the panels ruled and nothing in them yet
  vec2 f = u * vec2(1., 1.); float cut = .30 + .4 * fract(vRnd * 7.), cut2 = .35 + .3 * fract(vRnd * 13.), d = min(abs(f.y - cut), f.y > cut ? abs(f.x - cut2) : 9.); d = min(d, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)) - .07 + step(min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)), .07) * 9.);
  vec3 paper = mix(BONE, vec3(.36, .52, .40), smoothstep(.030 + aa / m, .012, abs(d)) * .75); float ll = .46 + .54 * abs(n.z); paper *= ll;
  if (uPrint > 0.) { vec2 c = vec2(fract(vRnd * 5.) * .45, fract(vRnd * 11.) * .45) + u * .55; vec3 pic = texture(tPages, vec3(c.x, 1. - c.y, floor(vPage + .5) * 8. + floor(fract(vRnd * 17.) * 8.))).rgb * (.55 + .45 * abs(n.z)); paper = mix(paper, mix(BONE * ll, pic, smoothstep(m * .05 - aa, m * .05 + aa, edge)), uPrint); }
  // in its place each page is a facet of cold metal: three flat tones and an edge of light
  float L = dot(n, normalize(vec3(-.45, .62, .64))), spec = pow(max(dot(reflect(vec3(0., -.28, -1.), n), normalize(vec3(-.5, .75, .45))), 0.), 10.), back = step(.5, gl_FrontFacing ? 0. : 1.); L += (vRnd - .5) * .16;
  vec3 met = mix(vec3(.030, .085, .050), MOSS, smoothstep(.10, .13, L)); met = mix(met, vec3(.40, .70, .48), smoothstep(.42, .45, L)); met = mix(met, BONE, smoothstep(.66, .69, L + spec * .35)); met = mix(met, vec3(.020, .060, .035) + MOSS * .35 * smoothstep(.5, .9, vRnd), back);
  met = mix(met, LIGHT, smoothstep(.62, .70, 1. - abs(n.z)) * .55 * (1. - back)); if (vGem > .5) met = mix(vec3(.10, .62, .24), vec3(.85, 1., .88), smoothstep(.35, .8, L + .2 * sin(uT * 2. + vRnd * 6.))) * (.55 + .6 * uGlowing);
  vec3 col = mix(paper, met, vSet); col = mix(INK, col, smoothstep(m * .035 - aa * .5, m * .035 + aa, edge)); col += LIGHT * vFlash * .8;
  col = mix(INK, col, vFog); if (hash(gl_FragCoord.xy) > vNear) discard; o = vec4(col, 1.);
}`;
const GEM_V = COMMON + `layout(location=0) in vec2 q; uniform mat4 uVP, uM; uniform vec3 uAt[8]; uniform float uBig; out vec2 v; out float vF; void main(){ v = q * 2.; vec4 w = uM * vec4(uAt[gl_InstanceID], 1.); vF = .35 + .65 * smoothstep(-1.5, 1.5, w.z); w.xyz += vec3(q * uBig, .18); gl_Position = uVP * w; }`;
const GEM_F = COMMON + `in vec2 v; in float vF; out vec4 o; uniform float uGlowing; void main(){ float r = length(v), s = exp(-r * r * 70.) * 1.1 + exp(-r * 5.) * .30 * smoothstep(1., .5, r) + exp(-abs(v.y) * 60.) * exp(-abs(v.x) * 6.) * .6 * smoothstep(1., .6, abs(v.x)) + exp(-abs(v.x) * 60.) * exp(-abs(v.y) * 7.) * .5 * smoothstep(1., .6, abs(v.y)); vec3 c = mix(vec3(.12, 1., .30), vec3(.95, 1., .92), clamp(exp(-r * r * 70.) * 1.3, 0., 1.)); o = vec4(c * s * uGlowing * vF, 0.); }`;
// ── the scenes. each window (the whole screen, or one letter) has its own order of them, and they race past like the pages of a book under a thumb ──
const SCENES = `
uniform sampler2DArray tClips; uniform float uBeat, uAge, uTone, uFocus[10], uEven[10];
vec3 scene(float n, vec2 u, float asp, float age, float lod){ float i = mod(n, 10.), w = asp / 1.7778; vec2 c = (u - .5) / (1.04 + .09 * age); c = vec2(clamp(uFocus[int(i + .5)], .5 * min(1., w), 1. - .5 * min(1., w)) + c.x * min(1., w), .5 + c.y * min(1., 1. / w));
  float b = mod(floor(uT * 12. + n * 3.), 14.); b = b < 7.5 ? b : 14. - b; return textureLod(tClips, vec3(clamp(c, .003, .997) * vec2(1., -1.) + vec2(0., 1.), i * 8. + b), lod).rgb * mix(1., uEven[int(i + .5)], uTone); }
// one scene is thrown up off the stack and the next is already under it: a long smear, a soft seam with light in it, and no rest between two of them
vec3 reel(vec2 u, float lane, float asp){ float t = uBeat + lane * .37 + 20., n = floor(t), f = fract(t), x = clamp(f / .60, 0., 1.), e = 1. - pow(1. - x, 3.), v = (1. - x) * (1. - x), way = mod(lane, 2.) < .5 ? 1. : -1.; float k = n * 3. + lane * 2.; vec3 c = vec3(0.);
  for (int i = 0; i < 8; i++) { float g = (float(i) + hash(gl_FragCoord.xy + uT)) / 8. - .5; vec2 q = (u - .5) * (1. - .10 * v) + .5; q.y += g * v * .42 * way; float s = (q.y - .5) * way + .5 + e; vec3 a = scene(k - 3., q + vec2(0., way * e), asp, 1. + f, v), b_ = scene(k, q - vec2(0., way * (1. - e)), asp, f, v); c += mix(a, b_, smoothstep(.90, 1.10, s)) + LIGHT * exp(-abs(s - 1.) * 9.) * v * .10; }
  c /= 8.; float l = dot(c, vec3(.2126, .7152, .0722)); vec3 one = mix(vec3(.016, .055, .030), vec3(.090, .390, .175), smoothstep(.02, .46, l)); one = mix(one, vec3(.17, .47, .25), smoothstep(.52, .92, l)); return mix(c, one, uTone); } /* while they race, every scene is printed in the same few greens: fast, but never a strobe */
`;
const CARD_V = COMMON + `layout(location=0) in vec2 q; uniform float uFar, uAsp; out vec2 vUv;
void main(){ vUv = q + .5; vec3 p = vec3(q * 2. * vec2(uAsp, 1.), 0.); float k = exp(-uFar * 4.4), a = uFar * 2.1, b = uFar * 4.2; p = vec3(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y, 0.); p = vec3(cos(b) * p.x, p.y, -sin(b) * p.x) * k; p.xy += vec2(.10, -.16) * sin(3.14159 * uFar); gl_Position = vec4(p.x / uAsp, p.y, 0., 1. - p.z / 7.); }`;
const CARD_F = COMMON + SCENES + `in vec2 vUv; out vec4 o; uniform float uFar, uAsp; void main(){ vec2 b = min(vUv, 1. - vUv) * vec2(uAsp, 1.); float g = .030 * smoothstep(0., .25, uFar), aa = fwidth(b.y) + 1e-4; vec3 c = scene(60., vUv, uAsp, 0., 0.); c = mix(BONE, c, smoothstep(g - aa, g + aa, min(b.x, b.y) + 1e-4)); o = vec4(c, 1.); }`;
// ── the name: cut out of the dark, with real depth. every point on the screen looks for the wall of a letter ──
const WORD_V = `#version 300 es
layout(location=0) in vec2 q; out vec2 v; void main(){ v = q * 2.; gl_Position = vec4(q * 2., 0., 1.); }`;
const WORD_F = COMMON + SCENES + `in vec2 v; out vec4 o; uniform sampler2D tField; uniform vec3 uCuts; uniform float uHome, uInto, uAsp; uniform vec3 uO; uniform mat3 uR; uniform vec2 uLens; uniform mat3 uBack; uniform vec4 uBox; uniform float uDeep, uBias, uSolid, uDead, uPx, uDim;
float sd(vec2 p){ vec2 h = uBox.xy, c = clamp(p, -h, h); return texture(tField, vec2(c.x, -c.y) / (2. * h) + .5).r - length(p - c) + uBias; }
void main(){
  vec3 d = uR * vec3(v * uLens, -1.); float t = -uO.z / d.z; vec2 p0 = uO.xy + d.xy * t, p = (uBack * vec3(p0, 1.)).xy; float px = length(fwidth(p)) * .75 + 1e-6, s = sd(p), front = smoothstep(-.5, .5, s / px);
  // the same scene fills the screen at first; as the letters come apart from it, each takes a scene for itself and holds it to its own face
  float lane = step(uCuts.x, p.x) + step(uCuts.y, p.x) + step(uCuts.z, p.x), l = lane < .5 ? -5. : lane < 1.5 ? uCuts.x : lane < 2.5 ? uCuts.y : uCuts.z, g = lane < .5 ? uCuts.x : lane < 1.5 ? uCuts.y : lane < 2.5 ? uCuts.z : 5., tall = uBox.y * 2. - .4;
  vec2 own = vec2((p.x - l) / (g - l), p.y / tall + .5); vec3 film = reel(mix(v * .5 + .5, own, uInto), mod(lane - uHome + 4., 4.), mix(uAsp, (g - l) / tall, uInto)) * uDim; float rim = smoothstep(px * 3.4, px * 1.6, s) * smoothstep(.4, .0, uBias); film = mix(film, BONE, rim * .95); film *= 1. - .45 * exp(-max(0., s - px * 3.) * 16.) * smoothstep(.4, .0, uBias);
  float r = length(p), solid = smoothstep(uSolid, uSolid - .5, r) * step(.01, uSolid); vec3 col = mix(film, BONE, solid); col = mix(col, LIGHT, exp(-pow((r - uSolid) / .28, 2.)) * step(.01, uSolid) * .85);
  vec4 wall = vec4(0.);
  if (front < .999 && uDeep > .004) { vec2 k = d.xy / -d.z; float sl = length(k) + 1e-5, w = 0., near = 1e3; bool hit = false; for (int i = 0; i < 40; i++) { float g = -sd(p + k * w); near = min(near, g); if (g < px * .35) { hit = true; break; } w += max(g / sl, uDeep * .004); if (w > uDeep) break; }
    float a = hit ? 1. : 1. - smoothstep(0., px * 1.2, near); if (a > 0.) { w = min(w, uDeep); vec2 h = p + k * w, e = vec2(px * 2. + .004, 0.); vec2 n = -normalize(vec2(sd(h + e.xy) - sd(h - e.xy), sd(h + e.yx) - sd(h - e.yx)) + 1e-6);
      float L = dot(n, normalize(vec2(-.6, .8))), z = w / uDeep; vec3 c = mix(vec3(.03, .10, .055), MOSS, smoothstep(-.15, -.10, L)); c = mix(c, vec3(.28, .74, .42), smoothstep(.52, .57, L)); float ln = smoothstep(.16, .05, abs(fract(z * 9.) - .5)) * smoothstep(.35, .9, z + (1. - smoothstep(-.1, .6, L)) * .4); c = mix(c, INK, ln * .7); c = mix(c, BONE, smoothstep(.035, .0, z) * .6); c *= 1. - z * .72; wall = vec4(c * a, a); } }
  vec4 f = vec4(col * front, front); o = (f + wall * (1. - front)) * uDead; }`;
const BACK_F = COMMON + `in vec2 v; out vec4 o; uniform vec2 uRes; uniform vec4 uGlow; uniform float uBurst, uOpen, uCoreL, uSpeed;
void main(){ vec2 f = uRes / min(uRes.y, uRes.x * 1.5), p = v * f; float r = length(p), a = atan(p.y, p.x); vec3 c = INK;
  float ray = pow(.5 + .5 * sin(a * 23. + sin(a * 7. + uT * .3) * 3.), 6.) * .5 + .5; c += uGlow.rgb * uGlow.a * exp(-r * r * .9) * (.75 + .25 * ray);
  c += LIGHT * uCoreL * (exp(-r * r * 26.) * .9 + exp(-r * 4.2) * .34 * ray); /* the light at the far end of the storm */
  float st = step(.986, hash(vec2(floor(a * 90.), 3.))) * smoothstep(.1, 1., r) * uSpeed * smoothstep(.35, .0, abs(fract(log(max(r, .01)) * .6 - uT * 1.7 + hash(vec2(floor(a * 90.), 9.))) - .5)); c += LIGHT * st * .35; /* rushing air */
  vec2 g = mat2(.8, -.6, .6, .8) * gl_FragCoord.xy / (uRes.y / 130.); float dotv = length(fract(g) - .5), tone = clamp(dot(c, vec3(.3, .6, .1)) * 1.6, 0., .55); c *= .86 + .28 * smoothstep(tone + .12, tone - .12, dotv);
  float al = 1.; if (uBurst > 0.) { float n = a / 6.28318 * 46., i = floor(n), h = hash(vec2(i, 1.)), w = (.10 + h * .30) * uBurst + uOpen * 1.2, L = length(f) * (1.2 * clamp(uBurst * 1.6 - h * .6, 0., 1.) + uOpen); float cut = smoothstep(w + .03, w - .03, abs(fract(n) - .5) * 2.) * smoothstep(L, L - .04, r) * step(.001, r); cut = max(cut, smoothstep(0., -.03, r - uOpen * uOpen * length(f) * 1.2)); al = 1. - cut; }
  c += (hash(gl_FragCoord.xy + uT) - .5) * .012; o = vec4(c * al, al); }`;

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const inv3 = ([a, b, , c, d, , e, f]) => { const k = 1 / (a * d - b * c); return [d * k, -b * k, 0, -c * k, a * k, 0, (c * f - d * e) * k, (b * e - a * f) * k, 1]; }; // a flat move and its way back, columns first

/** how far every point is from the edge of a letter, in the name's own units, inside counted positive */
function field(cover, w0, h0) {
  const pad = 40, W = w0 + pad * 2, H = h0 + pad * 2, BIG = 1e9, n = Math.max(W, H), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const pass = (g, at, step, len) => { let k = 0; for (let i = 0; i < len; i++) f[i] = g[at + i * step]; v[0] = 0; z[0] = -BIG; z[1] = BIG; for (let q = 1; q < len; q++) { let s; do { s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = BIG; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; } for (let i = 0; i < len; i++) g[at + i * step] = d[i]; };
  const edt = (inside) => { const g = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = x >= pad && y >= pad && x < W - pad && y < H - pad ? cover[(y - pad) * w0 + x - pad] / 255 : 0, t = inside ? c : 1 - c; g[y * W + x] = t > .5 ? (t < 1 ? (1 - t) ** 2 : 0) : t > 0 ? (1 - t) ** 2 : 1e7; } for (let x = 0; x < W; x++) pass(g, x, W, H); for (let y = 0; y < H; y++) pass(g, y * W, 1, W); return g; };
  const a = edt(true), b = edt(false), w = W >> 1, h = H >> 1, o = new Float32Array(w * h), t = new Float32Array(w * h), u = WIDE / w0; let best = -1, spot = [0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = (y * 2 + j) * W + x * 2 + i; s += Math.sqrt(b[k]) - Math.sqrt(a[k]); } o[y * w + x] = s / 4 * u; }
  for (const st of [1, w]) { for (let i = 0; i < o.length; i++) t[i] = (o[Math.max(0, i - 2 * st)] + 4 * o[Math.max(0, i - st)] + 6 * o[i] + 4 * o[Math.min(o.length - 1, i + st)] + o[Math.min(o.length - 1, i + 2 * st)]) / 16; o.set(t); } // the steps of the raster are smoothed out of the edge
  const bx = W / 2 * u, by = H / 2 * u; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = ((x + .5) / w * 2 - 1) * bx, Y = (1 - (y + .5) / h * 2) * by, s = o[y * w + x] - Math.hypot(X, Y) * .045; if (s > best) { best = s; spot = [X, Y]; } } // deep inside a stroke, and near the middle
  return { data: o, w, h, box: [bx, by], spot, thick: best };
}

/** canvas: where to draw · send: what has happened · o: the name as a picture, the size of the window, calm: hold still */
export function storm(canvas, send, o) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('no webgl2');
  const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const { name, type } = gl.getActiveUniform(p, i); u[name] = { at: gl.getUniformLocation(p, name), type }; } return { p, u }; };
  const tile = prog(TILE_V, TILE_F), gem = prog(GEM_V, GEM_F), card = prog(CARD_V, CARD_F), word = prog(WORD_V, WORD_F), back = prog(WORD_V, BACK_F);
  const use = (p, vals) => { gl.useProgram(p.p); for (const k in vals) { const u = p.u[k] ?? p.u[k + '[0]'], v = vals[k]; if (!u) continue; if (u.type === gl.FLOAT) { if (typeof v === 'number') gl.uniform1f(u.at, v); else gl.uniform1fv(u.at, v); } else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.at, v); else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.at, v); else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.at, v); else if (u.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.at, false, v); else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.at, false, v); else gl.uniform1i(u.at, v); } };
  const soft = (kind, min) => { gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(kind, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(kind, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  const F = field(o.cover, o.cw, o.ch), stack = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([234, 251, 228, 255])); soft(gl.TEXTURE_2D_ARRAY, gl.LINEAR); return t; };
  let reel = stack(0), inked = false; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, F.w, F.h, 0, gl.RED, gl.FLOAT, F.data); soft(gl.TEXTURE_2D, gl.LINEAR);
  /** the scenes arrive one picture at a time, so that no single frame has to wait for them */
  const layer = (i, w, h, pic) => { gl.activeTexture(gl.TEXTURE0); if (i === 0) { reel = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, reel); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4, gl.RGB565, w, h, CLIPS * BEATS); soft(gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR); } gl.bindTexture(gl.TEXTURE_2D_ARRAY, reel); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGB, gl.UNSIGNED_BYTE, pic); if (i === CLIPS * BEATS - 1) { gl.generateMipmap(gl.TEXTURE_2D_ARRAY); inked = true; } };

  // ── where every page of the crown belongs ──
  let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const cuts = o.cuts.map((c) => (c - .5) * WIDE), home = cuts.filter((c) => F.spot[0] > c).length; // where one letter ends and the next begins
  const TAU = Math.PI * 2, POINTS = 8, RING = 160, SPAN = TAU / RING, crown = [], tips = [], STEP = .092, rad = (y) => 2.42 + y * .13 + y * y * .035;
  const top = (th) => { const u = th / TAU * POINTS, i = Math.round(u), d = Math.abs(u - i) * 2, tall = i % 2 ? 1.12 : 1.72; return .98 + tall * Math.max(0, 1 - d * 1.22) ** 1.25 + .10 * d; }; // long points and short ones, with a curved dip between them
  const put = (th, y, r, ny, size, kind) => crown.push([Math.cos(th) * r, y, Math.sin(th) * r, size, Math.cos(th) * Math.sqrt(1 - ny * ny), ny, Math.sin(th) * Math.sqrt(1 - ny * ny), size, kind]);
  for (let c = 0; c < RING; c++) { const th = (c + .5) * SPAN, h = top(th); for (let y = 0, j = 0; y < h; y += STEP, j++) { const t = th + (j & 1 ? SPAN * .5 : 0), band = y < .12 || (y > .62 && y < .72), lip = h - y < .20 && y > .74, u = (t / TAU * POINTS) % 1, near = Math.min(u, 1 - u) * TAU / POINTS * 2.5, jewel = Math.hypot(near * .9, y - .38) < .135, lift = band ? .10 : jewel ? .13 : lip ? .05 : 0; put(t, y, rad(y) + lift, band && y > .6 ? .25 : band ? -.12 : lip ? .18 : -.10, .098, jewel ? 1 : 0); } }
  for (let i = 0; i < POINTS; i++) { const th = i / POINTS * TAU, y = top(th) + .12, r = rad(y), R = i % 2 ? .12 : .15, x = [Math.cos(th) * r, y, Math.sin(th) * r]; tips.push(x); for (let k = 0; k < 46; k++) { const a = Math.acos(1 - 2 * (k + .5) / 46), b = k * 2.39996, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; crown.push([x[0] + n[0] * R, x[1] + n[1] * R, x[2] + n[2] * R, .075, ...n, .075, i % 2 ? 0 : 1]); } } // an orb on every point
  const N = crown.length, D = new Float32Array(N * 16); for (let i = N; i-- > 1;) { const j = rnd() * (i + 1) | 0; [crown[i], crown[j]] = [crown[j], crown[i]]; }
  crown.forEach((c, i) => D.set([rnd() * TAU, 2.1 + rnd() * rnd() * 9, rnd(), .4 + rnd() * .9, ...c.slice(0, 8), rnd() * CLIPS | 0, rnd(), c[8], 0], i * 16));
  const buf = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }, quad = buf(new Float32Array([-.5, -.5, .5, -.5, -.5, .5, .5, .5])), corner = () => { gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
  const bare = gl.createVertexArray(); gl.bindVertexArray(bare); gl.bindBuffer(gl.ARRAY_BUFFER, quad); corner(); const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, quad); corner(); buf(D); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i + 1, 1); }

  // ── what is happening ──
  const s = { K: 0, burst: 0, shake: 0, shock: 0, glowing: 0, print: 0, tiles: 1, arr: 0, film: 0, beat: 0, rate: 0, tone: 0, into: 0, zoom: 1, yaw: 0, solid: 0, deep: THICK, rays: 0, open: 0, glide: 0, dead: 1, push: 0, coreL: 1, speed: 1, sway: 1, glow: .12, dim: 1 };
  let W = o.w, H = o.h, dpr = o.dpr, load = 0, shown = 0, ready = false, T = 0, rush = 0, last = 0, target = null, over = false, mx = 0, my = 0, hx = 0, hy = 0, hand = 0, touch = 0, frames = 0, slow = 0, pace = .0167, view = 1, Z = 24, gone = false, landing = false; const acts = [], jobs = [], nh = F.box[1] * 2;
  const size = () => { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); view = W / H > 1 ? WIDE / .88 : WIDE / .92; if (view / (W / H) < nh / .56) view = nh / .56 * (W / H); Z = Math.max(8, Math.min(40, Math.hypot(view, view * H / W) / 2 / F.thick * .62)); }; size();
  const anim = (key, to, len, at = 0, ease = io3, on = s) => acts.push({ on, key, to, len, at, ease, from: null, t: 0 }), after = (at, fn) => jobs.push({ at, fn }), stop = () => { acts.length = 0; jobs.length = 0; }, say = (type, x) => send({ type, x });
  const wave = (at) => { after(at, () => { s.shock = .001; anim('shock', 1, 1.7, 0, out3); }); anim('glowing', 1.6, .3, at + .5, out3); anim('glowing', 1, 1.2, at + .9); };
  const loop = () => { wave(4.5); after(9, loop); };
  function enter() {
    if (over) return; stop(); over = true; say('charge'); anim('K', 1, .4, 0, out3); anim('shake', 1, .95, 0, (k) => k * k); anim('glowing', 2.2, .95); anim('glow', .6, .9); anim('push', 1, 1.05, 0, (k) => k * k); wave(0);
    const b = 1; after(b, () => { say('shatter'); s.shake = 0; }); anim('glowing', 0, .3, b); anim('burst', 1, .1, b, line); anim('K', 0, 1.7, b, (k) => 1 - (1 - k) ** 2.2); anim('speed', 1, .6, b); anim('coreL', 1, .9, b + .1); anim('push', 0, 1.5, b, sine); anim('print', 1, .9, b + .25, sine); anim('glow', .12, 1, b);
    const a = b + .95; anim('arr', 1, 1, a, sine); after(a + .05, () => say('come')); after(a + 1, () => { s.film = 1; s.beat = .75; s.tiles = 0; s.speed = s.coreL = 0; }); // one scene out of the storm comes closer, until it is the whole world
    // the scenes never stop running; it is the name that takes its time. it starts larger than the screen and draws back, slower and slower, until it can be read
    const p = a + 1.02, len = 6.2, away = (k) => { const g = .16, m = k < g ? k * k / (2 * g) : k - g / 2, q = m / (1 - g / 2); return 1 - (1 - q) ** 1.75; };
    s.tone = 1; anim('rate', 3, .3, p + .25, line); anim('rate', 6, 1.4, p + .9, sine); anim('rate', 1.3, 1.8, p + len - 2.4, sine); anim('tone', 0, 1.7, p + len - 1.7, sine);
    after(p + .1, () => say('pull')); s.yaw = 1; anim('zoom', 0, len, p + .1, away); anim('into', 1, 2.2, p + .9, soft5); anim('yaw', 0, len + .5, p + .1, sine); anim('glow', .34, 1.6, p + len * .5); anim('sway', .4, .8, p + len * .8); land(p + len + .55);
  }
  function land(t) { anim('sway', 0, .9, t - .7, sine); anim('yaw', 0, .4, t - .4, sine); after(t - .3, () => say('wake')); anim('solid', 7.4, .75, t, (k) => k * k); after(t + .15, () => say('slam')); anim('rays', 1, 1, t + .30, out3); anim('open', 1, 1.15, t + .75); anim('glide', 1, 1.45, t + .80); anim('deep', 0, 1.2, t + .95); after(t + 1.1, () => say('show')); after(t + 2.27, () => say('meet')); anim('dead', 0, .5, t + 2.33, line); after(t + 2.9, () => { say('land'); gone = true; }); }
  const hear = (m) => { if (m.load != null) load = m.load; if (m.ready) ready = true; if (m.enter) enter(); if (m.skip && !landing) { landing = over = true; stop(); Object.assign(s, { tiles: 0, film: 1, arr: 1, zoom: 0, into: 1, yaw: 0, shock: 0, glowing: 0, push: 0, speed: 0, coreL: 0 }); s.rate = 5; s.tone = .6; anim('rate', 1.5, 1.4, 0, sine); anim('tone', 0, 1, 0, sine); land(.35); } if (m.target) target = m.target; if (m.size) { [W, H, dpr] = m.size; size(); } if (m.mouse) { [mx, my] = m.mouse; touch = T; } if (m.gone) gone = true; };

  function frame(now) {
    if (gone) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return; } requestAnimationFrame(frame); now /= 1000; const raw = now - (last || now), dt = Math.min(.05, raw); last = now; T += dt; if (o.calm && s.formed && frames > 6) return;
    if (++frames > 20) { slow = slow ? slow * .95 + Math.min(raw, .05) * .05 : raw; if (frames % 60 === 59) { pace = Math.min(pace, Math.max(.0069, slow)); if (slow > (s.formed ? Math.max(.0098, pace * 1.45) : .021) && dpr > .8) { dpr = Math.max(.8, dpr * .85); slow = 0; size(); } } } /* a hair less grain sooner than a missed frame, at whatever rate this screen runs */
    if (!s.formed) { shown = o.calm ? load : Math.min(shown + dt / 3.0, mix(shown, load, 1 - Math.exp(-dt * 5)) + dt * .02, load); s.K = shown; s.coreL = 1 - ss(.5, .95, shown); s.speed = 1 - ss(.6, 1, shown); if ((frames & 3) === 0) say('load', shown); if (ready && shown > .995) { s.K = 1; s.formed = true; frames = 0; s.speed = s.coreL = 0; say('formed'); if (o.calm) { s.glowing = 1; s.glow = .42; } else { wave(.05); anim('glow', .42, 1.2); loop(); } } }
    for (let i = jobs.length; i--;) if ((jobs[i].at -= dt) <= 0) jobs.splice(i, 1).forEach((j) => j.fn());
    for (let i = 0; i < acts.length; i++) { const a = acts[i]; if ((a.at -= dt) > 0) continue; a.from ??= a.on[a.key]; a.t += dt; const k = clamp(a.t / a.len); a.on[a.key] = mix(a.from, a.to, a.ease(k)); if (k >= 1) acts.splice(i--, 1); }
    if (s.film) { const was = Math.floor(s.beat); s.beat += s.rate * dt; if (Math.floor(s.beat) > was && s.solid < .1) say('flick', Math.floor(s.beat)); }
    rush += dt * (14 + 10 * (1 - s.K)) * (over ? .8 : 1);
    const asp = W / H, vh = view / asp, dist = vh / 2 / Math.tan(FOV / 2), e = 1 - Math.exp(-dt * 5); hx += (mx - hx) * e; hy += (my - hy) * e; hand += ((T - touch < 2.2 && touch && !over ? 1 : 0) - hand) * e;
    const f = 1 / Math.tan(FOV / 2), nr = .1, fr = 90, P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (fr + nr) / (nr - fr), -1, 0, 0, 2 * fr * nr / (nr - fr), 0]); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const zk = Math.pow(1 - s.zoom, 1.6);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (s.open < 1) { gl.bindVertexArray(bare); use(back, { uT: T, uRes: [canvas.width, canvas.height], uGlow: [.10, .75, .28, s.glow], uBurst: s.rays, uOpen: s.open, uCoreL: s.coreL, uSpeed: s.speed }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (s.tiles) { // the crown, seen from a little above
      const big = asp > 1 ? Math.min(1, vh / 7.4) : 1.30, up = asp > 1 ? -vh * .10 : -vh * .02, z = mix(dist, dist * .62, s.push), V = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -z, 1]), VP = mul(P, V), ya = T * .16 + hx * .35, calm = s.K, xa = (.27 + hy * .10 + Math.sin(T * .41) * .02) * calm, cy = Math.cos(ya * calm), sy = Math.sin(ya * calm), cx = Math.cos(xa), sx = Math.sin(xa), M = new Float32Array([cy, sx * sy, -cx * sy, 0, 0, cx, sx, 0, sy, -sx * cy, cx * cy, 0, 0, 0, 0, 1]);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(vao); use(tile, { uT: T, uVP: VP, uM: M, uK: s.K, uBurst: s.burst, uRush: rush, uShock: s.shock >= 1 ? 0 : s.shock, uShake: s.shake, uEyeZ: z, uScale: big, uUp: up, uMouse: [hx * view / 2, -hy * vh / 2, hand, 0], tPages: 0, uPrint: inked ? s.print : 0, uGlowing: s.glowing }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
      if (s.glowing > .01) { gl.bindVertexArray(bare); gl.blendFunc(gl.ONE, gl.ONE); use(gem, { uT: T, uVP: VP, uM: M, uAt: tips.flatMap(([x, y, w]) => [x * big, y * big + up, w * big]), uBig: big * 1.5, uGlowing: s.glowing * s.K ** 8 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, POINTS); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      gl.disable(gl.DEPTH_TEST);
    }
    if (s.arr > 0 && !s.film) { gl.bindVertexArray(bare); use(card, { uT: T, tClips: 0, uFocus: FOCUS, uEven: EVEN, uTone: 1, uFar: 1 - s.arr, uAsp: asp }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (s.film && s.dead > 0) {
      const ya = -.62 * s.yaw * (1 - s.zoom ** 3) + (Math.sin(T * .5) * .10 + hx * .12) * s.sway * zk, xa = (.16 * s.yaw * (1 - s.zoom ** 3) + (Math.sin(T * .37) * .05 - hy * .06) * s.sway * zk), cy = Math.cos(ya), sy = Math.sin(ya), cx = Math.cos(xa), sx = Math.sin(xa);
      const Rt = [cy, 0, -sy, sx * sy, cx, sx * cy, cx * sy, -sx, cx * cy].map((v) => v), S = Math.exp(Math.log(Z) * s.zoom), C = [F.spot[0] * Z / (Z - 1), F.spot[1] * Z / (Z - 1)]; // one point of one letter stays still, and everything else comes away from it
      const eye = [Rt[6] * dist, Rt[7] * dist, Rt[8] * dist], O = [(eye[0] - C[0]) / S + C[0], (eye[1] - C[1]) / S + C[1], eye[2] / S];
      let G = [1, 0, 0, 0, 1, 0, 0, 0, 1]; if (s.glide > 0 && target) { const u = view / W, k = s.glide, t = target, ex = WIDE * o.em, a = [t.X[0] * u / ex, -t.X[1] * u / ex, -t.Y[0] * u / ex, t.Y[1] * u / ex], bx = (t.o[0] - W / 2) * u, by = (H / 2 - t.o[1]) * u, ox = o.base[0] * WIDE, oy = o.base[1] * WIDE; /* one letter-height of the cover's name, against one of ours */ G = inv3([mix(1, a[0], k), mix(0, a[1], k), 0, mix(0, a[2], k), mix(1, a[3], k), 0, mix(0, bx - a[0] * ox - a[2] * oy, k), mix(0, by - a[1] * ox - a[3] * oy, k), 1]); }
      gl.bindVertexArray(bare); use(word, { uT: T, tField: 2, tClips: 0, uFocus: FOCUS, uEven: EVEN, uTone: s.tone, uBeat: s.beat, uCuts: cuts, uHome: home, uInto: s.into, uAsp: asp, uO: O, uR: Rt, uLens: [asp / f, 1 / f], uBack: G, uBox: [F.box[0], F.box[1], 0, 0], uDeep: s.deep, uBias: F.thick * 2.2 * ss(.62, 1, s.zoom), uSolid: s.solid, uDead: s.dead, uDim: s.dim }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  requestAnimationFrame(frame); return { hear, s, layer, small: Math.max(W, H) * dpr < 1300 };
}

/** start at once, and let the printed pages come in behind it; works the same in a worker and out of one */
export async function brew(canvas, send, o) {
  const c = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: o.glyph.width, height: o.glyph.height }) : new OffscreenCanvas(o.glyph.width, o.glyph.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(o.glyph, 0, 0);
  const it = storm(canvas, send, { ...o, cover: (() => { const d = new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer), a = new Uint8Array(d.length); for (let i = 0; i < a.length; i++) a[i] = d[i] & 255; return a; })(), cw: c.width, ch: c.height }), rest = () => new Promise((ok) => setTimeout(ok, 12)), k = it.small ? .64 : 1, w = CW * k, h = CH * k;
  (async () => { const files = Array.from({ length: CLIPS }, (_, i) => fetch(`/intro/${i}.webp`).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })); files.forEach((f) => f.catch(() => {})); for (let i = 0; i < CLIPS; i++) { const all = await createImageBitmap(await files[i]); for (let b = 0; b < BEATS; b++) { const pic = await createImageBitmap(all, (b % 2) * CW, (b >> 1) * CH, CW, CH, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); it.layer(i * BEATS + b, w, h, pic); pic.close(); if (b & 1) await rest(); } all.close(); } })().then(() => send({ type: 'printed' }), (e) => send({ type: 'blank', x: String(e) })); return it;
}
