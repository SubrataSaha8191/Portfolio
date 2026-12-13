// The score, synthesised in the browser so there is nothing to download or license.
// One number drives it: intensity 0..1. Layers join as it rises.
// To use your own music instead, put the file in /public/audio and set TRACK.
const TRACK = null; // e.g. '/audio/theme.mp3'

const BEAT = 60 / 92;
const STEP = BEAT / 4;
const SCALE = [146.83, 155.56, 196, 220, 233.08, 293.66]; // D, the "in" scale
const RIFF = [0, 3, 2, 3, 4, 3, 2, 1, 0, 3, 5, 3, 4, 2, 1, 2];
const smooth = (a, b, v) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// the instruments, on any audio context (the live one, or an offline one for testing)
export function build(ctx) {
  const out = ctx.createGain();
  const squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -16;
  squash.ratio.value = 5;
  out.connect(squash).connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const gain = (value, to = out) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
  const filter = (type, freq, q, to) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f; };
  const osc = (type, freq, to, detune = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune; o.connect(to); o.start(); return o; };
  const hiss = (to) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(); return s; };

  // sustained layers
  const drone = gain(0);
  const droneLp = filter('lowpass', 180, 2, drone);
  osc('sawtooth', 73.42, droneLp, -7);
  osc('sawtooth', 73.42, droneLp, 7);
  osc('sine', 36.71, droneLp);
  const pad = gain(0);
  for (const f of [146.83, 220, 293.66]) { osc('triangle', f, pad, -5); osc('triangle', f, pad, 6); }
  const choir = gain(0);
  const throat = filter('bandpass', 850, 3, choir);
  for (const f of [293.66, 440, 587.33, 622.25]) osc('sawtooth', f, throat, (f % 7) - 3);
  const riser = gain(0);
  const riserBp = filter('bandpass', 300, 5, riser);
  hiss(riserBp);

  // a short note that shapes itself and cleans up
  const env = (t, peak, decay, to = out) => {
    const g = gain(0, to);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    return g;
  };
  const tone = (t, type, from, to, decay, peak, slide = decay) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + slide);
    o.connect(env(t, peak, decay));
    o.start(t);
    o.stop(t + decay + 0.05);
  };
  const burst = (t, type, from, to, decay, peak) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = filter(type, from, 1.2, env(t, peak, decay));
    f.frequency.exponentialRampToValueAtTime(to, t + decay);
    s.connect(f);
    s.start(t);
    s.stop(t + decay + 0.05);
  };
  const taiko = (t, power) => { tone(t, 'sine', 140, 45, 0.55, 0.55 * power, 0.14); burst(t, 'lowpass', 900, 120, 0.18, 0.3 * power); };

  let level = 0, step = 0, when = 0;
  const to = (param, value, t, lag = 0.5) => param.setTargetAtTime(value, t, lag);

  return {
    out,
    level(i, t = ctx.currentTime) {
      level = i;
      to(drone.gain, 0.07 + i * 0.07, t);
      to(droneLp.frequency, 140 + i * i * 900, t);
      to(pad.gain, smooth(0.15, 0.6, i) * 0.028, t);
      to(choir.gain, smooth(0.6, 0.95, i) * 0.06, t);
    },
    tension(v, t = ctx.currentTime) {
      to(riser.gain, v * v * 0.4, t, 0.08);
      to(riserBp.frequency, 300 + v * 3200, t, 0.1);
    },
    // the accent on a cut
    hit(t = ctx.currentTime) {
      tone(t, 'sine', 110, 30, 1.4, 0.7, 0.5);
      burst(t, 'bandpass', 250, 3800, 0.55, 0.35);
      burst(t, 'lowpass', 2400, 90, 1.1, 0.3);
    },
    // write every note that falls before `until`
    play(until) {
      if (when < ctx.currentTime) when = ctx.currentTime + 0.05;
      for (; when < until; when += STEP, step = (step + 1) % 64) {
        const s = step % 16, i = level;
        // heartbeat while it is quiet, war drums as it climbs
        if (i < 0.4 && (s === 0 || s === 3)) tone(when, 'sine', 70, 38, 0.3, s ? 0.2 : 0.34, 0.1);
        if (i >= 0.4 && s === 0) taiko(when, 0.6 + i * 0.4);
        if (i >= 0.55 && s === 8) taiko(when, 0.7);
        if (i >= 0.68 && (s === 6 || s === 11)) taiko(when, 0.45);
        if (i >= 0.86 && (s === 3 || s === 14 || s === 15)) taiko(when, 0.35);
        if (i >= 0.72) burst(when, 'highpass', 6000, 7000, 0.05, s % 4 === 0 ? 0.09 : 0.045);
        // plucked ostinato
        if (i >= 0.3 && (s % 2 === 0 || i >= 0.82)) {
          const note = SCALE[RIFF[(i >= 0.82 ? step : step >> 1) % 16]];
          tone(when, 'triangle', note * (i >= 0.75 ? 4 : 2), note * (i >= 0.75 ? 4 : 2) * 0.995, 0.34, 0.05 + i * 0.05);
        }
      }
    },
  };
}

let ctx, band, track, timer, muted = false, wanted = 0.15, strain = 0;
const listeners = new Set();
const tell = () => listeners.forEach((f) => f());
const volume = () => (muted ? 0 : 0.7);

function unlock() {
  if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return; }
  const Audio_ = window.AudioContext || window.webkitAudioContext;
  if (!Audio_) return;
  ctx = new Audio_();
  if (TRACK) {
    track = new Audio(TRACK);
    track.loop = true;
    track.play().catch(() => {});
  }
  band = build(ctx);
  band.out.gain.setValueAtTime(0, ctx.currentTime);
  band.out.gain.linearRampToValueAtTime(volume(), ctx.currentTime + 1.5);
  if (!track) {
    band.level(wanted);
    timer = setInterval(() => { if (!muted) band.play(ctx.currentTime + 0.2); }, 60);
  }
  tell();
}

export const score = {
  get on() { return Boolean(ctx) && !muted; },
  subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
  set(i) {
    wanted = Math.min(Math.max(i, 0), 1);
    if (track) track.volume = muted ? 0 : 0.25 + wanted * 0.75;
    else band?.level(wanted);
  },
  tension(v) {
    if (Math.abs(v - strain) < 0.01) return;
    strain = v;
    band?.tension(v);
  },
  hit() { if (ctx && !muted) band.hit(); },
  toggle() {
    if (!ctx) { muted = false; unlock(); return; }
    muted = !muted;
    band.out.gain.setTargetAtTime(volume(), ctx.currentTime, 0.15);
    if (track) track.volume = muted ? 0 : 0.25 + wanted * 0.75;
    tell();
  },
  // browsers only allow sound after a click, tap or key press
  arm() {
    const first = (e) => { if (!e.target.closest?.('.sound')) unlock(); };
    const hidden = () => { if (!ctx) return; if (document.hidden) { ctx.suspend(); track?.pause(); } else { ctx.resume(); track?.play().catch(() => {}); } };
    window.addEventListener('pointerdown', first);
    window.addEventListener('keydown', first);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pointerdown', first);
      window.removeEventListener('keydown', first);
      document.removeEventListener('visibilitychange', hidden);
      clearInterval(timer);
      ctx?.close();
      track?.pause();
      ctx = band = track = undefined;
    };
  },
};
