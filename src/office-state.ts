import type { Mission, Role, State } from './contracts.ts';
import { readBotStatus } from './bot-status.ts';
import { listMissions } from './mission-store.ts';
import { listQueue } from './queue-store.ts';
import { cloudEnabled } from './cloud-store.ts';
import { reviewKey } from './review-state.ts';
import { missionView } from './history.ts';
import { recoverable, safeReviewRestore, RECOVERY_WAIT_MS } from './recovery.ts';
import { rpc } from './cloud-store.ts';

export const team = [
  { id: 'manager' as Role, name: 'Bej Manager', role: 'Plans & coordinates', color: '#bb764c', x: 235, y: 260 },
  { id: 'researcher' as Role, name: 'Research Bot', role: 'Finds the useful details', color: '#658e72', x: 480, y: 260 },
  { id: 'writer' as Role, name: 'Writer Bot', role: 'Gives ideas a voice', color: '#7981af', x: 725, y: 260 },
];
export function projectOffice(missions: Mission[], queued: any[] = []) {
  const sorted = [...missions].sort((a, b) => (b.events.at(-1)?.timestamp ?? b.created_at).localeCompare(a.events.at(-1)?.timestamp ?? a.created_at));
  const latest = sorted[0];
  // A crashed process cannot keep an agent visibly working forever.
  const lastTime = latest?.events.at(-1)?.timestamp || latest?.created_at;
  const stale = latest?.status === 'RUNNING' && Date.now() - Date.parse(lastTime!) > 15 * 60 * 1000;
  const agents = team.map(agent => {
    const event = latest?.events.filter(event => event.agent_id === agent.id).at(-1);
    const pending = latest?.status === 'WAITING_APPROVAL' && agent.id === 'writer' ? 'WAITING_APPROVAL' : latest?.status === 'WAITING_CLARIFICATION' && agent.id === 'researcher' ? 'WAITING_CLARIFICATION' : undefined;
    const state: State = pending ?? (latest?.status === 'RUNNING' && !stale ? event?.next_state ?? 'IDLE' : latest?.status === 'FAILED' && agent.id === 'manager' ? 'BLOCKED' : 'IDLE');
    return { ...agent, state, speech: stale ? 'Previous mission interrupted. Check the bot terminal.' : event?.speech_bubble || 'Ready when you are.', events: latest?.events.filter(event => event.agent_id === agent.id).map(({ payload, ...event }) => event) ?? [] };
  });
  const summary = missionView;
  const handoffs = sorted.flatMap(mission => mission.events.flatMap((event, index) => event.next_state === 'HANDOFF' && event.target_agent ? [{ key: `${mission.id}:${index}`, mission_id: mission.id, agent_id: event.agent_id, target_agent: event.target_agent, timestamp: event.timestamp }] : [])).sort((a, b) => a.timestamp.localeCompare(b.timestamp)).slice(-100);
  return { agents, handoffs, missions: sorted.slice(0, 20).map(summary), pending: sorted.filter(mission => mission.status === 'WAITING_APPROVAL' || mission.status === 'WAITING_CLARIFICATION').map(summary), queued, tokens: sorted.reduce((sum, mission) => sum + mission.tokens_used, 0), stale: !!stale, active: latest?.status === 'RUNNING' && !stale, sync: 'local', now: new Date().toISOString() };
}
export async function readOffice(directories: {missions?:string;queue?:string;status?:string} = {}) {
  const cloud = cloudEnabled() && !Object.keys(directories).length;
  const [snapshot,bot] = await Promise.all([cloud ? rpc<{missions:Mission[];queue:import('./queue-store.ts').QueueEntry[];tokens:number;total:number}>('studio_dashboard',{}) : Promise.all([listMissions(directories.missions),listQueue(directories.queue)]).then(([missions,rows])=>({missions,queue:rows.map(row=>row.entry),tokens:missions.reduce((sum,m)=>sum+m.tokens_used,0),total:missions.length})),readBotStatus(directories.status)]);
  const missions = snapshot.missions;
  const queued = snapshot.queue.filter(entry=>['QUEUED','RUNNING'].includes(entry.status)).map(entry => ({ ...entry, prompt: entry.action ? `${({approve:'Approval',reject:'Rejection',clarify:'Clarification',edit:'Draft edit',revise:'Draft revision',restore_review:'Restore draft',close:'Close interrupted mission',confirm_delivered:'Confirm delivery',close_queue:'Close interrupted request'} as Record<string,string>)[entry.action]} · ${missions.find(m=>m.id===entry.review_id)?.draft?.title ?? 'Saved mission'}` : entry.prompt }));
  const recovery = missions.filter(mission=>recoverable(mission,bot.activeMission) && (!mission.worker_session || mission.worker_session!==bot.workerSession)).map(mission=>({...missionView(mission),canRestore:safeReviewRestore(mission)}));
  const interruptedQueue = queued.filter(entry=>entry.status==='RUNNING' && (!entry.worker_session || entry.worker_session!==bot.workerSession) && entry.mission_id!==bot.activeMission && Date.now()-Date.parse(entry.claimed_at ?? entry.created_at)>=RECOVERY_WAIT_MS);
  const view = projectOffice(missions,queued);
  return { ...view, tokens:snapshot.tokens, missionCount:snapshot.total, queuedCount:queued.filter(entry=>entry.status==='QUEUED').length, recovery, interruptedQueue, sync:cloud?'supabase':'local', bot };
}
