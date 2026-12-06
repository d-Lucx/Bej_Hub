import type { OfficeTask, TaskStatus } from './office-types.ts';
import { getManilaDateKey, isOverdueInManila } from './task-triage.ts';

export { getManilaDateKey } from './task-triage.ts';

interface DailySummaryInput {
  at: Date;
  tasks: readonly Pick<OfficeTask, 'status' | 'dueDate'>[];
  runTotals: { reportedTokens: number | null; reportedCostUsd: number | null } | null;
}

/** Preview derived from a caller-scoped task snapshot and recorded run totals. */
export function buildDailySummaryReport({ at, tasks, runTotals }: DailySummaryInput) {
  const counts = new Map<TaskStatus, number>();
  let overdue = 0;
  for (const task of tasks) {
    counts.set(task.status, (counts.get(task.status) ?? 0) + 1);
    if (isOverdueInManila(task.dueDate, task.status, at)) overdue++;
  }
  const tokens = runTotals?.reportedTokens;
  const cost = runTotals?.reportedCostUsd;
  const usage = tokens == null ? 'unknown' : `${tokens} reported tokens`;
  const costLabel = cost == null ? 'unknown' : `${cost} USD reported`;
  return [
    `# Daily office summary — ${getManilaDateKey(at)} (Asia/Manila)`,
    '',
    `Tasks in selected snapshot: ${tasks.length}`,
    ...[...counts].sort(([a], [b]) => a.localeCompare(b)).map(([status, count]) => `- ${status}: ${count}`),
    `Overdue: ${overdue}`,
    `Usage: ${usage}`,
    `Cost: ${costLabel}`,
  ].join('\n');
}
