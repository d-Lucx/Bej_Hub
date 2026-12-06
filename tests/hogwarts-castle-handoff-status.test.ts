import assert from 'node:assert/strict';
import test from 'node:test';
import { createCastleHandoffStatusHandler, projectCastleHandoffStatus } from '../src/hogwarts/castle-handoff-status.ts';
import { emptyRunLedger, ledgerDigest, type LedgerState } from '../src/hogwarts/run-ledger-contracts.ts';
import type { readDevelopmentInbox } from '../src/hogwarts/development-inbox.ts';

const revision = 40;
const at = '2026-11-26T18:09:00.000Z';
const startedAt = '2026-11-26T18:10:00.000Z';
const projectId = 'private-project';
const artifactManifestRef = 'manifest:private-artifact';
const approval = { version: 2, state: 'approved', approvalId: 'private-approval', inputManifest: {
  projectId, taskId: 'private-development-task', taskRevision: 'private-task-revision', digest: 'private-input',
  sealedSource: { reviewDigest: 'sealed-review' },
} } as const;
const research = { runId: 'private-research-run', projectId, taskId: 'private-research-task', role: 'research', agentId: 'hermione-research' };
const development = {
  runId: 'private-development-run', projectId, taskId: approval.inputManifest.taskId, role: 'development', agentId: 'harry-development',
  taskRevision: approval.inputManifest.taskRevision, inputManifestRef: 'manifest:'+approval.inputManifest.digest,
  approvalId: approval.approvalId, approvalDigest: ledgerDigest(approval),
};
const receipt = { sourceEventRevision: revision, recordedAt: at,
  message: { runId: research.runId, projectId, taskId: research.taskId, artifactManifestRef },
} as Awaited<ReturnType<typeof readDevelopmentInbox>>[number];

function ledger(state = 'running', start = development, time = startedAt) {
  return {
    ...emptyRunLedger(), revision: 49, activeRunId: state === 'running' ? start.runId : null,
    runs: [{ start: research, state: 'completed', artifactManifestRef }, { start, state }],
    outbox: [
      { revision, kind: 'run.finished', runId: research.runId, projectId, taskId: research.taskId },
      { revision: 47, kind: 'run.started', runId: start.runId, projectId: start.projectId, taskId: start.taskId, at: time },
    ],
  } as LedgerState;
}

test('working requires a current bound receiving run, exact sealed review, and a start after receipt', async () => {
  const project = (state: LedgerState, review = 'sealed-review') => projectCastleHandoffStatus(state, [receipt], {
    readApproval: async () => approval as never, readReviewDigest: async () => review,
  });
  assert.deepEqual(await project(ledger()), { handoffRevision: revision, workingRevision: 47 });
  const delivered = { handoffRevision: revision, workingRevision: null };
  assert.deepEqual(await project(ledger('completed')), delivered);
  assert.deepEqual(await project(ledger('running', { ...development, agentId: 'other-agent' })), delivered);
  assert.deepEqual(await project(ledger('running', { ...development, approvalDigest: 'another-approval-digest' })), delivered);
  assert.deepEqual(await project(ledger(), 'another-review'), delivered);
  assert.deepEqual(await project(ledger('running', development, '2026-11-26T18:08:00.000Z')), delivered);
});

test('status requires a verified local owner before reading and again before releasing status', async () => {
  let owner = false;
  let reads = 0;
  const handler = createCastleHandoffStatusHandler({
    local: () => true, authorize: async () => owner,
    read: async () => { reads += 1; owner = false; return { handoffRevision: revision, workingRevision: null }; },
  });
  const get = (host: string) => new Request('http://'+host+'/api/hogwarts/castle-handoff', { headers: { host } });
  assert.equal((await handler(get('127.0.0.1:3201'))).status, 403);
  assert.equal((await handler(get('127.0.0.1:3000'))).status, 401);
  assert.equal(reads, 0);
  owner = true;
  const revoked = await handler(get('127.0.0.1:3000'));
  assert.equal(revoked.status, 401);
  assert.equal(revoked.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(reads, 1);
  owner = true;
  const allowed = createCastleHandoffStatusHandler({
    local: () => true, authorize: async () => owner,
    read: async () => ({ handoffRevision: revision, workingRevision: null }),
  });
  const response = await allowed(get('127.0.0.1:3000'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { handoffRevision: revision, workingRevision: null });
});
