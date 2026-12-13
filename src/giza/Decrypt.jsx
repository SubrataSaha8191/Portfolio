import { useEffect, useRef } from 'react';

// Text that is deciphered in front of you: every letter starts as a hieroglyph, flickers through
// other signs and settles into plain English, left to right. The English is always the real text.
const SIGNS = [...'𓀀𓁐𓂀𓃭𓄿𓅓𓆣𓇋𓈖𓉐𓊪𓋹𓌳𓍯𓎛𓏏𓁹𓆓𓂝𓃀𓊽𓋴𓌀𓐍'];
const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Decrypt({ text, play = true, delay = 0, per = 55, flicker = 420, className = '', as: Tag = 'span' }) {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const cells = [...root.querySelectorAll('.dc')];
    const set = (c, done) => c.classList.toggle('read', done);
    if (!play) { cells.forEach((c) => set(c, false)); return undefined; }
    if (still) { cells.forEach((c) => set(c, true)); return undefined; }
    let raf = 0;
    const t0 = performance.now() + delay;
    const tick = (now) => {
      const t = now - t0;
      let left = 0;
      cells.forEach((c, i) => {
        const at = i * per + flicker;
        if (t >= at) { if (!c.classList.contains('read')) set(c, true); return; }
        left++;
        if (t > i * per * 0.35 && Math.random() < 0.35) c.lastChild.textContent = SIGNS[(Math.random() * SIGNS.length) | 0];
        c.classList.toggle('lit', t > i * per * 0.35);
      });
      if (left) raf = requestAnimationFrame(tick);
    };
    cells.forEach((c) => { set(c, false); c.classList.remove('lit'); });
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, play, delay, per, flicker]);

  return (
    <Tag ref={ref} className={`decrypt ${className}`} aria-label={text}>
      {text.split(' ').map((word, w, all) => (
        <span className="dc-word" key={w} aria-hidden="true">
          {[...word].map((ch, i) => (
            <span className="dc" key={i}><span className="dc-l">{ch}</span><span className="dc-g">{SIGNS[(w * 7 + i * 3) % SIGNS.length]}</span></span>
          ))}
          {w < all.length - 1 ? ' ' : null}
        </span>
      ))}
    </Tag>
  );
}
