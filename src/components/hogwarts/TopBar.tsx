'use client';

import React, { useEffect, useState } from 'react';
import { Keyboard, Volume2, VolumeX } from 'lucide-react';
import { OfficeTabs, type OfficeTab } from './BottomDock.tsx';

const manilaClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function TopBar({ current, select, reviewCount, developmentWorking, children }: {
  children?: React.ReactNode; current: OfficeTab; select: (tab: OfficeTab) => void; reviewCount?: number; developmentWorking?: boolean;
}) {
  const [clock, setClock] = useState('--:--');
  useEffect(() => {
    const refresh = () => setClock(manilaClock.format(new Date()));
    refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <header className="h4-top">
    <h1>Bej Hub · Hogwarts Office</h1>
    <OfficeTabs current={current} select={select} reviewCount={reviewCount} />
    <div className="h4-top-meta">{children}<span>Manila {clock}</span>
      {developmentWorking && <span role="status">Development · Working</span>}
      <button type="button" onClick={() => select('approvals')}>Review Gates{reviewCount === undefined ? '' : ` (${reviewCount})`}</button>
    </div>
  </header>;
}

export function CastleSettings({ motion, toggleMotion, audible, toggleAudio, onShortcuts }: {
  motion: boolean; toggleMotion: () => void;
  audible: boolean; toggleAudio: () => void; onShortcuts: () => void;
}) {
  return <div className="h4-toolbar">
      <button type="button" onClick={toggleMotion} aria-pressed={!motion}>Pause motion</button>
      <button type="button" onClick={toggleAudio} aria-pressed={audible} aria-label="Castle audio">
        {audible ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />} Audio {audible ? 'on' : 'off'}
      </button>
      <button type="button" onClick={onShortcuts} aria-keyshortcuts="?" aria-label="Keyboard shortcuts"><Keyboard size={17} aria-hidden="true" /><span>Shortcuts</span></button>
  </div>;
}
