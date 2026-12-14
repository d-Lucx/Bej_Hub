import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  confirmAdmissionChange,
  confirmQaAck,
  loadOperatorSnapshot,
  previewAdmissionChange,
  previewQaAck,
  seedRosterAgents,
  submitAgentStatusChange,
  submitAgentTaskReassignment,
  submitArchiveTemporaryTeam,
  submitCleanupTemporaryTeams,
  submitCreateTemporaryTeam,
  submitEmergencyStop,
  submitReconcileDiscordOutbox,
} from '../app/hogwarts/_operator/operator-console.tsx';

test('operator console helpers enforce consent, digest binding, and same-origin requests', async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: unknown }> = [];
  const sampleDigest = 'a'.repeat(64);
  const sampleEventId = 'b'.repeat(64);

  try {
    const approvalFields = { actionApprovalId: 'test-token', approvalDigest: sampleDigest };
    globalThis.fetch = async (url, init) => {
      assert.equal(url, '/api/hogwarts/operator');
      assert.equal(init?.credentials, 'same-origin');
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url: String(url), method, body });

      if (method === 'GET') {
        return Response.json({
          version: 1,
          admission: { state: 'open', revision: 2 },
          parentBudgets: [],
          stopReview: { version: 1, ledgerRevision: 440, blocker: 'no_active_reservation', target: null, digest: null },
          stopStatusMessage: null,
          recovery: 'Worker is idle.',
          qaInbox: [],
          roster: { revision: 0, agents: [] },
          engines: [],
        });
      }
      if (body.action === 'preview_action_approval') return Response.json(approvalFields);
      if (!body.action.startsWith('preview_')) {
        const { actionApprovalId, approvalDigest, ...command } = body;
        assert.deepEqual({ actionApprovalId, approvalDigest }, approvalFields);
        assert.deepEqual(calls.at(-2)?.body, { action: 'preview_action_approval', command });
        calls.at(-1)!.body = command;
      }
      if (body.action === 'preview_admission') {
        return Response.json({
          version: 1,
          action: body.direction,
          expectedRevision: 2,
          previousDigest: null,
          nextState: 'paused',
          digest: sampleDigest,
        });
      }
      if (body.action === 'preview_qa_ack') {
        return Response.json({
          version: 1,
          action: 'acknowledge_qa_inbox_receipt',
          eventId: sampleEventId,
          handoffDigest: sampleDigest,
          receiptDigest: sampleDigest,
          digest: sampleDigest,
        });
      }
      return Response.json({ ok: true, state: 'paused', revision: 3, replayed: false });
    };

    const snap = await loadOperatorSnapshot();
    assert.equal(snap.admission.state, 'open');

    await submitReconcileDiscordOutbox('discord-fixture', 'confirm_unsent', sampleDigest);
    assert.deepEqual(calls.at(-1)?.body, {
      action: 'reconcile_discord_outbox',
      idempotencyKey: 'discord-fixture',
      resolution: 'confirm_unsent',
      receiptDigest: sampleDigest,
    });

    const admissionPreview = await previewAdmissionChange('pause');
    assert.throws(() => confirmAdmissionChange(admissionPreview, false), /confirmation/i);
    await confirmAdmissionChange(admissionPreview, true);
    assert.deepEqual(calls.at(-1)?.body, {
      action: 'apply_admission',
      direction: 'pause',
      approvedDigest: sampleDigest,
    });

    assert.throws(() => submitEmergencyStop({ runId: 'research-' + '1'.repeat(32), fence: 1 }, sampleDigest, false), /confirmation/i);
    await submitEmergencyStop({ runId: 'research-' + '1'.repeat(32), fence: 1 }, sampleDigest, true);
    assert.deepEqual(calls.at(-1)?.body, {
      action: 'request_emergency_stop',
      runId: 'research-' + '1'.repeat(32),
      fence: 1,
      digest: sampleDigest,
    });

    await seedRosterAgents();
    await submitAgentStatusChange('pause_agent', 'hermione-granger', 1, 'ui-pause-1');
    assert.deepEqual(calls.at(-1)?.body, {
      action: 'change_agent_status',
      operation: 'pause_agent',
      agentId: 'hermione-granger',
      expectedRevision: 1,
      idempotencyKey: 'ui-pause-1',
    });

    await submitAgentTaskReassignment(
      'hermione-granger',
      { projectId: '1'.repeat(24), taskId: '2'.repeat(24) },
      2,
      'ui-reassign-1',
    );
    assert.deepEqual(calls.at(-1)?.body, {
      action: 'reassign_agent_task',
      agentId: 'hermione-granger',
      currentTask: { projectId: '1'.repeat(24), taskId: '2'.repeat(24) },
      expectedRevision: 2,
      idempotencyKey: 'ui-reassign-1',
    });

    await submitCreateTemporaryTeam({
      teamId: 'temp-1',
      title: 'Temp Sprint',
      projectId: '1'.repeat(24),
      memberIds: ['hermione-granger'],
      ttlMinutes: 45,
      scopeNote: 'Scoped cleanup',
      expectedRevision: 0,
      idempotencyKey: 'ui-team-1',
    });
    assert.equal((calls.at(-1)?.body as { action: string }).action, 'create_temporary_team');
    await submitArchiveTemporaryTeam('temp-1', 1, 'ui-team-2');
    assert.equal((calls.at(-1)?.body as { action: string }).action, 'archive_temporary_team');
    await submitCleanupTemporaryTeams(2, 'ui-team-3');
    assert.equal((calls.at(-1)?.body as { action: string }).action, 'cleanup_expired_teams');

    const qaPreview = await previewQaAck(12);
    assert.throws(() => confirmQaAck(qaPreview, false), /confirmation/i);
    await confirmQaAck(qaPreview, true);
    assert.deepEqual(calls.at(-1)?.body, {
      action: 'apply_qa_ack',
      eventId: sampleEventId,
      approvedDigest: sampleDigest,
    });
  } finally {
    globalThis.fetch = original;
  }
});
