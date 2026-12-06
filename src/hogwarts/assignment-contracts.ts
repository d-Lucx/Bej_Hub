import { z } from 'zod';
import { isoDay } from './contracts.ts';
import type { SecretarySnapshot } from './contracts.ts';

const identifier = z.string().min(1).max(256);
export const Assignee = z.enum(['owner', 'hermione', 'harry', 'cedric']).nullable();
export const AssignmentCommand = z.object({
  date: isoDay,
  snapshotVersion: identifier,
  secretaryInstanceId: identifier,
  taskId: identifier,
  sourceIdentity: identifier,
  assignee: Assignee,
  expectedVersion: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
}).strict();
export const Assignment = z.object({
  taskKey: z.string().regex(/^[a-f0-9]{64}$/),
  secretaryInstanceId: identifier,
  sourceIdentity: identifier,
  assignee: Assignee,
  version: z.number().int().positive(),
  updatedAt: z.iso.datetime(),
  execution: z.literal('unavailable'),
}).strict();
export type AssignmentRecord = z.infer<typeof Assignment>;
export type AssignCommand = z.infer<typeof AssignmentCommand>;
export type AssignmentMap = Record<string, AssignmentRecord>;
export const assigneeNames = { owner: 'You', hermione: 'Hermione · Research', harry: 'Harry · Development', cedric: 'Cedric · QA' };

/** A poll started before a save cannot regress that task to an older version. */
export function mergeAssignments(current: AssignmentMap, incoming: AssignmentMap, snapshot?: SecretarySnapshot | null): AssignmentMap {
  const result: AssignmentMap = {};
  for (const [id, next] of Object.entries(incoming)) {
    const previous = current[id];
    result[id] = previous?.taskKey === next.taskKey && previous.version > next.version ? previous : next;
  }
  // A poll from before the first save has no entry, so merge against explicit task membership.
  for (const task of snapshot?.plan?.tasks ?? []) {
    const previous = current[task.id];
    if (!result[task.id] && previous?.secretaryInstanceId === snapshot!.secretaryInstanceId && previous.sourceIdentity === task.sourceIdentity) result[task.id] = previous;
  }
  return result;
}
