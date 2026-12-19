import * as THREE from 'three'; import Lenis from 'lenis'; import gsap from 'gsap';
import { createPress } from './press'; import { loadHero } from './hero'; import { shared, EMBER } from './ink'; import * as sets from './sets'; import { giants } from './giants'; import { SHOTS, MIX, GAIT, REVEAL, ramp } from './story'; import { audio } from './audio'; import { title, loaded } from './intro'; import { projects, arsenal } from './content';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const Q = new URLSearchParams(location.search), CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, TOUCH = matchMedia('(pointer: coarse)').matches;

// ── the words ─────────────────────────────────────────────
const slashed = (l) => l.map((w, i) => `<span class="nb">${w}${i < l.length - 1 ? ' <b>/</b>' : ''}</span>`).join(' '); // a line may end with a stroke, never begin with one
$('#fires').innerHTML = arsenal.map((a, i) => `<li class="step fire" data-in="${.12 + i * .16}" data-out="${i === 4 ? .97 : .26 + i * .16}"><i>Fire ${i + 1} of 5</i><h3>${a.title}</h3><p>${slashed(a.tools)}</p></li>`).join('');
$('#relic-list').innerHTML = projects.map((p, i) => `<article class="relic step" data-in="${(.04 + i * .134).toFixed(3)}" data-out="${i === 6 ? 1 : (.166 + i * .134).toFixed(3)}" data-relic="${p.id}" data-voice="${p.id}"><header><h3>${p.title}</h3><p class="kick">${p.kicker}</p></header><p class="say">${p.line}</p><p>${p.summary}</p><p class="stack">${slashed(p.stack.slice(0, 7))}</p><p class="role">${p.role}</p><nav>${p.links.map((l) => `<a href="${l.href}" target="_blank" rel="noreferrer">${l.label}</a>`).join('')}</nav></article>`).join('');
$('#relic-dots').innerHTML = projects.map((p, i) => `<button type="button" data-go="${i}" aria-label="${p.title}"></button>`).join('');
const words = (el, text = el.textContent) => { el.innerHTML = text.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' '); }; $$('.say').forEach((el) => words(el));

// ── the press and its places ────────────────────────────────────
const press = createPress($('#stage')); const scenes = {}; let hero, host, relics, kingGeo, hammer, flame, mast, aura, dawn; const cam = new THREE.PerspectiveCamera(35, 1, .05, 1500);
const shots = $$('.panel').map((el, i) => ({ el, id: el.dataset.shot, def: SHOTS[el.dataset.shot], sec: el.closest('section'), i, open: 0, inside: false, base: null, tx: 0, ty: 0, hot: 0, seen: false }));
const secs = $$('main > section').map((el) => ({ el, id: el.id, pin: el.classList.contains('pin'), stick: $('.stick', el), track: $('.track', el), top: 0, h: 1, p: 0, steps: $$('.step', el) }));
const S = { tick_: 0, t: 0, y: 0, vw: 1, vh: 1, m: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, hold: {}, holding: false, spin: 0, spinV: .5, burst: -1, strike: -1, relic: 0, started: false };
const TIERS = [[1.5, 4], [1.25, 4], [1, 4], [1, 0], [.8, 0], [.65, 0]]; let tier = TOUCH ? 2 : 0;
const grade = (i) => `${Math.min(devicePixelRatio, TIERS[i][0])}/${TIERS[i][1]}`; const lower = () => { let i = tier + 1; while (i < TIERS.length && grade(i) === grade(tier)) i++; if (i >= TIERS.length) return false; tier = i; size(); return true; };
function size() {
  S.vw = document.documentElement.clientWidth; S.vh = innerHeight; const [d, aa] = TIERS[tier]; press.resize(S.vw, S.vh, Math.min(devicePixelRatio, d), aa); measure();
}
function measure() {
  const y = scrollY; S.H = document.documentElement.scrollHeight; for (const s of secs) { const r = s.el.getBoundingClientRect(); s.top = r.top + y; s.h = r.height; if (s.track) { s.track.style.transform = 'none'; s.run = s.track.scrollWidth - S.vw; } }
  for (const q of shots) { const s = secs.find((k) => k.el === q.sec), r = q.el.getBoundingClientRect(); const off = s.pin ? clamp(y - s.top, 0, Math.max(0, s.h - S.vh)) : 0; q.s = s; q.base = { x: r.left, y: r.top + y - off, w: r.width, h: r.height }; }
}

