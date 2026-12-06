import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { changeProjects, previewProjectExecution, readProjects } from '../src/hogwarts/projects.ts';
import { taskInputContext, verifyTaskExecution } from '../src/hogwarts/execution-binding.ts';
import { verifyExecutionWorkspace, sealExecutionWorkspace } from '../src/hogwarts/execution-workspaces.ts';
import { forgetAgentLesson, saveAgentLesson, searchScopedVaultNotes, type VaultGrant } from '../src/hogwarts/vault-memory-broker.ts';

const policy = {
  model: 'owner-model',
  allowedPaths: ['src/source.ts'],
  tools: ['read_files'] as ('read_files' | 'edit_files' | 'run_tests')[],
  maxMinutes: 5,
  tokenBudget: 1000,
  maxCostUsd: 0,
};

const now = new Date('2026-11-26T00:00:00Z');

test('source file deletion, edits, concurrent journal writes, and vault forgetting invalidate approvals and search end to end', async () => {
  const base = await mkdtemp(join(tmpdir(), 'hw-src-inv-'));
  try {
    const repository = join(base, 'repo');
    const vault = join(base, 'vault');
    const journal = join(base, 'journal');
    const workspaces = join(base, 'workspaces');
    await mkdir(join(repository, 'src'), { recursive: true });
    await mkdir(join(vault, 'Hogwarts Office', 'Agents', 'hermione-granger', 'lessons'), { recursive: true });
    await mkdir(workspaces, { recursive: true });

    const sourceFile = join(repository, 'src', 'source.ts');
    await writeFile(sourceFile, 'export const v = 1;\n');

    const opts = { directory: journal, now: () => now, vaultRoots: async () => [vault] };
    let { state } = await changeProjects(
      { action: 'create_project', name: 'Source invalidation', repository, expectedRevision: 0, idempotencyKey: 'src-invalidation-p1' },
      opts,
    );
    const projectId = state.projects[0].id;
    ({ state } = await changeProjects(
      {
        action: 'create_task',
        projectId,
        title: 'Task',
        brief: 'Brief',
        acceptance: 'Acceptance',
        expectedRevision: 1,
        idempotencyKey: 'src-invalidation-t1',
      },
      opts,
    ));
    const taskId = state.projects[0].tasks[0].id;

    // 1. Source deletion blocks preview and invalidates already approved execution.
    const manifest = await previewProjectExecution(
      { action: 'preview_execution', projectId, taskId, policy, expectedRevision: 2, idempotencyKey: 'src-invalidation-prev-1' },
      opts,
    );
    ({ state } = await changeProjects(
      {
        action: 'approve_bound_execution',
        projectId,
        taskId,
        policy,
        inputManifestDigest: manifest.digest,
        expectedRevision: 2,
        idempotencyKey: 'src-invalidation-app-1',
      },
      opts,
    ));
    const seal = await sealExecutionWorkspace(
      taskInputContext(state, projectId, taskId, policy, [vault]),
      manifest,
      { directory: workspaces },
    );
    const approval = state.projects[0].tasks[0].executionApproval!;
    await verifyTaskExecution(state, projectId, taskId, approval, [vault]);
    await verifyExecutionWorkspace(seal.reference, manifest, { directory: workspaces });

    await rm(sourceFile);
    await assert.rejects(verifyTaskExecution(state, projectId, taskId, approval, [vault]), /ENOENT|source|file|changed|missing/i);
    await assert.rejects(
      previewProjectExecution(
        { action: 'preview_execution', projectId, taskId, policy, expectedRevision: 3, idempotencyKey: 'src-invalidation-prev-del' },
        opts,
      ),
      /ENOENT|missing|file/i,
    );

    // 2. Restoring edited source leaves old digest invalid; concurrent revisions reject stale writer cleanly.
    await writeFile(sourceFile, 'export const v = 2;\n');
    await assert.rejects(verifyTaskExecution(state, projectId, taskId, approval, [vault]));

    const concurrent = await Promise.allSettled([
      changeProjects(
        {
          action: 'record_development',
          projectId,
          taskId,
          session: 's-1',
          evidence: 'Concurrent development attempt 1',
          expectedRevision: 3,
          idempotencyKey: 'src-invalidation-conc-1',
        },
        opts,
      ),
      changeProjects(
        {
          action: 'record_development',
          projectId,
          taskId,
          session: 's-2',
          evidence: 'Concurrent development attempt 2',
          expectedRevision: 3,
          idempotencyKey: 'src-invalidation-conc-2',
        },
        opts,
      ),
    ]);
    assert.equal(concurrent.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(concurrent.filter(r => r.status === 'rejected').length, 1);
    const latest = await readProjects(journal);
    assert.equal(latest.revision, 4);
    assert.equal(latest.projects[0].tasks[0].executionApproval?.state, 'invalidated');

    // 3. Vault lesson restriction/forget immediately removes search visibility.
    const grant: VaultGrant = {
      version: 1,
      agentId: 'hermione-granger',
      projectId,
      readPrefixes: ['Hogwarts Office/Agents/hermione-granger/'],
      writeLessonPrefix: 'Hogwarts Office/Agents/hermione-granger/lessons/',
      explicitPersonalNotes: [],
      allowPolicyWrites: false,
      allowSourceEdits: false,
    };
    await saveAgentLesson(
      vault,
      grant,
      {
        lessonId: 'transient-lesson',
        kind: 'observation',
        summary: 'Unique token xyzzy-invalidation for verification.',
        evidenceRef: 'evidence:' + 'a'.repeat(64),
        runId: 'research-' + '1'.repeat(32),
        taskId,
      },
      { now },
    );
    assert.equal((await searchScopedVaultNotes(vault, grant, 'xyzzy-invalidation')).length, 1);
    await forgetAgentLesson(vault, grant, 'transient-lesson');
    assert.equal((await searchScopedVaultNotes(vault, grant, 'xyzzy-invalidation')).length, 0);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});
