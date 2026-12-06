import type { TaskStatus } from '../../lib/hogwarts/office-types.ts';

export const taskStatusLabels: Record<TaskStatus, string> = {
  DRAFT: 'Draft', READY: 'Ready', ASSIGNED: 'Assigned', IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review', COMPLETED: 'Completed', BLOCKED: 'Blocked', CANCELLED: 'Cancelled',
};

export const taskStatusColors: Record<TaskStatus, string> = {
  DRAFT: '#9CA9BE', READY: '#DFC17D', ASSIGNED: '#B2A0D3', IN_PROGRESS: '#86BBF1',
  IN_REVIEW: '#F3B974', COMPLETED: '#84CAAD', BLOCKED: '#EE978B', CANCELLED: '#A7ACB5',
};
