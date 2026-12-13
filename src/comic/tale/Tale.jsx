import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { arsenal, path, projects, site } from '../../data/content';
import { score } from '../score';
import { loadBody } from './hero';
import Film, { FULL } from './Film';
import Vault from './Vault';
import './tale.css';

gsap.registerPlugin(ScrollTrigger);

export const CHAPTERS = [
  ['about', '二', 'About', 'The one under the hood'],
  ['work', '三', 'Work', 'Break the seals'],
  ['skills', '四', 'Skills', 'Techniques in the stone'],
];

// narration whose words come in red as the film reaches them
const Say = ({ children }) => <p className="say">{children.split(' ').map((w, i) => <span key={i}>{w} </span>)}</p>;
const Box = ({ tag, title, children }) => (
  <div className="caption">
    {tag && <small>{tag}</small>}
    {title && <h3>{title}</h3>}
    <Say>{children}</Say>
  </div>
);
const Entry = ({ entry }) => <Box tag={entry.tag} title={entry.title}>{entry.text}</Box>;

// each shot: how long it lasts (in screens) and how the panel is cut while it plays
const card = (from, to) => [[0, from], [0.28, to], [0.62, to], [0.84, FULL]];
const STORY = [
  {
    set: 'aqueduct', len: 3.4, wash: '#2b2a4a', breakout: [0, 0.62],
    frame: card([17, 27, 83, 24, 81, 84, 19, 87], [8, 13, 92, 10, 90, 88, 10, 91]),
    insets: [['face', 'upper-left', 0.14, 0.42], ['boots', 'lower-right', 0.24, 0.56]],
  },
  {
    set: 'spire', len: 2.8, wash: '#d8461c', breakout: [0.26, 0.5],
    frame: [[0, FULL], [0.18, FULL], [0.32, [24, 16, 77, 12, 79, 86, 22, 90]], [0.5, [24, 16, 77, 12, 79, 86, 22, 90]], [0.66, FULL]],
    insets: [['face', 'top-right', 0.3, 0.55]],
  },
  {
    set: 'court', len: 2.4, wash: '#2b2a4a', badge: 'Hold', out: '#d8461c', breakout: [0, 0.3],
    frame: [[0, [20, 19, 80, 16, 83, 89, 17, 91]], [0.3, [14, 13, 86, 11, 88, 92, 12, 93]], [0.46, FULL]],
    insets: [['face', 'upper-left', 0.06, 0.28]],
    title: { from: 0.84, lines: ['The Seven', 'Seals'], sub: 'Seven builds, each sealed in stone. Strike to open.' },
  },
];
const STORY_CAPTIONS = [
  { at: 0.2, to: 1.05, where: 'left', body: <Box tag="Wanderer" title={site.name}>{`I study Computer Science and Engineering at ${site.school}, and spend the rest of the time building on top of it.`}</Box> },
  { at: 1.15, to: 1.95, where: 'right', body: <Entry entry={path[0]} /> },
  { at: 2.1, to: 3.05, where: 'left', body: <Entry entry={path[1]} /> },
  { at: 3.6, to: 4.3, where: 'right', body: <Entry entry={path[2]} /> },
  { at: 4.4, to: 5.3, where: 'left', body: <Entry entry={path[3]} /> },
  { at: 6.3, to: 7.2, where: 'left', body: <Entry entry={path[4]} /> },
  { at: 7.3, to: 7.95, where: 'right', body: <Box>{site.statement}</Box> },
];

