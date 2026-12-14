import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHogwartsCommand, createHogwartsExtendedCommand } from '../src/hogwarts/discord-command.ts';
import { hogwartsExtendedCommand } from '../src/hogwarts/discord-office.ts';
import { createOfficeInteractionHandler, registerOfficeCommand } from '../src/hogwarts/discord-runtime.ts';
import {
  enqueueDiscordOutbox,
  readDiscordOutbox,
  reconcileDiscordUnknownDelivery,
  settleDiscordOutboxAttempt,
} from '../src/hogwarts/discord-outbox.ts';
import { emptyProjects } from '../src/hogwarts/project-contracts.ts';
import type { SecretarySnapshot } from '../src/hogwarts/contracts.ts';
import { applyWorkerAdmission, readWorkerAdmission, reviewWorkerAdmission } from '../src/hogwarts/worker-admission.ts';

const settings = { DISCORD_GUILD_ID: 'guild', DISCORD_CHANNEL_ID: 'channel', DISCORD_ALLOWED_USER_IDS: ['owner'] };
const identity = { guildId: 'guild', channelId: 'channel', userId: 'owner' };
const snapshot: SecretarySnapshot = {
  version: 1,
  secretaryInstanceId: 'inst-1',
  snapshotVersion: 'snap-1',
  observedAt: '2026-11-25T12:00:00Z',
  timezone: 'Asia/Manila',
  date: '2026-11-25',
  sourceFreshness: 'saved-plan-not-rescanned',
  vaultMatchesConfiguredOffice: true,
  plan: {
    id: 'plan-1',
    tasks: [{ id: 't1', sourceIdentity: 's1', sourceFingerprint: null, title: 'Operator console polish', category: 'work', minutes: 30, start: '09:00', end: '09:30', placement: 'scheduled' }],
    reminders: [],
  },
};

test('extended Discord commands require single-owner authorization, handle inbox/ask read-only, and preview-confirm assign/pause', async () => {
  const outboxDir = await mkdtemp(join(tmpdir(), 'hw-discord-outbox-'));
  try {
    assert.ok(createHogwartsCommand().toJSON().options?.length === 1);
    assert.ok((createHogwartsExtendedCommand().toJSON().options?.length ?? 0) >= 5);

    let assignCalls = 0;
    let pauseCalls = 0;
    const deps = {
      readProjects: async () => ({
        ...emptyProjects(),
        projects: [
          {
            id: '1'.repeat(24),
            name: 'Hogwarts',
            repository: 'repo',
            memoryScope: 'scope',
            tasks: [{ id: '2'.repeat(24), title: 'Operator console polish', brief: 'b', acceptance: 'a', status: 'planned' as const, development: [], reviews: [] }],
          },
        ],
      }),
      readSnapshot: async () => snapshot,
      readInbox: async () => ({ development: 1, qa: 0, pendingAck: 1 }),
      onAssign: async () => {
        assignCalls++;
        return { summary: 'Assigned task t1 to hermione-granger.' };
      },
      onPause: async () => {
        pauseCalls++;
        return { summary: 'Worker admission paused.' };
      },
      reviewAdmission: (direction: 'pause' | 'resume') => reviewWorkerAdmission(direction, join(outboxDir, 'projects')),
      now: () => new Date('2026-11-25T12:00:00Z'),
      outboxDirectory: outboxDir,
    };

    assert.match(await hogwartsExtendedCommand({ ...identity, userId: 'stranger' }, settings, { action: 'inbox' }, deps), /restricted/i);
    assert.match(await hogwartsExtendedCommand(identity, settings, { action: 'inbox' }, deps), /Development receipts: 1/);
    assert.match(await hogwartsExtendedCommand(identity, settings, { action: 'ask', query: 'Operator' }, deps), /Operator console polish/);

    // Assign preview without digest refuses mutation.
    const assignPreview = await hogwartsExtendedCommand(identity, settings, { action: 'assign', taskId: 't1', assignee: 'hermione-granger' }, deps);
    assert.match(assignPreview, /Preview assign/i);
    assert.equal(assignCalls, 0);

    const match = assignPreview.match(/confirmationDigest:\s*([a-f0-9]{64})/);
    assert.ok(match);
    const badConfirm = await hogwartsExtendedCommand(
      identity,
      settings,
      { action: 'assign', taskId: 't1', assignee: 'hermione-granger', confirmationDigest: '0'.repeat(64) },
      deps,
    );
    assert.match(badConfirm, /mismatch/i);
    assert.equal(assignCalls, 0);

    const confirmed = await hogwartsExtendedCommand(
      identity,
      settings,
      { action: 'assign', taskId: 't1', assignee: 'hermione-granger', confirmationDigest: match[1], idempotencyKey: 'discord-assign-0001' },
      deps,
    );
    assert.match(confirmed, /Assigned task t1/);
    assert.equal(assignCalls, 1);

    // Exact replay uses outbox deduplication without mutating twice.
    const replayed = await hogwartsExtendedCommand(
      identity,
      settings,
      { action: 'assign', taskId: 't1', assignee: 'hermione-granger', confirmationDigest: match[1], idempotencyKey: 'discord-assign-0001' },
      deps,
    );
    assert.match(replayed, /Replayed confirmed assignment/);
    assert.equal(assignCalls, 1);

    // Pause preview + confirm.
    const pausePreview = await hogwartsExtendedCommand(identity, settings, { action: 'pause', targetState: 'pause' }, deps);
    const pauseMatch = pausePreview.match(/confirmationDigest:\s*([a-f0-9]{64})/);
    assert.ok(pauseMatch);
    assert.equal(pauseCalls, 0);
    await hogwartsExtendedCommand(
      identity,
      settings,
      { action: 'pause', targetState: 'pause', confirmationDigest: pauseMatch[1], idempotencyKey: 'discord-pause-0001' },
      deps,
    );
    assert.equal(pauseCalls, 1);
  } finally {
    await rm(outboxDir, { recursive: true, force: true });
  }
});

