'use client';

import React, { useEffect, useState } from 'react';
import { resetAgentFatigue } from '../../lib/hogwarts/agentStamina.ts';
import type { TaskStatus } from '../../lib/hogwarts/office-types.ts';
import { AgentStaminaSparkline } from './AgentStaminaSparkline.tsx';
import { CharacterAvatar, deriveAvatarMood } from './CharacterAvatar.tsx';
import { findCastlePortrait } from './character-roster.ts';

export function AgentPortraitSummary({ id, name, status, restedAt, taskStatus }: {
  id: string; name: string; status: string; restedAt?: string; taskStatus?: TaskStatus;
}) {
  const [now, setNow] = useState<Date>();
  useEffect(() => setNow(new Date()), [id, restedAt]);
  const portrait = findCastlePortrait(id);
  const samples = restedAt ? [resetAgentFatigue(restedAt)] : [];
  return <div className="hwv-agent-portrait">
    {portrait && <CharacterAvatar character={portrait.id} mood={deriveAvatarMood(status, taskStatus)} size="lg" reducedMotion decorative />}
    {now && <AgentStaminaSparkline agentName={name} samples={samples} now={now} />}
  </div>;
}
