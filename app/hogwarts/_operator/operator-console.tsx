'use client';
import {runLessonSummaries} from '../../../src/hogwarts/vault-run-contracts';
import { useCallback, useEffect, useState } from 'react';
import type { OperatorSnapshot, RedactedAgent } from '../../../src/hogwarts/operator-handler';
import { AgentPortraitSummary } from '../../../src/components/hogwarts/AgentPortraitSummary';

export type AdmissionPreview = {
  version: 1;
  action: 'pause' | 'resume';
  expectedRevision: number;
  previousDigest: string | null;
  nextState: 'open' | 'paused';
  digest: string;
};

export type QaAckPreview = {
  version: 1;
  action: 'acknowledge_qa_inbox_receipt';
  eventId: string;
  handoffDigest: string;
  receiptDigest: string;
  digest: string;
};

async function postOperator<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const res = await fetch('/api/hogwarts/operator', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof payload?.error === 'string' ? payload.error : 'Operator request failed.');
  }
  return payload as T;
}

async function postApprovedOperator<T>(command: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const { actionApprovalId, approvalDigest } = await postOperator<{ actionApprovalId: string; approvalDigest: string }>(
    { action: 'preview_action_approval', command }, signal,
  );
  if (!actionApprovalId || !approvalDigest) throw new Error('Operator approval preview is unavailable.');
  return postOperator<T>({ ...command, actionApprovalId, approvalDigest }, signal);
}

export async function loadOperatorSnapshot(signal?: AbortSignal): Promise<OperatorSnapshot> {
  const res = await fetch('/api/hogwarts/operator', {
    method: 'GET',
    credentials: 'same-origin',
    signal,
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof payload?.error === 'string' ? payload.error : 'Operator snapshot unavailable.');
  }
  return payload as OperatorSnapshot;
}

export function previewAdmissionChange(direction: 'pause' | 'resume', signal?: AbortSignal) {
  return postOperator<AdmissionPreview>({ action: 'preview_admission', direction }, signal);
}

export function confirmAdmissionChange(preview: AdmissionPreview, confirmed: boolean, signal?: AbortSignal) {
  if (!confirmed) throw new Error('Explicit confirmation is required before changing worker admission.');
  return postApprovedOperator<{ state: 'open' | 'paused'; revision: number; replayed: boolean }>(
    { action: 'apply_admission', direction: preview.action, approvedDigest: preview.digest },
    signal,
  );
}

export function submitEmergencyStop(
  target: { runId: string; fence: number },
  digest: string,
  confirmed: boolean,
  signal?: AbortSignal,
) {
  if (!confirmed || !digest) {
    throw new Error('Explicit emergency stop confirmation against the current review digest is required.');
  }
  return postApprovedOperator<{ status: string; replayed: boolean; stopState: string }>(
    { action: 'request_emergency_stop', runId: target.runId, fence: target.fence, digest },
    signal,
  );
}

export function seedRosterAgents(signal?: AbortSignal) {
  return postApprovedOperator<{ roster: OperatorSnapshot['roster'] }>({ action: 'seed_roster' }, signal);
}

export function submitAgentStatusChange(
  operation: 'pause_agent' | 'resume_agent' | 'disable_agent',
  agentId: string,
  expectedRevision: number,
  idempotencyKey: string,
  signal?: AbortSignal,
) {
  return postApprovedOperator<{ replayed: boolean; roster: OperatorSnapshot['roster'] }>(
    { action: 'change_agent_status', operation, agentId, expectedRevision, idempotencyKey },
    signal,
  );
}

export function submitAgentTaskReassignment(
  agentId: string,
  currentTask: { projectId: string; taskId: string } | null,
  expectedRevision: number,
  idempotencyKey: string,
  signal?: AbortSignal,
) {
  return postApprovedOperator<{ replayed: boolean; roster: OperatorSnapshot['roster'] }>(
    { action: 'reassign_agent_task', agentId, currentTask, expectedRevision, idempotencyKey },
    signal,
  );
}

export function previewQaAck(sourceEventRevision: number, signal?: AbortSignal) {
  return postOperator<QaAckPreview>({ action: 'preview_qa_ack', sourceEventRevision }, signal);
}

export function confirmQaAck(preview: QaAckPreview, confirmed: boolean, signal?: AbortSignal) {
  if (!confirmed) throw new Error('Explicit confirmation is required to acknowledge a QA inbox handoff.');
  return postApprovedOperator<{ acknowledgedAt: string }>(
    { action: 'apply_qa_ack', eventId: preview.eventId, approvedDigest: preview.digest },
    signal,
  );
}