// ── the light: behind him, always ───────────────────────────────
const D = new THREE.Vector3(), A = new THREE.Vector3(), GREEN = new THREE.Color(0x4dff68), GKEY = new THREE.Color(0xe6ffe0), EKEY = new THREE.Color(0xffe2c4), ERIM = new THREE.Color(0xff6a2a), NIGHT = new THREE.Color(0x07120b), COAL = new THREE.Color(0x120604);
function light(f, scene) {
  D.copy(A.set(...f.at)).sub(cam.position).normalize(); const sx = f.side ?? -.75, k = f.keyY ?? .85, fr = f.front ?? -.6;
  shared.uKey.value.set(-D.z * sx + D.x * fr, k, D.x * sx + D.z * fr).normalize(); shared.uRimDir.value.set(D.x * .6 - D.z * -sx * .9, .28, D.z * .6 + D.x * -sx * .9).normalize();
  const hot = f.ember; shared.uRimCol.value.copy(hot ? ERIM : GREEN); shared.uKeyCol.value.copy(hot ? EKEY : GKEY); shared.uFogCol.value.copy(hot ? COAL : NIGHT); shared.uFog.value.set(hot ? 12 : 22, hot ? 46 : 170); shared.uBias.value = f.bias ?? .04;
  f.light ? shared.uLight.value.set(...f.light) : shared.uLight.value.set(0, -99, 0, 0);
  const sk = scene.getObjectByName('sky'); if (sk) { const u = sk.material.uniforms, sunY = f.sun[1], r = f.sun[2]; u.uSun.value.set(D.x - D.z * f.sun[0], D.y + sunY, D.z + D.x * f.sun[0]).normalize(); u.uR.value = r; sk.position.copy(cam.position); }
}
const TIPS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].map((f) => `RightHand${f}4`);
function drawShot(q, r, p) {
  const wide = r.w > r.h * 1.05, hold = S.hold[q.s.id] ?? 0; q.born ??= S.t; const f = q.def.f({ t: S.t + q.i * 3.3, since: S.t - q.born, p, m: S.m, hold, wide, burst: S.burst }); const scene = scenes[q.def.set]; const ref = f.ref ?? 1.25, asp = r.w / r.h;
  cam.position.set(...f.cam); cam.fov = 2 * Math.atan(Math.tan(f.fov * Math.PI / 360) * Math.max(1, Math.min(1.75, ref / asp))) * 180 / Math.PI; cam.lookAt(...f.at); cam.updateMatrixWorld(); light(f, scene);
  const power = f.power ?? (f.pose?.power ?? (q.s.i > S.wakeI ? 1 : 0)), glow = f.power ?? ({ throne: 0, t5: 1, citadel: 0, leave: 0, t3: 0 }[q.id] ?? 0);
  if (q.id === 'cover') { mast.scale.setScalar(2.5 * Math.min(1, asp / 1.30 + .02)); mast.position.y = asp < .9 ? 2.62 : 1.72; }
  if (f.pose) { f.pose.power = power; f.pose.key = q.id; f.pose.ground = scene.userData.ground; } if (f.pose) { if (hero.root.parent !== scene) scene.add(hero.root); hero.root.visible = true; hero.pose(f.pose); hero.mats.gold.uniforms.uGlow.value = f.crack ?? 0; } else hero.root.visible = false;
  scene.userData.tick?.(S.t, f.tick ?? {});
  if (q.id === 'awaken') { const was = host.userData.up ?? 0, want = f.power > .55 ? 1 : 0; host.userData.up = host.userData.tick(S.t, want, cam, wide); if (want && q.inside) { if (was < .02 && host.userData.up >= .02) { audio.hit('gate', 1, .62); audio.hit('cloak', .6, .5); } if (was < .46 && host.userData.up >= .46) audio.hit('gate', .8, .5); if (was < .60 && host.userData.up >= .60) audio.hit('lock', .7, .6); } } else if (scene === scenes.waste) host.visible = false; // they come for that one picture only
  if (scene === scenes.waste) { const gone = q.id === 'awaken' ? ramp(host.userData.up ?? 0, 0, .5) : 0; scene.userData.kings.forEach((o) => { o.position.y = o.userData.y - gone * 22; }); } // and the kings go down where the giants come up
  if (f.hammer) { if (hammer.parent !== scene) scene.add(hammer); hammer.visible = true; { const { grip, shaft, face } = f.hammer; hammer.position.copy(grip); hammer.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(D.crossVectors(shaft, A.copy(face).negate()), shaft, A)); } if (f.strike != null && f.strike !== S.strike) { S.strike = f.strike; if (q.inside) audio.hit('strike', .5 + hold * .3, .94 + Math.random() * .1); } } else if (hammer.parent === scene) hammer.visible = false;
  if (flame.parent === scene) flame.visible = !!f.flame; if (f.flame) { if (flame.parent !== scene) scene.add(flame); flame.visible = true; flame.position.copy(hero.at('RightHandMiddle1', A)).lerp(hero.at('RightHand', D), .35).y += .035; // it stands in the hollow of the open hand
    shared.uLight.value.set(A.x, flame.position.y + .28, A.z + .12, .8);  flame.lookAt(cam.position.x, flame.position.y, cam.position.z); }
  if (glow > .01 && f.pose) { if (aura.parent !== scene) scene.add(aura); aura.visible = true; aura.userData.tick(S.t, glow, cam, f.pose.x ?? 0, f.pose.y ?? 0, f.pose.z ?? 0); } else aura.visible = false;
  if (f.dawn) { const { r = 3, near = 1, hole = 0 } = f.dawn, u = dawn.material.uniforms; if (dawn.parent !== scene) scene.add(dawn); dawn.visible = r > .002 && hole < 1; u.uR.value = lerp(r, 3, near * near); u.uHole.value = hole * 1.5; if (f.pose) { hero.at('Head', A).y += .070; A.z += .06; } else A.set(...f.at); dawn.position.lerpVectors(A, cam.position, near * .86); dawn.quaternion.copy(cam.quaternion); } else if (dawn.parent === scene) dawn.visible = false;
  for (const id in relics) relics[id].visible = false;
  if (f.relic) { const id = f.relic === 'cycle' ? projects[S.relic].id : f.relic, g = relics[id], hold_ = S.relicIn ?? 1; if (g.parent !== scene) scene.add(g); g.visible = true; hero.at('RightHandMiddle1', A).lerp(hero.at('RightHand', D), .4); g.position.copy(A); const size_ = (f.relic === 'cycle' ? 1.12 : .8); let top = -9; for (const n of TIPS) top = Math.max(top, hero.at(n, D).y); g.position.y = top + .05 - g.userData.low * size_ + Math.sin(S.t * 1.3) * .012; // it floats clear of the fingers, whatever its shape
    g.rotation.set((f.relic === 'cycle' ? .08 : 0) + (g.userData.tilt ?? 0), f.relic === 'cycle' ? S.spin : Math.sin(S.t * .7) * .4, 0); g.scale.setScalar((f.relic === 'cycle' ? 1.12 : .8) * (f.relic === 'cycle' ? hold_ : 1)); g.userData.tick?.(S.t); }
  scene.traverseVisible((o) => { if (o.userData.face) { o.rotation.y = Math.atan2(cam.position.x - o.getWorldPosition(A).x, cam.position.z - A.z) - (o.parent?.rotation.y ?? 0); } });
  const full = r.k ?? 0, c = q.def.cut?.map((v) => v * (1 - full) * Math.min(1, S.vw / 900)); const at = f.pose ? new THREE.Vector3(f.pose.x ?? 0, (f.pose.y ?? 0) + (f.shadow < 1.1 ? f.at[1] : 1), f.pose.z ?? 0) : null; if (f.shadow && f.shadow < 1.1) at.set(...f.at);
  press.shot('p' + q.i, scene, cam, r, { shadow: f.shadow ? { at, r: f.shadow } : null, cut: c, frame: 0, open: q.open, tx: q.tx * (1 - full), ty: q.ty * (1 - full), shock: CALM ? 0 : f.shock ?? 0, wipe: f.wipe ?? 0, seed: q.i * 3.1, line: 1.0, dim: r.dim ?? 0, full: !!q.def.grow || q.id === 'cover' });
  if (q.id === 'cover' && !S.landed) { // where the name stands on the screen, for the opening to bring its own to
    const { size, base } = mast.userData, at = (x, y) => { A.set(x * size, base + y * size, 0).applyMatrix4(mast.matrixWorld).project(cam); return [r.x + (A.x + 1) / 2 * r.w, r.y + (1 - A.y) / 2 * r.h]; }, l = at(-1, .33), q_ = at(1, .33), u = at(0, .66), o = at(0, 0); /* one letter-height along it and up it, taken through its middle because it leans away */
    const X = [(q_[0] - l[0]) / 2, (q_[1] - l[1]) / 2], Y = [(o[0] - u[0]) / .66, (o[1] - u[1]) / .66]; S.mast = { o: [(l[0] + q_[0]) / 2 + Y[0] * .33, (l[1] + q_[1]) / 2 + Y[1] * .33], X, Y }; }
}

