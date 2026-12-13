// Painted stone, drawn on canvases at load time: nothing to download.
// Sunk relief is faked the way painters do it: a shadow edge above-left, a lit edge below-right.
import * as THREE from 'three';

const STONE = '#c9a978', STONE_DARK = '#9c7c50', INKS = '#24160c', OCHRE = '#c47a2c', RED = '#a8321c', BLUE = '#1d3b8c', TEAL = '#2f8a80', GOLDS = '#e0a63a';
const DISPLAY = '"Cinzel", "Trajan Pro", serif';
const BODY = '"Cormorant Garamond", Georgia, serif';

// drawn in w×h units, stored at `scale` times that so first-person close-ups stay sharp
function canvas(w, h, scale = 1) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  return [c, g];
}
function texture(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// grain, pits and a few cracks: old limestone
function stone(g, w, h, base = STONE, seed = 1) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  let s = seed * 9301;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < (w * h) / 90; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(60,35,10,0.07)' : 'rgba(255,240,210,0.06)';
    const r = rnd() * 2.4 + 0.4;
    g.fillRect(rnd() * w, rnd() * h, r, r);
  }
  g.strokeStyle = 'rgba(50,28,8,0.25)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    let x = rnd() * w, y = rnd() * h;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (rnd() - 0.5) * 60; y += rnd() * 40; g.lineTo(x, y); }
    g.stroke();
  }
}
// MASK: draw shapes only, as solid stone to be cut away (see sunk); parts keep a hairline rib between them
let MASK = false;
// carve a path: fill with paint, then the cut edges
function carve(g, draw, fill, depth = 3) {
  if (MASK) {
    g.fillStyle = '#fff'; draw(); g.fill();
    g.save(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 2.4; draw(); g.stroke(); g.restore();
    return;
  }
  g.save();
  g.translate(-depth * 0.6, -depth * 0.6); g.fillStyle = 'rgba(30,16,4,0.55)'; draw(); g.fill();
  g.restore();
  g.save();
  g.translate(depth * 0.5, depth * 0.5); g.fillStyle = 'rgba(255,236,200,0.35)'; draw(); g.fill();
  g.restore();
  g.fillStyle = fill; draw(); g.fill();
  g.strokeStyle = INKS; g.lineWidth = 2.2; draw(); g.stroke();
}
function text(g, str, x, y, { size = 40, font = DISPLAY, weight = 700, colour = INKS, align = 'center', max = 9999, cut = true } = {}) {
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  let s = size;
  while (g.measureText(str).width > max && s > 10) { s -= 2; g.font = `${weight} ${s}px ${font}`; }
  if (MASK) { g.fillStyle = '#fff'; g.fillText(str, x, y); return; }
  if (cut) {
    g.fillStyle = 'rgba(30,16,4,0.6)'; g.fillText(str, x - 1.6, y - 1.6);
    g.fillStyle = 'rgba(255,236,200,0.45)'; g.fillText(str, x + 1.4, y + 1.4);
  }
  g.fillStyle = colour; g.fillText(str, x, y);
}
function wrap(g, str, x, y, width, lineHeight, opts) {
  g.font = `${opts.weight ?? 600} ${opts.size}px ${opts.font ?? BODY}`;
  const words = str.split(' ');
  let line = '';
  const lines = [];
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > width && line) { lines.push(line); line = w; } else line = t;
  }
  lines.push(line);
  lines.forEach((l, i) => text(g, l, x, y + i * lineHeight, opts));
  return lines.length;
}

