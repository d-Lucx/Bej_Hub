import type { AssignmentMap } from '../../hogwarts/assignment-contracts.ts';
import type { SecretarySnapshot } from '../../hogwarts/contracts.ts';
import type { CastleDevelopmentActivity } from '../../hogwarts/castle-roster-status.ts';
import { castleHandoffAgents } from '../../hogwarts/castle-handoff.ts';
import type { OperatorSnapshot } from '../../hogwarts/operator-handler.ts';
import type { OfficeTask } from '../../lib/hogwarts/office-types.ts';
import { detectRoomProximityConflicts } from '../../lib/hogwarts/proximityConflicts.ts';
import { castleCast } from '../../scene/castle-cast.ts';
import { findCastlePortrait } from './character-roster.ts';

export type TodayRecords = { snapshot: SecretarySnapshot | null; message?: string | null; assignments?: AssignmentMap; outlookEnabled?: boolean };
export type OfficeMutation = (path: string, body: object, method?: 'POST' | 'DELETE') => Promise<boolean>;

export function castleDevelopmentCharacter(activity: CastleDevelopmentActivity | null) {
  if (!activity) return undefined;
  return activity.agentId === castleHandoffAgents.receiver ? 'harry' : findCastlePortrait(activity.agentId)?.id;
}

export function sceneRoster(operator: OperatorSnapshot | null, tasks: readonly OfficeTask[], activity: CastleDevelopmentActivity | null = null) {
  const workingCharacter = castleDevelopmentCharacter(activity);
  const byCharacter = new Map(operator?.roster.agents.map(agent => [findCastlePortrait(agent.agentId)?.id, agent]));
  return castleCast.map(character => {
    const agent = byCharacter.get(character.id);
    if (character.id === workingCharacter) {
      return { ...character, officeRole: agent?.role ?? character.officeRole, visualState: 'working', paused: false, linked: true } as const;
    }
    if (!agent) return character;
    const assigned = tasks.filter(task => task.assigneeId === character.id);
    const visualState = assigned.some(task => task.status === 'IN_PROGRESS' &&
      (task.projectId !== activity?.projectId || task.taskId !== activity?.taskId)) ? 'working'
      : assigned.some(task => task.status === 'BLOCKED') ? 'error'
      : assigned.some(task => task.status === 'IN_REVIEW') ? 'waiting_for_approval' : 'idle';
    return { ...character, officeRole: agent.role, visualState, paused: agent.status !== 'active', linked: true } as const;
  });
}

export function projectProximity(today: TodayRecords | null) {
  const snapshot = today?.snapshot;
  if (!snapshot?.plan) return [];
  return detectRoomProximityConflicts(snapshot.plan.tasks.flatMap(task => {
    const assignment = today?.assignments?.[task.id];
    const character = castleCast.find(agent => agent.id === assignment?.assignee);
    if (!character || !task.start || !task.end || assignment?.sourceIdentity !== task.sourceIdentity || assignment.secretaryInstanceId !== snapshot.secretaryInstanceId) return [];
    return [{ id: task.id, room: character.workRoom, date: snapshot.date, slot: `${task.start}–${task.end}` }];
  }));
}
