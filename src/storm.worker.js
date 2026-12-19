import { brew } from './storm';
let it = null; const early = [];
onmessage = async ({ data: m }) => {
  if (!m.init) { if (it) it.hear(m); else early.push(m); return; }
  try { it = await brew(m.canvas, (x) => postMessage(x), m.init); early.forEach(it.hear); postMessage({ type: 'alive' }); } catch (e) { postMessage({ type: 'fail', x: String(e) }); }
};