// ── a small vocabulary of glyphs, each drawn in a unit box ─────────────
const GLYPHS = {
  ankh(g) { g.beginPath(); g.ellipse(0.5, 0.26, 0.15, 0.2, 0, 0, Math.PI * 2); g.moveTo(0.5, 0.46); g.lineTo(0.5, 0.95); g.moveTo(0.22, 0.5); g.lineTo(0.78, 0.5); },
  eye(g) { g.beginPath(); g.moveTo(0.08, 0.42); g.quadraticCurveTo(0.5, 0.12, 0.92, 0.42); g.quadraticCurveTo(0.5, 0.68, 0.08, 0.42); g.moveTo(0.58, 0.42); g.arc(0.5, 0.42, 0.09, 0, Math.PI * 2); g.moveTo(0.42, 0.56); g.lineTo(0.36, 0.86); g.quadraticCurveTo(0.3, 0.95, 0.22, 0.86); g.moveTo(0.6, 0.56); g.lineTo(0.78, 0.8); },
  sun(g) { g.beginPath(); g.arc(0.5, 0.5, 0.3, 0, Math.PI * 2); g.moveTo(0.58, 0.5); g.arc(0.5, 0.5, 0.08, 0, Math.PI * 2); },
  water(g) { g.beginPath(); for (let i = 0; i < 6; i++) { const x = 0.06 + i * 0.15; g.moveTo(x, 0.5); g.lineTo(x + 0.075, 0.4); g.lineTo(x + 0.15, 0.5); } },
  reed(g) { g.beginPath(); g.moveTo(0.5, 0.95); g.lineTo(0.5, 0.3); g.quadraticCurveTo(0.72, 0.18, 0.62, 0.05); g.quadraticCurveTo(0.42, 0.18, 0.5, 0.3); g.moveTo(0.5, 0.6); g.lineTo(0.66, 0.5); },
  bird(g) { g.beginPath(); g.moveTo(0.2, 0.9); g.lineTo(0.38, 0.62); g.quadraticCurveTo(0.24, 0.42, 0.38, 0.26); g.quadraticCurveTo(0.5, 0.12, 0.62, 0.22); g.lineTo(0.76, 0.24); g.lineTo(0.64, 0.32); g.quadraticCurveTo(0.8, 0.58, 0.6, 0.66); g.lineTo(0.48, 0.9); g.moveTo(0.38, 0.62); g.lineTo(0.92, 0.7); },
  djed(g) { g.beginPath(); g.moveTo(0.36, 0.95); g.lineTo(0.36, 0.2); g.lineTo(0.64, 0.2); g.lineTo(0.64, 0.95); for (const y of [0.22, 0.32, 0.42]) { g.moveTo(0.22, y); g.lineTo(0.78, y); } },
  scarab(g) { g.beginPath(); g.ellipse(0.5, 0.58, 0.2, 0.28, 0, 0, Math.PI * 2); g.moveTo(0.62, 0.24); g.arc(0.5, 0.24, 0.12, 0, Math.PI * 2); g.moveTo(0.5, 0.32); g.lineTo(0.5, 0.86); for (const s of [-1, 1]) { g.moveTo(0.5 + s * 0.2, 0.5); g.lineTo(0.5 + s * 0.36, 0.4); g.moveTo(0.5 + s * 0.2, 0.7); g.lineTo(0.5 + s * 0.36, 0.84); } },
  scroll(g) { g.beginPath(); g.rect(0.18, 0.3, 0.64, 0.4); g.moveTo(0.18, 0.3); g.arc(0.18, 0.5, 0.2, -Math.PI / 2, Math.PI / 2, true); for (const y of [0.4, 0.5, 0.6]) { g.moveTo(0.32, y); g.lineTo(0.74, y); } },
  globe(g) { g.beginPath(); g.arc(0.5, 0.5, 0.36, 0, Math.PI * 2); g.moveTo(0.14, 0.5); g.lineTo(0.86, 0.5); g.moveTo(0.86, 0.5); g.ellipse(0.5, 0.5, 0.16, 0.36, 0, 0, Math.PI * 2); },
  flame(g) { g.beginPath(); g.moveTo(0.5, 0.06); g.quadraticCurveTo(0.84, 0.46, 0.7, 0.78); g.quadraticCurveTo(0.5, 0.98, 0.3, 0.78); g.quadraticCurveTo(0.16, 0.5, 0.42, 0.3); g.quadraticCurveTo(0.42, 0.52, 0.52, 0.56); g.quadraticCurveTo(0.6, 0.36, 0.5, 0.06); },
  serpent(g) { g.beginPath(); g.moveTo(0.1, 0.8); g.bezierCurveTo(0.3, 0.5, 0.5, 0.95, 0.66, 0.6); g.bezierCurveTo(0.76, 0.36, 0.6, 0.24, 0.74, 0.14); g.lineTo(0.9, 0.18); g.lineTo(0.8, 0.26); g.moveTo(0.2, 0.3); g.lineTo(0.36, 0.38); g.lineTo(0.2, 0.46); },
  chain(g) { g.beginPath(); for (const x of [0.2, 0.5, 0.8]) { g.moveTo(x + 0.16, 0.5); g.ellipse(x, 0.5, 0.16, 0.1, 0, 0, Math.PI * 2); } },
  seal(g) { g.beginPath(); g.rect(0.2, 0.2, 0.6, 0.6); for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2 === 0 || (i === 1 && k === 1)) g.rect(0.26 + i * 0.18, 0.26 + k * 0.18, 0.12, 0.12); },
  shield(g) { g.beginPath(); g.moveTo(0.5, 0.08); g.lineTo(0.84, 0.2); g.quadraticCurveTo(0.84, 0.7, 0.5, 0.94); g.quadraticCurveTo(0.16, 0.7, 0.16, 0.2); g.closePath(); g.moveTo(0.36, 0.5); g.lineTo(0.48, 0.62); g.lineTo(0.66, 0.38); },
  face(g) { g.beginPath(); g.arc(0.5, 0.48, 0.3, 0, Math.PI * 2); for (const x of [0.4, 0.6]) { g.moveTo(x + 0.04, 0.42); g.arc(x, 0.42, 0.04, 0, Math.PI * 2); } g.moveTo(0.38, 0.6); g.quadraticCurveTo(0.5, 0.7, 0.62, 0.6); g.moveTo(0.1, 0.12); g.lineTo(0.1, 0.26); g.moveTo(0.1, 0.12); g.lineTo(0.24, 0.12); g.moveTo(0.9, 0.88); g.lineTo(0.9, 0.74); g.moveTo(0.9, 0.88); g.lineTo(0.76, 0.88); },
  boat(g) { g.beginPath(); g.moveTo(0.06, 0.6); g.quadraticCurveTo(0.5, 0.86, 0.94, 0.6); g.lineTo(0.84, 0.66); g.lineTo(0.16, 0.66); g.closePath(); g.moveTo(0.5, 0.66); g.lineTo(0.5, 0.14); g.lineTo(0.78, 0.5); g.lineTo(0.5, 0.5); },
};
function glyph(g, name, x, y, size, { fill = null, colour = INKS, width = 0.07 } = {}) {
  g.save();
  g.translate(x, y); g.scale(size, size);
  g.lineCap = 'round'; g.lineJoin = 'round';
  GLYPHS[name](g);
  if (MASK) { g.fillStyle = g.strokeStyle = '#fff'; if (fill) g.fill('evenodd'); g.lineWidth = width; g.stroke(); g.restore(); return; }
  if (fill) { g.fillStyle = fill; g.fill('evenodd'); }
  g.lineWidth = width;
  g.strokeStyle = 'rgba(30,16,4,0.5)'; g.translate(-0.012, -0.012); g.stroke();
  g.translate(0.022, 0.022); g.strokeStyle = 'rgba(255,236,200,0.4)'; g.stroke();
  g.translate(-0.01, -0.01); g.strokeStyle = colour; g.stroke();
  g.restore();
}
const FRIEZE = ['ankh', 'eye', 'reed', 'water', 'bird', 'sun', 'djed', 'scarab'];
function frieze(g, x, y, w, size, seed = 0) {
  const n = Math.floor(w / (size * 1.12));
  for (let i = 0; i < n; i++) glyph(g, FRIEZE[(i * 3 + seed) % FRIEZE.length], x + i * size * 1.12, y, size, { colour: i % 3 === 0 ? BLUE : INKS });
}
function bands(g, x, y, w, h) {
  const cols = [BLUE, GOLDS, RED, GOLDS, TEAL];
  const step = h / cols.length;
  cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(x, y + i * step, w, step + 0.5); });
  g.strokeStyle = INKS; g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
}

