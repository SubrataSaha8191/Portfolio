import { useEffect, useState, useSyncExternalStore } from 'react';
import { score } from './score';

// the sound bars, bottom right; they also say how to get the sound started
export default function Sound() {
  const on = useSyncExternalStore(score.subscribe, () => score.on);
  const [touched, setTouched] = useState(false);
  useEffect(() => score.arm(), []);
  useEffect(() => { if (on) setTouched(true); }, [on]);
  return (
    <button type="button" className={`sound${on ? ' is-on' : ''}`} aria-pressed={on} aria-label="Music" onClick={score.toggle}>
      {!touched && <span>Click for sound</span>}
      <i /><i /><i /><i />
    </button>
  );
}
