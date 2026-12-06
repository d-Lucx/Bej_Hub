'use client';

import React, { useState } from 'react';
import { UsersRound } from 'lucide-react';
import { avatarMoodLabels, CharacterAvatar, type AvatarMood } from './CharacterAvatar.tsx';
import { castlePortraits, findCastlePortrait, type CharacterId } from './character-roster.ts';

export function CharacterRoster({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<CharacterId>('dumbledore');
  const [mood, setMood] = useState<AvatarMood>('calm');
  const [paused, setPaused] = useState(false);
  const portrait = findCastlePortrait(selected)!;

  return <details className="hwv-panel hwv-roster" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><UsersRound size={18} aria-hidden="true" /> Castle portrait gallery</summary>
    {open && <>
      <div className="hwv-roster-preview">
        <CharacterAvatar character={selected} mood={mood} size="lg" reducedMotion={reducedMotion || paused} decorative />
        <div><h3>{portrait.name}</h3>
          <label className="hwv-picker">Portrait mood preview <select value={mood} onChange={event => setMood(event.target.value as AvatarMood)}>
            {(Object.keys(avatarMoodLabels) as AvatarMood[]).map(value => <option key={value} value={value}>{avatarMoodLabels[value]}</option>)}
          </select></label>
          <button className="hw-text-button" type="button" aria-pressed={paused || reducedMotion} disabled={reducedMotion}
            onClick={() => setPaused(value => !value)}>Pause portrait motion</button>
        </div>
      </div>
      <ul className="hwv-roster-list" aria-label="Castle portraits">
        {castlePortraits.map(character => <li key={character.id}>
          <button type="button" aria-pressed={selected === character.id} onClick={() => setSelected(character.id)}>
            <CharacterAvatar character={character.id} size="sm" reducedMotion showBadge={false} decorative />
            <span>{character.name}</span>
          </button>
        </li>)}
      </ul>
    </>}
  </details>;
}
