// One full-screen fragment shader that brings a single painting to life: hair moving, eyes burning, the camera
// pulling back to the hand, red flame catching behind it, and a wall of fire cutting to the landing frame.
// On the landing page it keeps an aura and answers hold-to-charge; it scrolls away with that page.
import { HAND } from './handMask';
import { BODY } from './bodyMask';

export const ART = '/avatar.webp';
const IMG = [1500, 1920];
const EYES = [[650, 700], [850, 700]];
const FLAME_AT = [712, 1470]; // base of the flame, behind the wrist, so it flares out on both sides

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

const FRAG = `
precision highp float;
uniform vec2 uRes, uPos, uFlame, uPar;
uniform float uScale, uTime, uFire, uLight, uEyes, uBurst, uFlash, uShot, uWipe, uAmb;
uniform sampler2D uImg, uHandMask, uBody;
uniform vec2 uLook;
uniform float uAura, uCharge, uBlink, uShock;

const vec2 IMG = vec2(${IMG[0]}.0, ${IMG[1]}.0);
// flame palette: change these five to recolour the fire
const vec3 F_INK  = vec3(.018, .0, .008);
const vec3 F_DEEP = vec3(.30, .006, .022);
const vec3 F_MID  = vec3(.80, .022, .03);
const vec3 F_HOT  = vec3(1.0, .26, .07);
const vec3 F_CORE = vec3(1.0, .87, .70);

float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1) * .3 + noise(p * 4.3) * .15; }
float lum(vec3 c){ return dot(c, vec3(.3, .55, .15)); }
// the painting, with its blue irises and their painted bloom turned red (only saturated blue near the eyes)
vec3 art(vec2 ip){
  vec3 c = texture2D(uImg, ip / IMG).rgb;
  vec2 a = (ip - vec2(${EYES[0][0]}.0, ${EYES[0][1]}.0)) / vec2(40.0, 30.0);
  vec2 b = (ip - vec2(${EYES[1][0]}.0, ${EYES[1][1]}.0)) / vec2(40.0, 30.0);
  float iris = (1.0 - smoothstep(.6, 1.0, min(length(a), length(b)))) * smoothstep(.16, .38, c.b - c.r);
  c = mix(c, vec3(c.b, c.r * c.r * .55, c.r * c.r * .45), iris);
  float wisp = step(distance(ip, vec2(720.0, 1300.0)), 340.0) * smoothstep(.66, .82, c.g) * smoothstep(.12, .28, c.b - c.r);
  return mix(c, vec3(c.b, c.g * .42, c.r * .22), wisp);
}
float handAt(vec2 ip){ return texture2D(uHandMask, ip / IMG).r; }
// soft falloff toward the picture's own borders so it melts into the page
float inside(vec2 ip){
  return step(0.0, ip.x) * step(ip.x, IMG.x) * step(0.0, ip.y) * smoothstep(0.0, 420.0, IMG.y - ip.y)
       * texture2D(uImg, ip / IMG).a;
}

// Cursed energy rising off the whole silhouette, in flat cel bands with an ink edge.
// uBody holds the outline sharp in red and widely blurred in green.
void aura(inout vec3 col, vec2 ip, float strength){
  float t = floor(uTime * 12.0) / 12.0;
  float solid = texture2D(uBody, ip / IMG).r;
  if (solid > .99) return;
  vec2 warp = vec2(fbm(ip * .0085 + vec2(0.0, t * 2.6)), fbm(ip * .011 + vec2(7.0, t * 3.4))) - .5;
  float reachUp = 70.0 + 120.0 * strength;
  float v = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = float(i) / 3.0;
    vec2 q = ip + warp * (50.0 + 150.0 * k) + vec2(0.0, k * reachUp);
    v = max(v, texture2D(uBody, q / IMG).g * (1.0 - k * .42));
  }
  v += (fbm(vec2(ip.x * .016, ip.y * .0075 + t * 4.2)) - .5) * .62;
  // around the head and shoulders only, and never smeared past the picture's edges
  v *= smoothstep(1780.0, 1150.0, ip.y) * smoothstep(-140.0, 70.0, ip.x) * smoothstep(IMG.x + 140.0, IMG.x - 70.0, ip.x) * min(strength, 1.0);
  float out_ = 1.0 - solid, aa = .012;
  col += F_MID * smoothstep(.02, .42, v) * out_ * .11 * strength;
  float band = smoothstep(.19 - aa, .19 + aa, v) * (1.0 - smoothstep(.40, .44, v));
  col = mix(col, F_INK, smoothstep(.135, .15, v) * (1.0 - smoothstep(.19, .2, v)) * out_);
  col = mix(col, mix(F_DEEP, F_MID, smoothstep(.27, .29, v)), band * out_ * min(.18 + strength * .45, .92));
  col += F_HOT * smoothstep(.185, .195, v) * (1.0 - smoothstep(.215, .225, v)) * out_ * min(strength, 1.2);
}

// Liquid cursed flame, drawn "on twos" like hand animation.
void cursed(inout vec3 col, vec2 p, vec2 F, float s, float power){
  float t = floor(uTime * 12.0) / 12.0;
  vec2 q = (p - F) / (s * 212.0 * power); q.y = -q.y;
  if (abs(q.x) > 2.2 || q.y < -1.0 || q.y > 3.6) return;
  float h = max(q.y, 0.0);
  vec2 flow = vec2(q.x * 2.1, q.y * 1.5 - t * 2.4);
  vec2 warp = vec2(fbm(flow + 3.7), fbm(flow + 11.3)) - .5;
  vec2 w = q + warp * vec2(.62, .42) * (.25 + h);
  w.x -= sin(w.y * 2.2 - t * 3.0) * .11 * h;
  float width = .55 * smoothstep(-.42, .28, w.y) * (1.0 - smoothstep(.5, 2.35, w.y) * .86) + .04;
  float v = 1.0 - abs(w.x) / width;
  v = min(v, (w.y + .34) * 3.0);
  v = min(v, (2.45 - w.y) * 1.3);
  v += (fbm(vec2(w.x * 4.6, w.y * 2.3 - t * 4.4)) - .5) * (.55 + h * 1.5);

  float aa = .02;
  col += F_MID * exp(-max(-v, 0.0) * 2.6) * smoothstep(3.0, .2, q.y) * .34;
  float inkW = .10 + noise(flow * 3.1) * .34;
  col = mix(col, F_INK, smoothstep(-inkW - aa, -inkW + aa, v));
  col = mix(col, F_DEEP, smoothstep(.06 - aa, .06 + aa, v));
  float body = fbm(vec2(w.x * 3.4 + 7.0, w.y * 2.0 - t * 3.2));
  col = mix(col, F_MID, smoothstep(.2 - aa, .2 + aa, v) * step(.44, body));
  float tear = fbm(vec2(w.x * 5.5 - 3.0, w.y * 3.6 - t * 5.0));
  col = mix(col, F_INK, step(.68, tear) * step(.06, v) * (1.0 - step(.62, v)) * smoothstep(.25, .7, h));
  float core = v - h * .72 - abs(q.x) * .35 + (body - .5) * .5;
  col = mix(col, F_HOT, smoothstep(.30 - aa, .30 + aa, core));
  col = mix(col, F_CORE, smoothstep(.58 - aa, .58 + aa, core));

  vec2 g = vec2(q.x * 6.5, q.y * 5.0 - t * 6.0);
  vec2 id = floor(g), f = fract(g) - .5;
  float r = hash(id);
  if (r > .70 && v < -.12 && v > -1.25) {
    vec2 off = vec2(hash(id + 1.7), hash(id + 4.1)) - .5;
    vec2 d2 = (f - off * .4) * vec2(1.15, .82);
    float rad = .09 + (r - .70) * .9 + (noise(g * 3.0) - .5) * .12;
    col = mix(col, F_INK, 1.0 - smoothstep(rad - .04, rad + .04, length(d2)));
    col = mix(col, F_MID, (1.0 - smoothstep(rad * .34 - .04, rad * .34 + .04, length(d2))) * step(.86, r));
  }
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float s = uScale, t = uTime;
  float flick = .9 + .1 * noise(vec2(floor(t * 12.0), 2.0));
  vec2 F = uFlame;
  float L = min(uLight, 1.0);
  float d = length(p - F) / (s * 1000.0);
  float reach = clamp(1.0 - d / (1.25 * max(uLight, .001)), 0.0, 1.0) * L;
  bool landing = uShot > .5;

  // picture coordinates: breathing, slight depth against the pointer, wind in the hair
  vec2 ip = (p - uPos) / s + uPar * vec2(7.0, 4.0);
  vec2 chest = vec2(750.0, 1600.0);
  ip = chest + (ip - chest) * (1.0 - .0045 * (sin(t * 1.5) * .5 + .5));
  vec2 eyeL = vec2(${EYES[0][0]}.0, ${EYES[0][1]}.0), eyeR = vec2(${EYES[1][0]}.0, ${EYES[1][1]}.0);
  float nearEyes = max(exp(-dot(ip - eyeL, ip - eyeL) / 6000.0), exp(-dot(ip - eyeR, ip - eyeR) / 6000.0));
  float hairArea = (1.0 - smoothstep(.75, 1.15, length((ip - vec2(750.0, 390.0)) / vec2(320.0, 230.0))))
                 * smoothstep(90.0, 380.0, distance(ip, vec2(720.0, 420.0))) * (1.0 - nearEyes);
  float hairLight = smoothstep(.12, .5, lum(art(ip)));
  vec2 sway = vec2(noise(ip * .011 + vec2(t * .9, t * .25)) - .5, noise(ip * .013 + vec2(3.0 - t * .7, t * .4)) - .5);
  ip += (sway * 7.0 + vec2(sin(t * 2.1 + ip.y * .02) * 2.6, 0.0)) * hairArea * (.35 + .65 * hairLight) * (1.0 + uCharge * 1.6);
  float head = 1.0 - smoothstep(.55, 1.25, length((ip - vec2(750.0, 700.0)) / vec2(380.0, 500.0)));
  ip -= uLook * vec2(16.0, 9.0) * head;
  // the irises follow the pointer a little further than the head does
  float iris = max(exp(-dot(ip - eyeL, ip - eyeL) / 900.0), exp(-dot(ip - eyeR, ip - eyeR) / 900.0));
  ip -= uLook * vec2(11.0, 6.0) * iris;

  // page behind the picture
  vec3 col = vec3(.012, .012, .032);
  col += vec3(.20, .008, .018) * pow(clamp(1.0 - d / (1.3 * max(uLight, .001)), 0.0, 1.0), 2.0) * L * flick;
  col += vec3(.12, .003, .01) * pow(smoothstep(.35, 1.0, p.y / uRes.y), 2.0) * L;
  if (landing) {
    vec2 cell = mat2(.707, -.707, .707, .707) * p / max(12.0 * s, 6.0);
    float dotR = clamp((1.0 - d) * L * .9 - .38, 0.0, .34);
    col += vec3(.11, .007, .012) * (1.0 - smoothstep(dotR - .09, dotR + .09, length(fract(cell) - .5))) * step(.01, dotR);
  }

  // manga focus lines on ignition
  float a = atan(p.y - F.y, p.x - F.x);
  col += vec3(1.0, .5, .36) * step(.74, noise(vec2(a * 70.0, floor(t * 18.0)))) * smoothstep(.2, .8, d) * uBurst;

  // the painting: it emerges from black brightest parts first, so the eyes and hair lead
  float in_ = inside(ip);
  vec3 tex = art(ip);
  vec3 grade = mix(vec3(.34, .40, .66), vec3(.90, .84, .86), min(uLight, 1.0));
  float l = lum(tex);
  float vis = smoothstep(1.02 - uAmb * 1.22, 1.24 - uAmb * 1.22, l);
  float eyeSpot = max(exp(-dot((ip - eyeL) * vec2(1.0, 1.7), (ip - eyeL) * vec2(1.0, 1.7)) / 4200.0),
                      exp(-dot((ip - eyeR) * vec2(1.0, 1.7), (ip - eyeR) * vec2(1.0, 1.7)) / 4200.0));
  vis = max(vis, eyeSpot * clamp(uEyes, 0.0, 1.0));
  col = mix(col, tex * vis * mix(grade, vec3(1.0), eyeSpot), in_);

  // red firelight on the planes that face the flame
  vec2 toF = normalize(F - p + .001);
  float edge = clamp((l - lum(art(ip + toF * 9.0))) * 2.6, 0.0, 1.0);
  col *= mix(vec3(1.0), vec3(1.32, .60, .56), reach * .85);
  col += vec3(1.0, .11, .06) * (reach * reach * l * .42 + edge * reach * 1.25) * in_ * vis * flick;

  // blink: a shaded lid with a lash line slides down over each eye
  if (uBlink > 0.001) {
    for (int i = 0; i < 2; i++) {
      vec2 e = (ip - (i == 0 ? eyeL : eyeR)) / vec2(62.0, 34.0);
      float inEye = 1.0 - smoothstep(.75, 1.05, length(e));
      float lid = mix(-1.1, .55, uBlink) - e.x * e.x * .3;
      col = mix(col, vec3(.62, .41, .29) * grade * vis, inEye * (1.0 - smoothstep(lid - .08, lid + .08, e.y)));
      col = mix(col, vec3(.008, .004, .016), inEye * (1.0 - smoothstep(.07, .17, abs(e.y - lid))) * step(.05, uBlink));
    }
  }

  if (uAura > 0.001) aura(col, ip, uAura);

  // flame between the face and the hand, held back where the face is
  if (uFire > 0.001) {
    vec3 burning = col;
    cursed(burning, F + (p - F) * vec2(1.0, 1.3), F, s * 2.25, uFire);
    // face and hair stay clean: fire over them reads as dirt, not light
    float face = exp(-pow(length((ip - vec2(750.0, 720.0)) / vec2(280.0, 390.0)), 6.0));
    // nothing burns above the collar line except its light
    col = mix(burning, col, max(face * .97, 1.0 - smoothstep(1000.0, 1280.0, ip.y)));
  }

  // the hand sits in front of its own fire
  vec2 hp = ip - uPar * vec2(9.0, 5.0);
  float hm = handAt(hp) * smoothstep(0.0, 200.0, IMG.y - hp.y);
  if (hm > 0.0) {
    vec3 h = art(hp);
    float hv = smoothstep(1.02 - uAmb * 1.22, 1.24 - uAmb * 1.22, lum(h) + .12);
    vec2 toH = normalize(F - p + vec2(0.0, -60.0 * s));
    float rim = 1.0 - handAt(hp + toH * 11.0);
    float back = 1.0 - handAt(hp - toH * 9.0);
    vec3 hc = h * hv * grade * mix(vec3(1.0), vec3(1.2, .78, .72), L);
    hc += mix(F_HOT, F_MID, .35) * max(rim, back * .8) * L * flick * .95;
    col = mix(col, hc, hm);
  }

  // eyes: the first thing in the dark, then a steady burn
  vec2 el = ip - eyeL, er = ip - eyeR;
  float glow = exp(-dot(el, el) / 420.0) + exp(-dot(er, er) / 420.0);
  float flare = exp(-dot(el * vec2(.16, 1.5), el * vec2(.16, 1.5)) / 130.0) + exp(-dot(er * vec2(.16, 1.5), er * vec2(.16, 1.5)) / 130.0);
  col += vec3(1.0, .07, .045) * (glow * .55 + flare * (.38 + uCharge * .9)) * uEyes * (.9 + .1 * sin(t * 3.0)) * (1.0 - uBlink);

  // small licks of flame that cross in front of the fingers
  if (uFire > 0.001) {
    float tt = floor(t * 12.0) / 12.0;
    vec2 q = (p - F + vec2(0.0, 150.0 * s)) / (s * 210.0 * uFire); q.y = -q.y;
    float lick = fbm(vec2(q.x * 4.0, q.y * 2.6 - tt * 6.0)) - abs(q.x) * .6 - abs(q.y - .15) * .26;
    col += F_MID * smoothstep(.24, .27, lick) * .45;
    col += F_HOT * smoothstep(.40, .43, lick) * .4;
  }

  // drifting dust in front of the lens, and sparks
  for (int i = 0; i < 14; i++) {
    float fi = float(i), r = hash(vec2(fi, 5.0));
    vec2 pos = vec2(fract(hash(vec2(fi, 9.0)) + sin(t * .13 + fi) * .05), fract(hash(vec2(fi, 2.0)) - t * (.008 + r * .016))) * uRes;
    float speck = exp(-dot(p - pos, p - pos) / (3.0 + r * 16.0));
    col += mix(vec3(.45, .55, 1.0), vec3(1.0, .4, .2), L) * speck * (.12 + r * .22) * uAmb;
  }
  if (uFire > 0.001 || uBurst > 0.001) {
    for (int i = 0; i < 22; i++) {
      float fi = float(i), r = hash(vec2(fi, 3.0));
      float life = fract(t * (.22 + r * .35) + hash(vec2(fi, 7.0)));
      vec2 pos = F + vec2((hash(vec2(fi, 11.0)) - .5) * 560.0 * life + sin(t * 2.0 + fi) * 24.0, -life * (420.0 + r * 620.0)) * s;
      float spark = 1.0 - smoothstep(1.0, 3.4, length((p - pos) * vec2(1.3, .7)) / max(s * 1.6, .6));
      col += F_HOT * spark * (1.0 - life) * min(uFire + uBurst, 1.0);
    }
  }

  // charging: energy drawn inward as ink strokes; release: a ring thrown outward
  if (uCharge > 0.001) {
    float rush = step(.8, noise(vec2(a * 80.0, floor(t * 20.0)))) * smoothstep(.16, .75, d);
    col = mix(col, F_INK, rush * uCharge * .55);
    col += F_HOT * step(.9, noise(vec2(a * 120.0 + 5.0, floor(t * 20.0)))) * smoothstep(.4, 1.0, d) * uCharge * .4;
  }
  if (uShock > 0.001 && uShock < 0.999) {
    float ring = d - uShock * 1.9;
    col = mix(col, F_INK, (1.0 - smoothstep(.02, .035, abs(ring + .06))) * (1.0 - uShock));
    col += mix(F_HOT, F_CORE, 1.0 - uShock) * exp(-ring * ring * 1400.0) * (1.0 - uShock);
  }

  // the cut between shots: red fire with black edges swallows the frame
  if (uWipe > 0.001) {
    float tt = floor(t * 12.0) / 12.0;
    vec2 q = (p - F) / uRes.y;
    float n = fbm(vec2(q.x * 3.2, q.y * 2.2 + tt * 2.6));
    float n2 = fbm(vec2(q.x * 7.0 + 4.0, q.y * 4.0 + tt * 5.0));
    float v = uWipe * 2.5 - length(q * vec2(.85, .72)) - .12 + (n - .5) * 1.1 + (n2 - .5) * .45
            + (fbm(vec2(q.x * 17.0, q.y * 11.0 + tt * 9.0)) - .5) * .24;
    col = mix(col, F_INK, smoothstep(-.13, -.11, v));
    col = mix(col, F_DEEP, smoothstep(.0, .02, v));
    col = mix(col, F_MID, smoothstep(.12, .14, v) * step(.43, n));
    col = mix(col, F_INK, smoothstep(.12, .14, v) * step(.66, n2));
    col = mix(col, F_HOT, smoothstep(.2, .22, v) * step(.62, n) * step(n2, .5));
  }

  col += F_MID * exp(-d * d * 55.0) * .22 * min(uFire, 1.2) * flick;
  col = mix(col, vec3(1.0, .80, .66), uFlash);
  vec2 v2 = p / uRes - .5;
  col *= 1.0 - smoothstep(.14, .64, dot(v2, v2)) * .9;
  col += (hash(p + fract(t)) - .5) * .022;
  gl_FragColor = vec4(col, 1.0);
}`;