export function submitCreateTemporaryTeam(
  input: {
    teamId: string;
    title: string;
    projectId: string;
    memberIds: string[];
    ttlMinutes: number;
    scopeNote: string;
    expectedRevision: number;
    idempotencyKey: string;
  },
  signal?: AbortSignal,
) {
  return postApprovedOperator<{ replayed: boolean; temporaryTeams: OperatorSnapshot['temporaryTeams'] }>(
    { action: 'create_temporary_team', ...input },
    signal,
  );
}

export function submitArchiveTemporaryTeam(
  teamId: string,
  expectedRevision: number,
  idempotencyKey: string,
  signal?: AbortSignal,
) {
  return postApprovedOperator<{ replayed: boolean; temporaryTeams: OperatorSnapshot['temporaryTeams'] }>(
    { action: 'archive_temporary_team', teamId, expectedRevision, idempotencyKey },
    signal,
  );
}

export function submitCleanupTemporaryTeams(
  expectedRevision: number,
  idempotencyKey: string,
  signal?: AbortSignal,
) {
  return postApprovedOperator<{ replayed: boolean; temporaryTeams: OperatorSnapshot['temporaryTeams'] }>(
    { action: 'cleanup_expired_teams', expectedRevision, idempotencyKey },
    signal,
  );
}

export function submitReconcileDiscordOutbox(
  idempotencyKey: string,
  resolution: 'confirm_delivered' | 'confirm_unsent',
  receiptDigest: string,
  signal?: AbortSignal,
) {
  return postApprovedOperator<{ discordOutbox: OperatorSnapshot['discordOutbox'] }>(
    { action: 'reconcile_discord_outbox', idempotencyKey, resolution, receiptDigest },
    signal,
  );
}

