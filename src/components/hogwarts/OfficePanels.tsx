'use client';

import React, { useEffect, useState } from 'react';
import type { OperatorSnapshot } from '../../hogwarts/operator-handler.ts';
import type { ProjectState } from '../../hogwarts/project-contracts.ts';
import type { OfficeDialogue, OfficeTask } from '../../lib/hogwarts/office-types.ts';
import { castleRooms, type RoomId } from '../../lib/hogwarts/floor-map-layout.ts';
import type { CharacterId } from './character-roster.ts';
import { castlePortraits } from './character-roster.ts';
import { CharacterAvatar } from './CharacterAvatar.tsx';
import { officeTabs, type OfficeTab } from './BottomDock.tsx';
import type { OfficeMutation, TodayRecords } from './castle-office-data.ts';
import { ROOM_DEFINITIONS } from '../../scene/castle-cast.ts';
import type { RoomOccupancySample } from '../../lib/hogwarts/roomOccupancy.ts';
import { RoomOccupancySparkline } from './RoomOccupancySparkline.tsx';
import { SentimentDashboard } from './SentimentDashboard.tsx';
import { TaskTriage } from './TaskTriage.tsx';
import { AdmissionApprovalCards } from './AdmissionApprovalCards.tsx';
import { OfficeMemory } from '../../../app/hogwarts/office-front.tsx';
import OutlookBatchApproval from '../../../app/hogwarts/outlook-batch-approval.tsx';

