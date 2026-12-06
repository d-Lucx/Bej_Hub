import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { projectQueueIntentStatus, readPendingQueueIntents, readQueueIntents, recordQueueIntent, withdrawQueueIntent } from '../src/hogwarts/queue-intents.ts';
import { ledgerDigest } from '../src/hogwarts/run-ledger-contracts.ts';

test('approved queue intent survives reopen without a second write or dispatch authority', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hw-queue-intent-'));
  try {
    const projectId = '1'.repeat(24), taskId = '2'.repeat(24);
    const body = { version: 1 as const, projectId, taskId, projectRevision: 2, ledgerRevision: 4, approvalId: 'fixture-approval-001',
      approvalDigest: '3'.repeat(64), inputManifestDigest: '4'.repeat(64), expiresAt: '2026-11-21T00:00:00.000Z' };
    const intent = { ...body, digest: ledgerDigest(body) };
    const selection = { projectId, taskId, approvedDigest: intent.digest };
    const options = { directory, review: async () => ({ intent }), now: () => new Date('2026-11-20T12:00:00.000Z') };

    assert.deepEqual(await readPendingQueueIntents(projectId, taskId, directory), []);
    await assert.rejects(recordQueueIntent({ ...selection, approvedDigest: '0'.repeat(64) }, options), /approved queue preview/);
    await assert.rejects(recordQueueIntent(selection, { ...options, now: () => new Date(body.expiresAt) }), /expired/);
    assert.deepEqual(await readdir(directory), []);
    const first = await recordQueueIntent(selection, options);
    assert.equal(first.replayed, false);
    assert.equal(first.entry.state, 'pending_launch_review');
    assert.deepEqual(await readPendingQueueIntents(projectId, taskId, directory), [first.entry]);
    assert.deepEqual(await readPendingQueueIntents(projectId, '9'.repeat(24), directory), []);
    assert.deepEqual(await recordQueueIntent(selection, { ...options, review: async () => ({ intent: null }) }),
      { entry: first.entry, replayed: true });

    const freshBody = { ...body, ledgerRevision: 5 };
    const fresh = { ...freshBody, digest: ledgerDigest(freshBody) };
    await assert.rejects(recordQueueIntent({ ...selection, approvedDigest: fresh.digest }, { ...options, review: async () => ({ intent: fresh }) }), /already has/);

    const file = join(directory, 'pending-run-intents', `${projectId}-${taskId}`, `${intent.digest}.json`);
    const original = await readFile(file);
    const withdrawal = { projectId, taskId, intentDigest: intent.digest };
    await assert.rejects(withdrawQueueIntent({ ...withdrawal, intentDigest: fresh.digest }, options), /No recorded queue intent/);
    const withdrew = await withdrawQueueIntent(withdrawal, { ...options, now: () => new Date('2026-11-20T11:00:00.000Z') });
    assert.equal(withdrew.replayed, false);
    assert.equal(withdrew.entry.state, 'withdrawn');
    assert.deepEqual(await readFile(file), original);
    assert.deepEqual(await readPendingQueueIntents(projectId, taskId, directory), []);
    assert.deepEqual(await readQueueIntents(projectId, taskId, directory), [withdrew.entry]);
    assert.deepEqual(await withdrawQueueIntent(withdrawal, options), { entry: withdrew.entry, replayed: true });
    assert.deepEqual(await recordQueueIntent(selection, options), { entry: withdrew.entry, replayed: true });

    assert.equal(projectQueueIntentStatus(first.entry, { intent, blockers: [] }, options.now()).reviewState, 'current');
    assert.equal(projectQueueIntentStatus(first.entry, { intent, blockers: [] }, new Date(0)).reviewState, 'clock_unverified');
    assert.equal(projectQueueIntentStatus(first.entry, { intent: fresh, blockers: [] }, options.now()).reviewState, 'preview_changed');
    const blockers = ['An active owner approval is required.'];
    assert.deepEqual(projectQueueIntentStatus(first.entry, { intent: null, blockers }, options.now()).blockers, blockers);
    assert.equal(projectQueueIntentStatus(first.entry, { intent: null, blockers }, new Date(body.expiresAt)).reviewState, 'expired');
    assert.equal(projectQueueIntentStatus(withdrew.entry, { intent, blockers: [] }, options.now()).reviewState, 'withdrawn');

    const matched = { start: { runId: 'fixture-run-001', projectId, taskId, approvalId: intent.approvalId,
      approvalDigest: intent.approvalDigest, inputManifestRef: `manifest:${intent.inputManifestDigest}` }, state: 'completed' as const };
    const used = projectQueueIntentStatus(first.entry, { intent: null, blockers }, new Date(body.expiresAt), [matched]);
    assert.equal(used.reviewState, 'matched_run');
    assert.deepEqual('matchedRun' in used ? used.matchedRun : null, { runId: matched.start.runId, state: 'completed' });
    const other = { ...matched, start: { ...matched.start, approvalDigest: 'e'.repeat(64) } };
    assert.equal(projectQueueIntentStatus(first.entry, { intent: null, blockers }, options.now(), [other]).reviewState, 'blocked');
    assert.equal(projectQueueIntentStatus(withdrew.entry, { intent, blockers: [] }, options.now(), [matched]).reviewState, 'withdrawn');

    const rerecorded = await recordQueueIntent({ ...selection, approvedDigest: fresh.digest }, { ...options, review: async () => ({ intent: fresh }) });
    assert.deepEqual(await readPendingQueueIntents(projectId, taskId, directory), [rerecorded.entry]);

    const orphan = 'f'.repeat(64);
    await writeFile(join(directory, 'pending-run-intents', `${projectId}-${taskId}`, `${orphan}.withdrawn.json`),
      JSON.stringify({ projectId, taskId, intentDigest: orphan, withdrawnAt: options.now().toISOString(), version: 1 }));
    await assert.rejects(readQueueIntents(projectId, taskId, directory), /withdrawal does not match/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
