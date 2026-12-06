'use client';

import React from 'react';
import { TaskTriagePatch } from '../../lib/hogwarts/task-triage.ts';
import { OfficeModal } from './OfficeModal.tsx';

export function CreateMacroModal({ busy, save, onClose }: { busy: boolean; save: (name: string, patch: TaskTriagePatch) => Promise<boolean>; onClose: () => void }) {
  const [error, setError] = React.useState('');
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const priority = String(form.get('priority'));
    const tags = (name: string) => String(form.get(name) ?? '').split(/[\s,]+/).filter(Boolean);
    const patch = TaskTriagePatch.safeParse({ ...(priority ? { priority: priority === 'clear' ? null : priority } : {}), addTags: tags('add'), removeTags: tags('remove') });
    if (!patch.success) { setError('Choose at least one valid priority or tag change.'); return; }
    setError('');
    if (await save(String(form.get('name')), patch.data)) onClose();
    else setError('The macro could not be saved. Review the current project and retry.');
  }
  return <OfficeModal title="Create task macro" onClose={onClose}>
    <form className="h4-form" onSubmit={event => void submit(event)}>
      <label>Macro name <input name="name" required maxLength={80} /></label>
      <label>Priority <select name="priority"><option value="">Keep current</option><option value="clear">Clear override</option>
        <option value="urgent">Urgent</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
      <label>Tags to add <input name="add" placeholder="#review #release" maxLength={512} /></label>
      <label>Tags to remove <input name="remove" placeholder="#backlog" maxLength={512} /></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy}>Save macro</button>
    </form>
  </OfficeModal>;
}
