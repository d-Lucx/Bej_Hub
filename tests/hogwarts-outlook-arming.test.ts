import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createOutlookBridgeHandler } from '../src/hogwarts/outlook-bridge.ts';
import { createSecretaryCommandHandler, runSecretaryCommand, SecretaryCommandFailure } from '../src/hogwarts/secretary-commands.ts';
import { createSecretaryBridgeStore } from '../src/hogwarts/secretary-bridge-store.ts';
import { liveOutlookEnabled, liveSecretaryActionsEnabled } from '../src/hogwarts/connection.ts';

const date = '2026-11-16';
const plan = { date, planId: 'test-plan', snapshotVersion: 'a'.repeat(64) };
const binding = { previewId: 'b'.repeat(32), versionTag: 'c'.repeat(64), payloadDigest: 'd'.repeat(64) };
const key = 'test-arm-00000000001';
function request(body: object, origin = 'http://127.0.0.1:3000') {
  return new Request('http://127.0.0.1:3000/api/hogwarts/outlook', {
    method: 'POST', headers: { host: '127.0.0.1:3000', origin,
      'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify(body),
  });
}

test('Outlook host opt-in and local owner checks run before any upstream requests', async () => {
  let calls = 0;
  const transport: typeof fetch = async () => { calls++; throw Error('Unexpected dispatch'); };
  const approve = { action: 'approve', ...binding };
  const off = createOutlookBridgeHandler({ authorize: async () => true, enabled: () => false, request: transport });
  assert.equal((await off(request(approve))).status, 403);
  const signedOut = createOutlookBridgeHandler({ authorize: async () => false, enabled: () => true, request: transport });
  assert.equal((await signedOut(request(approve))).status, 401);
  const on = createOutlookBridgeHandler({ authorize: async () => true, enabled: () => true, request: transport });
  assert.equal((await on(request(approve, 'https://example.com'))).status, 403);
  assert.equal((await on(request({ ...approve, arbitraryPayload: true }))).status, 400);
  assert.equal(calls, 0);
});

test('Outlook preview and approve forward only scoped details and propagate staleness', async () => {
  const calls: Array<{ url: string; body: object }> = [];
  const transport: typeof fetch = async (target, init) => {
    calls.push({ url: String(target), body: JSON.parse(String(init?.body)) });
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fixture');
    assert.equal(init?.redirect, 'error');
    if (String(target).endsWith('/approve')) return Response.json({}, { status: 409 });
    return Response.json({ version: 1, ...binding, date, planId: plan.planId,
      expiresAt: '2026-11-16T01:05:00+00:00', destination: 'Bej', timeZone: 'Asia/Manila',
      operations: [{ kind: 'update', fields: { subject: 'Fixture task', start: date + 'T08:00:00+08:00',
        end: date + 'T08:30:00+08:00', providerTimeZone: 'Singapore Standard Time' } }],
    });
  };
  const handler = createOutlookBridgeHandler({
    authorize: async () => true, enabled: () => true, credential: async () => 'fixture', request: transport,
  });
  const preview = await handler(request({ action: 'preview', ...plan }));
  assert.equal(preview.status, 200);
  assert.equal((await preview.json()).payloadDigest, binding.payloadDigest);
  assert.equal((await handler(request({ action: 'approve', ...binding }))).status, 409);
  assert.deepEqual(calls, [
    { url: 'http://127.0.0.1:8766/bridge/hub/v1/outlook/preview', body: plan },
    { url: 'http://127.0.0.1:8766/bridge/hub/v1/outlook/approve', body: binding },
  ]);
});

test('reminder arming enforces its own flag and preserves explicit consent across restart', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'hub-outlook-arming-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let enabled = false;
  let calls = 0;
  const handler = () => createSecretaryCommandHandler({
    localMode: () => true, authorize: async () => true, reminderActions: () => enabled,
    store: createSecretaryBridgeStore(directory),
    execute: async (sent, sentKey) => {
      assert.equal(sentKey, key);
      assert.equal(sent.action, 'arm_reminders');
      assert.equal(sent.discordOptIn, true);
      assert.deepEqual(sent.urgentTaskIds, ['only-this-task']);
      calls++;
      if (calls === 1) throw new SecretaryCommandFailure('Offline', 503, 'TRANSPORT_RETRY');
      return { version: 1, action: 'arm_reminders', planId: plan.planId, date, replayed: false, channel: 'discord', armed: 1 };
    },
  });
  const command = { action: 'arm_reminders', ...plan, channel: 'discord' };
  const consent = { ...command, discordOptIn: true, urgentTaskIds: ['only-this-task'] };
  assert.equal((await handler()(request(consent))).status, 403);
  enabled = true;
  assert.equal((await handler()(request(command))).status, 403);
  assert.equal(calls, 0);
  assert.equal((await handler()(request(consent))).status, 503);
  enabled = false;
  const resume = request({ action: 'resume_pending' });
  assert.equal((await handler()(resume)).status, 403);
  enabled = true;
  assert.equal((await handler()(request({ action: 'resume_pending' }))).status, 200);
  const replay = await handler()(request(consent));
  assert.equal((await replay.json()).replayed, true);
  assert.equal(calls, 2);
});

test('desktop arming uses the existing wire contract and host flags are off in tests', async () => {
  const env = { BEJ_HUB_LIVE_SECRETARY: '1', BEJ_HUB_LIVE_OUTLOOK: '1' };
  assert.equal(liveOutlookEnabled(env), true);
  assert.equal(liveOutlookEnabled({ ...env, NODE_TEST_CONTEXT: 'test' }), false);
  assert.equal(liveSecretaryActionsEnabled(env), false);
  assert.equal(liveSecretaryActionsEnabled({ ...env, BEJ_HUB_LIVE_SECRETARY_ACTIONS: '1' }), true);
  const receipt = await runSecretaryCommand({ action: 'arm_reminders', ...plan, channel: 'desktop' }, key, {
    credential: async scope => { assert.equal(scope, 'reminders'); return 'fixture'; },
    request: async (_, init) => {
      assert.deepEqual(JSON.parse(String(init?.body)), { action: 'arm_reminders', ...plan, channel: 'desktop' });
      return Response.json({ version: 1, action: 'arm_reminders', planId: plan.planId, date,
        replayed: false, channel: 'desktop', armed: 1 });
    },
  });
  assert.equal(receipt.action, 'arm_reminders');
});