// the page obeys the hand at once; what is inside the pictures follows it, and comes to rest a moment later
const glide = (a, b, dt, far = .3) => a == null || CALM || Math.abs(b - a) > far ? b : a + (b - a) * (1 - Math.exp(-dt * 8)), ease = (k) => k * k * (3 - 2 * k), inOut = (k) => k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
// ── every frame ─────────────────────────────────────────────
let lenis, last = 0, acc = 0, n = 0, best = 99, region = '';
function frame(now) {
  requestAnimationFrame(frame); lenis?.raf(now); const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; if (!S.started && !Q.has('at')) return;
  S.t += dt * (CALM ? .35 : 1); shared.uTime.value = S.t; const y = S.y = Math.max(0, lenis ? lenis.scroll : scrollY); const e = 1 - Math.exp(-dt * 5); S.m.x += (S.aim.x - S.m.x) * e; S.m.y += (S.aim.y - S.m.y) * e;
  let here = secs[0]; press.begin();
  for (const s of secs) {
    s.p = s.pin ? clamp((y - s.top) / Math.max(1, s.h - S.vh), 0, 1) : clamp((y + S.vh - s.top) / (s.h + S.vh), 0, 1); s.on = y + S.vh > s.top && y < s.top + s.h; s.g = glide(s.on ? s.g : null, s.p, dt); if (y + S.vh * .5 >= s.top) here = s;
    const h = S.hold[s.id] ?? 0; if (s.el.dataset.hold) { const want = S.holding && s === S.target; S.hold[s.id] = clamp(h + (want ? dt / 1.9 : -dt / 1.2 * (s.keep ? 0 : 1)), 0, 1); if (S.hold[s.id] >= 1 && !s.keep) { s.keep = true; held(s); } }
    if (s.track && s.on) { s.dx = -ramp(s.p, .05, .95) * 0 - clamp((s.g - .03) / .94, 0, 1) * s.run; s.track.style.transform = `translate3d(${s.dx}px,0,0)`; }
    if (s.on) for (const el of s.steps) { let on = s.p >= +el.dataset.in && s.p < +el.dataset.out + (+el.dataset.out >= 1 ? 1 : 0); if (s.id === 'unmask') on = el.classList.contains('left') ? s.p >= .12 && S.burst < 1 : S.burst > REVEAL + (el.matches('.name') ? .45 : 1.5); /* his name comes with his face */ if (on !== el._on) { el._on = on; el.classList.toggle('on', on); if (el.dataset.voice === 'mask') S.asked = on ? performance.now() : 0; if (on) { audio.hit('ink', .35); speak(el); } } }
  }
  if (here.id !== region) { region = here.id; document.body.dataset.region = region; $$('#menu a').forEach((a) => a.classList.toggle('here', a.hash === '#' + region || (a.dataset.also ?? '').split(' ').includes(region))); }
  if (!(++S.tick_ % 6)) appear();
  const mx = { ...(MIX[region] ?? {}) }; mx.charge = S.holding ? .6 : 0; const bare = S.again || region === 'contact' || (region === 'unmask' && S.burst >= REVEAL); /* the iron orchestra stops with the mask */ if (bare) for (const k of ['drone', 'strings', 'drums', 'brass', 'choir']) mx[k] = 0; audio.finale(bare); audio.mix(mx);
  { const s = secs[S.wakeI], a = Math.max(S.hold.awaken ?? 0, ramp(s.p, .5, .78)); if (a > .75 && !S.woke) { S.woke = true; if (!s.keep) audio.hit('braam', .9); } if (a < .1) { S.woke = false; if (s.p < .3) s.keep = false; } }
  { // relics
    const s = secs.find((k) => k.id === 'relics'); const i = clamp(Math.floor((s.p - .04) / .134), 0, 6); const going = i !== S.relic; S.relicK = clamp((S.relicK ?? 1) + dt * (going ? -5.5 : 2.2), 0, 1); S.relicIn = ease(S.relicK); if (going && (S.relicK === 0 || !s.on)) { S.relic = i; if (s.on) audio.hit('lock', .5); } // one closes before the next opens
     S.spinV += ((CALM ? .1 : .55) - S.spinV) * (1 - Math.exp(-dt * 1.4)); S.spin += S.spinV * dt; if (s.on) $$('#relic-dots button').forEach((b, k) => b.classList.toggle('on', k === i)); }
  { // the mask comes off at its own pace. scrolling only tells him when
    const s = secs.find((k) => k.id === 'unmask'), was = S.burst, prev = S.unP ?? 0, SEEN = REVEAL + 2.9; S.unP = s.p; if (s.p < .12 || S.free || S.again) S.came = false; else if (prev <= .44) S.came = true; const told = S.free || !S.came || (S.asked && performance.now() - S.asked > (audio.on ? audio.length('mask') * 1000 + 250 : 4200)); /* the mask says who it is before it comes off; holding the button does not have to wait */
    if (((s.p > (S.again ? .18 : .44) && told) || s.keep) && S.burst < 0 && s.on) { S.burst = s.keep ? 1.6 : 0; S.wait = S.came; audio.hit('lock', .45); audio.hit('cloak', .35); }
    if (S.burst >= 0) S.burst += dt * (S.burst < REVEAL ? S.again ? 1.7 : s.p > .62 ? 1.25 : 1 : 1); if (was < REVEAL && S.burst >= REVEAL) audio.hit('braam', .6); 
    // and once it has begun, the page waits with him: going on is possible when the face behind it has been seen, going back always is
    if (S.free && lenis && !lenis.isScrolling) S.free = false; S.cap = s.on && !S.free && (S.burst < 0 ? s.p <= .44 || S.came : S.wait && S.burst < SEEN) ? s.top + (s.h - S.vh) * .80 : Infinity; S.cap = Math.min(S.cap, wait(performance.now()));
    if (lenis && lenis.targetScroll > S.cap + 1) lenis.scrollTo(S.cap, { lerp: CALM ? 1 : .085, programmatic: false });
    if (S.burst >= 0 && s.p < (S.again ? .10 : .30)) { S.burst = -1; s.keep = false; S.hold.unmask = 0; } }
  for (const q of shots) {
    const s = q.s, b = q.base; if (!b) continue; let r; const off = s.pin ? clamp(y - s.top, 0, Math.max(0, s.h - S.vh)) : 0, drift = s.pin || CALM ? 0 : ((b.y + b.h / 2 - y) / S.vh - .5) * -(+q.el.dataset.drift || 0) * 100;
    r = { x: b.x + (s.dx ?? 0), y: b.y + off - y - drift, w: b.w, h: b.h, k: 0 };
    if (q.def.grow) { const [a, c, d, g] = q.def.grow, k = ramp(s.g, a, c) * (1 - ramp(s.g, d, g) * (q.id === 'relics' || q.id === 'forge' ? 0 : 1)); r.x = lerp(r.x, 0, k); r.y = lerp(r.y, off + s.top - y, k); r.w = lerp(r.w, S.vw, k); r.h = lerp(r.h, S.vh, k); r.k = k; }
    if (q.id === 'cover') { const k = 1 - ramp(s.g, .62, 1); r.x = lerp(S.vw * .06, 0, k); r.y = off - y + lerp(S.vh * .08, 0, k); r.w = lerp(S.vw * .88, S.vw, k); r.h = lerp(S.vh * .84, S.vh, k); r.k = k; }
    const vis = r.y < S.vh + 20 && r.y + r.h > -20 && r.x < S.vw + 20 && r.x + r.w > -20; q.inside = vis; if (!vis) { q.g = q.born = null; if (q.live && Math.abs(r.y) > S.vh * 2.5) { press.release('p' + q.i); q.live = false; } continue; } q.live = true;
    const shown = r.y < S.vh * .86 && r.x < S.vw * .92; if (shown && !q.seen) { q.seen = true; gsap.to(q, { open: 1, duration: CALM ? .01 : 1.5, ease: 'power2.out' }); if (q.id !== 'cover') audio.hit('ink', .5, .8); }
    const over = S.px > r.x && S.px < r.x + r.w && S.py > r.y && S.py < r.y + r.h && !TOUCH; const gx = over ? ((S.px - r.x) / r.w - .5) * .5 : 0, gy = over ? ((S.py - r.y) / r.h - .5) * .5 : 0; q.tx += (gx - q.tx) * e; q.ty += (gy - q.ty) * e; if (q.k !== r.k) { q.k = r.k; q.el.style.setProperty('--k', r.k.toFixed(4)); }
    const p = q.g = s.pin && !s.track ? s.g : glide(q.g, s.track ? clamp(1 - (r.x + r.w) / (S.vw + r.w), 0, 1) : clamp(1 - (r.y + r.h) / (S.vh + r.h), 0, 1), dt); drawShot(q, r, p);
  }
  if (region === 'origin' && audio.on) { const st = Math.floor((S.t + shots.find((q) => q.id === 'walk').i * 3.3 - .3 / GAIT) / (.48 / GAIT)); if (st !== S.step) { S.step = st; audio.hit('step' + st % 4, .32); } }
  $('#bar').style.transform = `scaleX(${y / Math.max(1, S.H - S.vh)})`; cursor(e);
  // keep it smooth on whatever machine this is
  acc += dt * 1000; n++; best = Math.min(best, Math.max(4, dt * 1000)); if (n === 90) { const avg = acc / n; S.slow = (avg > 19 || (best < 10 && avg > 10.5 && tier < 2)) && !Q.has('at') && !document.hidden; S.crawl = avg > 30; acc = n = 0; best = 99; }
  if (S.slow && (S.crawl || Math.abs(lenis?.velocity ?? 0) < .05)) { S.slow = false; lower(); } // never change the grain while the page is moving
  if (Q.has('at') && ++S.f === 40) document.title = 'ready';
} S.f = 0;
const speak = (el) => { const v = el.dataset.voice; if (!v || S.jump) return; audio.say(v, el.matches('.say') ? el : $('.say', el) ?? el); listen(el, v); };
// the page waits for whoever is talking: it goes on moving until his card would leave the screen, and there it stays until the line is told. going back is always possible
const lines = [], heard = new Set(), hear = $('#hear');
function listen(el, v) { if (S.again || heard.has(v) || v === 'mask' || Q.has('at')) return; heard.add(v); const s = secs.find((k) => k.el.contains(el)); if (s.el.matches('.end')) return; lines.push({ v, el, s, from: performance.now(), quiet: 0 }); }
function stay(l) { const { s, el } = l, run = s.h - S.vh; if (l.v === 'name') return s.top + run * .80; if (s.track) return s.top + run * (.03 + .94 * clamp((el.getBoundingClientRect().left - s.track.getBoundingClientRect().left - S.vw * .03) / s.run, 0, 1)); if (el.matches('.step')) return s.top + run * (Math.min(+el.dataset.out, .97) - .008); if (s.pin) return s.top + run * .88; return el.getBoundingClientRect().top + S.y - S.vh * .12; }
function wait(now) { for (let i = lines.length; i--;) { const l = lines[i]; if (!audio.on) l.quiet ||= now; /* in silence, long enough to read it */ if (!l.s.on || S.y > stay(l) + S.vh * .4 /* the reader is already somewhere else: never pull anyone back */ || now - l.from > 22000 || (audio.on ? !audio.busy(l.v) : now - l.quiet > audio.length(l.v) * 480)) lines.splice(i, 1); }
  if (S.jump && now > S.jump) { S.jump = 0; for (const s of secs) if (s.on) for (const el of s.steps) if (el._on) speak(el); }
  if (!lines.length) { if (S.pushed) { S.pushed = false; hear.hidden = true; } if (S.next) { const f = S.next; S.next = null; f(); } return Infinity; } if (S.pushed && hear.hidden) hear.hidden = false; return Math.max(S.y, Math.min(...lines.map(stay))); }
