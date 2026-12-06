import { hostedOffice } from './connection.ts';
import { readProjects } from './projects.ts';
import { readRunLedger } from './run-ledger.ts';
import type { LedgerState } from './run-ledger-contracts.ts';
import { taskWorkState } from './task-work.ts';

const entityId = /^[a-f0-9]{24}$/;
const localReaders = { projects: () => readProjects(), ledger: () => readRunLedger() };

export async function readTaskLedgerSnapshot(projectId: string, taskId: string, read = localReaders) {
  if (hostedOffice()) throw new Error('Task and run reviews are available only in the local Hub terminal.');
  if (!entityId.test(projectId) || !entityId.test(taskId)) throw new Error('Supply the exact project and task IDs.');

  const projects = await read.projects();
  const task = projects.projects.find(project => project.id === projectId)?.tasks.find(task => task.id === taskId);
  if (!task) throw new Error('No saved project task matches this selection.');

  const ledger = await read.ledger();
  const confirmedProjects = await read.projects();
  const confirmedLedger = await read.ledger();
  if (projects.revision !== confirmedProjects.revision || ledger.revision !== confirmedLedger.revision) {
    throw new Error('The project journal or run ledger changed during the review. Run it again.');
  }
  return { projects, task, ledger };
}

export async function readTaskRunEvidence(projectId: string, taskId: string, read = localReaders) {
  const { projects, task, ledger } = await readTaskLedgerSnapshot(projectId, taskId, read);
  const lifecycle = new Map<string, Pick<LedgerState['outbox'][number], 'revision' | 'kind' | 'at'>>();
  for (const { runId, projectId: eventProject, taskId: eventTask, revision, kind, at } of ledger.outbox) {
    if (runId === null || eventProject !== projectId || eventTask !== taskId || !kind.startsWith('run.')) continue;
    const previous = lifecycle.get(runId);
    if (!previous || previous.revision < revision) lifecycle.set(runId, { revision, kind, at });
  }
  const runs = ledger.runs.filter(({ start }) => start.projectId === projectId && start.taskId === taskId)
    .map(({ start, state, artifactManifestRef }) => ({
      runId: start.runId,
      role: start.role,
      state,
      ledgerArtifactRef: artifactManifestRef ?? null,
      lastLifecycleEvent: lifecycle.get(start.runId) ?? null,
    }));

  return {
    version: 1, projectId, taskId, projectRevision: projects.revision, ledgerRevision: ledger.revision,
    task: { status: task.status, workState: taskWorkState(task), source: task.source ? 'secretary' : 'local' },
    activeRunId: runs.some(run => run.runId === ledger.activeRunId) ? ledger.activeRunId : null,
    runs,
  };
}
