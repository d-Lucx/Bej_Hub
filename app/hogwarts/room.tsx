'use client';

import { useEffect, useRef, useState } from 'react';
import { mountGreatHall } from './great-hall-three-scene';

export type Character = 'dumbledore' | 'mcgonagall' | 'hermione';

export default function Room({ selected, motion }: { selected: Character; motion: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<ReturnType<typeof mountGreatHall> | null>(null);
  const [failed, setFailed] = useState(false);
  const motionEnabled = useRef(motion);
  motionEnabled.current = motion;

  useEffect(() => {
    if (!host.current) return;
    try {
      const mounted = mountGreatHall(host.current, () => {});
      view.current = mounted;
      mounted.setPaused(!motionEnabled.current);
      return () => { view.current = null; mounted.dispose(); };
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { view.current?.setPaused(!motion); }, [motion]);

  return <div className="hw-room-frame">
    <div className="hw-room-canvas" ref={host} role="img" aria-label="Three.js Great Hall" />
    {failed && <div className="hw-room-fallback" role="status">Use the character profile buttons below.</div>}
    <div className="hw-room-note">
      {motion ? 'Great Hall' : 'Ambient motion paused'}
      <span>{selected === 'dumbledore' ? 'Headmaster' : selected === 'mcgonagall' ? 'Planning' : 'Research'}</span>
    </div>
  </div>;
}