function release(again) { if (again) for (const l of lines) heard.delete(l.v); lines.length = 0; S.next = null; audio.cut(again); }
hear.addEventListener('click', () => { const f = S.next; release(); S.next = f; });
const after = (s, p, duration) => { S.next = () => { const to = s.top + (s.h - S.vh) * p; if (s.on && to > lenis.targetScroll) lenis.scrollTo(to, { duration, easing: inOut }); }; }; // once he has finished speaking
function held(s) { if (s.id === 'awaken') { audio.hit('braam', 1); audio.hit('shatter', .5, .7); after(s, .80, 1.8); }
  if (s.id === 'gate') { audio.hit('gate', .9); audio.hit('braam', .5); after(s, .9, 2.8); } if (s.id === 'unmask') lenis?.scrollTo(s.top + (s.h - S.vh) * .68, { duration: 1.8, easing: inOut }); if (s.id === 'forge') { audio.hit('braam', .6); s.keep = false; S.hold.forge = 0; } }

// ── the reader's hand ───────────────────────────────────────────
const cur = $('#cursor'), C = { x: -200, y: -200 };
function cursor(e) { if (TOUCH) return; C.x += (S.px - C.x) * Math.min(1, e * 3.4); C.y += (S.py - C.y) * Math.min(1, e * 3.4); cur.style.transform = `translate3d(${C.x}px,${C.y}px,0)`; const s = secs.find((k) => k.on && k.el.dataset.hold && S.y >= k.top - 40 && S.y < k.top + k.h - S.vh * .6 && !k.keep && k.id === region), mode = S.link ? 'link' : s ? 'hold' : region === 'relics' ? 'turn' : ''; if (cur.dataset.mode !== mode) { cur.dataset.mode = mode; $('span', cur).textContent = mode === 'hold' ? s.el.dataset.hold : mode === 'turn' ? 'Turn it' : ''; } cur.style.setProperty('--h', S.hold[region] ?? 0); }
addEventListener('pointermove', (e) => { const dx = e.clientX - (S.px ?? e.clientX); S.px = e.clientX; S.py = e.clientY; S.aim.x = (e.clientX / S.vw - .5) * 2; S.aim.y = (e.clientY / S.vh - .5) * 2; S.link = !!e.target.closest?.('a,button'); if (S.drag) S.spinV += dx * .035; });
const press_ = (e) => { if (e.target.closest?.('a,button:not(.holdbtn)')) return; const s = secs.find((k) => k.id === region); if (s?.el.dataset.hold && !s.keep) { S.holding = true; S.target = s; audio.hit('heart', .8); } if (region === 'relics') S.drag = true; cur.classList.add('down'); };
const lift = () => { S.holding = S.drag = false; cur.classList.remove('down'); };
addEventListener('keydown', (e) => { // the keys glide like the wheel does
  if (!S.started || CALM || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('button,input') && e.key === ' ') return; const v = S.vh * .85, d = { ArrowDown: 130, ArrowUp: -130, PageDown: v, PageUp: -v, ' ': e.shiftKey ? -v : v, Home: -1e9, End: 1e9 }[e.key]; if (!d || lenis.isStopped) return;
  e.preventDefault(); if (e.key === 'End') { S.free = true; release(true); S.cap = Infinity; } if (d > 0 && lenis.targetScroll + d > S.cap && lines.length) S.pushed = true; lenis.scrollTo(Math.min(clamp(lenis.targetScroll + d, 0, lenis.limit), S.free ? 1e9 : S.cap ?? 1e9)); });
