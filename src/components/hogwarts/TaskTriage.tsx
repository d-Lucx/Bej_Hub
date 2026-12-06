'use client';

import React, { useId, useMemo, useState } from 'react';
import type { ProjectState } from '../../hogwarts/project-contracts.ts';
import type { OfficeTask, TaskStatus } from '../../lib/hogwarts/office-types.ts';
import { filterTasks, isOverdueInManila, tagSuggestions } from '../../lib/hogwarts/task-triage.ts';
import type { OfficeMutation } from './castle-office-data.ts';
import { CreateMacroModal } from './CreateMacroModal.tsx';
import { TaskPrerequisiteTree } from './TaskPrerequisiteTree.tsx';
import { taskStatusLabels } from './visualization-labels.ts';

const statuses = Object.keys(taskStatusLabels) as TaskStatus[];
const tagStates = ['Any', 'Include', 'Exclude'] as const;

export function moveTaskBefore(order: readonly string[], id: string, target: string): string[] {
  if (id === target || !order.includes(id) || !order.includes(target)) return [...order];
  const next = order.filter(item => item !== id);
  next.splice(next.indexOf(target), 0, id);
  return next;
}

export function TaskTriage({ state, tasks, save, busy }: { state: ProjectState | null; tasks: OfficeTask[]; save: OfficeMutation; busy: boolean }) {
  const suggestionId = useId();
  const [projectId, setProjectId] = useState('');
  const [query, setQuery] = useState('');
  const [selectedStatuses, setStatuses] = useState<TaskStatus[]>([]);
  const [tags, setTags] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState<string[]>([]);
  const [dragged, setDragged] = useState<string>();
  const [expanded, setExpanded] = useState<string>();
  const [macroOpen, setMacroOpen] = useState(false);
  const [macroId, setMacroId] = useState('');
  const project = state?.projects.find(item => item.id === projectId) ?? state?.projects[0];
  const scoped = useMemo(() => tasks.filter(task => task.projectId === project?.id), [tasks, project?.id]);
  const visible = filterTasks(scoped, { keyword: query, statuses: selectedStatuses,
    includeTags: Object.keys(tags).filter(tag => tags[tag] === 1), excludeTags: Object.keys(tags).filter(tag => tags[tag] === 2) });
  const selected = scoped.filter(task => checked.includes(task.id));
  const order = scoped.map(task => task.taskId);
  const macro = project?.taskMacros?.find(item => item.id === macroId);
  const base = { expectedRevision: state?.revision, projectId: project?.id };
  const prefix = query.match(/(?:^|\s)(#[^\s]*)$/)?.[1];

  const reorder = (taskIds: string[]) => {
    if (taskIds.some((id, index) => id !== order[index])) void save('projects', { ...base, action: 'reorder_tasks', taskIds });
  };
  function move(taskId: string, offset: number) {
    const from = order.indexOf(taskId);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= order.length) return;
    const next = [...order];
    [next[from], next[to]] = [next[to], next[from]];
    reorder(next);
  }
  function exportTasks() {
    const backup = { version: 1, revision: state?.revision, projectId: project?.id, tasks: scoped };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const download = document.createElement('a');
    download.href = url;
    download.download = 'hogwarts-task-backup.json';
    download.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!project) return <p>No project briefs available. <a href="/hogwarts?castle=legacy&mode=live#projects">Open project workspaces</a>.</p>;
  return <div className="h4-triage">
    <div className="h4-toolbar">
      <label>Project <select value={project.id} onChange={event => { setProjectId(event.target.value); setChecked([]); setTags({}); setMacroId(''); setExpanded(undefined); }}>
        {state?.projects.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label>
      <label>Find briefs <input type="search" value={query} list={suggestionId} onChange={event => setQuery(event.target.value)} /></label>
      <datalist id={suggestionId}>{prefix && tagSuggestions(scoped, prefix).map(tag => <option key={tag} value={`${query.slice(0, -prefix.length)}#${tag}`} />)}</datalist>
      <button type="button" onClick={exportTasks}>Export task JSON</button>
      <button type="button" disabled={busy} onClick={() => setMacroOpen(true)}>Create macro</button>
    </div>
    <fieldset className="h4-filter-list"><legend>Status filter</legend>{statuses.map(status => <label key={status}>
      <input type="checkbox" checked={selectedStatuses.includes(status)} onChange={event => setStatuses(prior => event.target.checked ? [...prior, status] : prior.filter(value => value !== status))} />
      {taskStatusLabels[status]}</label>)}</fieldset>
    {tagSuggestions(scoped, '').length > 0 && <div className="h4-toolbar" role="group" aria-label="Tag filters">
      {tagSuggestions(scoped, '').map(tag => <button type="button" key={tag} data-tag-state={tags[tag] ?? 0} onClick={() => setTags(prior => ({ ...prior, [tag]: ((prior[tag] ?? 0) + 1) % 3 }))}>
        #{tag} · {tagStates[tags[tag] ?? 0]}</button>)}
    </div>}
    {(selected.length > 0 || project.taskMacros?.length) ? <div className="h4-toolbar" aria-label="Bulk task actions">
      <span>{selected.length} selected</span>
      <label>Macro <select value={macroId} onChange={event => setMacroId(event.target.value)}><option value="">Choose macro</option>
        {project.taskMacros?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <button type="button" disabled={!macro || !selected.length || busy} onClick={() => void save(`macros/${macro!.id}/run`, { ...base, taskIds: selected.map(task => task.taskId) })}>Run macro</button>
      <button type="button" disabled={!macro || busy} onClick={() => void save(`macros/${macro!.id}`, base, 'DELETE').then(ok => { if (ok) setMacroId(''); })}>Remove macro</button>
      <label>Bulk priority <select value="" disabled={!selected.length || busy} onChange={event => {
        const priority = event.target.value;
        if (priority) void save('projects', { ...base, action: 'update_task_triage', taskIds: selected.map(task => task.taskId), patch: { priority: priority === 'clear' ? null : priority } });
      }}><option value="">Choose priority</option><option value="clear">Clear override</option>
        {['urgent', 'high', 'normal', 'low'].map(priority => <option key={priority}>{priority}</option>)}
      </select></label>
    </div> : null}
    {visible.length === 0 && <p>No briefs match these filters.</p>}
    <ul className="h4-task-list">{visible.map(task => {
      const position = order.indexOf(task.taskId);
      const overdue = isOverdueInManila(task.dueDate, task.status);
      return <li key={task.id} draggable={!busy} onDragStart={event => { event.dataTransfer.setData('text/plain', task.taskId); setDragged(task.taskId); }}
        onDragEnd={() => setDragged(undefined)} onDragOver={event => { if (dragged && !busy) event.preventDefault(); }}
        onDrop={event => { event.preventDefault(); if (dragged && !busy) reorder(moveTaskBefore(order, dragged, task.taskId)); setDragged(undefined); }}>
        <div className="h4-task-header"><input type="checkbox" aria-label={`Select ${task.title}`} checked={checked.includes(task.id)}
          onChange={event => { const value = event.target.checked; setChecked(prior => value ? [...prior, task.id] : prior.filter(id => id !== task.id)); }} />
          <button type="button" aria-expanded={expanded === task.id} onClick={() => setExpanded(value => value === task.id ? undefined : task.id)}>{task.title}</button>
          <span>{taskStatusLabels[task.status]}{task.priority && ` · ${task.priority}`}</span>
        </div>
        <div className="h4-toolbar">
          {task.tags.map(tag => <span className="h4-tag" key={tag}>#{tag}</span>)}
          {task.dueDate && <span data-overdue={overdue}>{overdue ? 'Overdue' : 'Due'} {task.dueDate} · Manila</span>}
          <button type="button" disabled={busy || position === 0} aria-label={`Move ${task.title} up`} onClick={() => move(task.taskId, -1)}>↑</button>
          <button type="button" disabled={busy || position === order.length - 1} aria-label={`Move ${task.title} down`} onClick={() => move(task.taskId, 1)}>↓</button>
        </div>
        {expanded === task.id && <div className="h4-task-detail">
          <TaskPrerequisiteTree taskId={task.id} tasks={scoped} />
          <h3>Comments</h3><ul>{task.comments.map(comment => <li key={comment.id}><time dateTime={comment.timestamp}>{comment.timestamp.slice(0, 10)}</time> · {comment.text}</li>)}</ul>
          <form className="h4-form" onSubmit={async event => {
            event.preventDefault(); const form = event.currentTarget;
            if (await save('comments', { ...base, taskId: task.taskId, text: String(new FormData(form).get('text')) })) form.reset();
          }}><label>Make a comment <textarea name="text" required maxLength={2000} /></label><button type="submit" disabled={busy}>Save comment</button></form>
        </div>}
      </li>;
    })}</ul>
    {macroOpen && <CreateMacroModal busy={busy} onClose={() => setMacroOpen(false)} save={(name, patch) => save('macros', { ...base, name, patch })} />}
  </div>;
}
