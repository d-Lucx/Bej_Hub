import { z } from 'zod';
import { isoDay } from './contracts.ts';
import { taskWorkState } from './task-work.ts';
import type { ProjectState, ProjectTask, ProjectWorkspace } from './project-contracts.ts';

export const TaskCoordination = z.object({
  assignee: z.enum(['owner', 'hermione', 'harry', 'cedric', 'dumbledore', 'ron', 'mcgonagall']).nullable(),
  plannedDate: isoDay.nullable(), dueDate: isoDay.nullable(),
  priority: z.enum(['urgent', 'high', 'normal', 'low']),
  dependencies: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(32)
    .refine(ids => new Set(ids).size === ids.length, 'List each prerequisite only once.'),
}).strict();
export type TaskCoordination = z.infer<typeof TaskCoordination>;

/** Graph validation is scoped to this project; imported source assignment has no authority here. */
export function validateTaskCoordination(project: ProjectWorkspace, taskId: string, coordination: TaskCoordination): string | undefined {
  if (coordination.dependencies.includes(taskId)) return 'A brief cannot depend on itself.';
  if (coordination.dependencies.some(id => !project.tasks.some(task => task.id === id))) return 'Every prerequisite must belong to the selected project.';
  const active = new Set<string>(), visited = new Set<string>();
  const cycles = (id: string): boolean => {
    if (active.has(id)) return true;
    if (visited.has(id)) return false;
    active.add(id);
    const dependencies = id === taskId ? coordination.dependencies : project.tasks.find(task => task.id === id)?.coordination?.dependencies ?? [];
    if (dependencies.some(cycles)) return true;
    active.delete(id); visited.add(id); return false;
  };
  if (project.tasks.some(task => cycles(task.id))) return 'This dependency would create a cycle. Remove the circular prerequisite.';
}

/** Owner completion alone satisfies a prerequisite. QA and source checkbox states do not. */
export function dependencyBlockers(project: ProjectWorkspace, task: ProjectTask): string[] {
  const visited = new Set<string>(), blockers: string[] = [];
  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const prerequisite = project.tasks.find(candidate => candidate.id === id);
    if (!prerequisite || taskWorkState(prerequisite) !== 'completed') blockers.push(id);
    // A completed intermediate brief cannot hide a reopened upstream prerequisite.
    for (const upstream of prerequisite?.coordination?.dependencies ?? []) visit(upstream);
  };
  for (const id of task.coordination?.dependencies ?? []) visit(id);
  return blockers;
}

/** Recompute on transitions and journal replay; preserve the optional legacy record shape. */
export function refreshDependencyBlockers(state: ProjectState): void {
  for (const project of state.projects) for (const task of project.tasks) {
    if (task.coordination) task.dependencyBlockers = dependencyBlockers(project, task);
    else delete task.dependencyBlockers;
  }
}

/** A change to scope or prerequisite evidence never resumes an earlier grant. */
export function invalidateCoordinationApprovals(project: ProjectWorkspace, taskId: string): void {
  const affected = new Set([taskId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const task of project.tasks) if (!affected.has(task.id) && task.coordination?.dependencies.some(id => affected.has(id))) {
      affected.add(task.id); changed = true;
    }
  }
  for (const task of project.tasks) if (affected.has(task.id) && task.executionApproval?.state === 'approved') task.executionApproval.state = 'invalidated';
}
