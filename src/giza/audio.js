// The score: the Egyptian desert track in public/Music loops underneath,
// with wind outside, fire crackle inside and small cues synthesised on top.
const TRACK = encodeURI('/Music/hitslab-egyptian-egypt-desert-music-502005.mp3');
const HIJAZ = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 261.63, 293.66];

let ctx = null, nodes = null, muted = true, track = null, meter = null, samples = null, peak = 0;

function build(c) {
  const out = c.createGain();
  out.gain.value = 0;
  const squash = c.createDynamicsCompressor();
  squash.threshold.value = -18; squash.ratio.value = 4;
  out.connect(squash).connect(c.destination);
  // listens to what actually reaches the speakers, for the live wave on the sound button
  meter = c.createAnalyser(); meter.fftSize = 512; samples = new Float32Array(meter.fftSize);
  squash.connect(meter);
  const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const gain = (v, to = out) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  const osc = (type, f, to, detune = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(); return o; };
  const hiss = (to) => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(); return s; };

  // the music: a looping media element routed through the mix so mute and fades apply to it
  const music = gain(0);
  track = new Audio(TRACK);
  track.loop = true; track.preload = 'auto'; track.crossOrigin = 'anonymous';
  c.createMediaElementSource(track).connect(music);

  const wind = gain(0);
  const windBp = filter('bandpass', 500, 0.7, wind);
  hiss(windBp);
  const gust = c.createOscillator(); gust.frequency.value = 0.13; const gustG = c.createGain(); gustG.gain.value = 260; gust.connect(gustG).connect(windBp.frequency); gust.start();

  const fire = gain(0);
  const fireHp = filter('highpass', 1800, 0.5, fire);
  const crackle = c.createBufferSource();
  const cb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
  const cd = cb.getChannelData(0);
  for (let i = 0; i < cd.length; i++) cd[i] = Math.random() < 0.0018 ? (Math.random() * 2 - 1) * 0.9 : (Math.random() * 2 - 1) * 0.03;
  crackle.buffer = cb; crackle.loop = true; crackle.connect(fireHp); crackle.start();

  const env = (t, peak, decay, to = out) => {
    const g = gain(0, to);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    return g;
  };
  return {
    out, music, wind, fire,
    // a soft plucked note from the mode, when a caption arrives
    pluck(step = 0) {
      const t = c.currentTime;
      const o = c.createOscillator(); o.type = 'triangle';
      o.frequency.value = HIJAZ[((step % HIJAZ.length) + HIJAZ.length) % HIJAZ.length] * 2;
      o.connect(env(t, 0.06, 1.6)); o.start(t); o.stop(t + 1.7);
    },
    whoosh(strength = 1) {
      const t = c.currentTime;
      const s = c.createBufferSource(); s.buffer = noise;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.35);
      s.connect(f).connect(env(t, 0.22 * strength, 0.6)); s.start(t); s.stop(t + 0.7);
    },
    rumble() {
      const t = c.currentTime;
      const s = c.createBufferSource(); s.buffer = noise;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140;
      s.connect(f).connect(env(t, 0.5, 2.2)); s.start(t); s.stop(t + 2.3);
    },
  };
}

export function startAudio(on) {
  muted = !on;
  if (!on) return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    nodes ??= build(ctx);
    ctx.resume();
    nodes.out.gain.setTargetAtTime(0.9, ctx.currentTime, 0.8);
    track?.play().catch(() => {});
  } catch { /* no audio on this device */ }
}

export function setMuted(m) {
  muted = m;
  if (!m) startAudio(true);
  if (!ctx || !nodes) return;
  nodes.out.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, m ? 0.05 : 0.3);
  // pause the track while muted so it does not run on silently
  if (m) setTimeout(() => { if (muted) track?.pause(); }, 300);
}
export const isMuted = () => muted;

// how loud it is right now, 0 to 1, measured against its own recent loudest so quiet passages still move
export function level() {
  if (!meter || muted) return 0;
  meter.getFloatTimeDomainData(samples);
  let sum = 0;
  for (const v of samples) sum += v * v;
  const rms = Math.sqrt(sum / samples.length);
  peak = Math.max(rms, peak * 0.995, 0.04);
  return rms / peak;
}

// called every frame with where we are
export function mixAudio({ region, power, fire, doors }) {
  if (!ctx || !nodes || muted) return;
  const t = ctx.currentTime;
  // the music sits a little lower inside the pyramid and swells with the power and at the summit
  nodes.music.gain.setTargetAtTime((region === 'inside' ? 0.5 : 0.62) + power * 0.15 + (region === 'summit' ? 0.12 : 0), t, 0.8);
  nodes.wind.gain.setTargetAtTime(region === 'inside' ? 0.015 : 0.16, t, 0.6);
  nodes.fire.gain.setTargetAtTime(region === 'inside' ? 0.08 * fire : 0.02, t, 0.3);
  if (doors) nodes.rumble();
}
export const sfx = {
  pluck: (n) => { if (nodes && !muted) nodes.pluck(n); },
  whoosh: (k) => { if (nodes && !muted) nodes.whoosh(k); },
  rumble: () => { if (nodes && !muted) nodes.rumble(); },
};
