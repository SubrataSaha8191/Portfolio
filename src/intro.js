// The way in. While the world is built, blank pages gather into a crown that will not hold together, and say nothing of the story.
// On entering, the crown breaks, moving scenes strike one after another, and the name they are all inside settles into the very place it has on the cover.
// The drawing itself is in storm.js and runs in a worker; this is its hand on the page.
const FACE = '"Grenze Gotisch Variable"', $ = (q) => document.querySelector(q);

// the name as a picture: red is the letter, green the same letter worn thinner, so that the difference is a fine lit edge
function letters(text) {
  const q = document.createElement('canvas').getContext('2d'); q.font = `900 300px ${FACE}`; const m = q.measureText(text), l = -m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, up = m.actualBoundingBoxAscent, dn = m.actualBoundingBoxDescent;
  const W = 2048, k = W / (r - l), H = Math.ceil((up + dn) * k), make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; }, [a, x] = make(), [b, y] = make(), [c, z] = make();
  x.font = `900 ${300 * k}px ${FACE}`; x.fillStyle = '#f00'; x.fillText(text, -l * k, up * k); y.drawImage(a, 0, 0); y.globalCompositeOperation = 'destination-in'; for (let i = 0; i < 16; i++) y.drawImage(a, Math.cos(i * .3927) * 6, Math.sin(i * .3927) * 6); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#0f0'; y.fillRect(0, 0, W, H);
  z.fillStyle = '#000'; z.fillRect(0, 0, W, H); z.globalCompositeOperation = 'lighter'; z.drawImage(a, 0, 0); z.drawImage(b, 0, 0); const w = r - l, mid = (dn - up) / 2;
  return { pic: c, cuts: [1, 2, 3].map((n) => (q.measureText(text.slice(0, n)).width - l) / w), em: 300 / w, base: [(m.width / 2 - (l + w / 2)) / w, mid / w] };
}

export async function title(calm, text = 'SAHA') {
  const canvas = $('#race'), on = {}, name = letters(text), glyph = await createImageBitmap(name.pic), dpr = () => Math.min(devicePixelRatio || 1, 1.5, 2400 / Math.max(innerWidth, innerHeight));
  const init = { glyph, em: name.em, cuts: name.cuts, base: name.base, calm, w: innerWidth, h: innerHeight, dpr: dpr() }; let tell, shut = () => {}, broken = false, blank = false, inked; const printed = new Promise((ok) => { inked = ok; }), up_ = new Promise((ok) => { on.alive = ok; });
  const heard = ({ type, x }) => { if (type === 'fail') { console.warn('storm', x); broken = true; on.formed?.(); } if (type === 'load') loaded(x); if (type === 'blank') { console.warn('pages', x); blank = true; } if (type === 'fail') on.alive(); if (type === 'printed' || type === 'blank' || type === 'fail') inked(); on[type]?.(x); };
  if (canvas.transferControlToOffscreen) { const w = new Worker(new URL('./storm.worker.js', import.meta.url), { type: 'module' }), c = canvas.transferControlToOffscreen(); w.onmessage = (e) => heard(e.data); w.onerror = (e) => heard({ type: 'fail', x: e.message }); tell = (m, t) => w.postMessage(m, t); tell({ init, canvas: c }, [c, glyph]); shut = () => setTimeout(() => w.terminate(), 200); }
  else { const { brew } = await import('./storm'); let it = null; const early = []; tell = (m) => (it ? it.hear(m) : early.push(m)); brew(canvas, heard, init).then((x) => { it = x; early.forEach(x.hear); on.alive(); }).catch((e) => heard({ type: 'fail', x: String(e) })); }
  const size = () => tell({ size: [innerWidth, innerHeight, dpr()] }), move = (e) => tell({ mouse: [(e.clientX / innerWidth - .5) * 2, (e.clientY / innerHeight - .5) * 2] }); addEventListener('resize', size); if (!calm) addEventListener('pointermove', move); canvas.classList.add('on');
  await Promise.race([up_, new Promise((ok) => setTimeout(ok, 2000))]); // let the storm take off before the page begins its heavy lifting: a worker cannot start while the page is busy
  const done = () => { removeEventListener('resize', size); removeEventListener('pointermove', move); tell({ gone: true }); shut(); $('#opening').remove(); };
  return {
    load(k) { tell({ load: Math.min(1, k) }); },
    /** resolves when the crown stands complete, and says whether there is a show to play */
    async formed() { if (!calm) await Promise.race([printed, new Promise((ok) => setTimeout(ok, 7000))]); return new Promise((ok) => { const t = setTimeout(() => ok(false), 9000); on.formed = () => { clearTimeout(t); ok(!broken); }; if (broken) on.formed(); tell({ load: 1, ready: true }); }); },
    done,
    /** wake: the world starts, unseen · show: the page around it · meet: the cover's own name takes over · land: the end */
    play({ audio, wake, show, meet, land, where }) {
      const box = $('#opening'), skip = $('#skip'); box.classList.add('racing'); let off = false, up = false; const t0 = performance.now();
      const aim = () => { if (!up) return; const t = where(); if (t) tell({ target: t }); requestAnimationFrame(aim); };
      Object.assign(on, { charge: () => { audio.hit('heart', 1); audio.rise(1); }, shatter: () => { audio.hit('shatter', 1); audio.hit('cloak', 1, .7); for (let i = 0; i < 16; i++) setTimeout(() => audio.flick(.4, .8 + (i % 5) * .1), i * 70); }, come: () => audio.hit('cloak', .9, .6), flick: (i) => { audio.flick(i < 5 ? .7 : .38, .95 + (i % 4) * .10); if (i % 3 === 0) audio.hit('cloak', .3, 1.7 + (i % 2) * .2); }, pull: () => { audio.hit('heart', .8, .8); audio.rise(6.9); }, wake: () => { if (!up) { up = true; wake(); aim(); } }, slam: () => { audio.hit('braam', 1); box.style.background = 'none'; box.style.pointerEvents = 'none'; end(); }, show, meet: () => { meet(); audio.hit('cloak', .7); }, land: () => { up = false; done(); land(); } });
      const hop = (e) => { if (off || e.repeat || e.key === 'Tab' || performance.now() - t0 < 400) return; e.preventDefault?.(); audio.hush(); tell({ skip: true }); end(); }, kinds = ['pointerdown', 'keydown', 'wheel']; function end() { off = true; skip.hidden = true; for (const n of kinds) removeEventListener(n, hop); }
      skip.hidden = false; for (const n of kinds) addEventListener(n, hop, { passive: false }); tell(blank ? { skip: true } : { enter: true });
    },
  };
}
export function loaded(k) { const n = Math.min(100, Math.round(k * 100)), el = $('#load'); if (!el) return; el.setAttribute('aria-valuenow', n); el.textContent = n; }
