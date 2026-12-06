import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTaskEvidenceHandler, queuedRunReceipt } from '../src/hogwarts/task-evidence-handler.ts';
import type { LedgerState } from '../src/hogwarts/run-ledger-contracts.ts';

const projectId = 'a'.repeat(24);
const taskId = 'b'.repeat(24);
const query = `projectId=${projectId}&taskId=${taskId}`;
const get = (search = query) => new Request(`http://127.0.0.1:3000/api/hogwarts/task-evidence?${search}`, {
  headers: { host: '127.0.0.1:3000' },
});
const readQueuedRuns = async () => [];

test('historical task evidence requires a paired local owner and an exact task selection', async () => {
  let reads = 0;
  const read = async () => { reads++; return null; };
  assert.equal((await createTaskEvidenceHandler({ local: () => false, read })(get())).status, 403);
  assert.equal((await createTaskEvidenceHandler({ local: () => true, access: async () => false, read })(get())).status, 401);
  const handler = createTaskEvidenceHandler({ local: () => true, access: async () => true, read, readQueuedRuns });
  assert.equal((await handler(get(query + `&taskId=${taskId}`))).status, 400);
  assert.equal(reads, 0);
  const response = await handler(get());
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { evidence: null });
  assert.equal(reads, 1);
});

test('historical task evidence fails closed on owner revocation or storage errors', async () => {
  let checks = 0;
  const revoked = createTaskEvidenceHandler({ local: () => true, access: async () => ++checks === 1, read: async () => null, readQueuedRuns });
  assert.equal((await revoked(get())).status, 401);
  const failure = createTaskEvidenceHandler({ local: () => true, access: async () => true, readQueuedRuns,
    read: async () => { throw Error('private disk path'); } });
  const response = await failure(get());
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /private disk path/);
});

test('the owner receives a summary without artifact references or disposition digests', async () => {
  const runId = 'development-' + 'a'.repeat(32);
  const qaRunId = 'qa-' + 'b'.repeat(32);
  const recordedAt = '2026-11-20T12:00:00.000Z';
  const handler = createTaskEvidenceHandler({ local: () => true, access: async () => true, readQueuedRuns,
    read: async (selectedProject, selectedTask) => {
      assert.equal(selectedProject, projectId);
      assert.equal(selectedTask, taskId);
      return { version: 1, projectId, taskId, reviewedProjectRevision: 17, reviewedLedgerRevision: 413,
        dispositionDigest: 'c'.repeat(64), recordedAt,
        development: { runId, changeDigest: 'd'.repeat(64), artifactManifestRef: 'manifest:' + 'e'.repeat(64) },
        qa: { runId: qaRunId, reportRef: 'manifest:' + 'f'.repeat(64), verdict: 'changes_requested', checkOutcome: 'passed' } };
    } });
  assert.deepEqual(await (await handler(get())).json(), { evidence: { recordedAt, developmentRunId: runId,
    qaRunId, verdict: 'changes_requested', checkOutcome: 'passed' } });
});

test('queued run metadata is owner-only and scoped to the exact task', async () => {
  const runId = 'research-' + 'c'.repeat(32);
  const queued = [{ runId, state: 'completed' as const, privateField: 'omit',
    terminalEvent: { revision: 439, acknowledged: false, privateField: 'omit' } }];
  let calls = 0;
  const deps = { local: () => true, read: async () => null,
    readQueuedRuns: async (project: string, task: string) => {
      assert.equal(project, projectId); assert.equal(task, taskId); calls++;
      return queued;
    } };
  assert.equal((await createTaskEvidenceHandler({ ...deps, access: async () => false })(get())).status, 401);
  assert.equal((await createTaskEvidenceHandler({ ...deps, access: async () => true })(get(query + '&runId=ignored'))).status, 400);
  assert.equal(calls, 0);
  const response = await createTaskEvidenceHandler({ ...deps, access: async () => true })(get());
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { evidence: null,
    queuedRuns: [{ runId, state: 'completed', terminalEvent: { revision: 439, acknowledged: false } }] });
  assert.equal(calls, 1);
  const unavailable = await createTaskEvidenceHandler({ ...deps, access: async () => true,
    readQueuedRuns: async () => { throw Error('private queue path'); } })(get());
  assert.equal(unavailable.status, 200);
  assert.deepEqual(await unavailable.json(), { evidence: null, queuedRunsUnavailable: true });
});

test('queued run receipt binds the terminal event to the selected project, task, run and state', () => {
  const runId = 'research-' + 'c'.repeat(32);
  const event: LedgerState['outbox'][number] = { id: '2'.repeat(64), revision: 439, kind: 'run.finished',
    at: '2026-11-21T04:21:28.612Z', projectId, taskId, runId, payloadDigest: '3'.repeat(64), acknowledged: true };
  const selected = { runId, state: 'completed' as const };
  const mismatches = [{ ...event, projectId: 'e'.repeat(24) }, { ...event, taskId: 'e'.repeat(24) },
    { ...event, runId: 'research-' + 'e'.repeat(32) }, { ...event, kind: 'run.recovered' as const }];
  assert.equal(queuedRunReceipt(selected, projectId, taskId, mismatches), undefined);
  assert.deepEqual(queuedRunReceipt(selected, projectId, taskId, [...mismatches, event]), { revision: 439, acknowledged: true });
  assert.equal(queuedRunReceipt({ runId, state: 'running' }, projectId, taskId, [event]), undefined);
});
