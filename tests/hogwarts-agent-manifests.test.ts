import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  changeAgentRoster,
  exportAgentRosterBundle,
  importAgentRosterBundle,
  readAgentRoster,
  seedAgentRoster,
} from '../src/hogwarts/agent-manifests.ts';
import { ledgerDigest } from '../src/hogwarts/run-ledger-contracts.ts';

async function withRosterDir(fn: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), 'hw-agents-'));
  try {
    await fn(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('seedAgentRoster initializes versioned Hogwarts roster and supports pause, resume, reassign, and disable', () =>
  withRosterDir(async directory => {
    const seeded = await seedAgentRoster({ directory });
    assert.equal(seeded.revision, 1);
    assert.deepEqual(
      seeded.agents.map(a => a.agentId),
      ['albus-dumbledore', 'minerva-mcgonagall', 'hermione-granger', 'harry-potter', 'cedric-diggory', 'ron-weasley'],
    );
    const hermione = seeded.agents.find(a => a.agentId === 'hermione-granger')!;
    assert.equal(hermione.role, 'research');
    assert.equal(hermione.supervisorId, 'albus-dumbledore');
    assert.equal(hermione.teamHouse, 'gryffindor');
    assert.equal(hermione.engine, 'codex');
    assert.equal(hermione.schedule.timezone, 'Asia/Manila');
    assert.equal(hermione.budget.mode, 'observational');
    assert.equal(hermione.budget.hardStop, false);
    assert.equal(hermione.status, 'active');

    // Seeding again is idempotent.
    assert.deepEqual(await seedAgentRoster({ directory }), seeded);

    const taskRef = { projectId: '1'.repeat(24), taskId: '2'.repeat(24) };
    const assigned = await changeAgentRoster(
      {
        action: 'reassign_agent_task',
        agentId: 'hermione-granger',
        currentTask: taskRef,
        expectedRevision: 1,
        idempotencyKey: 'assign-hermione-1',
      },
      { directory },
    );
    assert.equal(assigned.replayed, false);
    assert.equal(assigned.state.revision, 2);
    assert.deepEqual(assigned.state.agents.find(a => a.agentId === 'hermione-granger')?.currentTask, taskRef);
    assert.equal(assigned.state.agents.find(a => a.agentId === 'hermione-granger')?.manifestVersion, 2);

    // Exact replay returns original state without advancing revision.
    const replayAssign = await changeAgentRoster(
      {
        action: 'reassign_agent_task',
        agentId: 'hermione-granger',
        currentTask: taskRef,
        expectedRevision: 1,
        idempotencyKey: 'assign-hermione-1',
      },
      { directory },
    );
    assert.equal(replayAssign.replayed, true);
    assert.equal(replayAssign.state.revision, 2);

    // Pause keeps currentTask, but refuses reassigning a new task while paused.
    const paused = await changeAgentRoster(
      {
        action: 'pause_agent',
        agentId: 'hermione-granger',
        expectedRevision: 2,
        idempotencyKey: 'pause-hermione-1',
      },
      { directory },
    );
    assert.equal(paused.state.agents.find(a => a.agentId === 'hermione-granger')?.status, 'paused');
    await assert.rejects(
      changeAgentRoster(
        {
          action: 'reassign_agent_task',
          agentId: 'hermione-granger',
          currentTask: { projectId: '3'.repeat(24), taskId: '4'.repeat(24) },
          expectedRevision: 3,
          idempotencyKey: 'assign-while-paused',
        },
        { directory },
      ),
      /active|paused/i,
    );

    // Disable clears currentTask and prevents assignment until resumed.
    const disabled = await changeAgentRoster(
      {
        action: 'disable_agent',
        agentId: 'hermione-granger',
        expectedRevision: 3,
        idempotencyKey: 'disable-hermione-1',
      },
      { directory },
    );
    assert.equal(disabled.state.agents.find(a => a.agentId === 'hermione-granger')?.status, 'disabled');
    assert.equal(disabled.state.agents.find(a => a.agentId === 'hermione-granger')?.currentTask, null);
    await assert.rejects(
      changeAgentRoster(
        {
          action: 'reassign_agent_task',
          agentId: 'hermione-granger',
          currentTask: taskRef,
          expectedRevision: 4,
          idempotencyKey: 'assign-while-disabled',
        },
        { directory },
      ),
      /disabled|active/i,
    );

    const resumed = await changeAgentRoster(
      {
        action: 'resume_agent',
        agentId: 'hermione-granger',
        expectedRevision: 4,
        idempotencyKey: 'resume-hermione-1',
      },
      { directory },
    );
    assert.equal(resumed.state.agents.find(a => a.agentId === 'hermione-granger')?.status, 'active');
  }));

test('exportAgentRosterBundle strips secrets and runtime tasks; importAgentRosterBundle rejects unsafe fields and escapes', () =>
  withRosterDir(async directory => {
    const seeded = await seedAgentRoster({ directory });
    const assigned = await changeAgentRoster(
      {
        action: 'reassign_agent_task',
        agentId: 'harry-potter',
        currentTask: { projectId: '1'.repeat(24), taskId: '2'.repeat(24) },
        expectedRevision: seeded.revision,
        idempotencyKey: 'assign-harry-for-export',
      },
      { directory },
    );
    const updatedHarry = {
      ...assigned.state.agents.find(a => a.agentId === 'harry-potter')!,
      secretRefs: ['secret:codex-primary'],
    };
    const withSecretRef = await changeAgentRoster(
      {
        action: 'upsert_agent',
        agent: updatedHarry,
        expectedRevision: assigned.state.revision,
        idempotencyKey: 'add-secret-ref',
      },
      { directory },
    );

    const bundle = exportAgentRosterBundle(withSecretRef.state);
    assert.equal(bundle.kind, 'hogwarts_agent_roster_bundle');
    assert.equal(bundle.agents.length, 6);
    for (const agent of bundle.agents) {
      assert.equal(agent.currentTask, null);
      assert.deepEqual(agent.secretRefs, []);
    }

    // Import into a fresh directory succeeds and preserves versions cleanly.
    await withRosterDir(async targetDir => {
      const imported = await importAgentRosterBundle(bundle, {
        directory: targetDir,
        expectedRevision: 0,
        idempotencyKey: 'import-bundle-1',
      });
      assert.equal(imported.replayed, false);
      assert.equal(imported.state.agents.length, 6);
      assert.deepEqual((await readAgentRoster(targetDir)).agents.map(a => a.agentId), bundle.agents.map(a => a.agentId));
    });

    // Reject tampered digest, unexpected fields (privateMemory), raw secrets, vault escapes, and dangling supervisors.
    const reSign = (candidate: typeof bundle) => {
      const { digest: _d, ...body } = candidate;
      return { ...body, digest: ledgerDigest(body) };
    };

    const tampered = structuredClone(bundle);
    tampered.agents[2].instructions = 'Tampered without re-signing';
    await assert.rejects(
      importAgentRosterBundle(tampered, { directory, expectedRevision: withSecretRef.state.revision, idempotencyKey: 'bad-0' }),
      /digest mismatch/i,
    );

    const withUnexpectedField = structuredClone(bundle) as unknown as Record<string, unknown>;
    (withUnexpectedField.agents as Array<Record<string, unknown>>)[0].privateMemory = 'secret vault note';
    await assert.rejects(
      importAgentRosterBundle(withUnexpectedField, { directory, expectedRevision: withSecretRef.state.revision, idempotencyKey: 'bad-1' }),
    );

    const withRawSecret = structuredClone(bundle);
    withRawSecret.agents[2].instructions = 'Use Bearer sk-1234567890abcdef1234567890abcdef to call API.';
    await assert.rejects(
      importAgentRosterBundle(reSign(withRawSecret), { directory, expectedRevision: withSecretRef.state.revision, idempotencyKey: 'bad-2' }),
      /secret|credential/i,
    );

    const withPathEscape = structuredClone(bundle);
    withPathEscape.agents[2].memoryScope = '../Master Vault/Personal';
    await assert.rejects(
      importAgentRosterBundle(reSign(withPathEscape), { directory, expectedRevision: withSecretRef.state.revision, idempotencyKey: 'bad-3' }),
      /memory|scope|escape/i,
    );

    const withBadSupervisor = structuredClone(bundle);
    withBadSupervisor.agents[2].supervisorId = 'voldemort-unknown';
    await assert.rejects(
      importAgentRosterBundle(reSign(withBadSupervisor), { directory, expectedRevision: withSecretRef.state.revision, idempotencyKey: 'bad-4' }),
      /supervisor/i,
    );
  }));