const lerp = (a, b, t) => a + (b - a) * t;

// The hand's outline as a soft-edged mask at half the picture's size.
function handMask() {
  const el = document.createElement('canvas');
  el.width = IMG[0] >> 1;
  el.height = IMG[1] >> 1;
  const c = el.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, el.width, el.height);
  c.filter = 'blur(1px)';
  c.fillStyle = '#fff';
  c.beginPath();
  HAND.forEach(([x, y], i) => (i ? c.lineTo(x / 2, y / 2) : c.moveTo(x / 2, y / 2)));
  c.fill();
  return el;
}

// Silhouette mask: sharp in red, widely blurred in green, at a quarter of the picture's size.
function bodyMask() {
  const draw = (blur) => {
    const el = document.createElement('canvas');
    el.width = IMG[0] >> 2;
    el.height = IMG[1] >> 2;
    const c = el.getContext('2d');
    c.fillStyle = '#000';
    c.fillRect(0, 0, el.width, el.height);
    c.filter = `blur(${blur}px)`;
    c.fillStyle = '#fff';
    c.beginPath();
    BODY.forEach(([x, y], i) => (i ? c.lineTo(x / 4, y / 4) : c.moveTo(x / 4, y / 4)));
    c.fill();
    return c;
  };
  const sharp = draw(1), soft = draw(20);
  const { width, height } = sharp.canvas;
  const a = sharp.getImageData(0, 0, width, height), b = soft.getImageData(0, 0, width, height);
  for (let i = 0; i < a.data.length; i += 4) a.data[i + 1] = b.data[i];
  sharp.putImageData(a, 0, 0);
  return sharp.canvas;
}

