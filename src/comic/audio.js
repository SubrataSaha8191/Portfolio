import { score } from './score';

// Battle-cry slot. Put the file in /public/audio and set its path here.
// Until then the ignition uses the score's own impact. Browsers only allow sound after a click,
// so the very first load is silent; "Ignite again" and hold-to-charge can be heard.
const SRC = null; // e.g. '/audio/battlecry.mp3'

export function playBattleCry() {
  if (!score.on) return;
  if (SRC) new Audio(SRC).play().catch(() => {});
  else score.hit();
}
