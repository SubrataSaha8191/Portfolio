// The seal: an unfinished pyramid, its capstone floating free with an eye inside, rays behind,
// and a ring of Latin. Each part draws in as loading reaches it.
const RAYS = Array.from({ length: 48 }, (_, i) => i);
const COURSES = [0, 1, 2, 3, 4, 5];

export default function Emblem({ progress = 1, small = false, seal = false }) {
  const p = (from, to) => Math.min(Math.max((progress - from) / (to - from), 0), 1);
  const draw = (k) => ({ strokeDasharray: 1, strokeDashoffset: 1 - k });
  if (small) {
    return (
      <svg className="emblem small" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M18 84 L36 54 L64 54 L82 84 Z" />
        <path d="M38 47 L50 25 L62 47 Z" />
        <path d="M43 40 Q50 33 57 40 Q50 45 43 40 Z" />
        <circle cx="50" cy="39.5" r="2" className="fill" />
      </svg>
    );
  }
  return (
    <svg className="emblem" viewBox={seal ? '60 20 480 480' : '0 0 600 600'} aria-hidden="true">
      <defs>
        <path id="ring" d="M300,300 m-232,0 a232,232 0 1,1 464,0 a232,232 0 1,1 -464,0" />
      </defs>
      <g className="rays" style={{ opacity: 0.25 + p(0.35, 0.9) * 0.75 }}>
        {RAYS.map((i) => {
          const a = (i / RAYS.length) * Math.PI * 2;
          const r0 = 78, r1 = i % 2 ? 196 : 214;
          const k = p(0.3 + (i % 12) * 0.03, 0.75 + (i % 12) * 0.02);
          return <line key={i} pathLength="1" style={draw(k)} x1={300 + Math.cos(a) * r0} y1={232 + Math.sin(a) * r0} x2={300 + Math.cos(a) * r1} y2={232 + Math.sin(a) * r1} />;
        })}
      </g>
      {!seal && (
        <g>
          <circle cx="300" cy="300" r="262" pathLength="1" style={draw(p(0, 0.4))} className="thin" />
          <circle cx="300" cy="300" r="250" pathLength="1" style={draw(p(0.05, 0.45))} />
          <text className="ring-text" style={{ opacity: p(0.4, 0.7) }}><textPath href="#ring" startOffset="0">ANNUIT COEPTIS · NOVUS ORDO CODICIS · ANNO MMXXVI · </textPath></text>
        </g>
      )}
      {/* the base: unfinished, course by course */}
      <path pathLength="1" style={draw(p(0.1, 0.55))} d="M130 470 L230 300 L370 300 L470 470 Z" />
      {COURSES.map((i) => {
        const y = 300 + (i + 1) * 24.3;
        const half = 70 + (i + 1) * 14.3;
        return <line key={i} pathLength="1" style={draw(p(0.2 + i * 0.05, 0.6 + i * 0.04))} x1={300 - half} y1={y} x2={300 + half} y2={y} className="thin" />;
      })}
      {/* the capstone and the eye */}
      <g className="cap" style={{ transform: `translateY(${(1 - p(0.6, 1)) * 18}px)` }}>
        <path pathLength="1" style={draw(p(0.45, 0.8))} d="M240 270 L300 160 L360 270 Z" />
        <path pathLength="1" style={draw(p(0.65, 0.95))} d="M262 232 Q300 196 338 232 Q300 258 262 232 Z" />
        <circle cx="300" cy="230" r="11" className="fill" style={{ opacity: p(0.85, 1) }} />
        <path pathLength="1" style={draw(p(0.8, 1))} d="M292 246 L286 266 Q281 274 274 268 M310 246 L326 262" className="thin" />
      </g>
    </svg>
  );
}