test('Discord admission confirmations bind the saved revision and preserve exact interaction replay', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hw-discord-admission-'));
  try {
    const projects = join(directory, 'projects');
    const outboxDirectory = join(directory, 'outbox');
    const reviewAdmission = (direction: 'pause' | 'resume') => reviewWorkerAdmission(direction, projects);
    const deps = {
      readProjects: async () => emptyProjects(), readSnapshot: async () => snapshot, outboxDirectory, reviewAdmission,
      onPause: async ({ targetState, confirmationDigest }: { targetState: 'pause' | 'resume'; confirmationDigest: string }) => {
        const result = await applyWorkerAdmission(targetState, confirmationDigest, { directory: projects });
        return { summary: `Worker admission ${result.state}.` };
      },
    };
    const input = { action: 'pause', targetState: 'pause' as const };
    const preview = await hogwartsExtendedCommand(identity, settings, input, deps);
    const old = reviewAdmission('pause').digest;
    assert.match(preview, /revision 0/i);
    assert.ok(preview.includes(old));
    await applyWorkerAdmission('pause', old, { directory: projects });
    await applyWorkerAdmission('resume', reviewAdmission('resume').digest, { directory: projects });
    const stale = await hogwartsExtendedCommand(identity, settings, { ...input, confirmationDigest: old, idempotencyKey: 'stale-fixture' }, deps);
    assert.match(stale, /mismatch/i);
    assert.equal((await readDiscordOutbox(outboxDirectory)).revision, 0);
    const confirmation = { ...input, confirmationDigest: reviewAdmission('pause').digest, idempotencyKey: 'fresh-fixture' };
    assert.match(await hogwartsExtendedCommand(identity, settings, confirmation, deps), /admission paused/i);
    assert.match(await hogwartsExtendedCommand(identity, settings, confirmation, deps), /replayed confirmed/i);
    assert.equal(readWorkerAdmission(projects).revision, 3);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Discord outbox enforces retry bounds, conflicting key rejection, and unknown_delivery reconciliation', async () => {
  const outboxDir = await mkdtemp(join(tmpdir(), 'hw-discord-outbox-2-'));
  try {
    const corr = { projectId: '1'.repeat(24), taskId: '2'.repeat(24), runId: 'research-' + '3'.repeat(32), threadId: null };
    const first = await enqueueDiscordOutbox(
      { idempotencyKey: 'outbox-key-0001', action: 'event_notice', payload: { event: 1 }, maxAttempts: 2, correlation: corr },
      { directory: outboxDir },
    );
    assert.equal(first.status, 'enqueued');

    await assert.rejects(
      enqueueDiscordOutbox(
        { idempotencyKey: 'outbox-key-0001', action: 'event_notice', payload: { event: 2 } },
        { directory: outboxDir },
      ),
      /Conflicting reuse/,
    );

    const unknownEntry = await settleDiscordOutboxAttempt('outbox-key-0001', { kind: 'unknown', reason: 'Gateway timeout' }, { directory: outboxDir });
    assert.equal(unknownEntry.status, 'unknown_delivery');

    await assert.rejects(
      settleDiscordOutboxAttempt('outbox-key-0001', { kind: 'delivered' }, { directory: outboxDir }),
      /reconciliation/,
    );

    const pendingAgain = await reconcileDiscordUnknownDelivery('outbox-key-0001', 'confirm_unsent', { directory: outboxDir });
    assert.equal(pendingAgain.status, 'pending');

    const exhausted = await settleDiscordOutboxAttempt('outbox-key-0001', { kind: 'failed', reason: 'HTTP 502' }, { directory: outboxDir });
    assert.equal(exhausted.status, 'failed_exhausted');
    assert.equal((await readDiscordOutbox(outboxDir)).entries.length, 1);
  } finally {
    await rm(outboxDir, { recursive: true, force: true });
  }
});

