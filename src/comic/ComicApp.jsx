import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { createScene } from './scene';
import { playBattleCry } from './audio';
import { site } from '../data/content';
import Tale, { CHAPTERS } from './tale/Tale';
import Charge from './Charge';
import Sound from './Sound';
import './comic.css';

export default function ComicApp() {
  const root = useRef(null);
  const canvas = useRef(null);
  const [done, setDone] = useState(false);
  const [run, setRun] = useState(0);

  const stage = useRef(null);

  useEffect(() => {
    const el = root.current;
    // painting the layers and compiling the shader happens once, not on every replay
    stage.current ??= createScene(canvas.current);
    const scene = stage.current;
    if (!scene) { el.classList.add('no-gl'); setDone(true); return undefined; }
    const { state } = scene;
    const reveal = { r: 0 };
    const applyReveal = () => el.style.setProperty('--r', `${reveal.r}px`);
    const far = () => Math.hypot(window.innerWidth, window.innerHeight) * 1.15;
    setDone(false);
    applyReveal();
    scene.resize();
    Object.assign(state, { shot: 0, amb: 0, cam: 0, fire: 0, light: 0, eyes: 0, burst: 0, flash: 0, punch: 0, wipe: 0, aura: 0 });
    window.scrollTo(0, 0);

    const tl = gsap.timeline({ paused: true, onComplete: () => setDone(true) });
    const q = gsap.utils.selector(el);
    gsap.set(q('.sfx'), { opacity: 0 });
    gsap.set(q('.bar'), { scaleY: 1 });
    const sfx = (sel, at, hold) => tl
      .fromTo(q(sel), { opacity: 0, scale: 1.7, filter: 'blur(14px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.28, ease: 'power4.in', immediateRender: false }, at)
      .to(q(sel), { opacity: 0, scale: 1.06, filter: 'blur(8px)', duration: 0.45 }, at + hold);

    // shot 1: eyes in the dark, the face surfaces, the camera finds the hand
    tl.to(state, { eyes: 1.9, duration: 0.14, ease: 'power4.out' }, 0.55)
      .to(state, { eyes: 0.8, duration: 0.8, ease: 'power2.out' }, 0.69)
      .to(state, { amb: 1, duration: 1.9, ease: 'power1.inOut' }, 1.0)
      .to(state, { cam: 1, duration: 2.4, ease: 'power2.inOut' }, 1.9)
      // two sparks at the palm, then it catches
      .to(state, { fire: 0.16, light: 0.3, duration: 0.09, yoyo: true, repeat: 1 }, 4.05)
      .to(state, { fire: 0.26, light: 0.45, duration: 0.1, yoyo: true, repeat: 1 }, 4.35)
      .call(playBattleCry, null, 4.7)
      .to(state, { flash: 0.55, duration: 0.07, ease: 'none' }, 4.7)
      .to(state, { flash: 0, duration: 0.45, ease: 'power2.out' }, 4.77)
      .to(state, { fire: 1, duration: 0.7, ease: 'back.out(1.8)' }, 4.7)
      .to(state, { light: 1, duration: 0.55, ease: 'power3.out' }, 4.7)
      .to(state, { eyes: 1.6, duration: 0.12 }, 4.7)
      .to(state, { eyes: 0.8, duration: 0.6 }, 4.82)
      .to(state, { burst: 0.4, duration: 0.1 }, 4.7)
      .to(state, { burst: 0, duration: 0.6, ease: 'power2.in' }, 4.95)
      // the flame swallows the frame; cut behind it to the landing shot
      .to(state, { wipe: 1, duration: 0.75, ease: 'power3.in' }, 5.9)
      .set(state, { shot: 1, punch: 1 }, 6.67)
      .to(state, { aura: 1, duration: 1.4, ease: 'power2.out' }, 7.3)
      .to(q('.bar'), { scaleY: 0, duration: 0.8, ease: 'power3.inOut' }, 6.8)
      .to(state, { wipe: 0, duration: 1.15, ease: 'power2.out' }, 6.77)
      .to(state, { punch: 0, duration: 1.6, ease: 'power3.out' }, 6.77)
      .to(reveal, { r: far, duration: 1.7, ease: 'power2.inOut', onUpdate: applyReveal }, 7.1)
      // the title is struck in letter by letter as the light reaches it
      .fromTo(q('.hero h1 i'), { yPercent: 70, scale: 1.6, opacity: 0 }, { yPercent: 0, scale: 1, opacity: 1, duration: 0.45, stagger: 0.05, ease: 'back.out(2)' }, 7.55)
      .fromTo(q('.episode, .role'), { x: -50, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6, stagger: 0.2, ease: 'expo.out' }, 7.5)
      .fromTo(q('.quote, .side li'), { x: 70, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7, stagger: 0.12, ease: 'expo.out', clearProps: 'transform' }, 7.7);
    sfx('.sfx-rumble', 2.0, 1.4);
    sfx('.sfx-fwoosh', 4.72, 0.8);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scene.live.still = reduced;
    const skip = () => {
      if (tl.progress() === 1) return;
      tl.progress(1, true); // jump to the last frame without replaying sounds
      reveal.r = far();
      applyReveal();
      setDone(true);
    };
    // start the film once the painting has arrived
    let alive = true;
    scene.ready.then(
      () => { if (!alive) return; if (reduced) skip(); else tl.play(); },
      () => { el.classList.add('no-gl'); setDone(true); },
    );
    const onKey = (e) => { if (e.key === 'Escape') skip(); };
    const skipBtn = el.querySelector('.skip-intro');
    skipBtn?.addEventListener('click', skip);
    window.addEventListener('keydown', onKey);

    const onMove = (e) => {
      if (reduced) return;
      scene.pointer.x = e.clientX / window.innerWidth - 0.5;
      scene.pointer.y = e.clientY / window.innerHeight - 0.5;
    };
    const onResize = () => scene.resize();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('resize', onResize);

    const tick = (time) => {
      if (window.scrollY > window.innerHeight) return; // the landing page has scrolled away
      const f = scene.frame(reduced ? 1 : time);
      el.style.setProperty('--fx', `${f.x}px`);
      el.style.setProperty('--fy', `${f.y}px`);
    };
    gsap.ticker.add(tick);

    return () => {
      alive = false;
      tl.kill();
      gsap.ticker.remove(tick);
      skipBtn?.removeEventListener('click', skip);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', onResize);
    };
  }, [run]);

  return (
    <main id="top" ref={root} className={`comic${done ? ' is-done' : ''}`}>
      <canvas ref={canvas} className="stage" aria-hidden="true" />

      <div className="bar bar-top" aria-hidden="true" />
      <div className="bar bar-bottom" aria-hidden="true" />

      <div className="lit" inert={!done}>
        <header>
          <span className="seal" aria-hidden="true">SS</span>
          <nav aria-label="Profiles">
            <a className="slash" href={site.github} target="_blank" rel="noreferrer">GitHub</a>
            <a className="slash" href={site.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
            <a className="slash" href={`mailto:${site.email}`}>Email</a>
          </nav>
        </header>

        <p className="tate" lang="ja" aria-hidden="true">スブラタ・サハ</p>

        <section className="hero">
          <p className="episode"><span lang="ja">第一話</span> Ignition</p>
          <h1 aria-label={site.name}>
            {['Subrata', 'Saha'].map((word) => (
              <span key={word} aria-hidden="true">{[...word].map((c, i) => <i key={i}>{c}</i>)}</span>
            ))}
          </h1>
          <p className="role">AI/ML developer<i />Systems builder</p>
        </section>

        <aside className="side">
          <p className="quote">{site.statement}</p>
          <ol aria-label="Chapters">
            {CHAPTERS.map(([id, n, name, line]) => (
              <li key={id}>
                <a href={`#${id}`}>
                  <span lang="ja" aria-hidden="true">{n}</span>
                  <strong>{name}</strong>
                  <small>{line}</small>
                  <b aria-hidden="true">→</b>
                </a>
              </li>
            ))}
          </ol>
        </aside>

        <button type="button" className="slash replay" hidden={!done} onClick={() => setRun((n) => n + 1)}>↻ Ignite again</button>
        <p className="cue" aria-hidden="true">Scroll</p>
      </div>

      <Tale active={done} scene={stage} />
      <Charge active={done} scene={stage} />
      <Sound />

      <span className="sfx sfx-rumble" lang="ja" aria-hidden="true">呪</span>
      <span className="sfx sfx-fwoosh" lang="ja" aria-hidden="true">点火</span>

      <button type="button" className="slash skip-intro" hidden={done}>Skip ▸▸</button>
    </main>
  );
}
