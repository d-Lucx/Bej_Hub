import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  evaluateHeartbeatHealth,
  issueSignedHeartbeat,
  reconcileReconnectState,
  recordVerifiedHeartbeat,
  verifySignedHeartbeat,
} from '../src/hogwarts/remote-heartbeat.ts';

const secret = 'hogwarts-local-hmac-test-secret-0001';

test('signed heartbeat verifies HMAC authenticity, rejects tampered or replayed sequences, and tracks stale/offline states', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hw-hb-test-'));
  try {
    const t0 = new Date('2026-11-26T00:00:00Z');
    const signed = issueSignedHeartbeat(
      {
        laptopInstanceId: 'bej-laptop-01',
        ledgerRevision: 440,
        activeRunId: null,
        admissionState: 'open',
        sequence: 1,
        now: t0,
      },
      secret,
    );

    assert.equal(verifySignedHeartbeat(signed, secret).valid, true);
    assert.equal(verifySignedHeartbeat({ ...signed, signature: '0'.repeat(64) }, secret).valid, false);

    const saved = await recordVerifiedHeartbeat(signed, secret, { directory: dir, now: () => t0 });
    assert.equal(saved.sequence, 1);

    // Replay or older sequence is rejected.
    await assert.rejects(recordVerifiedHeartbeat(signed, secret, { directory: dir, now: () => t0 }), /sequence/i);

    assert.equal(evaluateHeartbeatHealth(saved, new Date('2026-11-26T00:00:30Z')).status, 'online');
    assert.equal(evaluateHeartbeatHealth(saved, new Date('2026-11-26T00:02:00Z')).status, 'stale');
    assert.equal(evaluateHeartbeatHealth(saved, new Date('2026-11-26T00:10:00Z')).status, 'offline');
    assert.equal(evaluateHeartbeatHealth(null, t0).status, 'unconfigured');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('reconnect reconciliation refuses stale task versions and expired approvals without cloud fallback', () => {
  const res = reconcileReconnectState({
    expectedProjectRevision: 21,
    actualProjectRevision: 22,
    pendingApprovals: [
      { id: 'app-1', expiresAt: '2026-11-25T23:00:00Z', taskRevision: 'a'.repeat(64) },
      { id: 'app-2', expiresAt: '2026-11-26T05:00:00Z', taskRevision: 'b'.repeat(64) },
      { id: 'app-3', expiresAt: 'unknown', taskRevision: 'b'.repeat(64) },
    ],
    currentTaskRevision: 'b'.repeat(64),
    missedReminderIds: ['rem-1', 'rem-2'],
    now: new Date('2026-11-26T00:00:00Z'),
  });

  assert.equal(res.allowCloudFallback, false);
  assert.equal(res.versionConflict, true);
  assert.deepEqual(res.invalidatedApprovalIds, ['app-1', 'app-3']);
  assert.deepEqual(res.validApprovalIds, ['app-2']);
  assert.deepEqual(res.missedReminderIds, ['rem-1', 'rem-2']);
});
