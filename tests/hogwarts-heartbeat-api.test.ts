import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { issueSignedHeartbeat, sendSignedHeartbeat } from '../src/hogwarts/remote-heartbeat.ts';
import { createHeartbeatHandlers } from '../src/hogwarts/heartbeat-handler.ts';

const secret = 'hogwarts-heartbeat-api-secret-test-0001';

function req(method = 'GET', body?: unknown, origin = 'http://127.0.0.1:3000') {
  return new Request('http://127.0.0.1:3000/api/hogwarts/heartbeat', {
    method,
    headers: { host: '127.0.0.1:3000', origin, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('heartbeat API enforces owner auth, fail-closed secret, HMAC verification, and replay defense', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hw-hb-api-'));
  let now = new Date('2026-11-26T00:00:00Z');
  try {
    const denied = createHeartbeatHandlers({ authorize: async () => false, directory: dir, readSecret: () => secret });
    assert.equal((await denied.GET(req())).status, 401);

    const noSecret = createHeartbeatHandlers({ authorize: async () => true, directory: dir, readSecret: () => null });
    const signed = issueSignedHeartbeat(
      { laptopInstanceId: 'bej-laptop-01', ledgerRevision: 440, activeRunId: null, admissionState: 'open', sequence: 1, now },
      secret,
    );
    assert.equal((await noSecret.POST(req('POST', signed))).status, 503);

    const api = createHeartbeatHandlers({
      authorize: async () => true,
      directory: dir,
      readSecret: () => secret,
      now: () => now,
    });
    assert.equal((await api.GET(req())).status, 200);

    const postOk = await api.POST(req('POST', signed));
    assert.equal(postOk.status, 200);
    const body = await postOk.json();
    assert.equal(body.ok, true);
    assert.equal(body.health.status, 'online');

    // Replay with same sequence is rejected with 409.
    const replay = await api.POST(req('POST', signed));
    assert.equal(replay.status, 409);

    // Tampered signature is rejected with 403.
    const tampered = await api.POST(req('POST', { payload: { ...signed.payload, sequence: 2 }, signature: '0'.repeat(64) }));
    assert.equal(tampered.status, 403);

    // Advance time 120s -> GET transitions cleanly to stale.
    now = new Date('2026-11-26T00:02:00Z');
    const staleGet = await (await api.GET(req())).json();
    assert.equal(staleGet.health.status, 'stale');

    // Outbound helper signs with incremented sequence and delivers to handler cleanly.
    const sent = await sendSignedHeartbeat({
      url: 'http://127.0.0.1:3000/api/hogwarts/heartbeat',
      secret,
      laptopInstanceId: 'bej-laptop-01',
      ledgerRevision: 440,
      activeRunId: null,
      admissionState: 'open',
      sequence: 5,
      now: () => now,
      fetchImpl: async (url, init) => {
        assert.equal(init?.redirect, 'error');
        return api.POST(new Request(String(url), { ...init, headers: { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', 'content-type': 'application/json' } }));
      },
    });
    assert.equal(sent.ok, true);
    assert.equal(sent.health.status, 'online');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('heartbeat API preserves last contact after expired, future, backward or different-laptop reports', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hw-hb-fresh-'));
  const now = new Date('2026-11-26T00:05:00Z');
  const api = createHeartbeatHandlers({ authorize: async () => true, directory: dir, readSecret: () => secret, now: () => now });
  const report = (observedAt: string, sequence: number, laptopInstanceId = 'bej-laptop-01') =>
    issueSignedHeartbeat({ laptopInstanceId, ledgerRevision: 440, activeRunId: null, admissionState: 'open', sequence, now: new Date(observedAt) }, secret);
  try {
    const accepted = report('2026-11-26T00:04:45Z', 10);
    assert.equal((await api.POST(req('POST', accepted))).status, 200);
    for (const packet of [
      report('2026-11-26T00:03:30Z', 11),
      report('2026-11-26T00:05:01Z', 11),
      report('2026-11-26T00:04:44Z', 11),
      report('2026-11-26T00:04:46Z', 11, 'different-laptop'),
    ]) {
      assert.equal((await api.POST(req('POST', packet))).status, 409);
      const { health } = await (await api.GET(req())).json();
      assert.equal(health.lastContactAt, accepted.payload.observedAt);
      assert.equal(health.laptopInstanceId, accepted.payload.laptopInstanceId);
      assert.equal(health.sequence, accepted.payload.sequence);
    }
    assert.equal((await api.POST(req('POST', report('2026-11-26T00:04:46Z', 11)))).status, 200);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('heartbeat API distinguishes absent evidence from unreadable evidence', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hw-hb-unavailable-'));
  const api = createHeartbeatHandlers({ authorize: async () => true, directory: dir });
  try {
    const empty = await api.GET(req());
    assert.equal(empty.status, 200);
    assert.equal((await empty.json()).health.status, 'unconfigured');
    await writeFile(join(dir, 'remote-heartbeat.json'), '{');
    const unreadable = await api.GET(req());
    assert.equal(unreadable.status, 503);
    assert.equal(unreadable.headers.get('Cache-Control'), 'private, no-store');
    assert.equal((await unreadable.json()).health.status, 'unavailable');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