const FINALE = [{ set: 'summit', len: 1.8, wash: '#d8461c', breakout: [0, 0.4], frame: [[0, [18, 22, 82, 19, 85, 86, 15, 89]], [0.4, [12, 16, 88, 13, 90, 90, 10, 92]], [0.62, FULL]] }];
const FINALE_CAPTIONS = [{
  at: 0.25, to: 9, where: 'foot',
  body: (
    <div className="caption contact">
      <p>Have something hard to build, or something that needs taking apart?</p>
      <a className="mail" href={`mailto:${site.email}`}>{site.email}</a>
      <div className="links">
        <a href={site.github} target="_blank" rel="noreferrer">GitHub</a>
        <a href={site.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
        <a href="#top">Back to the start</a>
      </div>
    </div>
  ),
}];

const MOODS = { story: [0.22, 0.86], work: [0.6, 0.86], skills: [0.74, 1], finale: [0.45, 0.2] };

const WIDE = [[-4.6, 4.4], [-2.4, 4.9], [-0.2, 4.9], [2, 4.4], [-3.4, 2.7], [-1.2, 2.9], [1, 2.7]];
const TALL = [[-1.8, 7.1], [1.8, 7.1], [-3.1, 4.85], [0, 4.85], [3.1, 4.85], [-1.8, 2.6], [1.8, 2.6]];
const WORK = projects.map((p, i) => ({ title: p.title, mark: '壱弐参肆伍陸漆'[i], wide: WIDE[i], tall: TALL[i] }));
const SKILL_WIDE = [[-3.6, 3.7], [-1.8, 4.8], [0, 3.1], [1.8, 4.8], [3.6, 3.7]];
const SKILL_TALL = [[-2.3, 6.9], [2.3, 6.9], [0, 4.8], [-2.3, 2.7], [2.3, 2.7]];
const SKILLS = arsenal.map((g, i) => ({ title: g.title, mark: '言面蔵智場'[i], wide: SKILL_WIDE[i], tall: SKILL_TALL[i] }));

export default function Tale({ active, scene: landing }) {
  const root = useRef(null);
  const nav = useRef(null);
  const brand = useRef(null);
  const [body, setBody] = useState(null);
  const [failed, setFailed] = useState(false);
  const [work, setWork] = useState({ at: null, found: [] });
  const [skill, setSkill] = useState({ at: null, found: [] });

  useEffect(() => {
    let alive = true;
    Promise.all([loadBody(), document.fonts.load("120px 'Yuji Syuku'", '壱弐参肆伍陸漆言面蔵智場')])
      .then(([gltf]) => { if (alive) setBody(gltf); })
      .catch((e) => { console.error(e); setFailed(true); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const html = document.documentElement;
    html.classList.add('story-open');
    const live = landing.current?.live;
    const lenis = reduced ? null : new Lenis({ lerp: 0.085, anchors: true });
    lenis?.on('scroll', ScrollTrigger.update);
    const sections = [...root.current.querySelectorAll('.act')];
    let shown = '';
    const tick = (time) => {
      lenis?.raf(time * 1000);
      if (live) live.speed = (lenis?.velocity ?? 0) / 60;
      score.tension(live?.charge ?? 0);
      const passed = sections.filter((s) => s.getBoundingClientRect().top < window.innerHeight * 0.5);
      const now = passed.length ? passed[passed.length - 1].id : '';
      if (!now) score.set(0.15);
      if (now !== shown) {
        shown = now;
        nav.current.classList.toggle('is-shown', Boolean(now));
        brand.current.classList.toggle('is-shown', Boolean(now));
        html.classList.toggle('in-world', Boolean(now));
        for (const a of nav.current.querySelectorAll('a')) a.toggleAttribute('aria-current', a.dataset.for === now);
        if (now) score.hit();
      }
    };
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      lenis?.destroy();
      html.classList.remove('story-open', 'in-world');
      nav.current?.classList.remove('is-shown');
      brand.current?.classList.remove('is-shown');
      setWork({ at: null, found: [] });
      setSkill({ at: null, found: [] });
      if (live) live.speed = 0;
    };
  }, [active, landing]);

  const reveal = (set) => (i) => set((s) => ({ at: i, found: s.found.includes(i) ? s.found : [...s.found, i] }));
  const shut = (set) => () => set((s) => ({ ...s, at: null }));
  const project = work.at === null ? null : projects[work.at];
  const group = skill.at === null ? null : arsenal[skill.at];

  return (
    <>
      <a ref={brand} className="brand" href="#top"><span aria-hidden="true">火</span><b>{site.name}</b></a>
      <nav ref={nav} className="chapters" aria-label="Chapters" inert={!active}>
        {[['about', 'Story'], ['work', 'Trials'], ['skills', 'Techniques'], ['contact', 'Contact']].map(([id, name]) => (
          <a key={id} href={`#${id}`} data-for={id}>{name}</a>
        ))}
      </nav>

      <div ref={root} className="tale" inert={!active}>
        {active && !body && !failed && <p className="loading" role="status">Unrolling the story…</p>}

        <section id="about" className="act" aria-label="About">
          <Film shots={STORY} captions={STORY_CAPTIONS} mood={MOODS.story} live={landing} body={body} label="A hooded wanderer walks an aqueduct, dives from a spire and crosses a court of turning rings">
            <p className="reel-head" aria-hidden="true">The Ignition Record</p>
          </Film>
          <ul className="sr">{path.map((s) => <li key={s.title}>{s.title}: {s.text}</li>)}</ul>
        </section>

        <section id="work" className="act" aria-label="Work">
          <Vault body={body} items={WORK} at={work.at} found={work.found} onReveal={reveal(setWork)} live={landing} title="The Seven Seals" hint="Strike a seal to break it open." tone={0xa87462} fire={0xd8461c} wash="#d8461c" mood={MOODS.work}>
            {project && (
              <article key={project.id} className="card project" aria-live="polite">
                <button type="button" className="shut" onClick={shut(setWork)} aria-label="Close">×</button>
                <small>{project.status}</small>
                <h3>{project.title}</h3>
                <p className="kicker">{project.kicker}</p>
                {project.img && <img src={project.img} alt={`${project.title} interface`} />}
                <p>{project.summary}</p>
                {project.metric && <p className="metric"><strong>{project.metric.value}</strong> {project.metric.label}</p>}
                <h4>How it works</h4>
                <ol>{project.approach.map((a) => <li key={a}>{a}</li>)}</ol>
                <h4>My part</h4>
                <p>{project.role}</p>
                <p className="note">{project.note}</p>
                <ul className="tags">{project.stack.map((s) => <li key={s}>{s}</li>)}</ul>
                <div className="links">{project.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label}</a>)}</div>
              </article>
            )}
          </Vault>
        </section>

        <section id="skills" className="act" aria-label="Skills">
          <Vault body={body} items={SKILLS} at={skill.at} found={skill.found} onReveal={reveal(setSkill)} live={landing} title="Five Techniques" hint="Break a seal to free what is carved inside." tone={0x6c6790} fire={0xe0902c} wash="#2b2a4a" mood={MOODS.skills}>
            {group && (
              <article key={group.id} className="card relics" aria-live="polite">
                <button type="button" className="shut" onClick={shut(setSkill)} aria-label="Close">×</button>
                <h3>{group.title}</h3>
                <small>{group.note}</small>
                <ul>{group.tools.map((t, k) => <li key={t} style={{ '--n': k }}>{t}</li>)}</ul>
              </article>
            )}
          </Vault>
        </section>

        <section id="contact" className="act" aria-label="Contact">
          <Film shots={FINALE} captions={FINALE_CAPTIONS} mood={MOODS.finale} live={landing} body={body} label="The wanderer stands on the last temple as the sun comes up">
            <h2 className="reel-head stay">Select Problems Welcome</h2>
          </Film>
        </section>
      </div>
    </>
  );
}