test('full Discord outbox preserves every retained receipt and still permits exact replay', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hw-discord-outbox-full-'));
  try {
    const first = { idempotencyKey: 'oldest-0000', action: 'event_notice' as const, payload: { event: 1 } };
    const { entry } = await enqueueDiscordOutbox(first, { directory });
    const entries = [entry, ...Array.from({ length: 511 }, (_, index) => ({ ...entry, idempotencyKey: `fixture-${index}` }))];
    await writeFile(join(directory, 'discord-outbox.json'), JSON.stringify({ version: 1, revision: 512, entries }));
    await assert.rejects(enqueueDiscordOutbox({ ...first, idempotencyKey: 'newest-0000' }, { directory }), /capacity/i);
    assert.equal((await enqueueDiscordOutbox(first, { directory })).status, 'duplicate');
    assert.equal((await readDiscordOutbox(directory)).revision, 512);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Discord assignment replay never repeats a pending or uncertain mutation', async () => {
  const outboxDirectory = await mkdtemp(join(tmpdir(), 'hw-discord-command-replay-'));
  try {
    let calls = 0;
    let entered!: () => void;
    let release!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const wait = new Promise<void>(resolve => { release = resolve; });
    const deps = {
      outboxDirectory,
      readProjects: async () => emptyProjects(),
      readSnapshot: async () => snapshot,
      now: () => new Date('2026-11-25T12:00:00Z'),
      onAssign: async () => {
        calls++;
        entered();
        if (calls === 1) await wait;
        throw Error('private callback failure');
      },
    };
    const input = { action: 'assign' as const, taskId: 't1', assignee: 'hermione-granger', idempotencyKey: 'same-interaction' };
    const preview = await hogwartsExtendedCommand(identity, settings, input, deps);
    const confirmationDigest = preview.match(/confirmationDigest:\s*([a-f0-9]{64})/)?.[1];
    assert.ok(confirmationDigest);
    const confirmed = { ...input, confirmationDigest };
    assert.match(await hogwartsExtendedCommand(identity, settings, { ...confirmed, idempotencyKey: undefined }, deps), /interaction ID/i);
    assert.equal(calls, 0);
    const first = hogwartsExtendedCommand(identity, settings, confirmed, deps);
    void first.catch(() => {});
    await started;
    try {
      const replay = await hogwartsExtendedCommand(identity, settings, confirmed, deps);
      assert.match(replay, /pending/i);
      assert.equal(calls, 1);
    } finally {
      release();
      await first.catch(() => {});
    }
    const replay = await hogwartsExtendedCommand(identity, settings, confirmed, deps);
    assert.match(replay, /review/i);
    assert.equal(calls, 1);
    const { entries } = await readDiscordOutbox(outboxDirectory);
    assert.equal(entries[0].status, 'unknown_delivery');
    assert.doesNotMatch(JSON.stringify(entries), /private callback failure/);
  } finally {
    await rm(outboxDirectory, { recursive: true, force: true });
  }
});

