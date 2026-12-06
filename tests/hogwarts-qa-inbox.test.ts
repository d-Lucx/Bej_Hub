import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { changeProjects } from '../src/hogwarts/projects.ts';
import { previewExecutionMigration, applyExecutionMigration } from '../src/hogwarts/execution-migration.ts';
import { changeRunLedger, readRunLedger } from '../src/hogwarts/run-ledger.ts';
import { ledgerDigest } from '../src/hogwarts/run-ledger-contracts.ts';
import { RunEvent } from '../src/hogwarts/runtime-protocol.ts';
import {
  acknowledgeQaInboxReceipt,
  deliverAgentInboxMessage,
  readAgentInboxCursor,
  readOwnerQaInbox,
  readQaInbox,
  recordQaHandoff,
  reviewQaHandoff,
  reviewQaInboxAcknowledgment,
} from '../src/hogwarts/agent-inbox.ts';

const hash = 'a'.repeat(64);
const now = '2026-11-25T18:00:00Z';

async function withInboxFixture(fn: (ctx: { base: string; projectsDir: string; ledgerDir: string; projectId: string; taskId: string }) => Promise<void>) {
  const base = await mkdtemp(join(tmpdir(), 'hw-qa-inbox-'));
  try {
    const projectsDir = join(base, 'projects');
    const executionDir = join(base, 'execution');
    const ledgerDir = join(executionDir, 'ledger');
    await mkdir(projectsDir, { recursive: true });
    applyExecutionMigration({ directory: executionDir, reviewedDigest: previewExecutionMigration(executionDir).digest });
    const created = await changeProjects(
      { expectedRevision: 0, idempotencyKey: 'qa-inbox-proj', action: 'create_project', name: 'QA inbox test', repository: '' },
      { directory: projectsDir },
    );
    const projectId = created.state.projects[0].id;
    const withTask = await changeProjects(
      { expectedRevision: 1, idempotencyKey: 'qa-inbox-task', action: 'create_task', projectId, title: 'Filter task', brief: 'Inspect filter.', acceptance: 'Pass QA.' },
      { directory: projectsDir },
    );
    const taskId = withTask.state.projects[0].tasks[0].id;
    await fn({ base, projectsDir, ledgerDir, projectId, taskId });
  } finally {
    await rm(base, { recursive: true, force: true });
  }
}

function makeDevRun(projectId: string, taskId: string, suffix = '1') {
  const policy = {
    model: 'pinned-model',
    allowedPaths: ['src/a.ts'],
    tools: ['read_files', 'edit_files', 'run_tests'] as const,
    maxMinutes: 6,
    tokenBudget: 100,
    maxCostUsd: 0,
    budgetControl: { mode: 'observational' as const, hardStop: false },
  };
  const approvalId = `dev-approval-${suffix.padStart(4, '0')}`;
  return {
    version: 1 as const,
    runId: `development-${suffix.repeat(32).slice(0, 32)}`,
    requestId: `dev-request-${suffix.padStart(4, '0')}`,
    agentId: 'harry-development',
    role: 'development' as const,
    projectId,
    taskId,
    parentTaskId: taskId,
    profileRevision: hash,
    adapterId: 'codex-local-development',
    adapterDescriptorDigest: hash,
    approvalId,
    approvalDigest: ledgerDigest({ approvalId, suffix }),
    taskRevision: hash,
    workspaceRef: 'workspace:' + hash,
    inputManifestRef: 'manifest:' + hash,
    briefRef: 'brief:' + hash,
    policyRevision: 1,
    policy,
    remaining: { milliseconds: 360000, tokens: 100, costMicrousd: 0 },
    delegationDepth: 0 as const,
    maxOutputBytes: 2097152,
  };
}