// a profile figure in the Egyptian canon: shoulders square to us, head and legs in profile
function figure(g, x, y, h, { arm = 'forward', colour = RED, crown = true } = {}) {
  const u = h / 10;
  const P = (fn) => () => { g.beginPath(); fn(); };
  carve(g, P(() => { // legs, striding
    g.moveTo(x - 0.4 * u, y - 4.6 * u); g.lineTo(x - 1.5 * u, y); g.lineTo(x - 0.9 * u, y); g.lineTo(x + 0.1 * u, y - 4.2 * u);
    g.lineTo(x + 1.0 * u, y); g.lineTo(x + 1.7 * u, y); g.lineTo(x + 0.6 * u, y - 4.6 * u); g.closePath();
  }), '#8f5a3a');
  carve(g, P(() => { g.moveTo(x - 1.1 * u, y - 5.4 * u); g.lineTo(x + 1.2 * u, y - 5.4 * u); g.lineTo(x + 1.6 * u, y - 3.4 * u); g.lineTo(x - 1.3 * u, y - 3.4 * u); g.closePath(); }), '#efe4c8');
  carve(g, P(() => { g.moveTo(x - 1.3 * u, y - 8.2 * u); g.lineTo(x + 1.3 * u, y - 8.2 * u); g.lineTo(x + 0.7 * u, y - 5.4 * u); g.lineTo(x - 0.7 * u, y - 5.4 * u); g.closePath(); }), '#8f5a3a');
  carve(g, P(() => { g.ellipse(x, y - 8.2 * u, 1.3 * u, 0.45 * u, 0, 0, Math.PI * 2); }), BLUE, 2);
  if (arm === 'forward') carve(g, P(() => { g.moveTo(x + 1.1 * u, y - 8.0 * u); g.lineTo(x + 3.4 * u, y - 6.9 * u); g.lineTo(x + 3.4 * u, y - 6.4 * u); g.lineTo(x + 1.0 * u, y - 7.2 * u); g.closePath(); }), '#8f5a3a');
  if (arm === 'up') carve(g, P(() => { g.moveTo(x + 1.0 * u, y - 7.8 * u); g.lineTo(x + 2.6 * u, y - 10.4 * u); g.lineTo(x + 3.1 * u, y - 10.2 * u); g.lineTo(x + 1.3 * u, y - 7.1 * u); g.closePath(); }), '#8f5a3a');
  carve(g, P(() => { g.moveTo(x - 1.1 * u, y - 7.9 * u); g.lineTo(x - 1.7 * u, y - 5.6 * u); g.lineTo(x - 1.2 * u, y - 5.5 * u); g.lineTo(x - 0.7 * u, y - 7.4 * u); g.closePath(); }), '#8f5a3a');
  // head: nemes in profile, no face drawn, only the line of the brow
  carve(g, P(() => {
    g.moveTo(x - 0.9 * u, y - 8.4 * u); g.lineTo(x - 1.4 * u, y - 9.0 * u); g.quadraticCurveTo(x - 1.0 * u, y - 10.9 * u, x + 0.3 * u, y - 10.6 * u);
    g.lineTo(x + 0.9 * u, y - 9.8 * u); g.lineTo(x + 0.95 * u, y - 9.0 * u); g.lineTo(x + 0.4 * u, y - 8.5 * u); g.closePath();
  }), crown ? GOLDS : colour);
  g.strokeStyle = BLUE; g.lineWidth = 3;
  if (MASK) { g.save(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 3.4; }
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x - 1.25 * u + i * 0.1 * u, y - (9.1 + i * 0.4) * u); g.lineTo(x + 0.2 * u, y - (9.4 + i * 0.3) * u); g.stroke(); }
  if (MASK) g.restore();
}

