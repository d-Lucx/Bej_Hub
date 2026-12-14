'use client';
import React from 'react';
import TaskNativeEvidence from './task-native-evidence';
import { officeBriefing } from '../../src/hogwarts/briefing';
import { assigneeNames, type AssignmentMap } from '../../src/hogwarts/assignment-contracts';
import type { SecretarySnapshot } from '../../src/hogwarts/contracts';
import type { ProjectState } from '../../src/hogwarts/project-contracts';

export default function DailyBriefing({ state, snapshot, assignments, day, sourceReady, preview, disabled, onOpen }: {
  state: ProjectState; snapshot: SecretarySnapshot | null; assignments: AssignmentMap; day: string;
  sourceReady: boolean; preview: boolean; disabled: boolean; onOpen: (projectId: string, taskId: string) => void;
}) {
  const summary = officeBriefing(state, snapshot, assignments, day);
  const tomorrow = new Date(`${day}T00:00:00Z`); tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const nextDate = tomorrow.toISOString().slice(0, 10);
  const groups = [
    ['Overdue', summary.overdue], ['Due on this date', summary.dueToday], ['Blocked work', summary.blocked],
    ['Carryover to review', summary.carryover], ['Owner completed', summary.completed], ['Cancelled', summary.cancelled],
    ['Unplaced saved tasks', summary.unscheduled],
  ] as const;
  return <section className="hw-attention hw-daily" aria-labelledby="daily-briefing-title">
    <div className="hw-section-bar"><div><p className="hw-eyebrow">DUMBLEDORE’S DAILY BRIEFING</p><h3 id="daily-briefing-title">Your day and tomorrow’s carryover</h3></div><span className="hw-pill">{preview ? 'SYNTHETIC' : 'SAVED RECORDS'}</span></div>
    <p className="hw-project-intro">{day} · Asia/Manila. {summary.planState === 'saved' ? sourceReady ? 'Saved Secretary plan available; sources have not been rescanned.' : 'Saved Secretary view is stale or unavailable; review freshness before acting.' : summary.planState === 'empty' ? 'No saved draft for this date.' : 'No Secretary snapshot for this date. Project records remain available.'}</p>
    <p className="hw-attention-total">{summary.overdue.length} overdue · {summary.dueToday.length} due on this date · {summary.blocked.length} blocked · {summary.carryover.length} carryover candidates · {summary.conflicts.length} saved-plan conflicts</p>
    <p className="hw-fine">Deadlines and carryover use explicit dates only. Completed/cancelled counts describe Hub work outcomes across saved projects, not source checkboxes. No model, planner or reminder runs when this view opens.</p>
    {summary.conflicts.length > 0 && <details open className="hw-project-history"><summary>Saved-plan conflicts · {summary.conflicts.length}</summary><ul>{summary.conflicts.slice(0, 24).map((conflict, index) => <li key={index}>{conflict.message}</li>)}</ul>{summary.conflicts.length > 24 && <p>{summary.conflicts.length - 24} more conflicts; review the full saved draft in Secretary.</p>}</details>}
    {groups.map(([label, items]) => <details key={label} className="hw-project-history"><summary>{label} · {items.length}</summary>
      {items.length ? <ul className="hw-daily-list">{items.slice(0, 24).map(item => <li key={item.id}><div><strong>{item.title}</strong>{item.dueDate && <span>Due {item.dueDate}</span>}{item.plannedDate && <span>Planned {item.plannedDate}</span>}</div>{item.projectId && item.taskId ? <button type="button" className="hw-secondary" disabled={disabled} onClick={() => onOpen(item.projectId!, item.taskId!)}>Open brief</button> : <a className="hw-text-button" href="#plan">Review saved plan</a>}</li>)}</ul> : <p className="hw-fine">No recorded items in this category.</p>}
      {items.length > 24 && <p className="hw-fine">{items.length - 24} more items remain in the project register or saved plan.</p>}
    </details>)}
    <details className="hw-project-history"><summary>Prerequisites needing completion · {summary.dependencies.length}</summary><ul>{summary.dependencies.slice(0, 24).map(item => <li key={item.id}><strong>{item.title}</strong>: {item.blockers.map(blocker => blocker.title).join(', ')}. An owner completion is required; QA alone does not release a dependency.</li>)}</ul></details>
    <p className="hw-fine">Carryover proposal: review unfinished earlier-planned briefs for {nextDate} or a later date. Check locked commitments, availability and deadlines in Secretary before explicitly rebuilding a draft under Plan &amp; reminders. This view never moves a task or changes a deadline.</p>
    <details className="hw-project-history"><summary>Linked planning, assignment and evidence · {summary.lifecycle.length}</summary>
      <p className="hw-fine">Stable Secretary identity links imports across draft changes. Project assignment and selected-plan assignment are separately labeled. Manual review records remain in the brief.</p>
      <ul className="hw-daily-list">{summary.lifecycle.slice(0, 24).map(item => <li key={`${item.projectId}:${item.taskId}`}>
        <div>
          <strong>{item.projectName} · {item.title}</strong>
          <span>Hub work: {item.workState} · Development/QA: {item.qaState}</span>
          <span>Project assignee: {item.projectAssignee ? ({...assigneeNames, dumbledore:'Dumbledore', ron:'Ron', mcgonagall:'Minerva'})[item.projectAssignee] : 'Unassigned'}</span>
          <span>Selected-plan link: {item.sourceState.replaceAll('_', ' ')} · Plan assignee: {item.sourceState === 'matched' ? item.sourceAssignee ? assigneeNames[item.sourceAssignee] : 'Unassigned' : 'Unknown'}</span>
          <span>Development revision {item.developmentRevision} · QA revision {item.reviewedRevision ?? 'none'}</span>
          <span>Saved reminders: {item.reminders.length ? item.reminders.map(reminder => `${reminder.channel} · ${reminder.state}`).join(' · ') : item.sourceState === 'matched' ? 'none recorded' : 'unknown'}</span>
          {!preview && <TaskNativeEvidence projectId={item.projectId} taskId={item.taskId} />}
        </div>
        <button type="button" className="hw-secondary" disabled={disabled} onClick={() => onOpen(item.projectId, item.taskId)}>Open brief</button>
      </li>)}</ul>
      {summary.lifecycle.length > 24 && <p className="hw-fine">{summary.lifecycle.length - 24} more briefs remain in their project workspaces.</p>}
    </details>
  </section>;
}