export function OfficePanels({ actions, projectId, occupancy = [], tab, openDesk, state, operator, today, tasks, room, chamberOpen, dialogues, busy, save, selectCharacter, onChamber, refresh, roomControls }: {
  actions?: React.ReactNode; projectId?:string; tab: OfficeTab; openDesk: (desk: 'planning' | 'projects') => void; state: ProjectState | null; operator: OperatorSnapshot | null; today: TodayRecords | null;
  tasks: OfficeTask[]; room: RoomId | 'overview'; chamberOpen: boolean; dialogues: OfficeDialogue[]; busy: boolean; save: OfficeMutation;
  selectCharacter: (id: CharacterId) => void; onChamber: () => void; refresh: () => void;
  roomControls: React.ReactNode; occupancy?: readonly RoomOccupancySample[];
}) {
  const [now, setNow] = useState<Date>();
  useEffect(() => setNow(new Date()), [dialogues]);
  const relevantRoom = castleRooms.find(item => item.id === room);
  const roomDetails = ROOM_DEFINITIONS.find(item => item.id === room);
  const activeRun = operator?.runHistory.find(run => run.state === 'running');
  const snapshot = today?.snapshot;
  const reminders = snapshot?.plan?.reminders ?? [];
  const reminderStatus = reminders.length ? <ul className="h4-text-list" aria-label="Secretary reminder status">
    {reminders.map((reminder, index) => <li key={index}>
      <strong>{snapshot?.plan?.tasks.find(task => task.id === reminder.taskId)?.title ?? 'Saved task'}</strong>
      <span>{reminder.channel} · {reminder.state}</span>
    </li>)}
  </ul> : null;
  const approvals = state?.projects.flatMap(project => project.tasks.flatMap(task => task.executionApproval ? [{ project, task, approval: task.executionApproval }] : [])) ?? [];

  function panel(id: OfficeTab) {
    switch (id) {
      case 'castle': return <>
        <p className="h4-eyebrow">{relevantRoom ? { main: 'Main Floor', upper: 'Upper Towers', dungeon: 'Dungeons' }[relevantRoom.floor] : 'All floors'}{roomDetails && ` · ${roomDetails.subtitle}`}</p>
        <h2>{relevantRoom?.title ?? 'Castle overview'}</h2>
        {roomDetails && <><p>{roomDetails.operationalFunction}</p>
          <p className="h4-markers">{roomDetails.architecturalMarkers?.slice(0,3).join(' · ')}</p></>}
        {room !== 'overview' && <RoomOccupancySparkline room={room} now={new Date(occupancy.at(-1)?.at ?? now ?? 0)} samples={occupancy} />}
        {roomControls}
        <div className="h4-toolbar">{relevantRoom && <a href={relevantRoom.route}>Open room workspace</a>}
        {state && <button type="button" onClick={onChamber}>{chamberOpen ? 'Lock Chamber preview' : 'Review Chamber preview'}</button>}</div>
      </>;
      case 'today': return <><h2>Today · Manila</h2>
        {snapshot?.plan ? <ul className="h4-text-list">{snapshot.plan.tasks.map(task => <li key={task.id}>
          <strong>{task.title}</strong><span>{task.start && task.end ? `${task.start}–${task.end}` : 'Unplaced'}</span>
        </li>)}</ul> : <p role="status">{today?.message ?? 'No saved Secretary plan available.'}</p>}
        {reminderStatus}<button type="button" onClick={() => openDesk('planning')}>Open the planning desk</button></>;
      case 'tasks': return <><h2>Task triage</h2><button type="button" onClick={() => openDesk('projects')}>Open project workspaces</button><TaskTriage key={projectId} projectId={projectId} state={state} tasks={tasks} save={save} busy={busy} />{reminderStatus}</>;
      case 'agents': return <><h2>Agents and portraits</h2>
        <div className="h4-toolbar">
          <p>{state?.agentsAvailable === false ? 'Busy · automatic pickup paused' : state ? 'Available' : 'Availability unknown'}</p>
          {state && <button type="button" disabled={busy} onClick={() => void save('agents/availability', { expectedRevision: state.revision, available: state.agentsAvailable === false })}>
            {state.agentsAvailable === false ? 'Resume automatic pickup' : 'Pause automatic pickup'}</button>}
        </div>
        <ul className="hwv-roster-list h4-roster">{castlePortraits.map(portrait => <li key={portrait.id}>
          <button type="button" onClick={() => selectCharacter(portrait.id)}><CharacterAvatar character={portrait.id} size="sm" reducedMotion decorative showBadge={false} />{portrait.name}</button>
        </li>)}</ul></>;
      case 'sentiment': return <><h2>Sentiment</h2>{now && <SentimentDashboard dialogues={dialogues}
        agents={castlePortraits.map(portrait => ({ id: portrait.id, house: portrait.house }))} now={now} simulated sessionOnly />}
        <a href="/hogwarts?panel=rooms#rooms-headmaster-heading">Open saved-state Q&amp;A</a></>;
      case 'memory': return <><h2>Office Memory</h2>{state && <OfficeMemory/>}<p>Use the Library workspace for scoped notes and exact policy reviews.</p><a href="/hogwarts?panel=rooms#rooms-library-heading">Open the Library</a>
        {operator?.roster.agents.length && state?.projects.length ? <details className="h4-details"><summary>Undo a reviewed lesson</summary>
          <form className="h4-form" onSubmit={async event => {
            event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
            const lessonId = String(data.get('lessonId'));
            if (await save(`memory/${encodeURIComponent(lessonId)}/undo`, { agentId: data.get('agentId'), projectId: data.get('projectId'), expectedVersion: Number(data.get('version')), expectedDigest: data.get('digest') })) form.reset();
          }}>
            <label>Agent <select name="agentId">{operator.roster.agents.filter(agent => agent.status !== 'disabled').map(agent => <option key={agent.agentId} value={agent.agentId}>{agent.displayName}</option>)}</select></label>
            <label>Project <select name="projectId">{state.projects.map(project => <option value={project.id} key={project.id}>{project.name}</option>)}</select></label>
            <label>Lesson ID <input name="lessonId" required pattern="[a-z][a-z0-9\-]{1,63}" /></label>
            <label>Reviewed version <input name="version" type="number" min={1} required /></label>
            <label>Reviewed digest <input name="digest" pattern="[a-f0-9]{64}" required /></label>
            <button type="submit" disabled={busy}>Append undo record</button>
          </form></details> : null}</>;
      case 'approvals': return <><h2>Approvals</h2>
        {!approvals.length ? <p>No saved execution approvals available.</p> : <ul className="h4-text-list">{approvals.map(({ project, task, approval }) => <li key={`${project.id}:${task.id}`}>
          <strong>{project.name} · {task.title}</strong><details><summary>{approval.state}</summary>Version {approval.version}</details></li>)}</ul>}
        {today?.outlookEnabled && snapshot?.plan && <OutlookBatchApproval key={snapshot.snapshotVersion} snapshot={snapshot}/>}
        {state && <AdmissionApprovalCards/>}<a href="/hogwarts?panel=research">Review exact launch decisions</a></>;
      case 'connections': return <><h2>Connections</h2><dl className="h4-shortcuts">
        <div><dt>Owner</dt><dd>{state ? 'Connected' : 'Connect the local owner'}</dd></div>
        <div><dt>Secretary</dt><dd>{snapshot ? 'Saved plan available' : today?.message ?? 'Unavailable'}</dd></div>
        <div><dt>Worker admission</dt><dd>{operator?.admission.state ?? 'Unknown'}</dd></div>
      </dl><div className="h4-toolbar"><a href="/hogwarts/connect">Connect owner</a><a href="/hogwarts?panel=operator">Open Operator</a>
        <button type="button" onClick={refresh} disabled={busy}>Refresh records</button></div>
        {activeRun && operator && <details className="h4-details"><summary>Report a fault for the active run</summary>
          <form className="h4-form" onSubmit={event => {
            event.preventDefault(); const data = new FormData(event.currentTarget);
            void save('runner/failure', { runId: activeRun.runId, fence: activeRun.fence, expectedRevision: operator.stopReview.ledgerRevision, kind: data.get('kind') });
          }}><p>Run <code>{activeRun.runId}</code></p><label>Fault <select name="kind"><option value="context_exhausted">Context exhausted</option>
            <option value="rate_limited">Rate limited</option><option value="truncated">Output truncated</option></select></label>
            <button type="submit" disabled={busy}>Request fault settlement</button></form>
        </details>}</>;
    }
  }
  return <div id="h4-office-hud">
    {officeTabs.map(item => <section key={item.id} id={`h4-panel-${item.id}`} role="tabpanel" aria-labelledby={`h4-tab-${item.id}`}
      className="h4-panel" hidden={tab !== item.id} tabIndex={tab === item.id ? 0 : -1}>
      {tab === item.id && ['castle','today','tasks'].includes(tab) && actions}
      {tab === item.id || item.id === 'tasks' ? panel(item.id) : null}
    </section>)}
  </div>;
}
