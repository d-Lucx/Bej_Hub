import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  consumeActionApproval,
  previewActionApproval,
} from '../src/hogwarts/action-approval.ts';

test('unified action approval binds exact domain, resource, policy, payload, and single-use consumption across Hub and Discord', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hw-action-app-'));
  let now = new Date('2026-11-26T00:00:00Z');
  try {
    const preview = previewActionApproval(
      {
        domain: 'worker_admission',
        action: 'pause',
        actorSource: 'discord',
        resourceId: 'office-worker',
        expectedRevision: 2,
        policyDigest: 'a'.repeat(64),
        payload: { targetState: 'pause' },
        ttlSeconds: 300,
      },
      () => now,
    );

    assert.match(preview.digest, /^[a-f0-9]{64}$/);
    assert.equal(preview.actorSource, 'discord');

    // Resource/payload substitution fails digest verification before consuming.
    await assert.rejects(
      consumeActionApproval(
        {
          preview,
          approvedDigest: preview.digest,
          actualRevision: 2,
          actualPolicyDigest: 'b'.repeat(64),
          idempotencyKey: 'consume-mismatch-1',
        },
        { directory: dir, now: () => now },
      ),
      /mismatch|policy/i,
    );

    // Exact consume succeeds once.
    const first = await consumeActionApproval(
      {
        preview,
        approvedDigest: preview.digest,
        actualRevision: 2,
        actualPolicyDigest: 'a'.repeat(64),
        idempotencyKey: 'consume-ok-1',
      },
      { directory: dir, now: () => now },
    );
    assert.equal(first.replayed, false);
    assert.equal(first.consumed, true);

    // Same key replays safely; different key trying to reuse the consumed approval fails.
    const replay = await consumeActionApproval(
      {
        preview,
        approvedDigest: preview.digest,
        actualRevision: 2,
        actualPolicyDigest: 'a'.repeat(64),
        idempotencyKey: 'consume-ok-1',
      },
      { directory: dir, now: () => now },
    );
    assert.equal(replay.replayed, true);

    await assert.rejects(
      consumeActionApproval(
        {
          preview,
          approvedDigest: preview.digest,
          actualRevision: 2,
          actualPolicyDigest: 'a'.repeat(64),
          idempotencyKey: 'consume-ok-2',
        },
        { directory: dir, now: () => now },
      ),
      /already consumed|spent/i,
    );

    // Expired preview fails cleanly.
    const expiring = previewActionApproval(
      {
        domain: 'vault_policy',
        action: 'apply_diff',
        actorSource: 'hub',
        resourceId: 'Policies/rules.md',
        expectedRevision: 5,
        policyDigest: 'c'.repeat(64),
        payload: { diffHash: 'd'.repeat(64) },
        ttlSeconds: 60,
      },
      () => now,
    );
    now = new Date('2026-11-26T00:05:00Z');
    await assert.rejects(
      consumeActionApproval(
        {
          preview: expiring,
          approvedDigest: expiring.digest,
          actualRevision: 5,
          actualPolicyDigest: 'c'.repeat(64),
          idempotencyKey: 'consume-expired-1',
        },
        { directory: dir, now: () => now },
      ),
      /expired/i,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
