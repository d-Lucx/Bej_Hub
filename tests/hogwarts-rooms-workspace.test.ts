import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seedAgentRoster } from '../src/hogwarts/agent-manifests.ts';
import { applyExecutionMigration, previewExecutionMigration } from '../src/hogwarts/execution-migration.ts';
import { emptyProjects } from '../src/hogwarts/project-contracts.ts';
import { applyWorkerAdmission, reviewWorkerAdmission } from '../src/hogwarts/worker-admission.ts';
import {
  askHeadmasterDumbledore,
  previewVaultPolicyDiff,
  readCastleRoomsWorkspace,
  searchVaultLibrary,
} from '../src/hogwarts/rooms-workspace.ts';

test('castle rooms workspace groups all canonical wings with disabled Chamber of Secrets and safe Dumbledore advisory', async () => {
  const base = await mkdtemp(join(tmpdir(), 'hw-rooms-ws-'));
  try {
    const executionDir = join(base, 'execution');
    const ledgerDir = join(executionDir, 'ledger');
    const agentsDir = join(base, 'agents');
    applyExecutionMigration({ directory: executionDir, reviewedDigest: previewExecutionMigration(executionDir).digest });

    const ws = await readCastleRoomsWorkspace({
      readProjects: async () => ({
        ...emptyProjects(),
        projects: [
          {
            id: '1'.repeat(24),
            name: 'Hogwarts Castle',
            repository: 'repo',
            memoryScope: 'Hogwarts Office/Projects/castle/',
            tasks: [
              { id: '2'.repeat(24), title: 'Verify telemetry', brief: 'PRIVATE_BRIEF', acceptance: 'a', status: 'planned', workState: 'blocked', development: [], reviews: [] },
            ],
          },
        ],
      }),
      ledgerDirectory: ledgerDir,
      agentsDirectory: agentsDir,
    });

    assert.equal(ws.version, 1);
    assert.ok(ws.rooms.length >= 14);
    assert.ok(ws.assets.length >= 6);
    assert.equal(ws.securityAudit.version, 1);
    assert.ok(ws.wingTelemetry.gryffindorTasks >= 0);
    assert.ok(ws.wingTelemetry.ravenclawTasks >= 0);
    assert.ok(ws.wingTelemetry.hufflepuffAttention >= 0);
    const chamber = ws.rooms.find(r => r.roomId === 'chamber-of-secrets');
    assert.equal(chamber?.defaultEnabled, false);
    assert.equal(ws.attention.counts.blocked, 1);
    assert.doesNotMatch(JSON.stringify(ws), /PRIVATE_BRIEF/);

    const advisory = await askHeadmasterDumbledore('blocked', {
      readProjects: async () => ({
        ...emptyProjects(),
        projects: [
          {
            id: '1'.repeat(24),
            name: 'Hogwarts Castle',
            repository: 'repo',
            memoryScope: 'Hogwarts Office/Projects/castle/',
            tasks: [
              { id: '2'.repeat(24), title: 'Verify telemetry', brief: 'PRIVATE_BRIEF', acceptance: 'a', status: 'planned', workState: 'blocked', development: [], reviews: [] },
            ],
          },
        ],
      }),
    });
    assert.equal(advisory.modelStarted, false);
    assert.match(advisory.answer, /blocked/i);
    assert.doesNotMatch(advisory.answer, /PRIVATE_BRIEF/);

    assert.throws(() => askHeadmasterDumbledore('sk-proj-secret123456', { readProjects: async () => emptyProjects() }), /credential|secret/i);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

test('castle audit surfaces paused admission, unavailable evidence and an orphaned lock', async () => {
  const base = await mkdtemp(join(tmpdir(), 'hw-rooms-audit-'));
  try {
    const executionDir = join(base, 'execution');
    const ledgerDirectory = join(executionDir, 'ledger');
    const projectDir = join(base, 'projects');
    applyExecutionMigration({ directory: executionDir, reviewedDigest: previewExecutionMigration(executionDir).digest });
    await applyWorkerAdmission('pause', reviewWorkerAdmission('pause', projectDir).digest, { directory: projectDir });
    await writeFile(join(executionDir, 'worker.lock'), '{}');
    const deps = {
      readProjects: async () => emptyProjects(),
      projectDirectory: projectDir,
      ledgerDirectory,
      agentsDirectory: join(base, 'agents'),
      diagnosticsDirectory: join(base, 'diagnostics'),
      vaultRoots: async () => [join(base, 'unavailable-vault')],
    };
    const { securityAudit } = await readCastleRoomsWorkspace(deps);
    const audit = Object.fromEntries(securityAudit.checks.map(check => [check.id, check]));
    assert.match(audit['worker-admission'].detail, /paused/);
    for (const id of ['codex-pin', 'ledger-lock', 'vault-write-guard']) assert.equal(audit[id].status, 'warn', id);
    assert.equal(securityAudit.overall, 'attention');

    const brokenLedger = join(base, 'missing', 'ledger');
    await mkdir(brokenLedger, { recursive: true });
    const unavailable = await readCastleRoomsWorkspace({ ...deps, ledgerDirectory: brokenLedger });
    const lockCheck = unavailable.securityAudit.checks.find(check => check.id === 'ledger-lock');
    assert.equal(lockCheck?.status, 'warn');
    assert.match(lockCheck?.detail ?? '', /unavailable/i);

    const executable = join(base, 'codex.exe');
    const receipt = join(deps.diagnosticsDirectory, 'codex-control-fixture');
    const checkedBytes = Buffer.from('fixture executable');
    await writeFile(executable, checkedBytes);
    await mkdir(receipt, { recursive: true });
    await writeFile(join(receipt, 'result.json'), JSON.stringify({
      at: '2026-11-26T09:00:00Z',
      executableSha256: createHash('sha256').update(checkedBytes).digest('hex'),
      compatible: true,
      terminationConfirmed: true,
      reason: 'fixture',
    }));
    const priorExecutable = process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE;
    try {
      process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE = executable;
      const pinStatus = async () => (await readCastleRoomsWorkspace(deps)).securityAudit.checks.find(check => check.id === 'codex-pin')?.status;
      assert.equal(await pinStatus(), 'pass');
      await writeFile(executable, 'replacement executable');
      assert.equal(await pinStatus(), 'warn');
    } finally {
      if (priorExecutable === undefined) delete process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE;
      else process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE = priorExecutable;
    }
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

test('library search and exact policy diff respect agent read scopes and never mutate vault files', async () => {
  const base = await mkdtemp(join(tmpdir(), 'hw-rooms-lib-'));
  try {
    const vault = join(base, 'vault');
    const agentsDirectory = join(base, 'agents');
    await seedAgentRoster({ directory: agentsDirectory });
    const agentNotes = join(vault, 'Hogwarts Office', 'Agents', 'hermione-granger');
    await mkdir(agentNotes, { recursive: true });
    await mkdir(join(vault, 'Hogwarts Office', 'Projects', 'castle'), { recursive: true });
    await mkdir(join(vault, 'Hogwarts Office', 'Policies'), { recursive: true });
    await mkdir(join(vault, 'Personal'), { recursive: true });
    await writeFile(join(agentNotes, 'notes.md'), 'Allowed architectural decision note.');
    await writeFile(join(vault, 'Hogwarts Office', 'Projects', 'castle', 'notes.md'), 'Unassigned project decision note.');
    await writeFile(join(vault, 'Hogwarts Office', 'Policies', 'rules.md'), 'Existing shared policy rule.');
    await writeFile(join(vault, 'Personal', 'private.md'), 'Unselected private diary note with decision keyword.');

    const search = await searchVaultLibrary(
      { agentId: 'hermione-granger', query: 'decision' },
      { vaultRoots: async () => [vault], agentsDirectory },
    );
    assert.equal(search.modelStarted, false);
    assert.deepEqual(
      search.hits.map(h => h.path),
      ['Hogwarts Office/Agents/hermione-granger/notes.md'],
    );
    assert.doesNotMatch(JSON.stringify(search), /Unselected private diary/);
    await assert.rejects(
      searchVaultLibrary({ agentId: 'unregistered-agent', query: 'decision' }, { vaultRoots: async () => [vault], agentsDirectory }),
      /registered|roster/i,
    );

    await assert.rejects(
      searchVaultLibrary({ agentId: 'hermione-granger', query: 'sk-proj-secret123456' }, { vaultRoots: async () => [vault] }),
      /credential|secret/i,
    );

    const diff = await previewVaultPolicyDiff(
      { relativePath: 'Hogwarts Office/Policies/rules.md', proposedContent: 'Updated shared policy rule.' },
      { vaultRoots: async () => [vault] },
    );
    assert.equal(diff.requiresOwnerApproval, true);
    assert.equal(diff.mutated, false);
    assert.equal(diff.changed, true);
    assert.match(diff.diffDigest, /^[a-f0-9]{64}$/);
    assert.equal(diff.writes, 0);
    const proposed = { relativePath: 'Hogwarts Office/Policies/new-policy.md', proposedContent: 'Proposed policy.' };
    const creation = await previewVaultPolicyDiff(proposed, { vaultRoots: async () => [vault] });
    assert.equal(creation.changeKind, 'create');
    assert.equal(creation.beforeDigest, null);
    assert.equal(creation.writes, 0);
    assert.equal(creation.requiresOwnerApproval, true);
    assert.equal((await previewVaultPolicyDiff(proposed, { vaultRoots: async () => [vault] })).diffDigest, creation.diffDigest);
    assert.deepEqual(await readdir(join(vault, 'Hogwarts Office', 'Policies')), ['rules.md']);
    await assert.rejects(previewVaultPolicyDiff({ ...proposed, relativePath: 'Hogwarts Office/Projects/absent.md' },
      { vaultRoots: async () => [vault] }), { code: 'ENOENT' });
    await assert.rejects(
      previewVaultPolicyDiff({ relativePath: 'Personal/private.md', proposedContent: 'Tamper' }, { vaultRoots: async () => [vault] }),
      /Policies|Hogwarts Office|allowed/i,
    );
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});
