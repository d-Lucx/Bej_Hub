'use client';

import React, { useEffect, useState } from 'react';
import { staffSkills } from '../../hogwarts/office-skills.ts';
import type { OfficeActivitySnapshot } from '../../hogwarts/office-activity.ts';
import type { CastleDevelopmentActivity } from '../../hogwarts/castle-roster-status.ts';
import type { OperatorSnapshot } from '../../hogwarts/operator-handler.ts';
import type { OfficeTask } from '../../lib/hogwarts/office-types.ts';
import { resetAgentFatigue } from '../../lib/hogwarts/agentStamina.ts';
import type { CharacterId } from './character-roster.ts';
import { findCastlePortrait } from './character-roster.ts';
import { AgentStaminaSparkline } from './AgentStaminaSparkline.tsx';
import { CharacterAvatar, deriveAvatarMood } from './CharacterAvatar.tsx';
import type { OfficeMutation } from './castle-office-data.ts';
import { castleCast } from '../../scene/castle-cast.ts';

const planningAgents = ['hermione', 'harry', 'cedric'] as const;

export function CharacterDrawer({ operatorStatus = 'expired', composer, activity, character, tasks, operator, revision, development, developmentWorking, available, reducedMotion, busy, save, handoff, onClose, locate, openTasks }: {
  operatorStatus?: string; composer?:React.ReactNode; activity?: OfficeActivitySnapshot | null; character: CharacterId; tasks: readonly OfficeTask[]; operator: OperatorSnapshot | null; revision?: number;
  development?: CastleDevelopmentActivity | null; developmentWorking?: boolean;
  available: boolean; reducedMotion: boolean; busy: boolean; save: OfficeMutation;
  handoff: (from: CharacterId, to: CharacterId, label: string) => void; onClose: () => void;
  locate: () => void; openTasks: () => void;
}) {
  const portrait = findCastlePortrait(character)!;
  const agent = operator?.roster.agents.find(item => findCastlePortrait(item.agentId)?.id === character);
  const live = activity?.agents.find(item=>findCastlePortrait(item.id)?.id===character);
  const current = activity?.tasks.find(item=>item.status==='Working' && item.agentId && findCastlePortrait(item.agentId)?.id===character);
  const assigned = tasks.find(task => task.projectId===agent?.currentTask?.projectId && task.taskId===agent?.currentTask?.taskId);
  const assignable = tasks.filter(task => agent?.status==='active' && task.assigneeId === character &&
    !activity?.tasks.some(item=>item.status==='Working' && item.projectId===task.projectId && item.taskId===task.taskId) && !['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'BLOCKED'].includes(task.status));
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
  const active = tasks.find(task => developmentWorking
    ? task.projectId === development?.projectId && task.taskId === development?.taskId
    : task.assigneeId === character && task.status === 'IN_PROGRESS' &&
      (task.projectId !== development?.projectId || task.taskId !== development?.taskId));
  const working = developmentWorking || !!current || !!active || live?.state==='Working';
  const scene = castleCast.find(item => item.id === character);
  return <div className="h4-inspector-body">
    <div className="h4-drawer-profile"><CharacterAvatar character={character} size="lg" decorative
      mood={deriveAvatarMood(agent?.status ?? 'idle', working ? 'IN_PROGRESS' : undefined, available)} reducedMotion={reducedMotion} showBadge={!!agent} />
      <div><span className="h4-inspector-badge">{portrait.house}</span> <span className="h4-inspector-badge">{working ? 'Working' : live?.state==='Needs Review' ? 'Needs Review' : !available ? 'Offline' : agent?.status==='paused' ? 'Paused' : 'Standby'}</span>
        <h2 id="h4-inspector-heading">{agent?.displayName ?? portrait.name}</h2>
        <p>{character === 'ron' ? 'Operations & errands' : agent?.role ?? scene?.officeRole ?? 'Castle character'}{agent && ' · '+agent.teamHouse}</p></div>
      <button className="h4-close-inspector" aria-label="Close character inspector" type="button" onClick={onClose}>×</button>
    </div>
    {(agent?.status === 'active' || (!agent && operator && character==='ron')) && composer}
    {agent && <dl className="h4-inspector-specs">
      <dt>Runtime Engine</dt><dd>{agent.engine==='codex'?'Codex CLI':agent.engine}</dd><dt>Model / Inference</dt><dd>{agent.model ?? 'Manual'}</dd>
      <dt>Memory Scope</dt><dd>{agent.memoryScope}</dd><dt>Allowed Tools</dt><dd>{agent.allowedTools.map(tool=>tool.replaceAll('_',' ')).join(', ')}</dd>
      <dt>Skills</dt><dd>{staffSkills(agent.agentId, agent).map(skill => skill.replaceAll('-', ' ')).join(' · ') || 'None configured'}</dd>
    </dl>}
    {!agent && operator && character === 'ron' && <p>Skills · {staffSkills('ron-weasley').map(skill => skill.replaceAll('-', ' ')).join(' · ')}</p>}
    {!agent && <p className="h4-markers">{operator ? 'Castle profile · No worker manifest assigned' : operatorStatus === 'expired' ? 'Connect to view worker capabilities.' : operatorStatus === 'loading' ? 'Loading worker capabilities…' : 'Worker capabilities unavailable.'}</p>}
    <div className="h4-inspector-card"><h3>Current Assignment</h3><p>{current?.title ?? active?.title ?? assigned?.title ?? assignable[0]?.title ?? 'No saved assignment available.'}</p>
      <div className="h4-toolbar"><button type="button" onClick={locate}>Locate Station in 3D</button><button type="button" onClick={openTasks}>Task Ledger</button></div>
    </div>
    {agent && now && <AgentStaminaSparkline agentName={agent.displayName} now={now} samples={agent.restedAt ? [resetAgentFatigue(agent.restedAt)] : []} />}
    {agent && agent.status !== 'disabled' && <button type="button" disabled={busy} onClick={async () => {
      const ok = await save(`agents/${agent.agentId}/rest`, { expectedRevision: operator!.roster.revision });
      setMessage(ok ? 'Rest recorded · stamina is simulated.' : 'Rest could not be saved. Review the latest roster.');
    }}>Record rest</button>}
    <div className="h4-inspector-card"><h3>Quick Handoff</h3>
      {agent && assignable.length > 0 && options.length > 0 ? <form className="h4-form" onSubmit={event => void transfer(event)}>
        <p>From Agent · {agent.displayName}</p>
        <label>To Agent <select name="to">{options.map(id => <option value={id} key={id}>{findCastlePortrait(id)?.name}</option>)}</select></label>
        <label>Task to Transfer <select name="task">{assignable.map(task => <option value={task.id} key={task.id}>{task.title}</option>)}</select></label>
        <button type="submit" disabled={busy}>Quick Handoff</button>
      </form> : <p>{operator ? 'No eligible task and recipient for this character.' : operatorStatus === 'expired' ? 'Connect the local owner to review eligible handoffs.' : 'Waiting for Operator data…'}</p>}
    </div>
    {message && <p role="status">{message}</p>}
    <a href="/hogwarts?panel=operator#op-roster-heading">Open agent profiles</a>
  </div>;
}
