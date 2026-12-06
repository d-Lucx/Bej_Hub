import { z } from 'zod';
import { isoDay } from '../../hogwarts/contracts.ts';
import type { OfficeTask, TaskComment, TaskPriority, TaskStatus } from './office-types.ts';

const tag = z.string().max(100).transform(normalizeTag)
  .pipe(z.string().regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{0,31}$/u));
export const TaskTriagePatch = z.object({
  priority: z.enum(['urgent', 'high', 'normal', 'low']).nullable().optional(),
  addTags: z.array(tag).max(16).optional(),
  removeTags: z.array(tag).max(16).optional(),
}).strict().refine(patch => patch.priority !== undefined || !!patch.addTags?.length || !!patch.removeTags?.length);
export type TaskTriagePatch = z.infer<typeof TaskTriagePatch>;

export interface TaskTriage {
  priority?: TaskPriority;
  tags?: string[];
  comments?: TaskComment[];
}

export interface TaskMacro {
  id: string;
  name: string;
  patch: TaskTriagePatch;
  createdAt: string;
  runCount: number;
  lastRunAt?: string;
}

function normalizeTag(value: string) {
  return value.trim().replace(/^#/, '').toLowerCase().normalize('NFC');
}

export function applyTaskTriagePatch(current: TaskTriage | undefined, patch: TaskTriagePatch) {
  const triage = { ...current };
  const tags = new Set(triage.tags);
  for (const remove of patch.removeTags ?? []) tags.delete(remove);
  for (const add of patch.addTags ?? []) tags.add(add);
  if (tags.size > 16) return null;
  if (patch.priority === null) delete triage.priority;
  else if (patch.priority !== undefined) triage.priority = patch.priority;
  if (patch.addTags || patch.removeTags) triage.tags = [...tags];
  return triage;
}

type FilterTask = Pick<OfficeTask, 'title' | 'project' | 'status' | 'tags'>;
interface TaskFilters {
  keyword?: string;
  statuses?: readonly TaskStatus[];
  includeTags?: readonly string[];
  excludeTags?: readonly string[];
}

export function filterTasks<T extends FilterTask>(tasks: readonly T[], filters: TaskFilters) {
  const words = filters.keyword?.toLowerCase().trim().split(/\s+/).filter(Boolean) ?? [];
  return tasks.filter(task => {
    const search = `${task.title} ${task.project}`.toLowerCase();
    const tags = new Set(task.tags.map(normalizeTag));
    return (!filters.statuses?.length || filters.statuses.includes(task.status)) &&
      words.every(word => word.startsWith('#') ? tags.has(normalizeTag(word)) : search.includes(word)) &&
      (filters.includeTags ?? []).every(value => tags.has(normalizeTag(value))) &&
      !(filters.excludeTags ?? []).some(value => tags.has(normalizeTag(value)));
  });
}

export function tagSuggestions(tasks: readonly Pick<FilterTask, 'tags'>[], prefix: string) {
  return [...new Set(tasks.flatMap(task => task.tags.map(normalizeTag)))]
    .filter(value => value.startsWith(normalizeTag(prefix))).sort();
}

const manilaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' });

export function getManilaDateKey(now = new Date()) {
  const parts = manilaDay.formatToParts(now);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

export function isOverdueInManila(dueDate: string | null, status: TaskStatus, now = new Date()) {
  return !!dueDate && isoDay.safeParse(dueDate).success && status !== 'COMPLETED' && status !== 'CANCELLED' && dueDate < getManilaDateKey(now);
}
