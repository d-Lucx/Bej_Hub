'use client';
import { useId, useState, type FormEvent } from 'react';
import { taskWorkActions, taskWorkLabels, taskWorkState, type TaskWorkState } from '../../src/hogwarts/task-work';
import type { ProjectPayload, ProjectTask } from '../../src/hogwarts/project-contracts';

const actionLabels: Record<TaskWorkState, string> = {
  open: 'Reopen work', blocked: 'Mark blocked', cancelled: 'Cancel work', completed: 'Confirm completion',
};

export default function TaskWorkControls({ task, projectId, preview, save }: {
  task: ProjectTask; projectId: string; preview: boolean; save: (payload: ProjectPayload) => Promise<boolean>;
}) {
  const helpId = useId();
  const [action, setAction] = useState<TaskWorkState | ''>('');
  const current = taskWorkState(task);
  const full = (task.workHistory?.length ?? 0) >= 64;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || full) return;
    const note = String(new FormData(event.currentTarget).get('note') ?? '').trim();
    await save({ action: 'set_task_work', projectId, taskId: task.id, workState: action, note });
  }

  return <div className="hw-task-work">
    <p><strong>Work outcome:</strong> {taskWorkLabels[current]}. QA status is recorded separately.</p>
    <details className="hw-project-create">
      <summary>Update work outcome</summary>
      <p id={helpId} className="hw-fine">This changes the Hub brief only. Secretary source checkboxes and reminders stay under Secretary’s controls. Reopening requires a fresh execution approval. {task.development.length > 0 ? 'Completion requires passed separate QA for the latest development revision.' : 'For work without a development handoff, record your completion evidence here.'}</p>
      {full ? <p className="hw-fine">Owner history is full. Existing records are preserved; further outcome changes need storage recovery support.</p> : <form onSubmit={submit} aria-describedby={helpId}>
        <label>Work action<select required value={action} onChange={e => setAction(e.target.value as TaskWorkState | '')}>
          <option value="" disabled>Choose an action</option>
          {taskWorkActions(task).map(value => <option key={value} value={value}>{actionLabels[value]}</option>)}
        </select></label>
        <label>{action === 'completed' ? 'Completion evidence' : 'Reason for this change'}<textarea name="note" required maxLength={2000} rows={3}/></label>
        <button className="hw-secondary" type="submit" disabled={!action}>{preview ? 'Preview · ' : ''}{action ? actionLabels[action] : 'Choose a work action'}</button>
      </form>}
    </details>
    {!!task.workHistory?.length && <details className="hw-project-history">
      <summary>Owner work history · {task.workHistory.length}</summary>
      <ol>{[...task.workHistory].reverse().map((record, index) => <li key={task.workHistory!.length - index}>
        <p><strong>{taskWorkLabels[record.from]} → {taskWorkLabels[record.to]}</strong></p>
        <p className="hw-fine">Owner · <time dateTime={record.recordedAt}>{record.recordedAt}</time> · Development revision {record.developmentRevision}</p>
        <p>{record.note}</p>
      </li>)}</ol>
    </details>}
  </div>;
}