// ── panels ─────────────────────────────────────────────────────────
const SCENES = { edu: ['scroll', 'reed'], hult: ['globe', 'boat'], sih: ['flame', 'sun'], qr: ['seal', 'scroll'], git: ['ankh', 'serpent'] };

// Sunk relief, the way the walls at Giza are cut: no paint, the figure is cut back into the stone.
// The floor of the cut is a shade darker and tool-marked; the inner wall facing away from the light
// (upper left) falls into shadow, the wall opposite catches it.
function sunk(g, w, h, scale, drawMask, depth = 4) {
  const [m, mg] = canvas(w, h, scale);
  MASK = true;
  try { drawMask(mg); } finally { MASK = false; }
  mg.globalCompositeOperation = 'source-in'; mg.fillStyle = '#fff'; mg.fillRect(0, 0, w, h);
  const layer = (colour, dx, dy) => {
    const [l, lg] = canvas(w, h, scale);
    lg.drawImage(m, 0, 0, w, h);
    lg.globalCompositeOperation = 'source-in'; lg.fillStyle = colour; lg.fillRect(0, 0, w, h);
    if (dx || dy) { lg.globalCompositeOperation = 'destination-out'; lg.drawImage(m, dx, dy, w, h); }
    g.drawImage(l, 0, 0, w, h);
  };
  layer('rgba(78, 52, 24, 0.3)', 0, 0);                    // the cut floor
  layer('rgba(255, 240, 210, 0.07)', 0, 0);                // chisel dust left in it
  layer('rgba(32, 18, 6, 0.8)', depth, depth);             // shadowed inner wall
  layer('rgba(36, 20, 8, 0.4)', depth * 0.45, depth * 0.45);
  layer('rgba(255, 238, 206, 0.6)', -depth * 0.7, -depth * 0.7); // lit inner wall
}
const WALL = '#b3935f';