addEventListener('pointerdown', press_); addEventListener('pointerup', lift); addEventListener('pointercancel', lift); addEventListener('blur', lift);
$$('.holdbtn').forEach((b) => { b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!S.holding) press_({ target: b }); } }); b.addEventListener('keyup', lift); });
$$('#relic-dots button').forEach((b) => b.addEventListener('click', () => { const s = secs.find((k) => k.id === 'relics'); release(true); S.cap = Infinity; S.jump = performance.now() + 1350; lenis.scrollTo(s.top + (s.h - S.vh) * (.04 + (+b.dataset.go + .45) * .134), { duration: 1.3, easing: inOut }); }));
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const s = secs.find((k) => '#' + k.id === a.hash); if (!s) return; release(true); cover(() => lenis.scrollTo(s.el.matches('.end') ? lenis.limit : s.top + (s.pin ? (s.h - S.vh) * (s.id === 'cover' ? 0 : .12) : 0), { immediate: true, force: true })); }));
// the second reading: he knows that you know
$('.again').addEventListener('click', () => { S.again = true; /* nothing holds the reader this time, and the closing theme goes with them all the way */ const el = $('#cover .cap'); el.classList.remove('on'); el.dataset.voice = 'again'; words($('.say', el), 'Back so soon? Good. You know who I am now. Listen to what I was really telling you.'); setTimeout(() => { replay(); el.classList.add('on'); speak(el); }, CALM ? 200 : 1700); });
function replay() { audio.fresh(); heard.clear(); unseen = once(); unseen.forEach((k) => k.classList.remove('on')); for (const s of secs) { s.keep = false; S.hold[s.id] = 0; } S.burst = -1; S.woke = S.free = false; } // every door is shut again, and every line untold
$$('a,button').forEach((a) => a.addEventListener('pointerenter', () => audio.hit('tick', .3)));
const snd = $('#sound'); snd.addEventListener('click', async () => { if (audio.on) audio.mute(); else await audio.start(); snd.setAttribute('aria-pressed', audio.on); });
// a jump is a page turn: ink falls, the place changes, ink clears
const wipe = $('#wipe'); function cover(go) { if (CALM) return go(); audio.hit('cloak', .9); gsap.timeline().set(wipe, { display: 'block' }).fromTo(wipe, { '--a': 0, '--b': 0 }, { '--a': 1, duration: .55, ease: 'power3.in' }).add(go).to(wipe, { '--b': 1, duration: .7, ease: 'power3.out' }, '+=.12').set(wipe, { display: 'none' }); }

