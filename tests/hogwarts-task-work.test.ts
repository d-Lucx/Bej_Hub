import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { changeProjects, readProjects } from '../src/hogwarts/projects.ts';
import { ProjectCommand, type ProjectState } from '../src/hogwarts/project-contracts.ts';
import { executionReadiness } from '../src/hogwarts/execution-policy.ts';
import { executeApprovedTask } from '../src/hogwarts/execution-lease.ts';

const at = new Date('2026-11-16T18:00:00Z');
const policy = { model: 'selected-model', allowedPaths: ['src/example.ts'], tools: ['read_files'], maxMinutes: 30, tokenBudget: 1000, maxCostUsd: 0 };
async function setup(run: (ctx: { directory: string; send: (payload: Record<string, unknown>, revision?: number, key?: string) => Promise<ProjectState>; task: () => ProjectState['projects'][number]['tasks'][number]; ids: { projectId: string; taskId: string } }) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), 'hw-work-'));
  let state: ProjectState;
  let serial = 0;
  async function send(payload: Record<string, unknown>, revision = state?.revision ?? 0, key = `work-request-${++serial}-abcdef`) {
    ({ state } = await changeProjects({ ...payload, expectedRevision: revision, idempotencyKey: key }, { directory, now: () => at }));
    return state;
  }
  try {
    await send({ action: 'create_project', name: 'Hub', repository: '' });
    const projectId = state!.projects[0].id;
    await send({ action: 'create_task', projectId, title: 'Owner task', brief: 'Local scope', acceptance: 'Owner evidence' });
    await run({ directory, send, task: () => state.projects[0].tasks[0], ids: { projectId, taskId: state!.projects[0].tasks[0].id } });
  } finally { await rm(directory, { recursive: true, force: true }); }
}

test('owner outcomes persist with evidence, replay exactly once and reopen without source access', () => setup(async ({ directory, send, task, ids }) => {
  const complete = { action: 'set_task_work', ...ids, workState: 'completed', note: 'Finished the manual checks.' };
  let state = await send(complete, 2, 'complete-work-request');
  assert.equal(task().workState, 'completed');
  assert.equal(task().status, 'planned', 'human completion must not invent QA');
  assert.deepEqual(task().workHistory, [{ from: 'open', to: 'completed', note: complete.note, actor: 'owner', developmentRevision: 0, recordedAt: at.toISOString() }]);
  assert.deepEqual(await readProjects(directory), state);
  await send({ action: 'set_task_work', ...ids, workState: 'open', note: 'More work is needed.' });
  const replay = await changeProjects({ ...complete, expectedRevision: 2, idempotencyKey: 'complete-work-request' }, { directory, loadSnapshot: async () => { throw new Error('No Secretary reads allowed'); } });
  assert.equal(replay.replayed, true);
  assert.equal(replay.state.projects[0].tasks[0].workState, 'open');
  assert.equal(replay.state.projects[0].tasks[0].workHistory?.length, 2);
  await assert.rejects(send({ ...complete, note: 'Changed evidence' }, 2, 'complete-work-request'), /key/);
  await assert.rejects(send({ ...complete }, 2), /changed/);
}));

test('blocked and terminal tasks reject invalid transitions and require a reason', () => setup(async ({ send, task, ids }) => {
  const change = { action: 'set_task_work', ...ids, workState: 'blocked', note: 'Waiting for input' };
  assert.equal(ProjectCommand.safeParse({ ...change, note: ' ', expectedRevision: 2, idempotencyKey: 'invalid-work-request' }).success, false);
  await send(change);
  assert.equal(task().workState, 'blocked');
  await assert.rejects(send(change), /already/);
  await assert.rejects(send({ ...change, workState: 'completed' }), /Reopen/);
  await send({ ...change, workState: 'cancelled' });
  await assert.rejects(send({ ...change, workState: 'blocked' }), /Reopen/);
  await send({ ...change, workState: 'open' });
  assert.equal(task().workState, 'open');
}));

test('work outcomes invalidate approval; non-open tasks reject development, QA and approval', () => setup(async ({ send, task, ids }) => {
  await send({ action: 'approve_execution', ...ids, policy });
  await send({ action: 'set_task_work', ...ids, workState: 'blocked', note: 'Waiting for owner' });
  assert.equal(task().executionApproval?.state, 'invalidated');
  for (const payload of [
    { action: 'record_development', session: 'dev-1', evidence: 'checks' },
    { action: 'record_review', session: 'qa-1', findings: 'checks', outcome: 'passed' },
    { action: 'approve_execution', policy },
  ]) await assert.rejects(send({ ...payload, ...ids }), /Reopen/);
  await send({ action: 'set_task_work', ...ids, workState: 'open', note: 'Input received' });
  assert.equal(task().executionApproval?.state, 'invalidated');
  await send({ action: 'approve_execution', ...ids, policy });
  assert.equal(task().executionApproval?.state, 'approved');
}));

test('completion with development requires separate QA for the latest revision', () => setup(async ({ send, task, ids }) => {
  const complete = { action: 'set_task_work', ...ids, workState: 'completed', note: 'Accepted the tested result' };
  await send({ action: 'record_development', ...ids, session: 'dev-1', evidence: 'Actual checks' });
  await assert.rejects(send(complete), /QA/);
  await send({ action: 'record_review', ...ids, session: 'qa-1', findings: 'Defect', outcome: 'changes_requested' });
  await assert.rejects(send(complete), /QA/);
  await send({ action: 'record_development', ...ids, session: 'dev-2', evidence: 'Defect fixed' });
  await assert.rejects(send(complete), /QA/);
  await send({ action: 'record_review', ...ids, session: 'qa-2', findings: 'Latest acceptance passed', outcome: 'passed' });
  await send(complete);
  assert.equal(task().workState, 'completed');
  assert.equal(task().workHistory?.at(-1)?.developmentRevision, 2);
  await assert.rejects(send({ action: 'record_development', ...ids, session: 'dev-3', evidence: 'New changes' }), /Reopen/);
}));

test('owner work history is bounded without discarding earlier evidence', () => setup(async ({ send, task, ids }) => {
  for (let n = 0; n < 64; n++) await send({ action: 'set_task_work', ...ids, workState: n % 2 ? 'open' : 'blocked', note: `Reason ${n}` });
  await assert.rejects(send({ action: 'set_task_work', ...ids, workState: 'cancelled', note: 'Limit' }), /history limit/);
  assert.equal(task().workHistory?.length, 64);
  assert.equal(task().workHistory?.[0].note, 'Reason 0');
}));

test('admission refuses a blocked or terminal task even with an otherwise valid approval', () => setup(async ({ directory, send, task, ids }) => {
  await send({ action: 'approve_execution', ...ids, policy });
  const capabilities = { available: true, restrictedFiles: true, networkDenied: true, budgetEnforced: true, processTreeTermination: true };
  for (const workState of ['blocked', 'cancelled', 'completed'] as const) {
    const guarded = { ...task(), ...ids, id: ids.taskId, workState };
    assert.equal(executionReadiness(guarded, capabilities, at).ready, false, workState);
    let dispatched = false;
    await assert.rejects(executeApprovedTask({
      directory: join(directory, 'execution'), authorizationDirectory: directory,
      loadTask: async () => guarded, capabilities, now: () => at,
      run: async () => { dispatched = true; return { terminated: true, value: true }; }, terminate: async () => true,
    }), /Reopen/);
    assert.equal(dispatched, false);
  }
}));
