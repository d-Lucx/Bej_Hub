'use client';
import { useEffect, useRef, useState } from 'react';
import { assigneeNames, type AssignmentRecord, type AssignCommand } from '../../src/hogwarts/assignment-contracts';

export default function TaskAssignment({ title, assignment, preview, disabled, onSave }: {
  title: string;
  assignment?: AssignmentRecord;
  preview: boolean;
  disabled: boolean;
  onSave: (assignee: AssignCommand['assignee'], key: string, expectedVersion: number) => Promise<AssignmentRecord>;
}) {
  const [choice, setChoice] = useState(assignment?.assignee ?? '');
  const [baseVersion, setBaseVersion] = useState(assignment?.version ?? 0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  useEffect(() => {
    if (!dirty) { setChoice(assignment?.assignee ?? ''); setBaseVersion(assignment?.version ?? 0); }
  }, [assignment?.version, assignment?.assignee, dirty]);

  async function save() {
    setBusy(true); setMessage(''); setError('');
    const signature = JSON.stringify([choice, baseVersion]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
    try {
      const saved = await onSave((choice || null) as AssignCommand['assignee'], attempt.current.key, baseVersion);
      setChoice(saved.assignee ?? ''); setBaseVersion(saved.version); setDirty(false); attempt.current = null;
      setMessage(preview ? 'Preview only · not stored' : 'Saved locally');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Assignment could not be saved.'); }
    finally { setBusy(false); }
  }

  return <div className="hw-assignment-control">
    <label><span>Assigned to</span><select aria-label={`Assign ${title}`} value={choice} disabled={disabled || busy} onChange={event => { setChoice(event.target.value as typeof choice); setDirty(true); setError(''); setMessage(''); }}>
      <option value="">Unassigned</option>
      {Object.entries(assigneeNames).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    <button type="button" className="hw-assignment-save" onClick={save} disabled={disabled || busy || !dirty}>{busy ? 'Saving…' : preview ? 'Try assignment' : 'Save assignment'}</button>
    {dirty && baseVersion !== (assignment?.version ?? 0) && <small className="hw-assignment-error">Changed elsewhere. Refresh your choice before saving.</small>}
    {error && <small className="hw-assignment-error" role="alert">{error}</small>}
    {message && <small role="status">{message}</small>}
    <small>{assignment?.assignee ? 'Assigned · execution unavailable' : 'Execution unavailable'}</small>
  </div>;
}
