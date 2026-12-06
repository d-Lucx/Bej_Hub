import { isoDay, type SecretarySnapshot } from './contracts.ts';
import type { AssignmentMap } from './assignment-contracts.ts';
import type { ProjectState } from './project-contracts.ts';
import { taskWorkState } from './task-work.ts';
import { projectAttention } from './attention.ts';

/** Read-only linkage. Source, assignment, QA, outcome and run authority remain distinct. */
export function taskLifecycle(state: ProjectState, snapshot: SecretarySnapshot | null, assignments: AssignmentMap) {
  return state.projects.flatMap(project => project.tasks.map(task => {
    const source = task.source;
    const candidates = source && snapshot?.secretaryInstanceId === source.secretaryInstanceId
      ? snapshot.plan?.tasks.filter(item => item.sourceIdentity === source.sourceIdentity) ?? [] : [];
    const sourceState = !source ? 'not_imported' : !snapshot ? 'unavailable' : candidates.length > 1 ? 'ambiguous' : candidates.length === 1 ? 'matched' : 'not_in_selected_plan';
    const matched = sourceState === 'matched' ? candidates[0] : undefined;
    const assignment = matched && Object.values(assignments).find(item => item.secretaryInstanceId === source!.secretaryInstanceId && item.sourceIdentity === source!.sourceIdentity);
    const development = task.development.at(-1);
    const review = task.reviews.at(-1);
    return {
      projectId: project.id, projectName: project.name, taskId: task.id, title: task.title,
      workState: taskWorkState(task), qaState: task.status,
      projectAssignee: task.coordination?.assignee ?? null,
      sourceState, sourceAssignee: matched ? assignment?.assignee ?? null : undefined,
      sourceAssignmentVersion: assignment?.version,
      sourceTaskId: matched?.id,
      developmentRevision: development?.revision ?? 0, evidenceRecorded: !!development,
      reviewedRevision: review?.revision ?? null, reviewOutcome: review?.outcome ?? null,
      reminders: matched ? snapshot!.plan!.reminders.filter(item => item.taskId === matched.id).map(item => ({ channel: item.channel, state: item.state, originPlanId: item.originPlanId })) : [],
      actualRun: null, execution: 'unavailable' as const,
    };
  }));
}

type BriefItem = { id: string; title: string; projectId?: string; taskId?: string; dueDate?: string; plannedDate?: string; priority?: 'urgent'|'high'|'normal'|'low' };
type Conflict = { kind: 'overlap' | 'invalid_interval' | 'unknown_interval' | 'capacity' | 'duplicate_identity' | 'deadline_mismatch'; message: string };
const clockMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));