export default function OperatorConsole({ initial }: { initial: OperatorSnapshot }) {
  const [snap, setSnap] = useState<OperatorSnapshot>(initial);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [admissionPreview, setAdmissionPreview] = useState<AdmissionPreview | null>(null);
  const [stopConsent, setStopConsent] = useState(false);
  const [qaAckPreview, setQaAckPreview] = useState<{ revision: number; preview: QaAckPreview } | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string>(initial.roster.agents[0]?.agentId ?? '');
  const [taskSelection, setTaskSelection] = useState<string>('');
  const [tempTeamId, setTempTeamId] = useState('sprint-' + String(Date.now()).slice(-4));
  const [tempTeamTitle, setTempTeamTitle] = useState('Bounded Verification Sprint');
  const [tempProjectId, setTempProjectId] = useState(initial.projectSummaries?.[0]?.id ?? '');
  const [tempTtlMinutes, setTempTtlMinutes] = useState(30);
  const [tempScopeNote, setTempScopeNote] = useState('Scoped temporary review sprint');

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const next = await loadOperatorSnapshot(signal);
    setSnap(next);
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    const timer = setInterval(() => {
      void refresh(ac.signal).catch(() => {});
    }, 15_000);
    return () => {
      ac.abort();
      clearInterval(timer);
    };
  }, [refresh]);

  async function runAction(label: string, fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      await refresh();
      setNotice(label);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operator action failed.');
    } finally {
      setBusy(false);
    }
  }

  const nextAdmissionDirection = snap.admission.state === 'open' ? 'pause' : 'resume';
  const selectedAgent: RedactedAgent | undefined =
    snap.roster.agents.find(a => a.agentId === selectedAgentId) ?? snap.roster.agents[0];
  const matchedEngine = selectedAgent
    ? snap.engines.find(e => e.engineId === selectedAgent.engine)
    : undefined;
  const availableTasks = snap.projectSummaries.flatMap(project =>
    project.tasks.map(task => ({
      value: `${project.id}:${task.id}`,
      label: `${project.name} · ${task.title} (${task.status})`,
      projectId: project.id,
      taskId: task.id,
    })),
  );

  return (
    <div className="hw-operator-stack">
      <div className="hw-operator-toolbar">
        <button
          type="button"
          className="hw-secondary"
          disabled={busy}
          onClick={() => void runAction('Operator snapshot refreshed.', async () => {})}
        >
          Refresh state
        </button>
        {notice && (
          <p className="hw-pilot-effects" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="hw-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <section className="hw-operator-card" aria-labelledby="op-admission-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">WORKER GATE</p>
            <h2 id="op-admission-heading">Worker Admission Control</h2>
          </div>
          <span className="hw-pill">
            {snap.admission.state.toUpperCase()} · REV {snap.admission.revision ?? '—'}
          </span>
        </div>
        <p className="hw-fine">
          Pausing admission blocks new run reservations while keeping existing supervision intact. Transitions require a
          preview digest confirmation.
        </p>
        <div className="hw-control-buttons">
          <button
            type="button"
            className="hw-secondary"
            disabled={busy || snap.admission.state === 'unavailable'}
            onClick={() =>
              void runAction('Admission transition preview loaded.', async () => {
                setAdmissionPreview(await previewAdmissionChange(nextAdmissionDirection));
              })
            }
          >
            Preview {nextAdmissionDirection} admission
          </button>
          {admissionPreview && (
            <button
              type="button"
              className="hw-primary"
              disabled={busy}
              onClick={() =>
                void runAction(`Worker admission set to ${admissionPreview.nextState}.`, async () => {
                  await confirmAdmissionChange(admissionPreview, true);
                  setAdmissionPreview(null);
                })
              }
            >
              Confirm {admissionPreview.action} (digest {admissionPreview.digest.slice(0, 10)}…)
            </button>
          )}
        </div>
      </section>

      <section className="hw-operator-card" aria-labelledby="op-stop-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">EMERGENCY STOP &amp; RECOVERY</p>
            <h2 id="op-stop-heading">Active Worker Supervision</h2>
          </div>
          <span className="hw-pill">LEDGER REV {snap.stopReview.ledgerRevision}</span>
        </div>
        <dl className="hw-pilot-policy">
          <div>
            <dt>Recovery guidance</dt>
            <dd>{snap.recovery}</dd>
          </div>
          <div>
            <dt>Emergency stop status</dt>
            <dd>{snap.stopStatusMessage ?? 'No active stop request recorded.'}</dd>
          </div>
          <div>
            <dt>Stop review target</dt>
            <dd>
              {snap.stopReview.target
                ? `${snap.stopReview.target.runId} (fence ${snap.stopReview.target.fence}, PID ${snap.stopReview.target.controller.pid})`
                : `Idle (${snap.stopReview.blocker ?? 'no_active_reservation'})`}
            </dd>
          </div>
          <div>
            <dt>Codex readiness probe</dt>
            <dd>
              {snap.codexReadiness
                ? `${snap.codexReadiness.compatible ? 'Compatible' : 'Incompatible'} · ${snap.codexReadiness.reason} (${snap.codexReadiness.executableSha256.slice(0, 10)}…)`
                : 'No local diagnostic check recorded yet.'}
            </dd>
          </div>
        </dl>
        {snap.stopReview.target && snap.stopReview.digest && (
          <div className="hw-operator-confirm">
            <label className="hw-dependency-choice">
              <input
                type="checkbox"
                checked={stopConsent}
                onChange={e => setStopConsent(e.target.checked)}
              />
              <span>
                Confirm requesting emergency stop for {snap.stopReview.target.runId} (digest{' '}
                {snap.stopReview.digest.slice(0, 12)}…)
              </span>
            </label>
            <button
              type="button"
              className="hw-primary"
              disabled={busy || !stopConsent}
              onClick={() =>
                void runAction('Emergency stop request recorded.', async () => {
                  const target = snap.stopReview.target;
                  const digest = snap.stopReview.digest;
                  if (!target || !digest) throw new Error('No active stop target.');
                  await submitEmergencyStop(target, digest, stopConsent);
                  setStopConsent(false);
                })
              }
            >
              Request Emergency Stop
            </button>
          </div>
        )}
      </section>

      <section className="hw-operator-card" aria-labelledby="op-budget-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">OBSERVATIONAL BREAKER</p>
            <h2 id="op-budget-heading">Parent Budget Status</h2>
          </div>
          <span className="hw-pill">{snap.parentBudgets.length} OBSERVED</span>
        </div>
        {snap.parentBudgets.length === 0 ? (
          <p className="hw-fine">No observational parent tasks recorded yet.</p>
        ) : (
          <div className="hw-table-scroll" tabIndex={0} role="region" aria-labelledby="op-budget-heading">
            <table className="hw-op-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Reaction</th>
                  <th>Breached</th>
                  <th>Hard Stop</th>
                  <th>Reported Tokens</th>
                  <th>Vault memory</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {snap.parentBudgets.map(item => (
                  <tr key={`${item.projectId}-${item.taskId}`}>
                    <td>
                      <code>{item.taskId.slice(0, 10)}…</code>
                    </td>
                    <td>{item.reaction}</td>
                    <td>{item.breached ? 'Yes' : 'No'}</td>
                    <td>{item.hardStop ? 'Armed' : 'Advisory'}</td>
                    <td>{item.tokens.reported ?? '—'}</td>
                    <td>{item.tokens.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="hw-operator-card" aria-labelledby="op-qa-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">HANDOFF RECEIPTS</p>
            <h2 id="op-qa-heading">QA Review Inbox</h2>
          </div>
          <span className="hw-pill">{snap.qaInbox ? `${snap.qaInbox.length} ITEMS` : 'UNAVAILABLE'}</span>
        </div>
        {snap.qaInbox === null ? (
          <p className="hw-error">QA inbox integrity check failed; inspect local receipts in the terminal.</p>
        ) : snap.qaInbox.length === 0 ? (
          <p className="hw-fine">No Development-to-QA handoffs are currently queued.</p>
        ) : (
          <ul className="hw-operator-list">
            {snap.qaInbox.map(item => (
              <li key={item.sourceEventRevision}>
                <span>
                  Development event {item.sourceEventRevision} ·{' '}
                  {item.acknowledged ? 'Acknowledged' : 'Awaiting acknowledgment'}
                </span>
                {!item.acknowledged && (
                  <div className="hw-control-buttons">
                    <button
                      type="button"
                      className="hw-secondary"
                      disabled={busy}
                      onClick={() =>
                        void runAction(`Previewed QA acknowledgment for event ${item.sourceEventRevision}.`, async () => {
                          setQaAckPreview({
                            revision: item.sourceEventRevision,
                            preview: await previewQaAck(item.sourceEventRevision),
                          });
                        })
                      }
                    >
                      Preview ack
                    </button>
                    {qaAckPreview?.revision === item.sourceEventRevision && (
                      <button
                        type="button"
                        className="hw-primary"
                        disabled={busy}
                        onClick={() =>
                          void runAction(`Acknowledged QA event ${item.sourceEventRevision}.`, async () => {
                            await confirmQaAck(qaAckPreview.preview, true);
                            setQaAckPreview(null);
                          })
                        }
                      >
                        Confirm ack ({qaAckPreview.preview.digest.slice(0, 8)}…)
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="hw-operator-card" aria-labelledby="op-roster-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">HOGWARTS MANIFESTS</p>
            <h2 id="op-roster-heading">Agent Roster &amp; Profiles</h2>
          </div>
          <span className="hw-pill">REV {snap.roster.revision}</span>
        </div>
        {snap.roster.agents.length === 0 ? (
          <div>
            <p className="hw-fine">No local agent manifests seeded yet.</p>
            <div className="hw-control-buttons">
              <button
                type="button"
                className="hw-primary"
                disabled={busy}
                onClick={() =>
                  void runAction('Seeded default Hogwarts roster.', async () => {
                    await seedRosterAgents();
                  })
                }
              >
                Seed Default Roster
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="hw-table-scroll" tabIndex={0} role="region" aria-labelledby="op-roster-heading">
              <table className="hw-op-table">
                <thead>
                  <tr>
                    <th>Agent</th>
                    <th>Role</th>
                    <th>Engine</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {snap.roster.agents.map(agent => (
                    <tr key={agent.agentId}>
                      <td>
                        <strong>{agent.displayName}</strong>
                        <div>
                          <small>{agent.persona}</small>
                        </div>
                      </td>
                      <td>{agent.role}</td>
                      <td>
                        {agent.engine}
                        {agent.model ? ` (${agent.model})` : ''}
                      </td>
                      <td>{agent.status}</td>
                      <td>
                        <div className="hw-control-buttons">
                          <button
                            type="button"
                            className="hw-secondary"
                            aria-pressed={selectedAgent?.agentId === agent.agentId}
                            onClick={() => {
                              setSelectedAgentId(agent.agentId);
                              setTaskSelection(
                                agent.currentTask ? `${agent.currentTask.projectId}:${agent.currentTask.taskId}` : '',
                              );
                            }}
                          >
                            Inspect
                          </button>
                          {agent.status !== 'paused' && (
                            <button
                              type="button"
                              className="hw-secondary"
                              disabled={busy}
                              onClick={() =>
                                void runAction(`Paused ${agent.displayName}.`, async () => {
                                  await submitAgentStatusChange(
                                    'pause_agent',
                                    agent.agentId,
                                    snap.roster.revision,
                                    `ui-pause-${agent.agentId}-${snap.roster.revision}-${Date.now()}`,
                                  );
                                })
                              }
                            >
                              Pause
                            </button>
                          )}
                          {agent.status !== 'active' && (
                            <button
                              type="button"
                              className="hw-secondary"
                              disabled={busy}
                              onClick={() =>
                                void runAction(`Resumed ${agent.displayName}.`, async () => {
                                  await submitAgentStatusChange(
                                    'resume_agent',
                                    agent.agentId,
                                    snap.roster.revision,
                                    `ui-resume-${agent.agentId}-${snap.roster.revision}-${Date.now()}`,
                                  );
                                })
                              }
                            >
                              Resume
                            </button>
                          )}
                          {agent.status !== 'disabled' && !agent.currentTask && (
                            <button
                              type="button"
                              className="hw-secondary"
                              disabled={busy}
                              onClick={() =>
                                void runAction(`Disabled ${agent.displayName}.`, async () => {
                                  await submitAgentStatusChange(
                                    'disable_agent',
                                    agent.agentId,
                                    snap.roster.revision,
                                    `ui-disable-${agent.agentId}-${snap.roster.revision}-${Date.now()}`,
                                  );
                                })
                              }
                            >
                              Disable
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedAgent && (
              <div className="hw-operator-confirm" aria-labelledby="op-profile-heading">
                <h3 id="op-profile-heading">
                  {selectedAgent.displayName} · Full Agent Profile (v{selectedAgent.manifestVersion})
                </h3>
                <p className="hw-fine">{selectedAgent.profileSummary}</p>
                <AgentPortraitSummary id={selectedAgent.agentId} name={selectedAgent.displayName}
                  status={selectedAgent.status} restedAt={selectedAgent.restedAt}
                  taskStatus={snap.runHistory.some(run => run.state === 'running' && run.projectId === selectedAgent.currentTask?.projectId &&
                    run.taskId === selectedAgent.currentTask.taskId) ? 'IN_PROGRESS' : undefined} />
                <dl className="hw-pilot-policy">
                  <div>
                    <dt>Skills &amp; tools</dt>
                    <dd>
                      Skills: {selectedAgent.skills.length ? selectedAgent.skills.join(', ') : 'none'} · Tools:{' '}
                      {selectedAgent.allowedTools.join(', ')}
                    </dd>
                  </div>
                  <div>
                    <dt>Schedule &amp; autonomy</dt>
                    <dd>
                      {selectedAgent.schedule.workDays} {selectedAgent.schedule.workWindow} ({selectedAgent.schedule.timezone}) ·{' '}
                      {selectedAgent.autonomyPolicy}
                    </dd>
                  </div>
                  <div>
                    <dt>Scope namespaces</dt>
                    <dd>
                      <code>{selectedAgent.workingDirectoryScope}</code> · <code>{selectedAgent.memoryScope}</code>
                    </dd>
                  </div>
                  <div>
                    <dt>Engine health</dt>
                    <dd>
                      {matchedEngine
                        ? `${matchedEngine.displayName} · ${matchedEngine.status} (${matchedEngine.authKind}) · ${matchedEngine.notes}`
                        : `Configured engine "${selectedAgent.engine}" (manual / Secretary-managed)`}
                    </dd>
                  </div>
                  <div>
                    <dt>Current assignment</dt>
                    <dd>
                      {selectedAgent.currentTask
                        ? `${selectedAgent.currentTask.projectId.slice(0, 8)}… / ${selectedAgent.currentTask.taskId.slice(0, 8)}…`
                        : 'Unassigned'}
                    </dd>
                  </div>
                </dl>
                {selectedAgent.status !== 'disabled' && (
                  <div className="hw-control-buttons">
                    <label className="hw-date-label">
                      Assign project task
                      <select
                        value={taskSelection}
                        onChange={e => setTaskSelection(e.target.value)}
                        aria-label={`Task assignment for ${selectedAgent.displayName}`}
                      >
                        <option value="">Unassigned (clear current task)</option>
                        {availableTasks.map(item => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="hw-secondary"
                      disabled={busy}
                      onClick={() =>
                        void runAction(`Updated task assignment for ${selectedAgent.displayName}.`, async () => {
                          const [projectId, taskId] = taskSelection ? taskSelection.split(':') : ['', ''];
                          await submitAgentTaskReassignment(
                            selectedAgent.agentId,
                            projectId && taskId ? { projectId, taskId } : null,
                            snap.roster.revision,
                            `ui-reassign-${selectedAgent.agentId}-${snap.roster.revision}-${Date.now()}`,
                          );
                        })
                      }
                    >
                      Save assignment
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <section className="hw-operator-card" aria-labelledby="op-engines-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">CAPABILITY MATRIX</p>
            <h2 id="op-engines-heading">Execution Engines &amp; Approval Gates</h2>
          </div>
          <span className="hw-pill">{snap.engines.length} ENGINES</span>
        </div>
        <div className="hw-table-scroll" tabIndex={0} role="region" aria-labelledby="op-engines-heading">
          <table className="hw-op-table">
            <thead>
              <tr>
                <th>Engine</th>
                <th>Kind</th>
                <th>Status</th>
                <th>Auth</th>
                <th>Capabilities</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {snap.engines.map(engine => (
                <tr key={engine.engineId}>
                  <td>{engine.displayName}</td>
                  <td>{engine.kind}</td>
                  <td>{engine.status}</td>
                  <td>{engine.authKind}</td>
                  <td>
                    {[
                      engine.capabilities.headless && 'headless',
                      engine.capabilities.resumeCancel && 'cancel',
                      engine.capabilities.usageReporting && 'usage',
                    ]
                      .filter(Boolean)
                      .join(', ') || 'none'}
                  </td>
                  <td>{engine.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="hw-operator-card" aria-labelledby="op-trophy-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">TROPHY ROOM · LEDGER HISTORY</p>
            <h2 id="op-trophy-heading">Recent Execution Runs &amp; Artifacts</h2>
          </div>
          <span className="hw-pill">{(snap.runHistory ?? []).length} SHOWN</span>
        </div>
        {!(snap.runHistory?.length) ? (
          <p className="hw-fine">No run ledger history loaded yet.</p>
        ) : (
          <div className="hw-table-scroll" tabIndex={0} role="region" aria-labelledby="op-trophy-heading">
            <table className="hw-op-table">
              <thead>
                <tr>
                  <th>Run</th>
                  <th>Role</th>
                  <th>State</th>
                  <th>Fence</th>
                  <th>Artifact</th>
                  <th>Termination</th>
                  <th>Reported Tokens</th>
                </tr>
              </thead>
              <tbody>
                {snap.runHistory.map(run => (
                  <tr key={run.runId}>
                    <td>
                      <code>{run.runId.slice(0, 18)}…</code>
                    </td>
                    <td>{run.role}</td>
                    <td>{run.state}</td>
                    <td>{run.fence}</td>
                    <td>{run.hasArtifact ? 'Recorded' : 'None'}</td>
                    <td>{run.hasTermination ? 'Confirmed' : 'Pending / None'}</td>
                    <td>{run.reportedTokens ?? '—'}</td>
                    <td>{run.vaultMemory ? <>
                      {run.vaultMemory.outcome === 'saved' ? '1 lesson saved' :
                        run.vaultMemory.outcome === 'deduplicated' ? 'Existing lesson retained' :
                        run.vaultMemory.outcome === 'policy_denied' ? 'Vault access denied' :
                        run.vaultMemory.outcome === 'unavailable' ? 'Lesson storage unavailable' : 'No reusable lesson'}
                      {'lesson' in run.vaultMemory && <details><summary>Lesson summary</summary>
                        <p>{runLessonSummaries[run.vaultMemory.lesson]}</p>
                      </details>}
                    </> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="hw-operator-card" aria-labelledby="op-library-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">LIBRARY &amp; REMOTE BOUNDARY</p>
            <h2 id="op-library-heading">Vault Memory Layout, Heartbeat &amp; Quiet Hours</h2>
          </div>
          <span className="hw-pill">
            {snap.remoteHeartbeat?.status?.toUpperCase() ?? 'UNCONFIGURED'}
          </span>
        </div>
        <dl className="hw-pilot-policy">
          <div>
            <dt>Obsidian Hogwarts layout</dt>
            <dd>
              {snap.vaultLayout
                ? `Present: ${snap.vaultLayout.existingFolders.join(', ') || 'none'} · Missing: ${snap.vaultLayout.missingFolders.length ? snap.vaultLayout.missingFolders.join(', ') : 'none'} (${snap.vaultLayout.preservedRootEntries} root entries, no competing scheduler)`
                : 'Local Obsidian vault inspection unavailable in this context.'}
              {snap.vaultLayout?.checkedAt && (
                <div>
                  Checked <time dateTime={snap.vaultLayout.checkedAt}>{new Date(snap.vaultLayout.checkedAt).toLocaleString()}</time>
                  {snap.vaultLayout.changedAt && <>
                    {' · Last observed edit '}
                    <time dateTime={snap.vaultLayout.changedAt}>{new Date(snap.vaultLayout.changedAt).toLocaleString()}</time>
                  </>}
                </div>
              )}
            </dd>
          </div>
          <div>
            <dt>Remote laptop heartbeat</dt>
            <dd>
              {snap.remoteHeartbeat
                ? `${snap.remoteHeartbeat.status}${snap.remoteHeartbeat.lastContactAt ? ` · last contact ${snap.remoteHeartbeat.lastContactAt} (${snap.remoteHeartbeat.ageSeconds}s ago)` : snap.remoteHeartbeat.status === 'unavailable' ? ' · heartbeat evidence could not be read' : ' · no verified remote heartbeat recorded'}`
                : 'Unconfigured'}
            </dd>
          </div>
          <div>
            <dt>Asia/Manila quiet hours</dt>
            <dd>
              {snap.quietHoursManilaActive
                ? 'Active (22:00–06:00 Manila): routine alerts deferred; only owner-marked urgency bypasses.'
                : 'Daytime window (06:00–22:00 Manila): routine alerts permitted.'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="hw-operator-card" aria-labelledby="op-hospital-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">HOSPITAL WING · HEALTH &amp; REDACTED AUDIT</p>
            <h2 id="op-hospital-heading">Diagnostics, Failed Runs &amp; Redacted Ledger Export</h2>
          </div>
          <span className="hw-pill">
            {snap.hospitalWing?.failedOrRecoveredCount ?? 0} RECOVERED / FAILED
          </span>
        </div>
        <dl className="hw-pilot-policy">
          <div>
            <dt>Audit export digest</dt>
            <dd>
              <code>{snap.hospitalWing?.auditExport?.digest?.slice(0, 16) ?? '—'}…</code> ·{' '}
              {snap.hospitalWing?.auditExport?.redactedFieldCount ?? 0} stripped/redacted fields
            </dd>
          </div>
          <div>
            <dt>Latest redacted ledger events</dt>
            <dd>
              {(snap.hospitalWing?.auditExport?.entries?.length ?? 0) === 0
                ? 'No recent redacted events.'
                : snap.hospitalWing.auditExport.entries
                    .slice(0, 4)
                    .map(ev => `#${String(ev.revision ?? '?')} ${String(ev.type ?? 'event')}`)
                    .join(' · ')}
            </dd>
          </div>
        </dl>
      </section>

      <section className="hw-operator-card" aria-labelledby="op-requirement-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">ROOM OF REQUIREMENT · BOUNDED TEAMS</p>
            <h2 id="op-requirement-heading">Temporary Project Teams (TTL &amp; Cleanup)</h2>
          </div>
          <span className="hw-pill">
            REV {snap.temporaryTeams?.revision ?? 0} · ARCHIVED {snap.temporaryTeams?.archivedCount ?? 0}
          </span>
        </div>
        <div className="hw-control-buttons">
          <button
            type="button"
            className="hw-secondary"
            disabled={busy || !tempProjectId || !selectedAgent}
            onClick={() =>
              void runAction('Created bounded temporary team.', async () => {
                await submitCreateTemporaryTeam({
                  teamId: tempTeamId.trim().toLowerCase(),
                  title: tempTeamTitle.trim(),
                  projectId: tempProjectId,
                  memberIds: selectedAgent ? [selectedAgent.agentId] : ['hermione-granger'],
                  ttlMinutes: tempTtlMinutes,
                  scopeNote: tempScopeNote.trim(),
                  expectedRevision: snap.temporaryTeams?.revision ?? 0,
                  idempotencyKey: `ui-team-create-${snap.temporaryTeams?.revision ?? 0}-${Date.now()}`,
                });
                setTempTeamId('sprint-' + String(Date.now()).slice(-4));
              })
            }
          >
            Create bounded team ({tempTtlMinutes}m)
          </button>
          <button
            type="button"
            className="hw-secondary"
            disabled={busy || !(snap.temporaryTeams?.teams?.some(t => t.status !== 'active'))}
            onClick={() =>
              void runAction('Cleaned expired/archived temporary teams.', async () => {
                await submitCleanupTemporaryTeams(
                  snap.temporaryTeams?.revision ?? 0,
                  `ui-team-cleanup-${snap.temporaryTeams?.revision ?? 0}-${Date.now()}`,
                );
              })
            }
          >
            Clean expired / archived
          </button>
        </div>
        <div className="hw-operator-form">
          <label>
            Team ID
            <input type="text" value={tempTeamId} onChange={e => setTempTeamId(e.target.value)} />
          </label>
          <label>
            Title
            <input type="text" value={tempTeamTitle} onChange={e => setTempTeamTitle(e.target.value)} />
          </label>
          <label>
            Project
            <select value={tempProjectId} onChange={e => setTempProjectId(e.target.value)}>
              <option value="">Select project</option>
              {(snap.projectSummaries ?? []).map(p => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            TTL (5–480 min)
            <input
              type="number"
              min={5}
              max={480}
              value={tempTtlMinutes}
              onChange={e => setTempTtlMinutes(Number(e.target.value) || 30)}
            />
          </label>
          <label>
            Bounded scope note
            <input type="text" value={tempScopeNote} onChange={e => setTempScopeNote(e.target.value)} />
          </label>
        </div>
        {!(snap.temporaryTeams?.teams?.length) ? (
          <p className="hw-fine">No temporary Room-of-Requirement teams active.</p>
        ) : (
          <div className="hw-table-scroll" tabIndex={0} role="region" aria-labelledby="op-requirement-heading">
            <table className="hw-op-table">
              <thead>
                <tr>
                  <th>Team</th>
                  <th>Status</th>
                  <th>Members</th>
                  <th>Expires</th>
                  <th>Scope Note</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {snap.temporaryTeams.teams.map(team => (
                  <tr key={team.teamId}>
                    <td>
                      <strong>{team.title}</strong>
                      <div className="hw-fine">{team.teamId}</div>
                    </td>
                    <td>{team.status}</td>
                    <td>{team.memberIds.join(', ')}</td>
                    <td>{team.expiresAt}</td>
                    <td>{team.scopeNote}</td>
                    <td>
                      {team.status !== 'archived' && (
                        <button
                          type="button"
                          className="hw-text-button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(`Archived ${team.teamId}.`, async () => {
                              await submitArchiveTemporaryTeam(
                                team.teamId,
                                snap.temporaryTeams?.revision ?? 0,
                                `ui-team-archive-${team.teamId}-${snap.temporaryTeams?.revision ?? 0}-${Date.now()}`,
                              );
                            })
                          }
                        >
                          Archive
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="hw-operator-card" aria-labelledby="op-discord-outbox-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">DISCORD OUTBOX &amp; DEFENSE SECURITY AUDIT</p>
            <h2 id="op-discord-outbox-heading">Correlated Delivery Outbox &amp; Security Posture</h2>
          </div>
          <span className="hw-pill">
            {snap.discordOutbox.revision === null ? 'OUTBOX UNAVAILABLE' : `UNKNOWN ${snap.discordOutbox.unknownCount}`} · AUDIT{' '}
            {(snap.securityAudit?.overall ?? 'pass').toUpperCase()}
          </span>
        </div>
        <dl className="hw-pilot-policy">
          {(snap.securityAudit?.checks ?? []).map(check => (
            <div key={check.id}>
              <dt>
                {check.label} ({check.status.toUpperCase()})
              </dt>
              <dd>{check.detail}</dd>
            </div>
          ))}
        </dl>
        {snap.discordOutbox.legacyNeedsReview && (
          <p className="hw-fine">The older project outbox needs a separate receipt review.</p>
        )}
        {snap.discordOutbox.revision === null ? (
          <p role="status">The Discord Gateway outbox could not be read.</p>
        ) : !snap.discordOutbox.entries.length ? (
          <p className="hw-fine">No Discord outbox delivery entries recorded.</p>
        ) : (
          <div className="hw-table-scroll" tabIndex={0} role="region" aria-labelledby="op-discord-outbox-heading">
            <table className="hw-op-table">
              <thead>
                <tr>
                  <th>Outbox Key</th>
                  <th>Kind &amp; Correlation</th>
                  <th>Status</th>
                  <th>Attempts</th>
                  <th>Reconcile</th>
                </tr>
              </thead>
              <tbody>
                {snap.discordOutbox.entries.map(entry => (
                  <tr key={entry.idempotencyKey}>
                    <td>
                      <code>{entry.idempotencyKey}</code>
                      <div className="hw-fine">{entry.payloadDigest.slice(0, 14)}…</div>
                    </td>
                    <td>
                      {entry.action}
                      {entry.correlation?.runId && ` · ${entry.correlation.runId.slice(0, 18)}…`}
                      {entry.correlation?.threadId && ` · thread ${entry.correlation.threadId}`}
                    </td>
                    <td>{entry.status}</td>
                    <td>
                      {entry.attempts}/{entry.maxAttempts}
                    </td>
                    <td>
                      {entry.status === 'unknown_delivery' && (
                        <div className="hw-control-buttons">
                          <button
                            type="button"
                            className="hw-text-button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(`Marked ${entry.idempotencyKey} delivered.`, async () => {
                                await submitReconcileDiscordOutbox(
                                  entry.idempotencyKey,
                                  'confirm_delivered',
                                  entry.receiptDigest,
                                );
                              })
                            }
                          >
                            Confirm delivered
                          </button>
                          <button
                            type="button"
                            className="hw-text-button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(`Marked ${entry.idempotencyKey} unsent.`, async () => {
                                await submitReconcileDiscordOutbox(
                                  entry.idempotencyKey,
                                  'confirm_unsent',
                                  entry.receiptDigest,
                                );
                              })
                            }
                          >
                            Confirm unsent
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="hw-operator-card" aria-labelledby="op-castle-heading">
        <div className="hw-section-bar">
          <div>
            <p className="hw-eyebrow">THE CASTLE DIRECTORY</p>
            <h2 id="op-castle-heading">Hogwarts Rooms &amp; Access Boundaries</h2>
          </div>
          <span className="hw-pill">{(snap.castleRooms ?? []).length} ROOMS</span>
        </div>
        <div className="hw-table-scroll" tabIndex={0} role="region" aria-labelledby="op-castle-heading">
          <table className="hw-op-table">
            <thead>
              <tr>
                <th>Room</th>
                <th>Wing</th>
                <th>Status</th>
                <th>Purpose</th>
                <th>Entry</th>
              </tr>
            </thead>
            <tbody>
              {(snap.castleRooms ?? []).map(room => (
                <tr key={room.roomId}>
                  <td>{room.title}</td>
                  <td>{room.wing}</td>
                  <td>{room.defaultEnabled ? room.status : `${room.status} (disabled)`}</td>
                  <td>{room.purpose}</td>
                  <td>
                    <a className="hw-text-button" href={room.route}>
                      Open
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
