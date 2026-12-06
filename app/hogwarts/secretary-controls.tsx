'use client';
import { useRef, useState } from 'react';
import type { SecretarySnapshot } from '../../src/hogwarts/contracts';
import type { SecretaryCommandPayload, SecretaryReceipt } from '../../src/hogwarts/command-contracts';

export default function SecretaryControls({ snapshot, preview, enabled, remindersEnabled = preview, run, onComplete }: {
  snapshot: SecretarySnapshot;
  preview: boolean;
  enabled: boolean;
  remindersEnabled?: boolean;
  run: (command: SecretaryCommandPayload, key: string) => Promise<SecretaryReceipt>;
  onComplete: (receipt: SecretaryReceipt) => void;
}) {
  const [targetDate, setTargetDate] = useState(snapshot.date);
  const [capacity, setCapacity] = useState(String(snapshot.plan?.capacity ?? ''));
  const [channel, setChannel] = useState<'desktop' | 'discord'>('desktop');
  const [discordOptIn, setDiscordOptIn] = useState(false);
  const [urgentTaskIds, setUrgentTaskIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const plan = snapshot.plan;
  if (!plan) return null;

  async function apply(action: SecretaryCommandPayload['action']) {
    if (!plan) return;
    if (action !== 'rebuild_plan' && !remindersEnabled) return;
    if (action === 'arm_reminders' && channel === 'discord' && !discordOptIn) return;
    const base = { date: snapshot.date, planId: plan.id, snapshotVersion: snapshot.snapshotVersion };
    const urgent = plan.tasks.filter(task => task.placement === 'scheduled' && urgentTaskIds.includes(task.id)).map(task => task.id);
    const command: SecretaryCommandPayload = action === 'rebuild_plan'
      ? { ...base, action, targetDate, capacity: Number(capacity) }
      : action === 'arm_reminders'
        ? { ...base, action, channel, discordOptIn: channel === 'discord' ? true : undefined,
          urgentTaskIds: urgent.length ? urgent : undefined }
        : { ...base, action, channel };
    const signature = JSON.stringify(command);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
    setBusy(true); setMessage(''); setError('');
    try {
      const receipt = await run(command, attempt.current.key);
      attempt.current = null;
      setDiscordOptIn(false);
      setUrgentTaskIds([]);
      setMessage(preview ? 'Preview only. No draft or reminder settings were changed.' : receipt.action === 'rebuild_plan'
        ? `New local draft: ${receipt.scheduledMinutes} scheduled minutes; ${receipt.unscheduledCount} unplaced tasks. Existing reminder times stay unchanged until you re-arm them.`
        : receipt.action === 'arm_reminders' ? `Reminder request saved. ${receipt.armed} jobs processed; check their statuses below.`
        : `${receipt.canceled} pending reminders disarmed for this plan's tasks and destination.`);
      onComplete(receipt);
    } catch (failure) {
      const typed = failure as Error & { code?: string };
      setError(typed.message || 'The command could not be confirmed.');
      if (!typed.code || typed.code === 'COMMAND_UNCERTAIN') setUncertain(true);
      else if (['TRANSPORT_RETRY','SCOPE_REQUIRED','RESUME_REQUIRED','IN_PROGRESS'].includes(typed.code)) {
        setUncertain(true);
        setError('Check the bridge outbox in Connections for the saved command.');
      }
      else attempt.current = null;
    } finally { setBusy(false); }
  }

  const disabled = !enabled || busy || uncertain || !snapshot.vaultMatchesConfiguredOffice;
  const validPlan = !!targetDate && Number.isInteger(Number(capacity)) && Number(capacity) >= 15 && Number(capacity) <= 960 && plan.tasks.length > 0;
  return <div className="hw-secretary-controls">
    <div className="hw-control-intro"><h3>Plan & reminders</h3><span>{preview ? 'Simulation only' : 'Separate Secretary service'}</span></div>
    <div className="hw-control-grid">
      <section aria-label="Rebuild a local planning draft"><h4>Rebuild this task list</h4><p>Uses these saved tasks after checking their sources. Creates a local draft; no note edits or Outlook publication.</p><div className="hw-control-fields"><label>Draft date<input type="date" value={targetDate} disabled={busy} onChange={event => setTargetDate(event.target.value)} /></label><label>Task capacity (minutes)<input type="number" min="15" max="960" step="1" inputMode="numeric" value={capacity} disabled={busy} onChange={event => setCapacity(event.target.value)} placeholder="Enter daily capacity" /></label></div><button type="button" className="hw-secondary" disabled={disabled || !validPlan} onClick={() => apply('rebuild_plan')}>{busy ? 'Working…' : preview ? 'Preview draft rebuild' : 'Build local draft'}</button></section>
      <section aria-label="Reminder choices"><h4>Reminder destination</h4><p>Arming is explicit. Secretary delivers reminders using its existing schedule and quiet hours.</p>
        {!remindersEnabled && <p>Live reminder controls are disabled on this host.</p>}
        <label>Destination<select value={channel} disabled={busy || !remindersEnabled} onChange={event => { setChannel(event.target.value as typeof channel); setDiscordOptIn(false); }}>
          <option value="desktop">Desktop</option><option value="discord">Shared private Discord channel · opt-in</option>
        </select></label>
        {channel === 'discord' && <label><input type="checkbox" checked={discordOptIn} disabled={busy || !remindersEnabled} onChange={event => setDiscordOptIn(event.target.checked)} />Allow Discord reminders for this plan</label>}
        {remindersEnabled && <details><summary>Mark reminders urgent</summary>
          <p>Only the tasks you select here may notify during Manila quiet hours (22:00–06:00).</p>
          {plan.tasks.filter(task => task.placement === 'scheduled').map(task => <label key={task.id}>
            <input type="checkbox" disabled={busy} checked={urgentTaskIds.includes(task.id)} onChange={event => {
              const checked = event.target.checked;
              setUrgentTaskIds(ids => checked ? [...ids, task.id] : ids.filter(id => id !== task.id));
            }} />{task.title}
          </label>)}
        </details>}
        <div className="hw-control-buttons"><button type="button" className="hw-secondary" disabled={disabled || !remindersEnabled || (channel === 'discord' && !discordOptIn)} onClick={() => apply('arm_reminders')}>{preview ? 'Preview arming' : 'Arm reminders'}</button>
          <button type="button" className="hw-secondary" disabled={disabled || !remindersEnabled} onClick={() => apply('disarm_reminders')}>{preview ? 'Preview disarming' : 'Disarm reminders'}</button></div>
        <small>Saved reminder times may come from an earlier draft. Re-arm to apply the new draft's times.</small>
      </section>
    </div>
    {message && <p className="hw-control-result" role="status">{message}</p>}
    {error && <p className="hw-assignment-error" role="alert">{error}</p>}
    {uncertain && <p className="hw-fine">Review the <a href="#connections">bridge outbox</a> and Secretary before another action.</p>}
    {!snapshot.vaultMatchesConfiguredOffice && <p className="hw-fine">Reconcile the configured vault before using write controls.</p>}
  </div>;
}
