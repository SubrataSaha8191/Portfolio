import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { playBattleCry } from './audio';

// Hold to gather the aura, let go to throw it. Mouse: hold anywhere that isn't a control.
// Touch and keyboard: hold the button (holding the page itself would fight scrolling).
export default function Charge({ active, scene }) {
  const button = useRef(null);
  const badge = useRef(null);

  useEffect(() => {
    const live = scene.current?.live;
    if (!active || !live) return undefined;
    let holding = false;
    const root = document.documentElement;
    const paint = () => root.style.setProperty('--charge', live.charge.toFixed(3));
    const start = () => {
      if (holding) return;
      holding = true;
      gsap.to(live, { charge: 1, duration: 1.5, ease: 'power1.in', onUpdate: paint, overwrite: 'auto' });
    };
    const release = () => {
      if (!holding) return;
      holding = false;
      const power = live.charge;
      gsap.to(live, { charge: 0, duration: 0.5, ease: 'power3.out', onUpdate: paint, overwrite: 'auto' });
      if (power < 0.3) return;
      if (power > 0.85) playBattleCry();
      gsap.fromTo(live, { shock: 0.001 }, { shock: 1, duration: 0.5 + power * 0.5, ease: 'power2.out' });
    };

    const down = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('a, button, summary')) return;
      // hold works on the landing page and inside a scene, not on the reading panels
      if (window.scrollY > window.innerHeight * 0.5) return;
      e.preventDefault(); // no text selection while holding
      start();
    };
    const move = (e) => {
      if (e.pointerType !== 'mouse' || !badge.current) return;
      badge.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      const over = null;
      const on = (over || window.scrollY < window.innerHeight * 0.5) && !e.target.closest('a, button, summary');
      badge.current.classList.toggle('is-on', Boolean(on));
      badge.current.querySelector('b').textContent = over?.dataset.badge ?? 'Hold';
    };
    const key = (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (e.type === 'keyup') release(); else if (!e.repeat) start();
    };
    const el = button.current;
    const noMenu = (e) => e.preventDefault();
    el.addEventListener('pointerdown', start);
    el.addEventListener('keydown', key);
    el.addEventListener('keyup', key);
    el.addEventListener('blur', release);
    el.addEventListener('contextmenu', noMenu);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      release();
      el.removeEventListener('pointerdown', start);
      el.removeEventListener('keydown', key);
      el.removeEventListener('keyup', key);
      el.removeEventListener('blur', release);
      el.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, [active, scene]);

  return (
    <>
      <div ref={badge} className="badge" aria-hidden="true"><i><span lang="ja">溜</span><b>Hold</b></i></div>
      <button ref={button} type="button" className="charge" hidden={!active}>
        <span lang="ja" aria-hidden="true">溜</span><em>Hold to charge</em>
      </button>
    </>
  );
}
