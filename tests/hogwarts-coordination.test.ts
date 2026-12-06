import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProjectCommand, applyProjectCommand, emptyProjects, type ProjectState } from '../src/hogwarts/project-contracts.ts';
import { changeProjects, readProjects } from '../src/hogwarts/projects.ts';
import { executionReadiness } from '../src/hogwarts/execution-policy.ts';
import { executeApprovedTask } from '../src/hogwarts/execution-lease.ts';

const at = new Date('2026-11-16T18:00:00Z');
const policy = { model: 'selected-model', allowedPaths: ['src/example.ts'], tools: ['read_files'], maxMinutes: 1, tokenBudget: 1000, maxCostUsd: 0 };
const coordination = { assignee: 'owner', plannedDate: '2026-11-16', dueDate: '2026-11-18', priority: 'high', dependencies: [] as string[] };
const projectId = 'a'.repeat(24), first = 'b'.repeat(24), second = 'c'.repeat(24), third = 'd'.repeat(24);
function board() {
  let state = emptyProjects();
  let serial = 0;
  const send = (payload: Record<string, unknown>, entityId = first) => state = applyProjectCommand(state, ProjectCommand.parse({ ...payload, expectedRevision: state.revision, idempotencyKey: `coordination-${++serial}-request` }), entityId, at.toISOString());
  send({ action: 'create_project', name: 'Hub', repository: '' }, projectId);
  for (const id of [first, second, third]) send({ action: 'create_task', projectId, title: id, brief: 'Scope', acceptance: 'Evidence' }, id);
  return { send, task: (id = second) => state.projects[0].tasks.find(t => t.id === id)!, state: () => state };
}
const set = (taskId = second, dependencies = [first]) => ({ action: 'set_task_coordination', projectId, taskId, coordination: { ...coordination, dependencies } });
const work = (taskId: string, workState: string) => ({ action: 'set_task_work', projectId, taskId, workState, note: 'Owner decision' });

test('coordination command strictly accepts explicit metadata and rejects client blockers and invalid edges', () => {
  const envelope = { ...set(), expectedRevision: 4, idempotencyKey: 'coordination-request' };
  assert.equal(ProjectCommand.safeParse(envelope).success, true);
  for (const bad of [
    { ...envelope, dependencyBlockers: [] },
    { ...envelope, coordination: { ...coordination, dependencyBlockers: [] } },
    { ...envelope, coordination: { ...coordination, plannedDate: '2026-02-30' } },
    { ...envelope, coordination: { ...coordination, dependencies: [first, first] } },
    { ...envelope, coordination: { ...coordination, dependencies: Array.from({ length: 33 }, (_, n) => n.toString(16).padStart(24, '0')) } },
  ]) assert.equal(ProjectCommand.safeParse(bad).success, false);
  const { send, task } = board();
  send(set());
  assert.deepEqual(task().coordination, { ...coordination, dependencies: [first] });
  assert.deepEqual(task().dependencyBlockers, [first]);
  assert.throws(() => send(set(second, [second])), /self|itself/i);
  assert.throws(() => send(set(second, ['f'.repeat(24)])), /project/i);
  assert.throws(() => send(set(first, [second])), /cycle/i);
  send(set(third, [second]));
  assert.throws(() => send(set(first, [third])), /cycle/i);
});

test('only owner completion satisfies dependencies; guards permit safe recovery and keep approvals invalid', () => {
  const { send, task } = board();
  send(set());
  const approval = { action: 'approve_execution', projectId, taskId: second, policy };
  for (const payload of [approval, work(second, 'completed'), { action: 'record_development', projectId, taskId: second, session: 'dev', evidence: 'checks' }, { action: 'record_review', projectId, taskId: second, session: 'qa', findings: 'checks', outcome: 'passed' }]) assert.throws(() => send(payload), /depend|prerequisite/i);
  send({ action: 'record_development', projectId, taskId: first, session: 'dev-first', evidence: 'checks' });
  send({ action: 'record_review', projectId, taskId: first, session: 'qa-first', findings: 'checks', outcome: 'passed' });
  assert.deepEqual(task().dependencyBlockers, [first], 'QA is not owner completion');
  send(work(first, 'completed'));
  assert.deepEqual(task().dependencyBlockers, []);
  send(approval);
  send(work(first, 'open'));
  assert.equal(task().executionApproval?.state, 'invalidated');
  assert.deepEqual(task().dependencyBlockers, [first]);
  send(work(first, 'completed'));
  assert.equal(task().executionApproval?.state, 'invalidated', 'no automatic resume');
  send(approval);
  send(set(second, [first]));
  assert.equal(task().executionApproval?.state, 'invalidated', 'coordination changes require a fresh grant');
  send(set(second, []));
  send(approval);
  send(work(second, 'cancelled'));
  assert.throws(() => send(set(second, [])), /Reopen/);
  send(work(second, 'open'));
  send(work(second, 'blocked'));
  assert.throws(() => send(set(second, [])), /Reopen/);
  send(work(second, 'open'));
  send(set());
  send(work(second, 'cancelled'));
  send(work(second, 'open'));
});

