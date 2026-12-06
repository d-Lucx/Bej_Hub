import type { RoomId } from './floor-map-layout.ts';
import type { TaskPriority, TaskStatus } from './office-types.ts';

interface LocatedTask {
  room: RoomId | null;
  status: TaskStatus;
  priority: TaskPriority | null;
}

export interface RoomHeatmapEntry {
  room: RoomId;
  activeTasksCount: number;
  blockedOrWaitingCount: number;
  intensity: number;
}

const weight = { urgent: 4, high: 3, normal: 2, low: 1 };

export function computeRoomTaskHeatmap(tasks: readonly LocatedTask[]): RoomHeatmapEntry[] {
  const rooms = new Map<RoomId, RoomHeatmapEntry>();
  for (const task of tasks) {
    if (!task.room || task.status === 'COMPLETED' || task.status === 'CANCELLED' || task.status === 'DRAFT') continue;
    const row = rooms.get(task.room) ?? { room: task.room, activeTasksCount: 0, blockedOrWaitingCount: 0, intensity: 0 };
    row.activeTasksCount++;
    if (task.status === 'BLOCKED' || task.status === 'IN_REVIEW') row.blockedOrWaitingCount++;
    row.intensity = Math.min(1, row.intensity + (task.priority ? weight[task.priority] : 1) / 16);
    rooms.set(task.room, row);
  }
  return [...rooms.values()];
}
