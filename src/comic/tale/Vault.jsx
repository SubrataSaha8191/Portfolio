import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { createVault } from './vault';
import { DPR, paint } from './engine';
import { score } from '../score';

const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);

// seal positions on the wall, in metres: for wide screens, then tall ones
export default function Vault({ body, items, at, found, onReveal, live, title, hint, tone, fire, wash, mood, children }) {
  const root = useRef(null);
  const api = useRef(null);
  const reveal = useRef(onReveal);
  reveal.current = onReveal;

  useEffect(() => {
    const el = root.current;
    if (!body) return undefined;
    const stage = el.querySelector('.reel-stage');
    const canvas = el.querySelector('canvas');
    const cut = el.querySelector('.reel-cut');
    const labels = [...el.querySelectorAll('.mark')];
    const narrow = window.innerWidth / window.innerHeight < 0.9;
    const seals = items.map((it) => { const [x, y] = narrow ? it.tall : it.wide; return { x, y, mark: it.mark }; });
    const set = createVault(body, seals, { tone, fire, onStrike: () => score.hit(), onBreak: (i) => reveal.current(i) });
    api.current = set;

    const size = () => {
      const dpr = DPR();
      const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    };
    size();
    const observer = new ResizeObserver(size);
    observer.observe(stage);

    let last = 0, mx = 0, my = 0;
    const mouse = { x: 0, y: 0, known: false };
    const move = (e) => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.known = true; } };
    const click = (e) => {
      if (e.target.closest('a, button, .card')) return;
      const r = stage.getBoundingClientRect();
      set.hit({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 });
    };
    window.addEventListener('pointermove', move);
    stage.addEventListener('click', click);

    const v = new (set.camera.position.constructor)();
    const tick = (time) => {
      const dt = clamp(time - last, 0.001, 0.05);
      last = time;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const still = Boolean(live.current?.live?.still);
      const p = clamp(-r.top / Math.max(r.height - window.innerHeight, 1));
      const tx = still ? 0 : mouse.known ? (mouse.x / window.innerWidth) * 2 - 1 : Math.sin(time * 0.3) * 0.25;
      const ty = still ? 0 : mouse.known ? (mouse.y / window.innerHeight) * 2 - 1 : 0;
      mx += (tx - mx) * 0.06;
      my += (ty - my) * 0.06;
      cut.style.opacity = clamp(1 - (p * (r.height - window.innerHeight)) / (window.innerHeight * 0.35) + Math.max(r.top, 0) / window.innerHeight).toFixed(3);
      if (r.top <= window.innerHeight * 0.5 && r.bottom >= window.innerHeight * 0.5) score.set(mood[0] + (mood[1] - mood[0]) * p);
      const env = { time, dt, p, mx, my, dpr: DPR() };
      set.update(env);
      paint(set, canvas, env);
      // names ride under their discs
      labels.forEach((label, i) => {
        v.set(seals[i].x, seals[i].y - 1.02, 0.4).project(set.camera);
        label.style.left = `${((v.x + 1) / 2) * 100}%`;
        label.style.top = `${((1 - v.y) / 2) * 100}%`;
      });
    };
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      observer.disconnect();
      window.removeEventListener('pointermove', move);
      stage.removeEventListener('click', click);
      api.current = null;
    };
  }, [body, items, live, tone, fire, mood]);

  return (
    <div ref={root} className="reel vault" style={{ height: '260svh' }}>
      <div className="reel-stage">
        <canvas className="reel-main" role="img" aria-label={`${title}. A sealed stone wall; strike a seal to break it open.`} />
        <h2 className="vault-title">{title}</h2>
        <p className="vault-hint">{hint} <b>{found.length} / {items.length}</b></p>
        <ul className="marks">
          {items.map((it, i) => (
            <li key={it.title}>
              <button type="button" className={`mark${found.includes(i) ? ' found' : ''}${at === i ? ' open' : ''}`} onClick={() => api.current?.open(i)}>
                <i lang="ja" aria-hidden="true">{it.mark}</i>{it.title}
              </button>
            </li>
          ))}
        </ul>
        {children}
        <div className="reel-cut" style={{ '--wash': wash }} aria-hidden="true" />
      </div>
    </div>
  );
}