export function relief(entry, i) {
  const S = 1.5;
  const [c, g] = canvas(1024, 768, S);
  stone(g, 1024, 768, WALL, i + 3);
  sunk(g, 1024, 768, S, (m) => {
    // registers: a border groove and a frieze of signs above and below
    m.strokeStyle = '#fff'; m.lineWidth = 6;
    m.strokeRect(18, 18, 988, 732);
    m.lineWidth = 4;
    m.beginPath(); m.moveTo(30, 118); m.lineTo(994, 118); m.moveTo(30, 704); m.lineTo(994, 704); m.stroke();
    frieze(m, 46, 40, 940, 62, i);
    frieze(m, 60, 712, 920, 36, i + 3);

    // the scene: the king, and what he carried out of that chapter
    const [a, b] = SCENES[entry.vis] ?? ['ankh', 'eye'];
    figure(m, 170, 690, 520, { arm: i % 2 ? 'up' : 'forward' });
    glyph(m, a, 270, 260, 190, { fill: true, width: 0.05 });
    glyph(m, b, 300, 470, 120, { fill: true, width: 0.06 });

    // the record, cut in the stone beside him
    m.lineWidth = 3;
    m.beginPath(); m.moveTo(500, 140); m.lineTo(500, 690); m.stroke();
    text(m, entry.tag.toUpperCase(), 740, 178, { size: 26 });
    wrap(m, entry.title, 740, 236, 440, 54, { size: 44, font: DISPLAY, weight: 700, max: 460 });
    m.lineWidth = 3;
    m.beginPath(); m.moveTo(560, 380); m.lineTo(920, 380); m.stroke();
    text(m, entry.where, 740, 414, { size: 30, font: BODY, weight: 700, max: 440 });
    wrap(m, entry.text, 740, 470, 420, 38, { size: 30, font: BODY, weight: 700 });
    entry.chips?.slice(0, 2).forEach((chip, k) => {
      const x = 560 + k * 220, y = 650;
      m.lineWidth = 3; m.beginPath(); m.roundRect(x, y - 24, 200, 48, 24); m.stroke();
      text(m, chip, x + 100, y, { size: 22, font: DISPLAY, max: 180 });
    });
  }, 3.2);
  return texture(c);
}