test('coordination persists through CAS, idempotency and legacy journal replay', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hw-coordination-'));
  let state: ProjectState = emptyProjects(), serial = 0;
  const send = async (payload: Record<string, unknown>) => ({ state } = await changeProjects({ ...payload, expectedRevision: state.revision, idempotencyKey: `journal-coordination-${++serial}` }, { directory, now: () => at }));
  try {
    await send({ action: 'create_project', name: 'Hub', repository: '' });
    const pid = state.projects[0].id;
    for (const title of ['First', 'Second']) await send({ action: 'create_task', projectId: pid, title, brief: 'scope', acceptance: 'evidence' });
    assert.equal(state.projects[0].tasks[0].coordination, undefined);
    const [a, b] = state.projects[0].tasks;
    const request = { ...set(b.id, [a.id]), projectId: pid, expectedRevision: state.revision, idempotencyKey: 'persist-coordination-request' };
    const result = await changeProjects(request, { directory, now: () => at });
    state = result.state;
    assert.deepEqual(await readProjects(directory), state);
    await send({ ...work(a.id, 'completed'), projectId: pid });
    const replay = await changeProjects(request, { directory });
    assert.equal(replay.replayed, true);
    assert.deepEqual(replay.state.projects[0].tasks[1].dependencyBlockers, []);
    await assert.rejects(changeProjects({ ...request, idempotencyKey: 'stale-coordination-request' }, { directory }), /changed/);
    await assert.rejects(changeProjects({ ...request, coordination, idempotencyKey: request.idempotencyKey }, { directory }), /key/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('direct admission refuses unresolved dependencies despite a forged active grant', async () => {
  const { send, task } = board();
  send({ action: 'approve_execution', projectId, taskId: second, policy });
  const grant = structuredClone(task().executionApproval!);
  send(set());
  const guarded = { ...task(), projectId, executionApproval: grant };
  const capabilities = { available: true, restrictedFiles: true, networkDenied: true, budgetEnforced: true, processTreeTermination: true };
  assert.equal(executionReadiness(guarded, capabilities, at).ready, false);
  const directory = await mkdtemp(join(tmpdir(), 'hw-coordination-admission-'));
  let dispatched = false;
  try {
    await assert.rejects(executeApprovedTask({ directory, authorizationDirectory: directory, loadTask: async () => guarded, capabilities, now: () => at, run: async () => { dispatched = true; return { terminated: true, value: true }; }, terminate: async () => true }), /depend|prerequisite/i);
    assert.equal(dispatched, false);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('QA followed by explicit approval revocation remains compatible with legacy journals', () => {
  const { send, task } = board();
  send({ action: 'record_development', projectId, taskId: second, session: 'legacy-development', evidence: 'checks' });
  send({ action: 'approve_execution', projectId, taskId: second, policy });
  send({ action: 'record_review', projectId, taskId: second, session: 'legacy-review', findings: 'checks', outcome: 'passed' });
  send({ action: 'revoke_execution', projectId, taskId: second });
  assert.equal(task().executionApproval?.state, 'revoked');
});

test('reopening an upstream prerequisite invalidates grants throughout the dependent chain', () => {
  const { send, task } = board();
  send(set());
  send(set(third, [second]));
  send(work(first, 'completed'));
  send(work(second, 'completed'));
  send({ action: 'approve_execution', projectId, taskId: third, policy });
  send(work(first, 'open'));
  assert.equal(task(third).executionApproval?.state, 'invalidated');
  assert.deepEqual(task(third).dependencyBlockers, [first], 'reopened upstream prerequisites hold the entire chain');
  assert.throws(() => send({ action: 'approve_execution', projectId, taskId: third, policy }), /prerequisite/i);
  assert.throws(() => send({ action: 'record_development', projectId, taskId: third, session: 'downstream-dev', evidence: 'checks' }), /prerequisite/i);
  send(work(first, 'completed'));
  assert.equal(task(third).executionApproval?.state, 'invalidated');
});