test('discord-runtime routes extended /hogwarts options and supports opt-in extended schema registration', async () => {
  const runtimeSettings = {
    DISCORD_BOT_TOKEN: 'private-token-with-enough-characters',
    DISCORD_APPLICATION_ID: '111111111111111111',
    DISCORD_GUILD_ID: '222222222222222222',
    DISCORD_CHANNEL_ID: '333333333333333333',
    DISCORD_ALLOWED_USER_IDS: ['444444444444444444'],
  };
  const calls: Array<{ path: string; body?: unknown }> = [];
  const rest = {
    get: async (path: string) => {
      calls.push({ path });
      return { id: runtimeSettings.DISCORD_APPLICATION_ID };
    },
    post: async (path: string, data: { body: unknown }) => {
      calls.push({ path, body: data.body });
      return { name: 'hogwarts' };
    },
  };
  const reg = await registerOfficeCommand(runtimeSettings, true, rest, true);
  assert.equal(reg.mode, 'registered');
  const regBody = calls[1].body as { options: Array<{ name: string; choices?: Array<{ value: string }> }> };
  assert.ok(regBody.options[0].choices?.some(c => c.value === 'inbox'));
  assert.ok(regBody.options.some(o => o.name === 'target_state'));

  const replies: Array<{ content?: string }> = [];
  const listener = createOfficeInteractionHandler(runtimeSettings, {
    readProjects: async () => emptyProjects(),
    readSnapshot: async () => snapshot,
    readInbox: async () => ({ development: 2, qa: 1, pendingAck: 3 }),
  });
  await listener({
    isChatInputCommand: () => true,
    commandName: 'hogwarts',
    id: '999888777666555444',
    guildId: runtimeSettings.DISCORD_GUILD_ID,
    channelId: runtimeSettings.DISCORD_CHANNEL_ID,
    user: { id: runtimeSettings.DISCORD_ALLOWED_USER_IDS[0] },
    options: {
      getString: (name: string) => (name === 'view' ? 'inbox' : null),
    },
    reply: async x => { replies.push(x); },
    deferReply: async x => { replies.push(x); },
    editReply: async x => { replies.push(x); },
  });
  assert.match(replies.at(-1)?.content ?? '', /Development receipts: 2/);
});

test('Discord exact confirmations share the canonical journal with Hub approvals', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hw-shared-approval-'));
  const now = () => new Date('2026-11-25T12:01:00Z');
  try {
    let rosterRevision = 1;
    let assigned = 0;
    const deps = {
      approvalDirectory: directory,
      now,
      readProjects: async () => emptyProjects(),
      readSnapshot: async () => snapshot,
      assignmentVersion: async () => ({ projectRevision: 4, rosterRevision }),
      onAssign: async () => { assigned++; return { summary: 'Assigned.' }; },
    };
    const command = { action: 'assign', taskId: 'target', assignee: 'hermione' };
    const invoke = (input: typeof command & { confirmationDigest?: string }) =>
      hogwartsExtendedCommand(identity, settings, input, deps);
    const digest = (await invoke(command)).match(/[a-f0-9]{64}/)?.[0];
    assert.ok(digest);
    rosterRevision++;
    assert.match(await invoke({ ...command, confirmationDigest: digest }), /mismatch/i);
    assert.equal(assigned, 0);
    rosterRevision--;
    const { previewActionApproval, consumeActionApproval } = await import('../src/hogwarts/action-approval.ts');
    const hub = previewActionApproval({
      domain: 'agent_roster', action: 'reassign_agent_task', actorSource: 'hub',
      resourceId: 'hermione', expectedRevision: 1, policyDigest: 'a'.repeat(64), payload: command,
    }, now);
    assert.match(await invoke({ ...command, confirmationDigest: hub.digest }), /mismatch/i);
    await consumeActionApproval({
      preview: hub, approvedDigest: hub.digest, actualRevision: 1,
      actualPolicyDigest: hub.policyDigest, idempotencyKey: 'hub-test',
    }, { directory, now });
    assert.equal(await invoke({ ...command, confirmationDigest: digest }), 'Assigned.');
    assert.match(await invoke({ ...command, confirmationDigest: digest }), /already consumed/i);
    assert.equal(assigned, 1);
    const { readFile } = await import('node:fs/promises');
    const journal = JSON.parse(await readFile(join(directory, 'action-approvals.json'), 'utf8'));
    assert.equal(journal.revision, 2);
    assert.ok(journal.consumedDigests[hub.digest] && journal.consumedDigests[digest]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