// ── opening ────────────────────────────────────────────────
// what appears once, when the reader reaches it. measured by hand: an observer cannot see a card that is still clipped to nothing
const once = () => $$('.cap:not(.step):not(#cover .cap):not(.trial .cap), .rise'); let unseen = once(); function appear() { if (S.started && unseen.length) unseen = unseen.filter((el) => { const r = el.getBoundingClientRect(), end = el.closest('.end'); if (!r.height || r.top > S.vh * (end ? .96 : .78) || r.bottom < S.vh * .08 || (end && end.getBoundingClientRect().bottom > S.vh * 1.35)) return true; el.classList.add('on'); speak(el); return false; }); }
// Draw every scene once behind the opening, so that nothing is compiled, uploaded or draped for the first time while the reader scrolls.
async function rehearse(tell) {
  const r = { x: -9999, y: 0, w: 320, h: 180, k: 0 }, next = () => new Promise((ok) => { const id = setTimeout(ok, 60); requestAnimationFrame(() => { clearTimeout(id); ok(); }); }); const draw = async (q, p) => { press.begin(); drawShot(q, r, p); press.settle(); await next(); }; // one picture to a frame: the opening is drawn by the same card
  { const props = new THREE.Scene(); props.add(hammer, flame, aura, dawn, ...Object.values(relics)); scenes.waste.add(hero.root); await press.warm([scenes.waste, props, ...Object.values(scenes).filter((s) => s !== scenes.waste)], cam, next); props.clear(); }
  for (const q of shots) { const id = q.s.id; await draw(q, .1); if (q.s.el.dataset.hold) { S.hold[id] = 1; await draw(q, .8); S.hold[id] = 0; } if (q.id === 'relics') { for (S.relic = 0; S.relic < 7; S.relic++) await draw(q, .5); S.relic = 0; } if (q.id === 'unmask') { for (S.burst of [2, 4]) await draw(q, .6); S.burst = -1; } press.release('p' + q.i); tell(1 / shots.length); await next(); }
  // then time the heaviest of them at full size, and settle on a quality this machine can hold before anyone is looking
  if (!Q.has('at')) for (;;) { const q = shots.find((k) => k.id === 'awaken'), R = { x: 0, y: 0, w: S.vw, h: S.vh, k: 1 }; const took = []; for (let i = 0; i < 7; i++) { const a = performance.now(); press.begin(); drawShot(q, R, .6); press.settle(); if (i > 1) took.push(performance.now() - a); await next(); } const t = took.sort((a, b) => a - b)[2]; S.cost = t; await next(); if (t < 12.5 || !lower()) break; }
  press.begin();
}
async function boot() {
  let done = 0, storm = null; const step = (k) => { done += k; if (storm) storm.load(done); else loaded(done); };
  await Promise.all([document.fonts.load('900 100px "Grenze Gotisch Variable"', 'SAHA'), document.fonts.load('600 20px Grenze')]); step(.05); storm = Q.has('at') ? null : await title(CALM).catch((e) => (console.warn(e), null)); step(.05); /* without it the page simply opens */
  let h, k, pic; [h, k, pic] = await Promise.all([loadHero().then((x) => (step(.45), x)), sets.loadKing().then((x) => (step(.1), x)), new THREE.TextureLoader().loadAsync('/portrait.webp').then((x) => (step(.1), x))]); hero = h; kingGeo = k;
  relics = sets.relics(); for (const id in relics) { const g = relics[id], b = new THREE.Box3(); let low = 0; for (let i = 0; i < 24; i++) { g.userData.tick?.(i * .7); g.updateMatrixWorld(true); low = Math.min(low, b.setFromObject(g, true).min.y); } g.userData.low = low; } // the lowest any part of it ever reaches
  hammer = sets.hammer(); flame = new THREE.Mesh(new THREE.PlaneGeometry(.55, .8).translate(0, .34, 0), sets.fireMat()); aura = sets.aura(); dawn = sets.dawn(); S.wakeI = secs.findIndex((s) => s.id === 'awaken'); secs.forEach((s, i) => { s.i = i; });
  scenes.waste = sets.waste(kingGeo); host = giants(); scenes.waste.add(host); scenes.citadel = sets.citadel(kingGeo); scenes.gate = sets.gate(); scenes.forge = sets.forge(hero.plate); scenes.throne = sets.throne(kingGeo); scenes.vault = sets.vault({}); scenes.vigil = sets.vigil(); scenes.unmask = sets.unmask(pic); scenes.fire = sets.waste(kingGeo, { sky: { col: 0x120604, sunCol: 0xff4a1c, cloud: .2 } });
  scenes.cover = sets.waste(kingGeo); mast = sets.masthead('SAHA'); mast.position.set(0, 1.72, -2.2); mast.scale.setScalar(2.5); scenes.cover.add(mast); step(.05);
  size(); await rehearse((k) => step(k * .2)); measure(); addEventListener('resize', () => { clearTimeout(S.rz); S.rz = setTimeout(size, 120); }); new ResizeObserver(() => measure()).observe(document.body);
  lenis = new Lenis({ lerp: CALM ? 1 : .085, wheelMultiplier: .9, syncTouch: true, touchMultiplier: 1.3, autoRaf: false, virtualScroll: (d) => { if (S.jump) S.jump = 1; if (d.deltaY > 0 && lines.length && lenis.targetScroll + d.deltaY > S.cap + 1) S.pushed = true; if (d.deltaY > 0 && S.cap < 1e9) d.deltaY = Math.max(0, Math.min(d.deltaY, S.cap - lenis.targetScroll)); if (!d.deltaY) { if (d.event.cancelable) d.event.preventDefault(); return false; } /* held: nothing may move the page, the browser included */ return true; } });
  if (Q.has('at')) { const [id, p] = Q.get('at').split(':'); const s = secs.find((x) => x.id === id); document.body.classList.add('in'); $('#opening').remove(); S.started = true; $$('.cap:not(.step), .rise').forEach((el) => el.classList.add('on')); const to = s.top + (s.pin ? (s.h - S.vh) : s.h) * +(p ?? 0); lenis.scrollTo(to, { immediate: true, force: true }); requestAnimationFrame(frame); return; }
  const show_ = storm ? await storm.formed() : false;
  history.scrollRestoration = 'manual'; scrollTo(0, 0); lenis.stop(); document.body.classList.add('ready'); requestAnimationFrame(frame); $('#enter').focus({ preventScroll: true });
  let gone = false; const enter = async (sound) => { if (gone) return; gone = true; if (sound) { audio.start(); snd.setAttribute('aria-pressed', 'true'); } const u = mast.material.uniforms.uShow; u.value = 0; const say = () => { const c = $('#cover .say'); c.closest('.cap').classList.add('on'); if (scrollY < S.vh) speak(c.closest('.cap')); }, live = () => { last = performance.now(); S.started = true; }, show = () => document.body.classList.add('in');
    if (show_ && !CALM) { const q = shots.find((k) => k.id === 'cover'); q.seen = true; q.open = 1; /* he is there before the dark lifts */ storm.play({ audio, wake: live, show, meet: () => { u.value = 1; }, land: () => { S.landed = true; lenis.start(); gsap.delayedCall(.5, say); }, where: () => S.mast }); return; }
    live(); show(); gsap.to('#opening', { opacity: 0, duration: .5, onComplete: () => { if (storm) storm.done(); else $('#opening').remove(); lenis.start(); gsap.to(u, { value: 1, duration: CALM ? .01 : 1.1 }); gsap.delayedCall(.9, say); } }); };
  $('#enter').addEventListener('click', () => enter(true)); $('#quiet').addEventListener('click', () => enter(false));
}
boot().catch((e) => { console.error(e); document.body.classList.add('plain'); });
