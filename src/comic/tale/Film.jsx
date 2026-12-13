import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { DPR, paint } from './engine';
import { SETS } from './sets';
import { score } from '../score';

// One continuous sequence: the screen stays put while scrolling plays the shots through it.
// A shot's `frame` is a list of [progress, corners] saying how the inked panel is cut on the page.
export const FULL = [-1, -1, 101, -1, 101, 101, -1, 101];
const CUT = 0.17; // screens of scroll a cut takes on each side

const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const ease = (t) => t * t * (3 - 2 * t);

function corners(keys, p) {
  if (!keys) return FULL;
  let i = 0;
  while (i < keys.length - 1 && p > keys[i + 1][0]) i++;
  const [a, from] = keys[i];
  const [b, to] = keys[i + 1] ?? keys[i];
  const t = b > a ? ease(clamp((p - a) / (b - a))) : 0;
  return from.map((v, n) => v + (to[n] - v) * t);
}

export default function Film({ shots, captions = [], mood = [0.2, 1], live, label, body, children }) {
  const root = useRef(null);

  useEffect(() => {
    const el = root.current;
    if (!body) return undefined;
    const over = el.querySelector('.reel-hero');
    const q = (s) => el.querySelector(s);
    const stage = q('.reel-stage');
    const main = q('.reel-main');
    const mask = q('.reel-mask path');
    const edge = q('.reel-mask polygon');
    const cut = q('.reel-cut');
    const insets = [...el.querySelectorAll('.reel-inset')];
    const titles = [...el.querySelectorAll('.reel-title')];
    const cards = [...el.querySelectorAll('.reel-card')].map((card) => ({ card, words: [...card.querySelectorAll('.say span')], lit: -1 }));
    const total = shots.reduce((n, s) => n + s.len, 0);
    const starts = shots.map((_, i) => shots.slice(0, i).reduce((n, s) => n + s.len, 0));
    const art = shots.map((s) => SETS[s.set](body));
    let mx = 0, my = 0, hold = 0, last = 0, shot = -1, drawn = '';
    const mouse = { x: 0, y: 0, known: false };

    const size = () => {
      const dpr = DPR();
      for (const c of el.querySelectorAll('canvas')) {
        const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      }
      drawn = '';
    };
    size();
    const resize = new ResizeObserver(size);
    resize.observe(stage);
    const move = (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.known = true; };
    window.addEventListener('pointermove', move);

    const tick = (time) => {
      const dt = clamp(time - last, 0.001, 0.05);
      last = time;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const state = live.current?.live;
      const still = Boolean(state?.still);
      const u = clamp(-r.top / Math.max(r.height - window.innerHeight, 1)) * total;
      let i = 0;
      while (i < shots.length - 1 && u >= starts[i + 1]) i++;
      const now = shots[i];
      const p = clamp((u - starts[i]) / now.len);

      const tx = still ? 0 : mouse.known ? (mouse.x / window.innerWidth) * 2 - 1 : Math.sin(time * 0.35) * 0.3;
      const ty = still ? 0 : mouse.known ? (mouse.y / window.innerHeight) * 2 - 1 : 0;
      mx += (tx - mx) * 0.07;
      my += (ty - my) * 0.07;
      hold += ((state?.charge ?? 0) - hold) * 0.25;
      stage.style.setProperty('--mx', mx.toFixed(4));
      stage.style.setProperty('--my', my.toFixed(4));

      // the panel's four corners, leaning with the mouse while there is paper around them
      const c = corners(now.frame, p);
      const room = clamp((c[0] + 1) / 8);
      const lean = [mx * 1.1 + my * 0.5, my * 1.6 + mx * 0.9, mx * 1.1 - my * 0.5, my * 1.6 - mx * 0.9, mx * 1.1 + my * 0.5, my * 1.6 + mx * 0.5, mx * 1.1 - my * 0.5, my * 1.6 - mx * 0.5];
      const pts = c.map((v, n) => (v + lean[n] * room).toFixed(2));
      const poly = `${pts[0]},${pts[1]} ${pts[2]},${pts[3]} ${pts[4]},${pts[5]} ${pts[6]},${pts[7]}`;
      mask.setAttribute('d', `M-5-5H105V105H-5Z M${poly.replaceAll(' ', ' L')}Z`);
      edge.setAttribute('points', poly);

      if (i !== shot) {
        if (shot >= 0 && r.top <= 0) score.hit();
        shot = i;
        if (now.badge) stage.dataset.badge = now.badge; else delete stage.dataset.badge;
      }
      score.set(mood[0] + (mood[1] - mood[0]) * (u / total));

      stage.classList.toggle('is-moving', u > 0.45);

      // cuts: both sides of a boundary wash to the same colour, so one shot becomes the next
      const before = i > 0 ? 1 - (u - starts[i]) / CUT : 0;
      const after = i < shots.length - 1 ? 1 - (starts[i + 1] - u) / CUT : 0;
      // the last shot can fade to a flat colour, so the next section starts from it
      const out = i === shots.length - 1 && now.out ? 1 - (total - u) / CUT : 0;
      const wash = clamp(Math.max(before, after, out));
      cut.style.opacity = wash.toFixed(3);
      if (wash > 0) cut.style.setProperty('--wash', out > Math.max(before, after) ? now.out : shots[before > after ? i - 1 : i].wash);

      for (const t of titles) t.classList.toggle('is-on', +t.dataset.shot === i && p >= +t.dataset.from);
      for (const c2 of cards) {
        const { card } = c2;
        const t = (u - card.dataset.at) / (card.dataset.to - card.dataset.at);
        card.classList.toggle('is-on', t >= 0 && t <= 1);
        const lit = still ? c2.words.length : Math.round(clamp(t * 1.7) * c2.words.length);
        if (lit !== c2.lit) { c2.lit = lit; c2.words.forEach((w, n) => w.classList.toggle('read', n < lit)); }
      }

      // with reduced motion nothing moves on its own, so redraw only when the page does
      const key = `${i}:${p.toFixed(3)}:${hold.toFixed(2)}`;
      if (still && key === drawn) return;
      drawn = key;
      const env = { time: still ? 1 : time, dt: still ? 0 : dt, p, mx, my, hold, dpr: DPR() };
      art[i].update(env);
      paint(art[i], main, env);
      // while there is paper round the panel, he may stand outside its edges
      const breakout = now.breakout && room > 0.4 && p >= now.breakout[0] && p <= now.breakout[1];
      over.style.opacity = breakout ? 1 : 0;
      if (breakout) paint(art[i], over, env, { heroOnly: true });
      for (const box of insets) {
        const on = +box.dataset.shot === i && p >= +box.dataset.from && p <= +box.dataset.to;
        box.classList.toggle('is-on', on);
        if (on) paint(art[i], box.firstChild, env, { view: box.dataset.view });
      }
    };
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      resize.disconnect();
      window.removeEventListener('pointermove', move);
    };
  }, [shots, mood, live, body]);

  const length = shots.reduce((n, s) => n + s.len, 0);
  return (
    <div ref={root} className="reel" style={{ height: `calc(${length + 1} * 100svh)` }}>
      <div className="reel-stage">
        <canvas className="reel-main" role="img" aria-label={label} />
        <svg className="reel-mask" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path fillRule="evenodd" />
          <polygon />
        </svg>
        <canvas className="reel-hero" aria-hidden="true" />
        {shots.flatMap((s, i) => (s.insets ?? []).map(([view, where, from, to]) => (
          <div key={`${i}${view}`} className={`reel-inset ${where}`} data-shot={i} data-view={view} data-from={from} data-to={to}><canvas aria-hidden="true" /></div>
        )))}
        <div className="reel-cut" aria-hidden="true" />
        {shots.map((s, i) => s.title && (
          <div key={s.set} className="reel-title" data-shot={i} data-from={s.title.from}>
            <h2>{s.title.lines.map((l) => <span key={l}>{l}</span>)}</h2>
            <p>{s.title.sub}</p>
          </div>
        ))}
        {captions.map((c) => (
          <div key={c.at} className={`reel-card ${c.where}`} data-at={c.at} data-to={c.to}>{c.body}</div>
        ))}
        {children}
      </div>
    </div>
  );
}
