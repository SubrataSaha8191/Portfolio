import { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import { site } from '../data/content';
import { CAPTIONS, WORKS, CHAPTERS, LENGTH, MARKS, region as regionAt, worldAt, heroAt, SHOTS, shotAt } from './story';
import { startAudio, setMuted, mixAudio, sfx } from './audio';
import Emblem from './Emblem';
import { carvePortrait } from './carve';
import Decrypt from './Decrypt';

const TALLY = 24; // the marks cut into the wall as it loads
const LORE = ['Breaking the seal', 'Reading the stones', 'Lighting the torches', 'The eye opens'];
const roman = (n) => {
  if (n <= 0) return 'N';
  let out = '';
  for (const [v, r] of [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { out += r; n -= v; }
  return out;
};
import './giza.css';

const BEAT = 1.05; // one story beat is this many screens of scrolling: slow enough to read every beat
const params = new URLSearchParams(window.location.search);
const WALK = params.has('walk') ? params.get('walk').split(',').map(Number) : null; // debug: ?walk=a,b plays the film from a to b
const DEBUG_S = WALK ? WALK[0] : params.has('s') ? Number(params.get('s')) : params.has('reveal') ? -1 : null;
const WALK_T0 = performance.now() + 2500;

const Words = ({ text }) => <span className="words">{text.split(' ').map((w, i) => <span key={i}>{w} </span>)}</span>;

function Caption({ c }) {
  return (
    <div className={`cap cap-${c.side}${c.panel ? ' cap-panel' : ''}${c.pillar ? ' cap-pillar' : ''}`} data-at={c.at} data-to={c.to}>
      {c.tag && <small>{c.tag}</small>}
      {c.title && <h3>{c.title}</h3>}
      {c.where && <p className="where">{c.where}</p>}
      {c.say && <p className="say"><Words text={c.say} /></p>}
      {c.text && <p className="text">{c.text}</p>}
      {c.tools && <ul className="tools">{c.tools.map((t) => <li key={t}>{t}</li>)}</ul>}
    </div>
  );
}

function Work({ w, i }) {
  const p = w.project;
  return (
    <article className="work" data-at={w.at} data-to={w.to} aria-labelledby={`work-${p.id}`}>
      <header>
        <span className="num">Stela {['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i]}</span>
        <span className="status">{p.status}</span>
      </header>
      <h3 id={`work-${p.id}`}>{p.title}</h3>
      <p className="kicker">{p.kicker}</p>
      <p className="summary">{p.summary}</p>
      {p.metric && <p className="metric"><b>{p.metric.value}</b> {p.metric.label}</p>}
      <ul className="stack">{p.stack.slice(0, 8).map((t) => <li key={t}>{t}</li>)}</ul>
      <p className="role">{p.role}</p>
      <div className="links">{p.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label} ↗</a>)}</div>
    </article>
  );
}

// the portrait, cut into the stone once it is near the screen
function CarvedPortrait({ label, ready }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    let gone = false;
    // carved while the preloader is still up: it is heavy, and doing it at the reveal froze the last scroll
    if (ready) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { if (!gone) { carvePortrait(img, canvas); canvas.classList.add('cut'); } };
      img.src = '/portrait.webp';
    }
    return () => { gone = true; };
  }, [ready]);
  return <canvas ref={ref} width="770" height="900" role="img" aria-label={label} />;
}

