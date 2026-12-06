import { checkStoredBinding } from './execution-binding.ts';
import { ExecutionInputManifestSchema } from './execution-input-contracts.ts';
import { approvalReadiness } from './execution-policy.ts';
import { dependencyBlockers } from './project-coordination.ts';
import type { ProjectState } from './project-contracts.ts';
import { ledgerDigest, type LedgerState } from './run-ledger-contracts.ts';
import { readTaskLedgerSnapshot } from './task-run-evidence.ts';

/** Review a potential queue intent against saved scope only. Native admission still verifies live inputs and authority. */
export function reviewQueueTask(projects: ProjectState, ledger: LedgerState, projectId: string, taskId: string, now = new Date()) {
  const project = projects.projects.find(project => project.id === projectId);
  const task = project?.tasks.find(task => task.id === taskId);
  if (!project || !task) throw new Error('No saved project task matches this selection.');

  const unresolvedPrerequisites = dependencyBlockers(project, task);
  const { reasons: blockers } = approvalReadiness({ ...task, dependencyBlockers: unresolvedPrerequisites }, now);
  const approval = task.executionApproval;
  const manifest = approval?.inputManifest;
  if (approval?.version !== 2 || !manifest || !ExecutionInputManifestSchema.safeParse(manifest).success) {
    blockers.push('A content-bound input approval is required.');
  } else {
    try {
      if (approval.projectId !== projectId || approval.taskId !== taskId) throw new Error('Wrong approval scope.');
      checkStoredBinding(projects, projectId, taskId, approval.policy, manifest.digest, manifest);
    } catch {
      blockers.push('The approved input scope no longer matches the saved task.');
    }
  }

  const runs = ledger.runs.filter(({ start }) => start.projectId === projectId && start.taskId === taskId);
  if (approval && runs.some(({ start }) => start.approvalId === approval.approvalId)) {
    blockers.push('This execution approval was already used.');
  }
  const active = ledger.runs.find(({ start }) => start.runId === ledger.activeRunId);
  const worker = ledger.activeRunId === null ? 'unreserved' : active?.state === 'unknown' ? 'uncertain' : 'reserved';
  if (worker === 'uncertain') blockers.push('Review the uncertain worker reservation first.');

  const base = { version: 1 as const, projectId, taskId, projectRevision: projects.revision, ledgerRevision: ledger.revision };
  const lastRun = runs.at(-1);
  const result = { ...base, worker, unresolvedPrerequisites, blockers,
    lastRun: lastRun ? { runId: lastRun.start.runId, state: lastRun.state } : null };
  if (blockers.length || !approval || !manifest) return { ...result, state: 'blocked', intent: null } as const;

  const intent = { ...base, approvalId: approval.approvalId, approvalDigest: ledgerDigest(approval),
    inputManifestDigest: manifest.digest, expiresAt: approval.expiresAt };
  return { ...result, state: 'reviewable', intent: { ...intent, digest: ledgerDigest(intent) } } as const;
}

export async function readQueueReview(projectId: string, taskId: string) {
  const { projects, ledger } = await readTaskLedgerSnapshot(projectId, taskId);
  return reviewQueueTask(projects, ledger, projectId, taskId);
}
