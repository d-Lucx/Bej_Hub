import type { OfficeActivitySnapshot } from '../../hogwarts/office-activity.ts';
import type { OperatorSnapshot } from '../../hogwarts/operator-handler.ts';
import type { TodayRecords } from './castle-office-data.ts';
import type { CharacterId, AgentMapLocation } from '../../scene/scene-types.ts';
import type { RoomOccupancySample } from '../../lib/hogwarts/roomOccupancy.ts';
import { castleRooms } from '../../lib/hogwarts/floor-map-layout.ts';

export function officeBriefing(today: TodayRecords | null, activity: OfficeActivitySnapshot | null,
  operator: OperatorSnapshot | null, admissions: number | null) {
  if (!activity) return null;
  const plan = today?.snapshot;
  const secretary = plan ? plan.plan ? 'Secretary synced · ' + plan.plan.tasks.length +
    (plan.plan.tasks.length === 1 ? ' task' : ' tasks') + ' for ' + plan.date : 'Secretary synced · No saved plan for ' + plan.date
    : 'Secretary unavailable';
  const count = activity.inbox.length + (operator?.qaInbox?.filter(item=>!item.acknowledged).length ?? 0) + (admissions ?? 0);
  const partial = operator?.qaInbox == null || admissions === null;
  return { secretary, count, summary: (count ? count + (count === 1 ? ' item' : ' items') + ' waiting in Ask Me' :
    partial ? 'Check Ask Me' : 'Ask Me is clear') + (partial ? ' · Some reviews unavailable' : '') };
}

export type Locations = Partial<Record<CharacterId, AgentMapLocation>>;
export function sceneOccupancy(locations: Locations, now: Date): RoomOccupancySample[] {
  const counts = new Map<string,number>();
  for (const [id,position] of Object.entries(locations)) {
    if (!position || id === 'sorting_hat' || id === 'hedwig') continue;
    counts.set(position.room,(counts.get(position.room) ?? 0)+1);
  }
  const at = now.toISOString();
  return castleRooms.map(({id})=>({room:id,source:'simulated',value:counts.get(id) ?? 0,at}));
}