export default function Giza() {
  const root = useRef(null);
  const canvas = useRef(null);
  const [phase, setPhase] = useState(DEBUG_S !== null ? 'story' : 'loading'); // loading → gate → title → story
  const [progress, setProgress] = useState(0);
  const loreAt = Math.min(LORE.length - 1, Math.floor(progress * LORE.length));
  const [flat, setFlat] = useState(false);
  const [sound, setSound] = useState(false);
  const world = useRef(null);
  const lenis = useRef(null);

  // build the world while the emblem draws
  useEffect(() => {
    let alive = true;
    import('./gl/world').then(({ createWorld }) => createWorld(canvas.current, { onProgress: (p) => alive && setProgress(p) }))
      .then((w) => {
        if (!alive) return;
        if (!w) { setFlat(true); setProgress(1); return; }
        world.current = w;
        setProgress(1);
      })
      .catch((err) => { console.error(err); if (alive) { setFlat(true); setProgress(1); } });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (phase === 'loading' && progress >= 1) {
      const id = setTimeout(() => setPhase('gate'), 700);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [phase, progress]);

  // smooth scroll, locked until the gate is passed
  useEffect(() => {
    const l = new Lenis({ lerp: 0.1, wheelMultiplier: 0.55, touchMultiplier: 0.9 });
    lenis.current = l;
    let raf;
    const loop = (t) => { l.raf(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); l.destroy(); };
  }, []);
  useEffect(() => {
    const l = lenis.current;
    if (!l) return;
    if (phase === 'story') l.start(); else l.stop();
    document.documentElement.classList.toggle('locked', phase !== 'story');
  }, [phase]);

  // the film: every frame, read the scroll and draw
  useEffect(() => {
    const el = root.current;
    const caps = [...el.querySelectorAll('.captions .cap')];
    const works = [...el.querySelectorAll('.work')];
    const reveal = el.querySelector('.reveal');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let film = -1;
    let raf, last = performance.now(), lastShot = -1, lastCap = null, lastDoors = 0, lastS = -1;
    // one beat in pixels, taken from the track's own height (laid out in vh), so it holds still when a phone's address bar slides
    const track = el.querySelector('.track');
    const unit = () => track.offsetHeight / (LENGTH * BEAT + 1) * BEAT;
    const cue = el.querySelector('.cue');
    let shownS = '', shownOpen = '';
    if (DEBUG_S !== null && DEBUG_S >= 0) requestAnimationFrame(() => window.scrollTo(0, DEBUG_S * unit()));
    if (params.has('reveal')) setTimeout(() => window.scrollTo(0, reveal.offsetTop), 300);

    const onResize = () => world.current?.resize();
    window.addEventListener('resize', onResize);

    // the visitor's hand: the cursor looks around and lights the dark; holding down acts on the scene
    const badge = el.querySelector('.cursor');
    const label = badge?.querySelector('.cursor-label');
    const fine = window.matchMedia('(pointer: fine)').matches;
    const ptr = { x: 0, y: 0, tx: 0, ty: 0, px: -100, py: -100, bx: -100, by: -100, in: false, hold: false, charge: 0, peaked: false };
    let touchTimer = 0, touchAt = null;
    const busy = (t) => t.closest?.('button, a, .work, .top, .veil, .reveal, .skip');
    const onMove = (e) => {
      ptr.tx = (e.clientX / window.innerWidth) * 2 - 1;
      ptr.ty = -((e.clientY / window.innerHeight) * 2 - 1);
      ptr.px = e.clientX; ptr.py = e.clientY; ptr.in = true;
      if (touchAt && Math.hypot(e.clientX - touchAt[0], e.clientY - touchAt[1]) > 12) { clearTimeout(touchTimer); touchAt = null; ptr.hold = false; }
      if (badge) badge.classList.toggle('over-ui', !!busy(e.target));
    };
    const begin = () => {
      if (ptr.hold) return;
      ptr.hold = true;
      const m = world.current?.modeAt(lastS < 0 ? 0 : lastS);
      sfx.whoosh(m === 'power' ? 1.2 : m === 'wind' ? 0.9 : 0.6);
    };
    const onDown = (e) => {
      if (phase !== 'story' || busy(e.target) || e.button > 0) return;
      if (e.pointerType === 'touch') { touchAt = [e.clientX, e.clientY]; touchTimer = setTimeout(begin, 280); } else begin();
    };
    const onUp = () => { clearTimeout(touchTimer); touchAt = null; ptr.hold = false; };
    const onLeave = () => { ptr.in = false; ptr.tx = 0; ptr.ty = 0; onUp(); };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onUp);
    const VERB = { wind: 'Hold to call the wind', fire: 'Hold to feed the fire', power: 'Hold to wake the power' };
    let lastMode = '';

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const y = window.scrollY;
      const target = Math.min(Math.max(WALK ? WALK[0] + (WALK[1] - WALK[0]) * Math.min(Math.max((now - WALK_T0) / (WALK[2] || 7000), 0), 1) : DEBUG_S !== null && DEBUG_S >= 0 ? DEBUG_S : y / unit(), 0), LENGTH);
      // The scroll sets where the film should be; the film walks there at a man's pace. However hard the
      // wheel is spun he never sprints, and a long jump (the menu, skip) still catches up quickly.
      if (film < 0 || DEBUG_S !== null || reduced || phase !== 'story') film = target;
      else {
        const a = heroAt(film).pos, b = heroAt(Math.min(film + 0.05, LENGTH)).pos;
        const metresPerBeat = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.05;
        const pace = metresPerBeat > 0.3 ? Math.min(Math.max(2.4 / metresPerBeat, 0.3), 1.1) : 0.9;
        const gap = target - film;
        // close the gap briskly after a swipe, easing in as it arrives, but never faster than a quick stride
        const quick = metresPerBeat > 0.3 ? Math.min(Math.max(4.2 / metresPerBeat, 0.8), 2.6) : 2;
        const rate = Math.min(Math.max(pace, Math.abs(gap) * 1.7), quick) + Math.max(0, Math.abs(gap) - 2.5) * 2.2;
        film += Math.sign(gap) * Math.min(Math.abs(gap), rate * dt);
      }
      const s = film;
      // set only where it is read, and only when it changes: restyling the whole page every frame is costly on phones
      const sNow = Math.min(s, 1).toFixed(3);
      if (sNow !== shownS) { shownS = sNow; cue?.style.setProperty('--s', sNow); }

      // captions: on while their span plays, words lighting up as you go
      let active = null;
      // one caption per side at a time: the newest wins, so two never fade over each other
      const newest = {};
      for (const c of caps) {
        const at = +c.dataset.at, to = +c.dataset.to;
        if (s < at || s > to) continue;
        const side = c.classList.contains('cap-left') ? 'l' : 'r';
        if (!newest[side] || at > +newest[side].dataset.at) newest[side] = c;
      }
      for (const c of caps) {
        const at = +c.dataset.at, to = +c.dataset.to;
        const on = c === newest.l || c === newest.r;
        c.classList.toggle('on', on);
        if (!on) continue;
        active = c;
        const k = (s - at) / Math.max((to - at) * 0.7, 0.01);
        const words = c.querySelectorAll('.words > span');
        words.forEach((w, i) => w.classList.toggle('lit', i / words.length < k));
      }
      if (active && active !== lastCap) sfx.pluck(caps.indexOf(active));
      lastCap = active;
      for (const w of works) w.classList.toggle('on', s >= +w.dataset.at && s <= +w.dataset.to);

      // the finale sliding up over the stage
      const r = reveal.getBoundingClientRect();
      const cover = 1 - Math.min(Math.max(r.top / window.innerHeight, 0), 1);
      const open = Math.min(Math.max((cover - 0.25) / 0.6, 0), 1).toFixed(3);
      if (open !== shownOpen) { shownOpen = open; el.style.setProperty('--open', open); }
      el.classList.toggle('past', cover > 0.98);

      // the cursor: eased look, a charge that builds while held and drains when let go
      const ease = 1 - Math.exp(-dt * 4);
      ptr.x += (ptr.tx - ptr.x) * ease; ptr.y += (ptr.ty - ptr.y) * ease;
      ptr.charge = Math.min(Math.max(ptr.charge + (ptr.hold ? dt * 0.9 : -dt * 1.8), 0), 1);
      if (ptr.charge > 0.97 && !ptr.peaked) { ptr.peaked = true; sfx.rumble(); }
      if (ptr.charge < 0.5) ptr.peaked = false;
      const w = world.current;
      if (badge && fine) {
        ptr.bx += (ptr.px - ptr.bx) * (1 - Math.exp(-dt * 18)); ptr.by += (ptr.py - ptr.by) * (1 - Math.exp(-dt * 18));
        badge.style.transform = `translate3d(${ptr.bx.toFixed(1)}px, ${ptr.by.toFixed(1)}px, 0)`;
        badge.style.setProperty('--charge', ptr.charge.toFixed(3));
        badge.classList.toggle('show', phase === 'story' && ptr.in && cover < 0.6);
        badge.classList.toggle('held', ptr.hold);
        const mode = w?.modeAt(s) ?? 'wind';
        if (mode !== lastMode && label) { label.textContent = VERB[mode]; badge.dataset.mode = mode; lastMode = mode; }
      }
      if (w && cover < 0.999 && phase !== 'loading' && phase !== 'gate') { // the veil is solid until you enter
        // stop drawing once nothing changes and the stage is hidden
        w.frame(s, dt, now / 1000, { still: reduced, pointer: ptr.in && phase === 'story' ? { x: ptr.x, y: ptr.y } : null, charge: reduced ? 0 : ptr.charge });
      }
      const sh = shotAt(s);
      if (sh !== lastShot && lastShot >= 0 && SHOTS[sh].cut && Math.abs(s - lastS) < 2) sfx.whoosh(SHOTS[sh].cut === 'flash' ? 1.4 : 0.7);
      lastShot = sh;
      const ws = worldAt(s);
      if (ws.doors > 0.02 && lastDoors <= 0.02) sfx.rumble();
      lastDoors = ws.doors;
      lastS = s;
      mixAudio({ region: regionAt(s), power: ws.power, fire: Math.max(ws.heat.corridor, Math.min(ws.heat.hall, 1)) });
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf); clearTimeout(touchTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onUp);
    };
  }, [phase]);

  const enter = (withSound) => {
    setSound(withSound);
    startAudio(withSound);
    setPhase('title');
    window.scrollTo(0, 0);
    setTimeout(() => setPhase('story'), window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 200 : 3200);
  };
  const toggleSound = () => { const next = !sound; setSound(next); setMuted(!next); };
  const jump = (at) => {
    const l = lenis.current;
    if (at === null) l?.scrollTo('#reveal', { duration: 2.4 });
    else l?.scrollTo(at * root.current.querySelector('.track').offsetHeight / (LENGTH * BEAT + 1) * BEAT, { duration: 2.4 });
  };

  return (
    <div ref={root} className={`giza phase-${phase}${flat ? ' flat' : ''}`}>
      <h1 className="sr-only">{site.name}: {site.roles.join(', ')}</h1>
      <canvas ref={canvas} className="stage" aria-hidden="true" />
      <div className="cursor" aria-hidden="true"><svg viewBox="0 0 80 80"><circle className="cursor-ring" cx="40" cy="40" r="34" /><circle className="cursor-fill" cx="40" cy="40" r="34" pathLength="1" /></svg><span className="cursor-label">Hold to call the wind</span></div>

      {/* the loader and the gate */}
      <div className="veil" aria-hidden={phase === 'story'} inert={phase === 'story' ? true : undefined}>
        <div className="veil-mark">
          <img src="/favicon.svg" alt="" width="46" height="46" />
          <span>{site.name}</span>
        </div>
        <div className="seal">
          <i className="seal-ring" aria-hidden="true" />
          <Emblem progress={progress} seal />
        </div>
        <div className="tally">
          <div className="tally-marks" aria-hidden="true">{Array.from({ length: TALLY }, (_, i) => <i key={i} className={i < Math.round(progress * TALLY) ? 'cut' : ''} />)}</div>
          <p className="lore" role="status">
            <Decrypt key={loreAt} text={LORE[loreAt]} per={30} flicker={240} className="lore-line" />
            <span className="lore-count" aria-label={`${Math.round(progress * 100)} percent`}>{roman(Math.round(progress * 100))}</span>
          </p>
        </div>
        <div className="gate">
          <p className="ask ask-1"><Decrypt text="Will you enter" play={phase === 'gate'} delay={700} per={70} /></p>
          <p className="ask ask-2"><Decrypt text="the hidden tomb?" play={phase === 'gate'} delay={1300} per={70} /></p>
          <div className="choices">
            <button type="button" onClick={() => enter(true)}>Enter with sound</button>
            <span className="ankh" aria-hidden="true">☥</span>
            <button type="button" onClick={() => enter(false)}>Enter in silence</button>
          </div>
        </div>
        <div className="title-card">
          <p className="pre">The record of</p>
          <p className="big"><Decrypt text="The Hidden Pharaoh" play={phase !== 'loading' && phase !== 'gate'} delay={300} per={60} /></p>
          <p className="sub">A portfolio in five chambers</p>
        </div>
      </div>

      <header className="top">
        <button type="button" className="mark" onClick={() => jump(0)} aria-label="Back to the start"><Emblem small /></button>
        <nav aria-label="Chambers">
          {CHAPTERS.map((c) => <button type="button" key={c.id} onClick={() => jump(c.at)}>{c.label}</button>)}
        </nav>
        <button type="button" className="sound" aria-pressed={sound} onClick={toggleSound}>{sound ? 'Sound on' : 'Sound off'}</button>
      </header>

      <div className="captions" aria-live="off">
        {CAPTIONS.map((c, i) => <Caption key={i} c={c} />)}
      </div>
      <section className="works" aria-label="Selected work">
        {WORKS.map((w, i) => <Work key={w.project.id} w={w} i={i} />)}
      </section>

      <button type="button" className="skip" onClick={() => jump(null)}>Skip to the reveal ▸▸</button>
      <p className="cue" aria-hidden="true"><span>Scroll</span></p>

      <div className="track" style={{ height: `calc(${(LENGTH * BEAT * 100).toFixed(1)}vh + 100vh)` }} />

      <section id="reveal" className="reveal" aria-labelledby="reveal-name">
        <div className="mask-stage">
          <div className="face">
            <CarvedPortrait ready={progress >= 1} label={`${site.name}, the face behind the mask, carved into the wall`} />
          </div>
          <div className="mask mask-l" aria-hidden="true"><Emblem small /></div>
          <div className="mask mask-r" aria-hidden="true" />
        </div>
        <div className="who">
          <p className="pre">The mask comes off</p>
          <h2 id="reveal-name" aria-label={site.name}>{site.name.split(' ').map((word, w) => (
            <span className="word" key={w} aria-hidden="true">{word.split('').map((ch, i) => <span key={i} style={{ '--i': w * 8 + i }}>{ch}</span>)}</span>
          ))}</h2>
          <p className="roles">{site.roles.join(' · ')}</p>
          <p className="statement">{site.statement}</p>
          <p className="invite">Have something hard to build, or something that needs taking apart?</p>
          <div className="contact">
            <a className="primary" href={`mailto:${site.email}`}>{site.email}</a>
            <a href={site.github} target="_blank" rel="noreferrer">GitHub ↗</a>
            <a href={site.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a>
          </div>
        </div>
        <footer className="foot">
          <div className="foot-brand">
            <span className="foot-mark" aria-hidden="true"><Emblem small /></span>
            <div>
              <p className="foot-name">{site.name}</p>
              <p className="foot-line">{site.roles.slice(0, 2).join(' · ')}</p>
            </div>
          </div>
          <nav className="foot-col" aria-label="Chapters">
            <p className="foot-head">Chapters</p>
            {CHAPTERS.filter((c) => c.at !== null).map((c) => <button type="button" key={c.id} onClick={() => jump(c.at)}>{c.label}</button>)}
          </nav>
          <div className="foot-col">
            <p className="foot-head">Elsewhere</p>
            <a href={site.github} target="_blank" rel="noreferrer">GitHub ↗</a>
            <a href={site.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a>
            <a href={`mailto:${site.email}`}>Email</a>
          </div>
          <div className="foot-base">
            <span>© {new Date().getFullYear()} {site.name}</span>
            <button type="button" onClick={() => { lenis.current?.scrollTo(0, { duration: 3 }); }}>Walk it again ↑</button>
          </div>
        </footer>
      </section>
    </div>
  );
}

export { MARKS };
