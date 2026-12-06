/** Owner coordination state is independent of development/QA and source completion. */
export const taskWorkStates = ['open', 'blocked', 'cancelled', 'completed'] as const;
export type TaskWorkState = typeof taskWorkStates[number];
export type TaskWorkRecord = {
  from: TaskWorkState;
  to: TaskWorkState;
  note: string;
  actor: 'owner';
  developmentRevision: number;
  recordedAt: string;
};
export const taskWorkLabels: Record<TaskWorkState, string> = {
  open: 'Open', blocked: 'Blocked', cancelled: 'Cancelled', completed: 'Owner completed',
};
const transitions: Record<TaskWorkState, readonly TaskWorkState[]> = {
  open: ['blocked', 'cancelled', 'completed'], blocked: ['open', 'cancelled'],
  cancelled: ['open'], completed: ['open'],
};
export function taskWorkState(task: { workState?: TaskWorkState }): TaskWorkState {
  return task.workState ?? 'open';
}
export function taskWorkActions(task: { workState?: TaskWorkState }): readonly TaskWorkState[] {
  return transitions[taskWorkState(task)];
}
