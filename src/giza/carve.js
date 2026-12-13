// The portrait cut into the wall as a sunk relief: the figure is chiselled below the face of the stone,
// its silhouette bevelled, its light and shade turned into depth and its features incised.

const WALL = [201, 166, 108]; // the limestone of the reveal wall

function blur(src, w, h, r) {
  // two passes of a separable box blur, close enough to a gaussian
  let a = src, b = new Float32Array(w * h);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      let acc = 0; const row = y * w;
      for (let x = -r; x <= r; x++) acc += a[row + Math.min(Math.max(x, 0), w - 1)];
      for (let x = 0; x < w; x++) {
        b[row + x] = acc / (2 * r + 1);
        acc += a[row + Math.min(x + r + 1, w - 1)] - a[row + Math.max(x - r, 0)];
      }
    }
    const c = new Float32Array(w * h);
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += b[Math.min(Math.max(y, 0), h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        c[y * w + x] = acc / (2 * r + 1);
        acc += b[Math.min(y + r + 1, h - 1) * w + x] - b[Math.max(y - r, 0) * w + x];
      }
    }
    a = c;
  }
  return a;
}

function hash(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function carvePortrait(img, canvas) {
  const w = img.naturalWidth, h = img.naturalHeight;
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, w, h);
  const d = px.data, n = w * h;

  // luminance, and what is figure: not the white (or transparent) backdrop
  const lum = new Float32Array(n), fig = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], a = d[i * 4 + 3] / 255;
    lum[i] = (0.3 * r + 0.55 * gg + 0.15 * b) / 255;
    const white = Math.min(r, gg, b) / 255;
    fig[i] = a * (white > 0.93 ? 0 : white > 0.86 ? (0.93 - white) / 0.07 : 1);
  }
  // stretch the figure's tones so the face models well
  const tones = [];
  for (let i = 0; i < n; i += 7) if (fig[i] > 0.9) tones.push(lum[i]);
  tones.sort((p, q) => p - q);
  const lo = tones[Math.floor(tones.length * 0.03)] ?? 0, hi = tones[Math.floor(tones.length * 0.97)] ?? 1;
  for (let i = 0; i < n; i++) lum[i] = Math.min(Math.max((lum[i] - lo) / (hi - lo || 1), 0), 1);

  const mask = blur(fig, w, h, 1);
  const soft = blur(lum, w, h, 2);
  const wide = blur(lum, w, h, 6);

  // depth: the wall face is 1, the cut floor sits well below and swells where the photograph is lit
  const H = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const m = mask[i] > 0.5 ? 1 : mask[i] * 2 * (mask[i] > 0.25 ? 1 : 0);
    const floor = 0.18 + soft[i] * 0.32 + (soft[i] - wide[i]) * 0.5;
    H[i] = 1 - m + m * floor;
  }
  const Hs = blur(H, w, h, 1); // a narrow bevel on every edge of the cut
  // soft mottling in the stone (a blurred random field, so no blocks)
  const rnd = new Float32Array(n);
  for (let i = 0; i < n; i++) rnd[i] = hash(i % w, (i / w) | 0);
  const mottle = blur(rnd, w, h, 5);

  const out = g.createImageData(w, h), o = out.data;
  const LX = -0.62, LY = -0.62, LZ = 0.48; // light from the upper left, raking
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const xl = x > 0 ? i - 1 : i, xr = x < w - 1 ? i + 1 : i, yu = y > 0 ? i - w : i, yd = y < h - 1 ? i + w : i;
      const nx = (Hs[xl] - Hs[xr]) * 9, ny = (Hs[yu] - Hs[yd]) * 9;
      const len = Math.hypot(nx, ny, 1);
      const diff = (nx * LX + ny * LY + LZ) / len / LZ; // 1 on a flat face
      // incised lines where the photograph has sharp dark detail: eyes, brows, mouth, folds
      const dog = soft[i] - wide[i];
      const groove = mask[i] > 0.5 ? Math.min(Math.max((-dog - 0.07) * 6, 0), 0.55) : 0;
      const depth = 1 - Hs[i];
      const grain = 0.95 + hash(x + 7, y + 3) * 0.06 + (mottle[i] - 0.5) * 0.5;
      const ao = 1 - depth * 0.28 - groove * 0.5;
      const shade = Math.min(Math.max(0.2 + diff * 0.8, 0.28), 1.45) * ao * grain;
      // dust settles in the cut: a touch warmer and darker
      o[i * 4] = Math.min(255, WALL[0] * shade + depth * 6);
      o[i * 4 + 1] = Math.min(255, WALL[1] * shade - depth * 4);
      o[i * 4 + 2] = Math.min(255, WALL[2] * shade - depth * 12);
      o[i * 4 + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
}
