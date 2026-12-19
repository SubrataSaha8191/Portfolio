// Five stems of one score, mixed by where the reader is; a narrator who is never cut off mid-sentence.
import TIMES from './voice-times.json';
const LOOP = 64, FINALE = 64 * 60 / 74, PAD = .1, stems = ['drone', 'strings', 'drums', 'brass', 'choir'], beds = ['wind', 'fire', 'charge'], shots = ['step0', 'step1', 'step2', 'step3', 'cloak', 'strike', 'gate', 'lock', 'ink', 'tick', 'shatter', 'braam', 'heart'];
let ctx, master, score, fx, on = false; const buf = {}, g = {}, said = new Set(); let voice = null, last = null, tune = null; let swell = null, speaking = null, cur = null, queue = []; let turn = 0; const voices = new Map();
const voiceOf = (n) => { if (!voices.has(n)) voices.set(n, fetch(`/audio/voice/${n}.mp3`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b))); return voices.get(n); };
const stopVoice = (fade) => { const old = voice; if (!old) return; old.v.gain.setTargetAtTime(0, ctx.currentTime, fade); setTimeout(() => { try { old.s.stop(); } catch {} }, 500); };

const load = (n) => fetch(`/audio/${n}.mp3`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b));
export const audio = {
  get on() { return on; },
  async start() {
    if (ctx) { on = true; ctx.resume(); master.gain.setTargetAtTime(1, ctx.currentTime, .2); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)(); on = true; master = ctx.createGain(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 8; master.connect(lim).connect(ctx.destination);
    score = ctx.createGain(); fx = ctx.createGain(); score.connect(master); fx.connect(master); fx.gain.value = .8;
    (async () => { for (const n of Object.keys(TIMES)) await voiceOf(n).catch(() => voices.delete(n)); })(); /* the whole story is fetched in the background, in the order it is told */
    Promise.all(shots.map((n) => load('sfx/' + n).then((b) => { buf[n] = b; }).catch(() => {})));
    const t0 = ctx.currentTime + .1; const bs = await Promise.all([...stems, ...beds].map((n) => load(n).catch(() => null)));
    const at = Math.max(t0, ctx.currentTime + .05); [...stems, ...beds].forEach((n, i) => { if (!bs[i]) return; const s = ctx.createBufferSource(); s.buffer = bs[i]; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + (i < 5 ? LOOP : bs[i].duration - PAD * 2); g[n] = ctx.createGain(); g[n].gain.value = 0; s.connect(g[n]).connect(i < 5 ? score : fx); s.start(at, PAD); });
  },
  mute() { on = false; if (ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, .05); setTimeout(() => { if (!on) ctx.suspend(); }, 400); } },
  // the closing theme is not a layer of the march: it begins at its first note when the face is seen, and begins again if the reader comes back to it
  finale(want) { if (!on || !ctx) return; if (want && !last) { last = { src: null, v: ctx.createGain(), off: 0 }; const me = last; me.v.gain.value = 0; me.v.connect(score); (tune ??= load('finale')).then((b) => { if (last !== me) return; const s = me.src = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + FINALE; s.connect(me.v); s.start(0, PAD); me.v.gain.setTargetAtTime(.95, ctx.currentTime, .35); }).catch(() => { tune = null; }); }
    else if (!want && last) { const me = last; last = null; me.v.gain.setTargetAtTime(0, ctx.currentTime, .7); setTimeout(() => me.src?.stop(), 4000); } },
  mix(levels) { if (!on || !ctx) return; for (const n in g) g[n].gain.setTargetAtTime(levels[n] ?? 0, ctx.currentTime, n === 'charge' ? .12 : 1.1); },
  hit(n, vol = 1, rate = 1) { if (!on || !buf[n] || ctx.state !== 'running') return; const s = ctx.createBufferSource(); s.buffer = buf[n]; s.playbackRate.value = rate; const v = ctx.createGain(); v.gain.value = vol; s.connect(v).connect(fx); s.start(); },
  // paper, made here rather than fetched: it has to be ready the moment the reader enters
  flick(vol = .5, rate = 1) { if (!on || !ctx) return; if (!buf.paper) { const n = ctx.sampleRate * .16 | 0, b = buf.paper = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let lo = 0; for (let i = 0; i < n; i++) { const t = i / n; lo += (Math.random() * 2 - 1 - lo) * (.25 + .5 * t); d[i] = lo * (Math.exp(-t * 7) * Math.min(1, t * 30) + .9 * Math.exp(-(((t - .55) / .07) ** 2))) * .8; } }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = buf.paper; s.playbackRate.value = rate; f.type = 'bandpass'; f.frequency.value = 2100 * rate; f.Q.value = .6; v.gain.value = vol; p.pan.value = Math.random() * .8 - .4; s.connect(f).connect(v).connect(p).connect(fx); s.start(); },
  // a low swell under the pages, cut dead when the name lands
  rise(len) { if (!on || !ctx) return; const t = ctx.currentTime, v = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(90, t); f.frequency.exponentialRampToValueAtTime(900, t + len); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(.34, t + len); v.gain.linearRampToValueAtTime(0, t + len + .12); for (const [a, b] of [[36.7, 55], [36.9, 55.4], [73.4, 110]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); o.connect(f); o.start(t); o.stop(t + len + .2); } f.connect(v).connect(fx); swell = v; },
  hush() { if (swell) { swell.gain.cancelScheduledValues(ctx.currentTime); swell.gain.setTargetAtTime(0, ctx.currentTime, .04); swell = null; } },
  length: (name) => TIMES[name] ?? 4,
  /** is this line being told, or waiting its turn? */
  now: () => speaking ? { name: speaking, el: cur } : null,
  /** the reader has left the line that is being told, and has come to another that is waiting: go with the reader. the one left behind is told again when they come back */
  follow(onscreen) { const q = queue.find((x) => onscreen(x[1])); if (!speaking || !q) return; said.delete(speaking); stopVoice(.12); speaking = null; turn++; queue = queue.filter((x) => x !== q); document.querySelectorAll('.speaking').forEach((e) => e.classList.remove('speaking')); score.gain.setTargetAtTime(1, ctx.currentTime, .8); audio.say(...q); },
  busy: (name) => on && (speaking === name || queue.some((q) => q[0] === name)),
  /** everything may be told once more */
  fresh() { said.clear(); },
  /** stop talking. again: the lines that were lost may be told another time */
  cut(again) { if (again) { said.delete(speaking); } queue = []; if (!speaking) return; stopVoice(.06); speaking = null; turn++; score.gain.setTargetAtTime(1, ctx.currentTime, .8); document.querySelectorAll('.speaking').forEach((e) => { e.querySelectorAll('.w').forEach((w) => w.classList.add('lit')); e.classList.remove('speaking'); }); },
  // one line at a time: a new line waits for the last. a line is a picture of sound that is fetched whole and played from memory, and nothing it can do (a slow network, a stalled download) is allowed to leave the narrator stuck
  say(name, el) {
    if (!name || said.has(name)) return; if (!on) { return; } if (speaking) { if (name !== 'mask' && name !== 'name') { if (!queue.some((q) => q[0] === name)) { queue.push([name, el]); if (queue.length > 2) queue.shift(); } return; } stopVoice(.08); speaking = null; queue = []; document.querySelectorAll('.speaking').forEach((e) => e.classList.remove('speaking')); /* these two wait for nobody */ } said.add(name);
    speaking = name; cur = el; const mine = ++turn, len = TIMES[name] ?? 4; score.gain.setTargetAtTime(.26, ctx.currentTime, .25); const words = el ? [...el.querySelectorAll('.w')] : []; el?.classList.add('speaking'); let t0 = 0;
    const tick = () => { if (turn !== mine) return; const k = t0 ? (ctx.currentTime - t0) / (len - .25) : 0; words.forEach((w, i) => w.classList.toggle('lit', i / words.length < k)); document.querySelectorAll('#sub .w').forEach((w, i, all) => w.classList.toggle('lit', i / all.length < k)); requestAnimationFrame(tick); }; tick();
    const done = () => { if (turn !== mine) return; speaking = null; turn++; words.forEach((w) => w.classList.add('lit')); el?.classList.remove('speaking'); score.gain.setTargetAtTime(1, ctx.currentTime, .8); while (queue.length && !speaking) { const q = queue.shift(); if (q[1]?.isConnected && q[1].closest('.on')) audio.say(...q); } };
    voiceOf(name).then((b) => { if (turn !== mine) return; const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = b; s.connect(v).connect(master); voice = { s, v }; s.onended = done; t0 = ctx.currentTime; s.start(); }).catch(() => { voices.delete(name); done(); });
    setTimeout(done, (len + 5) * 1000); // whatever happens, the next line gets its turn
  },
};