// the band that wraps the front of a column: only the middle third faces the hall
export function pillarBand(group) {
  const [c, g] = canvas(1536, 1024);
  stone(g, 1536, 1024, '#b5432a', 7);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 1536, 1024);
  const x0 = 512, w = 512, cx = x0 + w / 2;
  bands(g, 0, 20, 1536, 40);
  bands(g, 0, 964, 1536, 40);
  g.fillStyle = '#e9d6ac';
  g.fillRect(x0 + 20, 90, w - 40, 844);
  g.strokeStyle = INKS; g.lineWidth = 4; g.strokeRect(x0 + 20, 90, w - 40, 844);
  glyph(g, 'eye', cx - 60, 110, 120, { fill: BLUE });
  text(g, group.title.toUpperCase(), cx, 270, { size: 52, max: w - 70 });
  text(g, group.note, cx, 322, { size: 30, font: BODY, weight: 700, colour: RED, max: w - 80 });
  g.strokeStyle = INKS; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x0 + 70, 352); g.lineTo(x0 + w - 70, 352); g.stroke();
  const tools = group.tools.slice(0, 7);
  tools.forEach((t, k) => {
    const y = 404 + k * 72;
    glyph(g, FRIEZE[k % FRIEZE.length], x0 + 60, y - 22, 44, { colour: k % 2 ? BLUE : INKS });
    text(g, t, cx + 22, y, { size: 38, font: BODY, weight: 700, max: w - 150 });
  });
  // painted reeds on the rest of the shaft
  g.strokeStyle = 'rgba(30,14,4,0.55)'; g.lineWidth = 6;
  for (let x = 30; x < 1536; x += 64) {
    if (x > x0 && x < x0 + w) continue;
    g.beginPath(); g.moveTo(x, 70); g.lineTo(x, 950); g.stroke();
  }
  return texture(c);
}

// a stela for each project: round-topped, winged sun in the lunette, the name in a cartouche
const MARKS = { voyager: 'boat', omen: 'serpent', lgpsm: 'seal', facelock: 'face', agni: 'flame', chainflow: 'chain', webguard: 'shield' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export function stela(project, i) {
  const [c, g] = canvas(768, 1152, 1.3);
  stone(g, 768, 1152, '#d8c49a', i + 11);
  // winged sun
  g.save();
  g.translate(384, 150);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.moveTo(s * 60, -10 + k * 14);
      g.quadraticCurveTo(s * 200, -40 + k * 18, s * (300 - k * 30), -6 + k * 20);
      g.lineTo(s * 60, 10 + k * 14);
      g.closePath();
      g.fillStyle = [BLUE, GOLDS, TEAL, RED][k]; g.fill();
      g.strokeStyle = INKS; g.lineWidth = 2; g.stroke();
    }
  }
  g.beginPath(); g.arc(0, 0, 54, 0, Math.PI * 2); g.fillStyle = RED; g.fill(); g.stroke();
  g.restore();
  text(g, ROMAN[i] ?? String(i + 1), 384, 262, { size: 40, colour: RED });
  // cartouche
  g.strokeStyle = INKS; g.lineWidth = 5;
  g.beginPath(); g.roundRect(150, 300, 468, 150, 75); g.stroke();
  g.beginPath(); g.moveTo(150, 470); g.lineTo(618, 470); g.stroke();
  text(g, project.title.toUpperCase(), 384, 376, { size: 72, max: 400 });
  wrap(g, project.kicker, 384, 520, 600, 40, { size: 34, font: BODY, weight: 700, colour: BLUE });
  glyph(g, MARKS[project.id] ?? 'ankh', 244, 600, 280, { fill: i % 2 ? GOLDS : BLUE, width: 0.045 });
  project.tags.forEach((t, k) => {
    const x = 140 + k * 164;
    g.strokeStyle = INKS; g.lineWidth = 2;
    g.beginPath(); g.roundRect(x, 920, 152, 50, 25); g.stroke();
    text(g, t, x + 76, 945, { size: 22, font: DISPLAY, max: 136 });
  });
  frieze(g, 70, 1010, 640, 52, i + 2);
  return texture(c);
}

export function starCeiling() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#14214f'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = GOLDS;
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
    const x = i * 128 + 64 + (k % 2) * 64, y = k * 128 + 64;
    g.beginPath();
    for (let p = 0; p < 10; p++) {
      const a = (p / 10) * Math.PI * 2 - Math.PI / 2, r = p % 2 ? 9 : 24;
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.fill();
  }
  const t = texture(c, true);
  return t;
}

// fonts have to be in before any canvas uses them
export const fontsReady = () => Promise.all([
  document.fonts.load(`700 40px ${DISPLAY}`),
  document.fonts.load(`700 40px ${BODY}`),
  document.fonts.load(`600 40px ${BODY}`),
]).catch(() => null);
