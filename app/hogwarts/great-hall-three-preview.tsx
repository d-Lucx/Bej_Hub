'use client';

import { useEffect, useRef, useState } from 'react';
import { hallStops, mountGreatHall } from './great-hall-three-scene';
import './great-hall-art-preview.css';

export default function GreatHallThreePreview() {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<ReturnType<typeof mountGreatHall> | null>(null);
  const [stop, setStop] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    try {
      const mounted = mountGreatHall(host.current, setStop);
      view.current = mounted;
      return () => {
        view.current = null;
        mounted.dispose();
      };
    } catch {
      setFailed(true);
    }
  }, []);

  return <main className="hw-hall-art">
    <header>
      <a href="/hogwarts?room=great_hall">Back to castle</a>
      <h1>Great Hall</h1>
      <div className="hw-hall-three-actions">
        <button type="button" disabled={failed} onClick={() => view.current?.resetCamera()}>Reset camera</button>
        <button type="button" aria-pressed={paused} disabled={failed} onClick={() => {
          view.current?.setPaused(!paused);
          setPaused(!paused);
        }}>Pause motion</button>
      </div>
    </header>
    {failed ? <p role="alert">The 3D preview could not start. Castle navigation and character profiles are available from the office.</p>
      : <>
        <div className="hw-hall-art-view" role="group" aria-label="Playable 3D Great Hall" tabIndex={0}
          aria-describedby="hw-hall-three-help" onKeyDown={event => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            view.current?.step(event.key === 'ArrowUp' ? 1 : -1);
          }}>
          <div ref={host} aria-hidden="true" className="hw-hall-art-canvas" />
        </div>
        <p id="hw-hall-three-help">Drag to orbit and scroll to zoom. Select the red aisle to walk, or focus the scene and use Up and Down.</p>
        <p role="status">{hallStops[stop].label}</p>
      </>}
  </main>;
}
