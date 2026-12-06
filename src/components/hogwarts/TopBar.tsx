'use client';

import React from 'react';
import { Castle, Keyboard, Map, Volume2, VolumeX } from 'lucide-react';

export type RendererChoice = 'three' | 'phaser';

export function TopBar({ renderer, onRenderer, motion, toggleMotion, audible, toggleAudio, onMap, onShortcuts, owner }: {
  renderer: RendererChoice; onRenderer: (choice: RendererChoice) => void; motion: boolean; toggleMotion: () => void;
  audible: boolean; toggleAudio: () => void; onMap: () => void; onShortcuts: () => void; owner: boolean;
}) {
  return <header className="h4-top">
    <div className="h4-title"><Castle size={24} aria-hidden="true" /><div><h1>Hogwarts Office</h1><p>{owner ? 'Local owner session' : 'Castle preview'}</p></div></div>
    <div className="h4-toolbar">
      <label>Renderer <select aria-label="Renderer" value={renderer} onChange={event => onRenderer(event.target.value as RendererChoice)}>
        <option value="three">Three.js castle</option><option value="phaser">Phaser Great Hall</option>
      </select></label>
      <button type="button" onClick={onMap}><Map size={17} aria-hidden="true" /> Floor map</button>
      <button type="button" onClick={toggleMotion} aria-pressed={!motion}>Pause motion</button>
      <button type="button" onClick={toggleAudio} aria-pressed={audible} aria-label="Castle audio">
        {audible ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />} Audio {audible ? 'on' : 'off'}
      </button>
      <button type="button" onClick={onShortcuts} aria-keyshortcuts="?" aria-label="Keyboard shortcuts"><Keyboard size={17} aria-hidden="true" /><span>Shortcuts</span></button>
    </div>
  </header>;
}
