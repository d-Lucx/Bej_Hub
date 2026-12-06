import { z } from 'zod';
import type { Mission } from './contracts.ts';
import { listMissions } from './mission-store.ts';
import { cloudEnabled, rpc } from './cloud-store.ts';
import { reviewKey } from './review-state.ts';
export const HistoryQuery = z.object({ q: z.string().trim().max(200).default(''), status: z.enum(['','RUNNING','COMPLETED','FAILED','WAITING_CLARIFICATION','WAITING_APPROVAL','REJECTED','DELIVERING']).default(''), page: z.coerce.number().int().min(1).max(100000).default(1), pageSize: z.coerce.number().int().min(5).max(50).default(10) });
export type HistoryQuery = z.infer<typeof HistoryQuery>;
export function historyItem(mission:Mission) { const {id,prompt,status,mode,created_at,tokens_used}=mission;return{id,prompt,status,mode,created_at,tokens_used}; }
export function missionView(mission: Mission) {
  const { brief, events, ...rest } = mission;
  return { ...rest, review_key: reviewKey(mission), clarification_question: brief?.clarification_question, retry_sources: mission.source_text ?? brief?.supplied_text, source_kind: brief?.source_kind,
    evidence: brief ? { text: brief.text, source_kind: brief.source_kind, alignment: brief.alignment, sources: brief.sources.filter(source => { try { return new URL(source.url).protocol === 'https:'; } catch { return false; } }) } : undefined,
    events: events.map(({ payload, ...event }) => event) };
}
export function historyPage(missions: Mission[], input: unknown) {
  const query = HistoryQuery.parse(input); const text = query.q.toLowerCase();
  const filtered = missions.filter(mission => (!query.status || mission.status === query.status) && (!text || [mission.id,mission.prompt,mission.draft?.title,mission.draft?.body].join(' ').toLowerCase().includes(text))).sort((a,b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  const total = filtered.length; const pages = Math.max(1, Math.ceil(total / query.pageSize)); const page = Math.min(query.page,pages);
  return { items: filtered.slice((page-1)*query.pageSize,page*query.pageSize).map(historyItem), total, pages, page, pageSize: query.pageSize };
}
export async function readHistory(input: unknown, directory = 'data/missions') {
  const query = HistoryQuery.parse(input);
  if (cloudEnabled() && directory === 'data/missions') {
    const result = await rpc<{ items: Mission[]; total: number; pages: number; page: number; pageSize: number }>('studio_history', { p_search: query.q, p_status: query.status, p_page: query.page, p_size: query.pageSize });
    return { ...result, items: result.items.map(historyItem) };
  }
  return historyPage(await listMissions(directory),query);
}
