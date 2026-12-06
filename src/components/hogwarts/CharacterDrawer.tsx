'use client';

import React, { useEffect, useState } from 'react';
import type { OperatorSnapshot } from '../../hogwarts/operator-handler.ts';
import type { OfficeTask } from '../../lib/hogwarts/office-types.ts';
import { resetAgentFatigue } from '../../lib/hogwarts/agentStamina.ts';
import type { CharacterId } from './character-roster.ts';
import { findCastlePortrait } from './character-roster.ts';
import { AgentStaminaSparkline } from './AgentStaminaSparkline.tsx';
import { CharacterAvatar, deriveAvatarMood } from './CharacterAvatar.tsx';
import { OfficeModal } from './OfficeModal.tsx';
import type { OfficeMutation } from './castle-office-data.ts';

const planningAgents = ['hermione', 'harry', 'cedric'] as const;

export function CharacterDrawer({ character, tasks, operator, revision, available, reducedMotion, busy, save, handoff, onClose }: {
  character: CharacterId; tasks: readonly OfficeTask[]; operator: OperatorSnapshot | null; revision?: number;
  available: boolean; reducedMotion: boolean; busy: boolean; save: OfficeMutation;
  handoff: (from: CharacterId, to: CharacterId, label: string) => void; onClose: () => void;
}) {
  const portrait = findCastlePortrait(character)!;
  const agent = operator?.roster.agents.find(item => findCastlePortrait(item.agentId)?.id === character);
  const assignable = tasks.filter(task => task.assigneeId === character && !['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'BLOCKED'].includes(task.status));
  const options = planningAgents.filter(id => id !== character && operator?.roster.agents.some(agent => findCastlePortrait(agent.agentId)?.id === id && agent.status === 'active'));
  const [now, setNow] = useState<Date>();
  const [message, setMessage] = useState('');
  useEffect(() => setNow(new Date()), [agent?.restedAt]);
  async function transfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const task = assignable.find(item => item.id === form.get('task'));
    const to = options.find(id => id === form.get('to'));
    if (!task || !to || revision === undefined) return;
    const ok = await save('handoff', { expectedRevision: revision, projectId: task.projectId, taskId: task.taskId, fromAgentId: character, toAgentId: to });
    setMessage(ok ? 'Handoff saved.' : 'Handoff refused. Review the latest assignment.');
    if (ok) { handoff(character, to, task.title); onClose(); }
  }
  const active = tasks.find(task => task.assigneeId === character && task.status === 'IN_PROGRESS');
  return <OfficeModal title={portrait.name} onClose={onClose}>
    <div className="h4-drawer-profile"><CharacterAvatar character={character} size="lg" decorative
      mood={deriveAvatarMood(agent?.status ?? 'idle', active?.status, available)} reducedMotion={reducedMotion} showBadge={!!agent} />
      <div>{agent ? <><h3>{agent.displayName}</h3><p>{agent.role} · {agent.status}</p></> : <p>Visual castle character. No saved agent profile is linked.</p>}
        {active && <p>Working on {active.title}</p>}</div>
    </div>
    {agent && now && <AgentStaminaSparkline agentName={agent.displayName} now={now} samples={agent.restedAt ? [resetAgentFatigue(agent.restedAt)] : []} />}
    {agent && agent.status !== 'disabled' && <button type="button" disabled={busy} onClick={async () => {
      const ok = await save(`agents/${agent.agentId}/rest`, { expectedRevision: operator!.roster.revision });
      setMessage(ok ? 'Rest recorded · stamina is simulated.' : 'Rest could not be saved. Review the latest roster.');
    }}>Record rest</button>}
    {agent && assignable.length > 0 && options.length > 0 && <form className="h4-form" onSubmit={event => void transfer(event)}>
      <h3>Quick handoff</h3>
      <label>Task <select name="task">{assignable.map(task => <option value={task.id} key={task.id}>{task.title}</option>)}</select></label>
      <label>To <select name="to">{options.map(id => <option value={id} key={id}>{findCastlePortrait(id)?.name}</option>)}</select></label>
      <button type="submit" disabled={busy}>Save handoff</button>
    </form>}
    {message && <p role="status">{message}</p>}
    <a href="/hogwarts/operator#op-roster-heading">Open agent profiles</a>
  </OfficeModal>;
}
