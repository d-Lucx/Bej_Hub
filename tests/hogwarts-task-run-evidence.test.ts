import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTaskRunEvidence } from '../src/hogwarts/task-run-evidence.ts';
import type { ProjectState, ProjectTask } from '../src/hogwarts/project-contracts.ts';
import { emptyRunLedger, type LedgerState } from '../src/hogwarts/run-ledger-contracts.ts';

const projectId = '1'.repeat(24);
const taskId = '2'.repeat(24);
const otherId = '3'.repeat(24);
const reference = 'manifest:' + 'a'.repeat(64);
const at = '2026-11-20T00:00:00Z';
const task: ProjectTask = { id: taskId, title: 'Private title', brief: 'Private brief', acceptance: 'Private criteria',
  status: 'planned', development: [], reviews: [] };
const projects: ProjectState = { version: 1, revision: 9, projects: [
  { id: projectId, name: 'Private project', repository: 'Private repository', memoryScope: 'Private memory', tasks: [task] },
] };

function run(id: string, project: string, task: string, state: 'completed' | 'recovered' | 'running') {
  return { start: { runId: id, projectId: project, taskId: task, role: 'development' }, state,
    ...(state === 'completed' ? { artifactManifestRef: reference } : {}) } as LedgerState['runs'][number];
}

test('task evidence links only the saved project and task, preserves prior attempts and exports only metadata', async () => {
  const ledger = { ...emptyRunLedger(), revision: 19, activeRunId: 'other-project-run', runs: [
    run('recovered-run', projectId, taskId, 'recovered'), run('completed-run', projectId, taskId, 'completed'),
    run('other-task-run', projectId, otherId, 'completed'), run('other-project-run', otherId, taskId, 'running'),
  ], outbox: [{ revision: 18, runId: 'completed-run', projectId, taskId, kind: 'run.finished', at }] as LedgerState['outbox'] };
  const evidence = await readTaskRunEvidence(projectId, taskId, { projects: async () => projects, ledger: async () => ledger });
  assert.deepEqual(evidence, {
    version: 1, projectId, taskId, projectRevision: 9, ledgerRevision: 19,
    task: { status: 'planned', workState: 'open', source: 'local' }, activeRunId: null,
    runs: [
      { runId: 'recovered-run', role: 'development', state: 'recovered', ledgerArtifactRef: null, lastLifecycleEvent: null },
      { runId: 'completed-run', role: 'development', state: 'completed', ledgerArtifactRef: reference,
        lastLifecycleEvent: { revision: 18, kind: 'run.finished', at } },
    ],
  });
  assert.doesNotMatch(JSON.stringify(evidence), /Private|other-project|other-task/);
});

test('task evidence distinguishes an empty history and rejects an unknown selection or moving revisions', async () => {
  const ledger = emptyRunLedger();
  const read = { projects: async () => projects, ledger: async () => ledger };
  assert.deepEqual((await readTaskRunEvidence(projectId, taskId, read)).runs, []);
  await assert.rejects(readTaskRunEvidence(projectId, otherId, read), /saved project task/);
  await assert.rejects(readTaskRunEvidence('../invalid', taskId, read), /exact project and task IDs/);
  let revision = 9;
  await assert.rejects(readTaskRunEvidence(projectId, taskId, {
    ...read, projects: async () => ({ ...projects, revision: revision++ }),
  }), /changed during the review/);
  revision = 1;
  await assert.rejects(readTaskRunEvidence(projectId, taskId, {
    ...read, ledger: async () => ({ ...ledger, revision: revision++ }),
  }), /changed during the review/);
});