test('deliverAgentInboxMessage enforces EventAck sequence ordering, duplicate replay, conflicting reuse, and loop/delegation limits', async () => {
  const base = await mkdtemp(join(tmpdir(), 'hw-cursor-'));
  try {
    const projectId = '1'.repeat(24);
    const taskId = '2'.repeat(24);
    const makeMsg = (seq: number, idSuffix: string, payloadSeed: string, extra: Partial<Record<string, unknown>> = {}) =>
      RunEvent.parse({
        version: 1,
        runId: 'development-' + '1'.repeat(32),
        taskId,
        projectId,
        eventId: ledgerDigest({ idSuffix }),
        sequence: seq,
        at: now,
        correlationId: 'corr-000000000001',
        causationId: 'cause-00000000001',
        sender: { kind: 'controller', id: 'hub-run-controller' },
        recipient: { kind: 'owner', id: 'qa-review-inbox' },
        type: 'run.completed',
        payloadRef: 'event:' + ledgerDigest({ payloadSeed }),
        terminationEvidenceRef: 'evidence:' + hash,
        artifactManifestRef: 'manifest:' + hash,
        ...extra,
      });

    // Out-of-order sequence 2 before 1 returns gap without advancing cursor.
    const msg2 = makeMsg(2, 'e2', 'p2');
    const gapAck = await deliverAgentInboxMessage(msg2, { directory: base });
    assert.equal(gapAck.status, 'gap');
    assert.equal(gapAck.reason, 'sequence_gap');
    assert.equal(gapAck.appliedSequence, 0);
    assert.equal(gapAck.expectedSequence, 1);

    // Sequence 1 succeeds.
    const msg1 = makeMsg(1, 'e1', 'p1');
    const okAck = await deliverAgentInboxMessage(msg1, { directory: base });
    assert.equal(okAck.status, 'applied');
    assert.equal(okAck.appliedSequence, 1);
    assert.equal(okAck.expectedSequence, 2);

    // Exact duplicate replay returns duplicate without advancing cursor.
    const dupAck = await deliverAgentInboxMessage(msg1, { directory: base });
    assert.equal(dupAck.status, 'duplicate');
    assert.equal(dupAck.appliedSequence, 1);

    // Conflicting reuse of same eventId with different payload is rejected.
    const conflict = makeMsg(1, 'e1', 'different-payload');
    const conflictAck = await deliverAgentInboxMessage(conflict, { directory: base });
    assert.equal(conflictAck.status, 'rejected');
    assert.equal(conflictAck.reason, 'conflicting_reuse');

    // Sequence 2 now applies cleanly.
    const ok2 = await deliverAgentInboxMessage(msg2, { directory: base });
    assert.equal(ok2.status, 'applied');
    assert.equal(ok2.appliedSequence, 2);

    // Self-loop (sender === recipient or causationId === eventId) is rejected.
    const selfSender = makeMsg(3, 'e3', 'p3', {
      type: 'output.available',
      sender: { kind: 'owner', id: 'qa-review-inbox' },
      payloadRef: 'output:' + ledgerDigest({ p: 'p3' }),
    });
    const loopAck = await deliverAgentInboxMessage(selfSender, { directory: base });
    assert.equal(loopAck.status, 'rejected');
    assert.equal(loopAck.reason, 'unauthorized');

    const selfCause = makeMsg(3, 'e3-cause', 'p3', {
      causationId: ledgerDigest({ idSuffix: 'e3-cause' }),
    });
    const causeAck = await deliverAgentInboxMessage(selfCause, { directory: base });
    assert.equal(causeAck.status, 'rejected');
    assert.equal(causeAck.reason, 'unauthorized');

    // Loop limit (maxTaskHandoffs: 2) rejects 3rd handoff on same task.
    const msg3 = makeMsg(3, 'e3-clean', 'p3');
    const limitAck = await deliverAgentInboxMessage(msg3, { directory: base, maxTaskHandoffs: 2 });
    assert.equal(limitAck.status, 'rejected');
    assert.equal(limitAck.reason, 'unauthorized');

    // Delegation depth > 0 is rejected.
    const deepAck = await deliverAgentInboxMessage(msg3, { directory: base, delegationDepth: 1 });
    assert.equal(deepAck.status, 'rejected');
    assert.equal(deepAck.reason, 'unauthorized');

    const cursor = await readAgentInboxCursor('qa-review-inbox', base);
    assert.equal(cursor.appliedSequence, 2);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

test('QA review inbox records completed Development handoffs, enforces exact digests and acknowledgments, and refuses corruption', () =>
  withInboxFixture(async ({ projectsDir, ledgerDir, projectId, taskId }) => {
    const options = { directory: projectsDir, ledgerDirectory: ledgerDir };
    const devRun = makeDevRun(projectId, taskId, '1');
    await changeRunLedger(
      {
        action: 'register_parent',
        projectId,
        taskId,
        authorizationDigest: devRun.approvalDigest,
        limits: devRun.remaining,
        budgetControl: devRun.policy.budgetControl,
        expectedRevision: 0,
        idempotencyKey: 'qa-inbox-parent',
      },
      { directory: ledgerDir, authorize: () => true },
    );
    await changeRunLedger(
      { action: 'reserve_run', run: devRun, expectedRevision: 1, idempotencyKey: 'qa-inbox-reserve' },
      { directory: ledgerDir, authorize: () => true },
    );
    await assert.rejects(reviewQaHandoff(2, options), /completed Development/i);

    await changeRunLedger(
      { action: 'start_run', runId: devRun.runId, sessionRef: 'evidence:' + 'b'.repeat(64), expectedRevision: 2, idempotencyKey: 'qa-inbox-start' },
      { directory: ledgerDir, authorize: () => true },
    );
    await changeRunLedger(
      {
        action: 'record_usage',
        usage: { version: 1, runId: devRun.runId, parentTaskId: taskId, sequence: 1, elapsedMilliseconds: 10, kind: 'reported', tokens: 50, costMicrousd: null },
        expectedRevision: 3,
        idempotencyKey: 'qa-inbox-usage',
      },
      { directory: ledgerDir, authorize: () => true },
    );
    const completed = await changeRunLedger(
      {
        action: 'finish_run',
        runId: devRun.runId,
        outcome: 'completed',
        terminationEvidenceRef: 'evidence:' + 'c'.repeat(64),
        artifactManifestRef: 'manifest:' + 'd'.repeat(64),
        expectedRevision: 4,
        idempotencyKey: 'qa-inbox-finish',
      },
      { directory: ledgerDir, authorize: () => true },
    );

    const review = await reviewQaHandoff(5, options);
    assert.equal(review.message.causationId, completed.state.outbox[4].id);
    assert.equal(review.message.artifactManifestRef, completed.state.runs[0].artifactManifestRef);
    assert.deepEqual(await readQaInbox(options), []);
    assert.deepEqual(await readOwnerQaInbox(options), []);

    await assert.rejects(recordQaHandoff(5, '0'.repeat(64), options), /exact review/i);
    const recorded = await recordQaHandoff(5, review.digest, options);
    assert.equal(recorded.replayed, false);
    assert.equal(recorded.ack.status, 'applied');
    assert.equal(recorded.ack.appliedSequence, 1);

    // Exact replay returns duplicate acknowledgment without mutating state.
    const replayed = await recordQaHandoff(5, review.digest, options);
    assert.equal(replayed.replayed, true);
    assert.equal(replayed.ack.status, 'duplicate');
    assert.deepEqual(await readOwnerQaInbox(options), [{ sourceEventRevision: 5, acknowledged: false }]);

    const eventId = recorded.receipt.message.eventId;
    const ackPreview = await reviewQaInboxAcknowledgment(5, options);
    assert.deepEqual(await reviewQaInboxAcknowledgment(eventId, options), ackPreview);
    await assert.rejects(acknowledgeQaInboxReceipt(eventId, '0'.repeat(64), options), /exact review/i);

    const acked = await acknowledgeQaInboxReceipt(eventId, ackPreview.digest, options);
    assert.equal(acked.replayed, false);
    assert.deepEqual(await acknowledgeQaInboxReceipt(eventId, ackPreview.digest, options), { ...acked, replayed: true });
    assert.deepEqual(await readOwnerQaInbox(options), [{ sourceEventRevision: 5, acknowledged: true }]);

    // Corrupt receipt fails closed.
    await writeFile(join(projectsDir, 'qa-inbox', `${eventId}.json`), 'bad-json');
    await assert.rejects(readQaInbox(options), /inbox receipt/i);
    assert.equal(await readOwnerQaInbox(options), null);
    assert.deepEqual(await readRunLedger({ directory: ledgerDir }), completed.state);
  }));
