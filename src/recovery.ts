import type { Mission } from './contracts.ts';
export const RECOVERY_WAIT_MS = 15 * 60 * 1000;
export function recoverable(mission: Mission, activeId?: string, now = Date.now()) {
  return ['RUNNING','DELIVERING'].includes(mission.status) && activeId !== mission.id && now - Math.max(Date.parse(mission.events.at(-1)?.timestamp ?? mission.created_at),Date.parse(mission.recovery_claimed_at??mission.created_at)) >= RECOVERY_WAIT_MS;
}
export function safeReviewRestore(mission: Mission) { return mission.status === 'RUNNING' && !!mission.draft && !!mission.brief && !mission.delivery_started_at; }
