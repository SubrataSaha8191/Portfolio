import { useEffect, useRef } from 'react';
import { level } from './audio';

// The sound switch is a living wave: it swells and settles with the music, and lies flat when the sound is off.
const W = 46, H = 22, POINTS = 46;
const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// a wave pinned flat at both ends, tallest in the middle
const trace = (amp, phase) => {
  let d = '';
  for (let i = 0; i <= POINTS; i++) {
    const k = i / POINTS, x = k * W;
    const y = H / 2 + Math.sin(k * Math.PI * 5 - phase) * Math.sin(k * Math.PI) * amp * (H / 2 - 1.5);
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(2)}`;
  }
  return d;
};

export default function SoundWave({ on, onClick }) {
  const path = useRef(null);
  useEffect(() => {
    const line = path.current;
    if (still) { line.setAttribute('d', trace(on ? 0.6 : 0, 0)); return undefined; }
    let raf, amp = 0, phase = 0, last = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const want = on ? 0.18 + level() * 0.82 : 0;
      amp += (want - amp) * (1 - Math.exp(-dt * (want > amp ? 22 : 8))); // quick to rise, slower to fall
      phase += dt * (5 + amp * 9);
      line.setAttribute('d', trace(amp, phase));
      if (on || amp > 0.005) raf = requestAnimationFrame(tick); // once flat and off, stop drawing
      else line.setAttribute('d', trace(0, 0));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return (
    <button type="button" className="sound" aria-pressed={on} aria-label="Sound" title={on ? 'Sound on' : 'Sound off'} onClick={onClick}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><path ref={path} d={trace(0, 0)} /></svg>
    </button>
  );
}
