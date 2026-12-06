import { mkdir } from 'node:fs/promises';
import type { Studio } from './studio.js';
import { transitionQueue, listQueue } from './queue-store.js';
import { randomUUID } from 'node:crypto';
import { RECOVERY_WAIT_MS } from './recovery.ts';

export function startWebQueue(studio: Studio) {
  let reading = false;
  const tick = async () => {
    if (reading || studio.busy) return;
    reading = true;
    try {
      await mkdir('data/queue', { recursive: true });
      const rows = await listQueue();
      for (const { path, entry } of rows) {
        if (studio.busy) break;
        if (entry.status !== 'QUEUED') continue;
        if (Date.now() - Date.parse(entry.created_at) > 60 * 60 * 1000) {
          await transitionQueue(path, 'QUEUED', 'EXPIRED', { error: 'This request waited over an hour. Submit it again if still needed.' });
        } else {
          const missionId = entry.action ? entry.review_id : randomUUID();
          const claimed = await transitionQueue(path, 'QUEUED', 'RUNNING', { mission_id: missionId, worker_session: studio.workerId, claimed_at: new Date().toISOString() });
          if (!claimed) continue;
          // Discord can reserve the studio while the file claim is awaiting IO.
          if (studio.busy) { await transitionQueue(path, 'RUNNING', 'QUEUED'); break; }
          try {
            if (entry.action === 'close_queue') {
              const target = rows.find(row => row.entry.id === entry.review_id);
              if (!target || target.entry.worker_session === studio.workerId || target.entry.status !== 'RUNNING' || Date.now() - Date.parse(target.entry.claimed_at ?? target.entry.created_at) < RECOVERY_WAIT_MS) throw new Error('Queue item is not interrupted.');
              if (!await transitionQueue(target.path, 'RUNNING', 'FAILED', { error: 'Interrupted queue item closed by owner. Inspect mission history before retrying.' })) throw new Error('Queue changed.');
              await transitionQueue(path, 'RUNNING', 'COMPLETED'); break;
            }
            const mission = entry.action && entry.review_id
              ? ['restore_review','close','confirm_delivered'].includes(entry.action)
                ? await studio.recover(entry.review_id, entry.action as 'restore_review' | 'close' | 'confirm_delivered', 'web-office', entry.review_key!)
                : await studio.respond(entry.review_id, entry.action as 'approve' | 'reject' | 'clarify' | 'edit' | 'revise', 'web-office', entry.response, entry.review_key, entry.edited_draft)
              : await studio.run(entry.prompt, 'web-office', entry.sources, { id: missionId, brand: entry.brand });
            const status = mission.status === 'DELIVERING' ? 'FAILED' : mission.status;
            await transitionQueue(path, 'RUNNING', status, { mission_id: mission.id, error: mission.status === 'FAILED' ? 'Mission failed. Open Mission history for details.' : undefined });
          } catch { await transitionQueue(path, 'RUNNING', 'FAILED', { error: 'Could not run this request. Check the bot terminal.' }); }
        }
        break;
      }
    } catch { console.error('Office queue could not be read. Check local data permissions.'); }
    finally { reading = false; }
  };
  const timer = setInterval(() => { void tick(); }, 1500);
  return () => clearInterval(timer);
}
