'use client';
import { useId, useState, type FormEvent } from 'react';
import type { ProjectPayload, ProjectTask } from '../../src/hogwarts/project-contracts';
import { TaskCoordination } from '../../src/hogwarts/project-coordination';
import { taskWorkState } from '../../src/hogwarts/task-work';

/** Planning metadata only; Secretary owns imported source-plan assignments. */
export default function TaskCoordinationControls({ task, projectId, tasks, preview, save }: {
  task: ProjectTask; projectId: string; tasks: ProjectTask[]; preview: boolean;
  save: (payload: ProjectPayload) => Promise<boolean>;
}) {
  const helpId = useId();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const coordination = task.coordination;
  const closed = taskWorkState(task) !== 'open';
  const blockers = task.dependencyBlockers ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || closed) return;
    const fields = new FormData(event.currentTarget);
    const parsed = TaskCoordination.safeParse({
      assignee: fields.get('assignee') || null, plannedDate: fields.get('plannedDate') || null,
      dueDate: fields.get('dueDate') || null, priority: fields.get('priority'),
      dependencies: fields.getAll('dependencies'),
    });
    if (!parsed.success) { setMessage('Check the dates and choose no more than 32 prerequisites.'); return; }
    setSaving(true); setMessage('');
    try {
      const saved = await save({ action: 'set_task_coordination', projectId, taskId: task.id, coordination: parsed.data });
      setMessage(saved ? 'Project coordination saved.' : 'Project coordination was not saved. Review the board message and try again.');
    } catch { setMessage('Project coordination was not saved. Refresh and try again.'); }
    finally { setSaving(false); }
  }

  return <div className="hw-task-work hw-task-coordination">
    <p><strong>Project assignment:</strong> {coordination?.assignee ?? 'Unassigned'} · Priority: {coordination?.priority ?? 'Not set'}</p>
    <p className="hw-fine">Planned: {coordination?.plannedDate ?? 'Not set'} · Due: {coordination?.dueDate ?? 'Not set'}</p>
    {!!blockers.length && <p className="hw-fine"><strong>Waiting for owner completion:</strong> {blockers.map(id => tasks.find(candidate => candidate.id === id)?.title ?? 'Unavailable prerequisite').join(', ')}. Development, QA, approval and completion are held.</p>}
    <details className="hw-project-create">
      <summary>Update project coordination</summary>
      <p id={helpId} className="hw-fine">This project assignment is separate from Secretary’s source-plan assignment. Dates are planning metadata; assigning a character does not start a live agent. Changes require fresh execution approval.</p>
      {closed ? <p className="hw-fine">Reopen this brief before changing project coordination.</p> : <form onSubmit={submit} aria-describedby={helpId}>
        <fieldset key={JSON.stringify(coordination ?? null)} disabled={saving}>
          <legend>Project coordination</legend>
          <label>Project assignee<select name="assignee" defaultValue={coordination?.assignee ?? ''}>
            <option value="">Unassigned</option><option value="owner">Owner</option>
            <option value="dumbledore">Dumbledore</option><option value="mcgonagall">Minerva</option><option value="ron">Ron</option>
            <option value="hermione">Hermione</option><option value="harry">Harry</option><option value="cedric">Cedric</option>
          </select></label>
          <label>Planned date<input type="date" name="plannedDate" defaultValue={coordination?.plannedDate ?? ''}/></label>
          <label>Due date<input type="date" name="dueDate" defaultValue={coordination?.dueDate ?? ''}/></label>
          <label>Project priority<select name="priority" defaultValue={coordination?.priority ?? 'normal'}>
            <option value="urgent">Urgent</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option>
          </select></label>
          <fieldset>
            <legend>Prerequisites · same project · up to 32</legend>
            {tasks.filter(candidate => candidate.id !== task.id).map(candidate => <label key={candidate.id} className="hw-dependency-choice">
              <input type="checkbox" name="dependencies" value={candidate.id} defaultChecked={coordination?.dependencies.includes(candidate.id) ?? false}/>{candidate.title}
            </label>)}
            {tasks.length <= 1 && <p className="hw-fine">Add another project brief to choose a prerequisite.</p>}
          </fieldset>
          <button className="hw-secondary" type="submit">{saving ? 'Saving…' : `${preview ? 'Preview · ' : ''}Save project coordination`}</button>
        </fieldset>
      </form>}
      <p className="hw-fine" role="status">{message}</p>
    </details>
  </div>;
}
