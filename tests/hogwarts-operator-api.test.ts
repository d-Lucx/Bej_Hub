import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { previewExecutionMigration, applyExecutionMigration } from '../src/hogwarts/execution-migration.ts';
import { changeRunLedger } from '../src/hogwarts/run-ledger.ts';
import { ledgerDigest } from '../src/hogwarts/run-ledger-contracts.ts';
import { createOperatorHandlers } from '../src/hogwarts/operator-handler.ts';
import { enqueueDiscordOutbox, readDiscordOutbox, settleDiscordOutboxAttempt } from '../src/hogwarts/discord-outbox.ts';

const hash = 'a'.repeat(64);
const projectId = '1'.repeat(24);
const taskId = '2'.repeat(24);

function req(method = 'GET', body?: unknown, query = '', origin = 'http://127.0.0.1:3000') {
  return new Request('http://127.0.0.1:3000/api/hogwarts/operator' + query, {
    method,
    headers: { host: '127.0.0.1:3000', origin, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function withOperatorEnv(fn: (dirs: { base: string; projectsDir: string; ledgerDir: string; agentsDir: string }) => Promise<void>) {
  const base = await mkdtemp(join(tmpdir(), 'hw-op-api-'));
  try {
    const projectsDir = join(base, 'projects');
    const executionDir = join(base, 'execution');
    const ledgerDir = join(executionDir, 'ledger');
    const agentsDir = join(base, 'agents');
    await mkdir(projectsDir, { recursive: true });
    await mkdir(agentsDir, { recursive: true });
    applyExecutionMigration({ directory: executionDir, reviewedDigest: previewExecutionMigration(executionDir).digest });
    await fn({ base, projectsDir, ledgerDir, agentsDir });
  } finally {
    await rm(base, { recursive: true, force: true });
  }
}

test('operator previews consume once and bind the exact roster, team and admission actions', () =>
  withOperatorEnv(async ({ projectsDir, ledgerDir, agentsDir }) => {
    let now = new Date('2026-12-12T11:00:00Z');
    const api = createOperatorHandlers({ authorize: async () => true, directory: projectsDir,
      ledgerDirectory: ledgerDir, agentsDirectory: agentsDir, approvalNow: () => now });
    const post = (body: unknown, session = 'owner-a') => {
      const request = req('POST', body);
      request.headers.set('cookie', `bej_hogwarts=${session}`);
      return api.POST(request);
    };
    const review = async (command: object) => {
      const result = await post({ action: 'preview_action_approval', command });
      const { actionApprovalId, approvalDigest, preview, writes, error } = await result.json();
      assert.equal(result.status, 200, error);
      assert.equal(writes, 0);
      assert.equal(preview.digest, approvalDigest);
      return { actionApprovalId, approvalDigest };
    };
    assert.equal((await post({ action: 'seed_roster' })).status, 200);
    const assign = { action: 'reassign_agent_task', agentId: 'hermione-granger',
      currentTask: { projectId, taskId }, expectedRevision: 1, idempotencyKey: 'assign-reviewed' };
    const assignment = await review(assign);
    await assert.rejects(stat(join(projectsDir, 'action-approvals.json')), { code: 'ENOENT' });
    assert.equal((await post({ ...assign, currentTask: null, ...assignment })).status, 409);
    assert.equal((await post({ ...assign, agentId: 'minerva-mcgonagall', ...assignment })).status, 409);
    assert.equal((await post({ ...assign, ...assignment }, 'owner-b')).status, 403);
    assert.equal((await post({ ...assign, ...assignment })).status, 200);
    assert.equal((await post({ ...assign, ...assignment })).status, 409);
    assert.equal((await post({ action: 'preview_action_approval', command: assign })).status, 409);

    const team = { action: 'create_temporary_team', teamId: 'reviewed-team', title: 'Review team',
      projectId, memberIds: ['hermione-granger'], ttlMinutes: 30, scopeNote: 'Review only',
      expectedRevision: 0, idempotencyKey: 'team-reviewed' };
    assert.equal((await post({ ...team, ...await review(team) })).status, 200);

    for (const direction of ['pause', 'resume']) {
      const native = await (await post({ action: 'preview_admission', direction })).json();
      const command = { action: 'apply_admission', direction, approvedDigest: native.digest };
      const approval = await review(command);
      assert.equal((await post({ ...command, ...approval })).status, 200);
      assert.equal((await post({ ...command, ...approval })).status, 409);
    }
    const archive = { action: 'archive_temporary_team', teamId: team.teamId,
      expectedRevision: 1, idempotencyKey: 'archive-reviewed' };
    const expiring = await review(archive);
    now = new Date('2026-12-12T11:06:00Z');
    assert.equal((await post({ ...archive, ...expiring })).status, 409);

    // A no-op seed leaves the domain revision unchanged, so replay refusal comes from the journal.
    const seed = { action: 'seed_roster' };
    const seedApproval = await review(seed);
    assert.equal((await post({ ...seed, ...seedApproval })).status, 200);
    assert.equal((await post({ ...seed, ...seedApproval })).status, 409);
  }));

test('operator API enforces owner authentication, local origin, no-store headers, and redacted snapshot', () =>
  withOperatorEnv(async ({ projectsDir, ledgerDir, agentsDir }) => {
    const denied = createOperatorHandlers({
      authorize: async () => false,
      directory: projectsDir,
      ledgerDirectory: ledgerDir,
      agentsDirectory: agentsDir,
    });
    const unauth = await denied.GET(req());
    assert.equal(unauth.status, 401);
    assert.match(unauth.headers.get('cache-control') ?? '', /private, no-store/);

    const crossOrigin = await denied.POST(req('POST', { action: 'seed_roster' }, '', 'http://evil.test'));
    assert.equal(crossOrigin.status, 403);

    const hosted = createOperatorHandlers({
      localMode: () => false,
      authorize: async () => true,
      directory: projectsDir,
      ledgerDirectory: ledgerDir,
      agentsDirectory: agentsDir,
    });
    assert.equal((await hosted.GET(req())).status, 403);

    // Seed an observational parent with steer reaction in ledger.
    await changeRunLedger(
      {
        action: 'register_parent',
        projectId,
        taskId,
        authorizationDigest: hash,
        limits: { milliseconds: 60000, tokens: 100, costMicrousd: 0 },
        budgetControl: { mode: 'observational', hardStop: false, limits: { time: true, tokens: true, cost: false } },
        expectedRevision: 0,
        idempotencyKey: 'op-parent-0001',
      },
      { directory: ledgerDir, authorize: () => true },
    );
    const run = {
      version: 1 as const,
      runId: 'research-' + '1'.repeat(32),
      requestId: 'req-000000000001',
      agentId: 'hermione-granger',
      role: 'research' as const,
      projectId,
      taskId,
      parentTaskId: taskId,
      profileRevision: hash,
      adapterId: 'codex-local-research',
      adapterDescriptorDigest: hash,
      approvalId: 'op-approval-0001',
      approvalDigest: hash,
      taskRevision: hash,
      workspaceRef: 'workspace:' + hash,
      inputManifestRef: 'manifest:' + hash,
      briefRef: 'brief:' + hash,
      policyRevision: 1,
      policy: {
        model: 'gpt-6.2-sol',
        allowedPaths: ['a.md'],
        tools: ['read_files'] as const,
        maxMinutes: 1,
        tokenBudget: 100,
        maxCostUsd: 0,
        budgetControl: { mode: 'observational' as const, hardStop: false, limits: { time: true, tokens: true, cost: false } },
      },
      remaining: { milliseconds: 60000, tokens: 100, costMicrousd: 0 },
      delegationDepth: 0 as const,
      maxOutputBytes: 2097152,
    };
    await changeRunLedger({ action: 'reserve_run', run, expectedRevision: 1, idempotencyKey: 'op-reserve-0001' }, { directory: ledgerDir, authorize: () => true });
    await changeRunLedger({ action: 'start_run', runId: run.runId, sessionRef: 'evidence:' + hash, expectedRevision: 2, idempotencyKey: 'op-start-0001' }, { directory: ledgerDir, authorize: () => true });
    await changeRunLedger(
      {
        action: 'record_usage',
        usage: { version: 1, runId: run.runId, parentTaskId: taskId, sequence: 1, elapsedMilliseconds: 5, kind: 'reported', tokens: 120, costMicrousd: null },
        expectedRevision: 3,
        idempotencyKey: 'op-usage-0001',
      },
      { directory: ledgerDir, authorize: () => true },
    );

    const api = createOperatorHandlers({
      authorize: async () => true,
      directory: projectsDir,
      ledgerDirectory: ledgerDir,
      agentsDirectory: agentsDir,
      diagnosticsDirectory: join(projectsDir, 'diagnostics-fixture'),
      discordGatewayDirectory: join(projectsDir, 'discord-fixture'),
      readStopReview: async () => ({ version: 1, ledgerRevision: 4, blocker: 'no_active_reservation', target: null, digest: null }),
      readRecovery: async () => 'Worker is idle.',
      readStopStatusText: async () => null,
    });

    const getRes = await api.GET(req());
    assert.equal(getRes.status, 200);
    assert.match(getRes.headers.get('cache-control') ?? '', /private, no-store/);
    const snap = await getRes.json();
    assert.equal(snap.admission.state, 'open');
    assert.equal(snap.parentBudgets.length, 1);
    assert.equal(snap.parentBudgets[0].reaction, 'steer');
    assert.equal(snap.parentBudgets[0].breached, true);
    assert.deepEqual(snap.qaInbox, []);
    assert.ok(Array.isArray(snap.engines) && snap.engines.length >= 13);
    assert.equal(snap.runHistory.length, 1);
    assert.equal(snap.runHistory[0].state, 'running');
    assert.equal(snap.remoteHeartbeat.status, 'unconfigured');
    assert.ok(snap.castleRooms.length >= 14);
    assert.ok(snap.hospitalWing.auditExport.entries.length >= 1);
    assert.equal(snap.temporaryTeams.revision, 0);
    assert.doesNotMatch(JSON.stringify(snap), /secretRefs|briefRef|workspaceRef|approvalDigest/);
  }));

test('operator API executes digest-confirmed admission pause/resume and agent roster lifecycle', () =>
  withOperatorEnv(async ({ base, projectsDir, ledgerDir, agentsDir }) => {
    const gatewayDir = join(base, 'gateway');
    const gatewayOutbox = join(gatewayDir, 'outbox');
    let ownerChecksBeforeRevocation = Number.POSITIVE_INFINITY;
    const api = createOperatorHandlers({
      authorize: async () => ownerChecksBeforeRevocation-- > 0,
      directory: projectsDir,
      discordGatewayDirectory: gatewayDir,
      ledgerDirectory: ledgerDir,
      agentsDirectory: agentsDir,
      readStopReview: async () => ({ version: 1, ledgerRevision: 0, blocker: 'no_active_reservation', target: null, digest: null }),
      readRecovery: async () => 'Worker is idle.',
      readStopStatusText: async () => null,
    });

    // Query string on POST is rejected.
    assert.equal((await api.POST(req('POST', { action: 'seed_roster' }, '?override=1'))).status, 400);

    // Two-step admission pause -> resume.
    const previewPause = await api.POST(req('POST', { action: 'preview_admission', direction: 'pause' }));
    assert.equal(previewPause.status, 200);
    const pauseReview = await previewPause.json();
    assert.equal(pauseReview.nextState, 'paused');

    const badPause = await api.POST(req('POST', { action: 'apply_admission', direction: 'pause', approvedDigest: '0'.repeat(64) }));
    assert.equal(badPause.status, 409);

    const appliedPause = await api.POST(req('POST', { action: 'apply_admission', direction: 'pause', approvedDigest: pauseReview.digest }));
    assert.equal(appliedPause.status, 200);
    assert.equal((await appliedPause.json()).state, 'paused');

    const previewResume = await api.POST(req('POST', { action: 'preview_admission', direction: 'resume' }));
    const resumeReview = await previewResume.json();
    const appliedResume = await api.POST(req('POST', { action: 'apply_admission', direction: 'resume', approvedDigest: resumeReview.digest }));
    assert.equal(appliedResume.status, 200);
    assert.equal((await appliedResume.json()).state, 'open');

    // Seed roster and pause Hermione.
    const seeded = await api.POST(req('POST', { action: 'seed_roster' }));
    assert.equal(seeded.status, 200);
    const seededBody = await seeded.json();
    assert.equal(seededBody.roster.agents.length, 6);

    const pausedAgent = await api.POST(
      req('POST', {
        action: 'change_agent_status',
        operation: 'pause_agent',
        agentId: 'hermione-granger',
        expectedRevision: seededBody.roster.revision,
        idempotencyKey: 'ui-pause-hermione-1',
      }),
    );
    assert.equal(pausedAgent.status, 200);
    const pausedBody = await pausedAgent.json();
    assert.equal(pausedBody.roster.agents.find((a: { agentId: string }) => a.agentId === 'hermione-granger').status, 'paused');

    // Reassigning a paused agent is refused cleanly (409).
    const refusedPausedReassign = await api.POST(
      req('POST', {
        action: 'reassign_agent_task',
        agentId: 'hermione-granger',
        currentTask: { projectId, taskId },
        expectedRevision: pausedBody.roster.revision,
        idempotencyKey: 'ui-reassign-paused-1',
      }),
    );
    assert.equal(refusedPausedReassign.status, 409);

    // Resume first, then reassign succeeds.
    const resumedAgent = await api.POST(
      req('POST', {
        action: 'change_agent_status',
        operation: 'resume_agent',
        agentId: 'hermione-granger',
        expectedRevision: pausedBody.roster.revision,
        idempotencyKey: 'ui-resume-hermione-1',
      }),
    );
    assert.equal(resumedAgent.status, 200);
    const resumedBody = await resumedAgent.json();

    const reassigned = await api.POST(
      req('POST', {
        action: 'reassign_agent_task',
        agentId: 'hermione-granger',
        currentTask: { projectId, taskId },
        expectedRevision: resumedBody.roster.revision,
        idempotencyKey: 'ui-reassign-hermione-1',
      }),
    );
    assert.equal(reassigned.status, 200);
    const reassignedBody = await reassigned.json();
    assert.deepEqual(
      reassignedBody.roster.agents.find((a: { agentId: string }) => a.agentId === 'hermione-granger').currentTask,
      { projectId, taskId },
    );

    // Create, archive, and clean up a bounded Room-of-Requirement temporary team.
    const createdTeam = await api.POST(
      req('POST', {
        action: 'create_temporary_team',
        teamId: 'temp-qa-sprint',
        title: 'Temp QA Sprint',
        projectId,
        memberIds: ['hermione-granger'],
        ttlMinutes: 30,
        scopeNote: 'Temporary review check',
        expectedRevision: 0,
        idempotencyKey: 'ui-team-create-1',
      }),
    );
    assert.equal(createdTeam.status, 200);
    const createdTeamBody = await createdTeam.json();
    assert.equal(createdTeamBody.temporaryTeams.teams.length, 1);

    const archivedTeam = await api.POST(
      req('POST', {
        action: 'archive_temporary_team',
        teamId: 'temp-qa-sprint',
        expectedRevision: createdTeamBody.temporaryTeams.revision,
        idempotencyKey: 'ui-team-archive-1',
      }),
    );
    assert.equal(archivedTeam.status, 200);
    const cleanedTeams = await api.POST(
      req('POST', {
        action: 'cleanup_expired_teams',
        expectedRevision: (await archivedTeam.json()).temporaryTeams.revision,
        idempotencyKey: 'ui-team-cleanup-1',
      }),
    );
    assert.equal(cleanedTeams.status, 200);
    const cleanedBody = await cleanedTeams.json();
    assert.equal(cleanedBody.temporaryTeams.teams.length, 0);
    assert.equal(cleanedBody.temporaryTeams.archivedCount, 1);

    // Enqueue and simulate unknown_delivery on Discord outbox, inspect in GET, and reconcile via POST.
    const enqueued = await enqueueDiscordOutbox(
      {
        idempotencyKey: 'outbox-unknown-test-1',
        action: 'event_notice',
        payload: { summary: 'Test Hogwarts Discord delivery notice' },
        correlation: {
          projectId,
          taskId,
          runId: 'research-' + '1'.repeat(32),
          threadId: '111111111111111111',
        },
      },
      { directory: gatewayOutbox },
    );
    await settleDiscordOutboxAttempt(
      enqueued.entry.idempotencyKey,
      { kind: 'unknown', reason: 'Gateway timeout' },
      { directory: gatewayOutbox },
    );
    const legacy = await enqueueDiscordOutbox({ idempotencyKey: enqueued.entry.idempotencyKey, action: 'event_notice', payload: { old: true } }, { directory: projectsDir });
    await settleDiscordOutboxAttempt(legacy.entry.idempotencyKey, { kind: 'unknown', reason: 'Legacy fixture' }, { directory: projectsDir });
    for (let index = 0; index < 12; index++) {
      await enqueueDiscordOutbox({ idempotencyKey: `newer-fixture-${index}`, action: 'event_notice', payload: { index } }, { directory: gatewayOutbox });
    }

    const outboxSnapRes = await api.GET(req('GET'));
    assert.equal(outboxSnapRes.status, 200);
    const outboxSnap = await outboxSnapRes.json();
    assert.equal(outboxSnap.discordOutbox.unknownCount, 1);
    assert.equal(outboxSnap.discordOutbox.legacyNeedsReview, true);
    assert.equal(outboxSnap.securityAudit.version, 1);
    const receipt = outboxSnap.discordOutbox.entries[0];
    assert.equal(receipt.payloadDigest, enqueued.entry.payloadDigest);
    const action = { action: 'reconcile_discord_outbox', idempotencyKey: receipt.idempotencyKey, resolution: 'confirm_delivered' };
    assert.equal((await api.POST(req('POST', action))).status, 400);
    assert.equal((await api.POST(req('POST', { ...action, receiptDigest: '0'.repeat(64) }))).status, 409);
    ownerChecksBeforeRevocation = 1;
    assert.equal((await api.POST(req('POST', { ...action, receiptDigest: receipt.receiptDigest }))).status, 409);
    ownerChecksBeforeRevocation = Number.POSITIVE_INFINITY;
    assert.equal((await readDiscordOutbox(gatewayOutbox)).entries[0].status, 'unknown_delivery');
    const reconciled = await api.POST(req('POST', { ...action, receiptDigest: receipt.receiptDigest }));
    assert.equal(reconciled.status, 200);
    const reconciledBody = await reconciled.json();
    assert.equal(reconciledBody.discordOutbox.unknownCount, 0);
    assert.equal((await readDiscordOutbox(gatewayOutbox)).entries[0].status, 'delivered');
    assert.equal((await readDiscordOutbox(projectsDir)).entries[0].status, 'unknown_delivery');
    await writeFile(join(gatewayOutbox, 'discord-outbox.json'), '{');
    const unreadable = await api.GET(req('GET'));
    assert.equal(unreadable.status, 200);
    assert.equal((await unreadable.json()).discordOutbox.revision, null);
  }));