/** A deterministic proposal over saved records. Never scans sources or changes a plan. */
export function officeBriefing(state: ProjectState, snapshot: SecretarySnapshot | null, assignments: AssignmentMap, day: string) {
  if (!isoDay.safeParse(day).success) throw new Error('Choose a valid briefing date.');
  const lifecycle = taskLifecycle(state, snapshot?.date === day ? snapshot : null, assignments);
  const completed: BriefItem[] = [], cancelled: BriefItem[] = [], blocked: BriefItem[] = [];
  const overdue: BriefItem[] = [], dueToday: BriefItem[] = [], carryover: BriefItem[] = [];
  const dependencies: (BriefItem & { blockers: { taskId: string; title: string }[] })[] = [];
  const conflicts: Conflict[] = [];
  const coveredSourceDeadlines = new Set<string>();
  for (const project of state.projects) for (const task of project.tasks) {
    const work = taskWorkState(task);
    const coord = task.coordination;
    const link = lifecycle.find(item => item.projectId === project.id && item.taskId === task.id);
    const source = snapshot?.date === day && link?.sourceState === 'matched' ? snapshot.plan?.tasks.find(item => item.id === link.sourceTaskId) : undefined;
    const dueDate = coord?.dueDate ?? source?.dueDate;
    const item = { id: `${project.id}:${task.id}`, projectId: project.id, taskId: task.id, title: task.title, ...(dueDate ? { dueDate } : {}), ...(coord?.plannedDate ? { plannedDate: coord.plannedDate } : {}), ...(coord?.priority || source?.priority ? { priority: coord?.priority ?? source?.priority } : {}) };
    if (work === 'completed') { completed.push(item); continue; }
    if (work === 'cancelled') { cancelled.push(item); continue; }
    if (work === 'blocked') blocked.push(item);
    if (dueDate && dueDate < day) overdue.push(item);
    if (dueDate === day) dueToday.push(item);
    if (source?.dueDate && dueDate === source.dueDate) coveredSourceDeadlines.add(source.id);
    if (source?.dueDate && coord?.dueDate && source.dueDate !== coord.dueDate) conflicts.push({ kind: 'deadline_mismatch', message: `${task.title}: the project due date differs from the selected source task. Review both dates; neither has been changed.` });
    if (coord?.plannedDate && coord.plannedDate < day) carryover.push(item);
    if (task.dependencyBlockers?.length) dependencies.push({ ...item, blockers: task.dependencyBlockers.map(id => ({ taskId: id, title: project.tasks.find(other => other.id === id)?.title ?? 'Unavailable prerequisite' })) });
  }
  const selectedPlan = snapshot?.date === day ? snapshot.plan : null;
  const unscheduled: BriefItem[] = [];
  if (selectedPlan) {
    const intervals: { start: number; end: number; title: string }[] = [];
    const identities = new Set<string>();
    let scheduledMinutes = 0;
    let unknownEstimates = false;
    for (const task of selectedPlan.tasks) {
      const item = { id: `source:${task.id}`, title: task.title, ...(task.dueDate ? { dueDate: task.dueDate } : {}), ...(task.priority ? { priority: task.priority } : {}) };
      if (!coveredSourceDeadlines.has(task.id)) {
        if (task.dueDate && task.dueDate < day) overdue.push(item);
        if (task.dueDate === day) dueToday.push(item);
      }
      if (identities.has(task.sourceIdentity)) conflicts.push({ kind: 'duplicate_identity', message: 'The saved plan repeats a source identity. Review it in Secretary before using a linked assignment.' });
      identities.add(task.sourceIdentity);
      if (task.placement === 'unscheduled') { unscheduled.push(item); continue; }
      if (task.minutes === null) unknownEstimates = true;
      else scheduledMinutes += task.minutes;
      if (!task.start || !task.end) { conflicts.push({ kind: 'unknown_interval', message: `${task.title}: saved schedule times are missing.` }); continue; }
      const start = clockMinutes(task.start), end = clockMinutes(task.end);
      if (end <= start) { conflicts.push({ kind: 'invalid_interval', message: `${task.title}: saved end time is not after its start.` }); continue; }
      for (const previous of intervals) if (start < previous.end && previous.start < end) conflicts.push({ kind: 'overlap', message: `${previous.title} overlaps ${task.title} in the saved plan.` });
      intervals.push({ start, end, title: task.title });
    }
    if (selectedPlan.capacity != null && scheduledMinutes > selectedPlan.capacity) conflicts.push({ kind: 'capacity', message: 'Scheduled estimates exceed the saved plan capacity. Review the draft in Secretary.' });
    if (unknownEstimates && selectedPlan.capacity != null) conflicts.push({ kind: 'unknown_interval', message: 'Some saved estimates are unknown; capacity cannot be fully verified.' });
  }
  const ranks = { urgent: 0, high: 1, normal: 2, low: 3 };
  const sort = (items: BriefItem[]) => items.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || (a.priority ? ranks[a.priority] : 4) - (b.priority ? ranks[b.priority] : 4) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const attention = projectAttention(state);
  return {
    day, timezone: 'Asia/Manila' as const,
    planState: snapshot?.date !== day ? 'unavailable' : selectedPlan ? 'saved' : 'empty',
    sourceFreshness: snapshot?.date === day ? snapshot.sourceFreshness : null,
    completed: sort(completed), cancelled: sort(cancelled), blocked: sort(blocked),
    overdue: sort(overdue), dueToday: sort(dueToday), carryover: sort(carryover), dependencies,
    unscheduled, conflicts, lifecycle,
    decisions: attention.items.filter(item => item.kind !== 'runtime_pending'),
  };
}
