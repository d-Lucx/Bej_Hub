import type {
  AgentMapLocation,
  AgentProfile,
  OfficeTask,
  RoomHeatmapEntry,
  RoomId,
} from './scene-types.ts';
import { SCHEMATIC_ROOMS } from './floorMapLayout.ts';
import { getFallbackAgentLocation } from './floorMapLayout.ts';

const ACTIVE_TASK_STATUSES = new Set<OfficeTask['status']>([
  'IN_PROGRESS',
  'IN_REVIEW',
  'ASSIGNED',
  'BLOCKED',
]);

export function computeRoomTaskHeatmap(
  agents: AgentProfile[],
  tasks: OfficeTask[],
  liveLocations: Partial<Record<AgentProfile['id'], AgentMapLocation>>,
  laptopOffline: boolean,
): RoomHeatmapEntry[] {
  const byRoom = new Map<
    RoomId,
    {
      presentNames: string[];
      workingNames: string[];
      workingCount: number;
      activeTasks: number;
      blockedOrWaiting: number;
      rawScore: number;
    }
  >();

  for (const room of SCHEMATIC_ROOMS) {
    byRoom.set(room.id, {
      presentNames: [],
      workingNames: [],
      workingCount: 0,
      activeTasks: 0,
      blockedOrWaiting: 0,
      rawScore: 0,
    });
  }

  for (const agent of agents) {
    if (!agent.linked || agent.paused || laptopOffline) continue;
    const isOffline = laptopOffline && agent.id !== 'dumbledore';
    const effectiveState = isOffline ? 'offline' : agent.visualState;
    const loc = liveLocations[agent.id] ?? getFallbackAgentLocation(agent, laptopOffline);
    const targetRoom: RoomId =
      loc.room !== 'corridor' ? loc.room : agent.workRoom;

    const bucket = byRoom.get(targetRoom);
    if (!bucket) continue;

    bucket.presentNames.push(agent.name);

    const agentActiveTasks = tasks.filter(
      (t) => t.assigneeId === agent.id && ACTIVE_TASK_STATUSES.has(t.status),
    );
    const hasBlockedTask = agentActiveTasks.some((t) => t.status === 'BLOCKED');

    if (
      effectiveState === 'working' ||
      effectiveState === 'handing_off' ||
      effectiveState === 'waiting_for_approval' ||
      agentActiveTasks.length > 0
    ) {
      bucket.workingCount += 1;
      bucket.workingNames.push(agent.name);
    }

    if (effectiveState === 'waiting_for_approval' || effectiveState === 'error' || hasBlockedTask) {
      bucket.blockedOrWaiting += 1;
    }

    bucket.activeTasks += agentActiveTasks.length;

    let agentWeight = 0;
    if (effectiveState === 'working') agentWeight += 1.6;
    else if (effectiveState === 'handing_off') agentWeight += 1.3;
    else if (effectiveState === 'waiting_for_approval') agentWeight += 1.1;
    else if (effectiveState === 'error') agentWeight += 0.9;

    agentWeight += agentActiveTasks.length * 1.4;
    if (agentActiveTasks.length && agent.workRoom === targetRoom && effectiveState !== 'offline') {
      agentWeight += 0.2;
    }
    bucket.rawScore += agentWeight;
  }

  let maxScore = 0;
  for (const bucket of byRoom.values()) {
    if (bucket.rawScore > maxScore) {
      maxScore = bucket.rawScore;
    }
  }
  const normalizer = Math.max(maxScore, 2.5);

  return SCHEMATIC_ROOMS.map((room) => {
    const bucket = byRoom.get(room.id)!;
    const intensity =
      bucket.rawScore <= 0 ? 0 : Math.min(1, Number((bucket.rawScore / normalizer).toFixed(3)));
    const heatTier: RoomHeatmapEntry['heatTier'] =
      intensity >= 0.8
        ? 'peak'
        : intensity >= 0.52
          ? 'high'
          : intensity >= 0.28
            ? 'moderate'
            : intensity > 0.05
              ? 'low'
              : 'idle';

    const names =
      bucket.workingNames.length > 0 ? bucket.workingNames : bucket.presentNames;

    return {
      roomId: room.id,
      roomName: room.shortName,
      floor: room.floor,
      centerX: room.centerX,
      centerZ: room.centerZ,
      elevationY: room.elevationY,
      width: room.width,
      depth: room.depth,
      workingAgentsCount: bucket.workingCount,
      presentAgentsCount: bucket.presentNames.length,
      activeTasksCount: bucket.activeTasks,
      blockedOrWaitingCount: bucket.blockedOrWaiting,
      concentrationScore: Number(bucket.rawScore.toFixed(2)),
      intensity,
      heatTier,
      topAgentNames: names.slice(0, 3),
    };
  });
}