export function createScene(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const U = {};
  for (const n of ['uRes', 'uPos', 'uFlame', 'uPar', 'uScale', 'uTime', 'uFire', 'uLight', 'uEyes', 'uBurst', 'uFlash', 'uShot', 'uWipe', 'uAmb', 'uLook', 'uAura', 'uCharge', 'uBlink', 'uShock']) {
    U[n] = gl.getUniformLocation(prog, n);
  }

  const texture = (unit, name, source) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) {
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    gl.uniform1i(gl.getUniformLocation(prog, name), unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  };
  texture(1, 'uHandMask', handMask());
  texture(2, 'uBody', bodyMask());
  const ready = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { texture(0, 'uImg', img); resolve(); };
    img.onerror = reject;
    img.src = ART;
  });

  // animated by GSAP
  const state = { shot: 0, amb: 0, cam: 0, fire: 0, light: 0, eyes: 0, burst: 0, flash: 0, punch: 0, wipe: 0, aura: 0 };
  // steered by the page: how fast it scrolls, and the held charge
  const live = { speed: 0, charge: 0, shock: 0, still: false };
  const eased = { speed: 0 };
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let size = { w: 1, h: 1, dpr: 1 };

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    size = { w, h, dpr };
  }

  // screen position and size of the picture, in CSS pixels. He stays dead centre from first frame to last,
  // so the pull-back ends exactly where the landing page holds.
  function compose() {
    const { w, h } = size;
    const portrait = w / h < 0.9;
    const base = portrait ? w / 1120 : Math.min(h / 1420, w / 1800);
    const rest = { s: base, x: w / 2 - 750 * base, y: (portrait ? h * 0.1 : h * 0.06) - 286 * base };
    if (state.shot < 0.5) {
      const cover = Math.max(w / IMG[0], h / IMG[1]);
      const near = portrait ? cover * 1.5 : Math.min(Math.max(cover * 1.25, h / 620), 2.2);
      const k = state.cam;
      const s = near * Math.pow(base / near, k);
      return { s, x: w / 2 - 750 * s, y: lerp(h / 2 - 740 * near, rest.y, k) };
    }
    const s = base * (1 + state.punch * 0.08 + live.charge * 0.07);
    const shake = live.still ? 0 : live.charge * live.charge * 5;
    return {
      s,
      x: w / 2 - 750 * s + (Math.random() - 0.5) * shake,
      y: rest.y - (s - base) * 900 + (Math.random() - 0.5) * shake,
    };
  }

  function frame(time) {
    pointer.sx += (pointer.x - pointer.sx) * 0.05;
    pointer.sy += (pointer.y - pointer.sy) * 0.05;
    const { dpr } = size;
    const still = live.still;
    eased.speed += (Math.min(Math.abs(live.speed), 1) - eased.speed) * 0.08;
    const c = compose();
    // a blink every few seconds, with the odd double blink
    const beat = time % 9.2;
    const blink = still || live.charge > 0.05 ? 0 : [3.1, 7.6, 7.95].reduce((m, at) => Math.max(m, 1 - Math.abs(beat - at) / 0.11), 0);
    const flame = [c.x + FLAME_AT[0] * c.s, c.y + FLAME_AT[1] * c.s];

    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform2f(U.uPos, c.x * dpr, c.y * dpr);
    gl.uniform2f(U.uFlame, flame[0] * dpr, flame[1] * dpr);
    gl.uniform2f(U.uPar, pointer.sx * 2, pointer.sy * 2);
    gl.uniform1f(U.uScale, c.s * dpr);
    gl.uniform1f(U.uTime, time % 1000);
    gl.uniform1f(U.uFire, state.fire * (1 + live.charge * 0.45));
    gl.uniform1f(U.uLight, state.light);
    gl.uniform1f(U.uEyes, state.eyes + live.charge * 1.3);
    gl.uniform1f(U.uBurst, state.burst);
    gl.uniform1f(U.uFlash, state.flash);
    gl.uniform1f(U.uShot, state.shot);
    gl.uniform1f(U.uWipe, state.wipe);
    gl.uniform1f(U.uAmb, state.amb);
    gl.uniform2f(U.uLook, pointer.sx * 2, pointer.sy * 2);
    gl.uniform1f(U.uAura, state.aura * (0.55 + eased.speed * 0.5 + live.charge * 1.1));
    gl.uniform1f(U.uCharge, live.charge);
    gl.uniform1f(U.uBlink, state.shot > 0.5 ? blink : 0);
    gl.uniform1f(U.uShock, live.shock);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return { x: flame[0], y: flame[1] };
  }

  resize();
  return { state, live, pointer, resize, frame, ready };
}
