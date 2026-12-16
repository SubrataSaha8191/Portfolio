// The film follows the scroll like a body with weight, not a cursor: it gathers speed, carries its momentum
// when the wheel stops, and settles without ever overshooting (a critically damped spring).
const STIFF = 3.4; // higher follows tighter, lower glides longer

export function follow(body, target, dt, quick) {
  const step = dt / Math.max(Math.ceil(dt * 120), 1);
  for (let left = dt; left > 1e-6; left -= step) {
    const gap = target - body.at;
    const top = quick + Math.max(0, Math.abs(gap) - 2.5) * 2.2; // never faster than a quick stride, except on long jumps
    let pull = STIFF * STIFF * gap - 2 * STIFF * body.v;
    if (pull * body.v >= 0) pull = Math.min(Math.max(pull, -top * 3), top * 3); // push off, don't lurch
    body.v = Math.min(Math.max(body.v + pull * step, -top), top);
    body.at += body.v * step;
  }
  if (Math.abs(target - body.at) < 0.002 && Math.abs(body.v) < 0.012) { body.at = target; body.v = 0; }
  return body.at;
}
