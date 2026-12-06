import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { attachHistoricalEvidence, readHistoricalEvidence } from '../src/hogwarts/historical-evidence.ts';
import { changeProjects, readProjects } from '../src/hogwarts/projects.ts';

test('historical links bind exact approved evidence, preserve the journal and retry safely', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hw-historical-evidence-'));
  try {
    const project = await changeProjects({ action: 'create_project', expectedRevision: 0,
      idempotencyKey: 'history-project', name: 'Pilot', repository: '' }, { directory });
    const projectId = project.state.projects[0].id;
    const { state } = await changeProjects({ action: 'create_task', expectedRevision: 1,
      idempotencyKey: 'history-task-001', projectId, title: 'Pilot', brief: 'Brief', acceptance: 'Check' }, { directory });
    const taskId = state.projects[0].tasks[0].id;
    const runId = 'development-' + 'a'.repeat(32);
    const qaRunId = 'qa-' + 'b'.repeat(32);
    const changeDigest = 'c'.repeat(64);
    const digest = 'd'.repeat(64);
    const review = { digest, projectId, projectRevision: state.revision, ledgerRevision: 10,
      development: { runId, taskId, changeDigest, artifactManifestRef: 'manifest:' + 'e'.repeat(64) },
      qa: { runId: qaRunId, reportRef: 'manifest:' + 'f'.repeat(64), verdict: 'changes_requested', checkOutcome: 'passed' } } as const;
    const deps = { directory, review: async () => review, ledger: async () => ({ revision: 10, activeRunId: null }) };
    const selection = { projectId, taskId, runId, changeDigest, qaRunId, approvedDigest: digest };
    assert.equal(await readHistoricalEvidence(projectId, taskId, directory), null);
    await assert.rejects(attachHistoricalEvidence({ ...selection, approvedDigest: '0'.repeat(64) }, deps), /approved review/);
    await assert.rejects(attachHistoricalEvidence(selection, { ...deps, ledger: async () => ({ revision: 11, activeRunId: null }) }), /changed/);
    assert.equal(await readHistoricalEvidence(projectId, taskId, directory), null);
    const result = await attachHistoricalEvidence(selection, deps);
    assert.equal(result.replayed, false);
    assert.deepEqual(await readProjects(directory), state);
    assert.deepEqual(await readHistoricalEvidence(projectId, taskId, directory), result.link);
    assert.equal(result.link.qa.verdict, 'changes_requested');
    assert.equal((await attachHistoricalEvidence(selection, deps)).replayed, true);
    assert.deepEqual(await readProjects(directory), state);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
