import { readMission } from '../../../src/mission-store.ts';
import { officeAccess } from '../../../src/web-auth.ts';
import { currentReview } from '../../../src/review-state.ts';
import { recoverable, safeReviewRestore, RECOVERY_WAIT_MS } from '../../../src/recovery.ts';
import { readBotStatus } from '../../../src/bot-status.ts';
import { listQueue } from '../../../src/queue-store.ts';
import { enqueueReview, ReviewInput } from '../../../src/queue-store.ts';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  const access = await officeAccess(request, true);
  if (access.error) return access.error;
  try { return access.finish!(await review(request)); }
  catch { return access.finish!(Response.json({ error: 'Review storage is temporarily unavailable.' }, { status: 503 })); }
}
async function review(request: Request) {
  const raw = await request.text();
  if (raw.length > 20000) return Response.json({ error: 'Review response is too long.' }, { status: 413 });
  let body;
  try { body = JSON.parse(raw); } catch { return Response.json({ error: 'Invalid request.' }, { status: 400 }); }
  const parsed = ReviewInput.safeParse(body);
  if (!parsed.success) return Response.json({ error: 'Choose a valid review action and provide a clarification if needed.' }, { status: 400 });
  if (parsed.data.action === 'close_queue') {
    const [rows,bot] = await Promise.all([listQueue(),readBotStatus()]); const target = rows.find(row => row.entry.id === parsed.data.id)?.entry;
    if (!target || target.status !== 'RUNNING' || target.worker_session && target.worker_session === bot.workerSession || target.mission_id && target.mission_id === bot.activeMission || Date.now()-Date.parse(target.claimed_at ?? target.created_at)<RECOVERY_WAIT_MS) return Response.json({ error: 'This queue item is not interrupted.' },{status:409});
    const entry = await enqueueReview(parsed.data); return Response.json({ id:entry.id,message:'Recovery request queued. No work will be resent.' },{status:202});
  }
  let mission;
  try { mission = await readMission(parsed.data.id); } catch { return Response.json({ error: 'Mission not found or storage unavailable.' }, { status: 404 }); }
  if (['restore_review','close','confirm_delivered'].includes(parsed.data.action)) {
    const bot = await readBotStatus();
    if (!recoverable(mission,bot.activeMission) || mission.worker_session && mission.worker_session === bot.workerSession || parsed.data.action === 'restore_review' && !safeReviewRestore(mission) || parsed.data.action === 'confirm_delivered' && mission.status !== 'DELIVERING') return Response.json({error:'Recovery is not available for this mission.'},{status:409});
  } else if (!currentReview(mission, parsed.data.action, parsed.data.key)) return Response.json({ error: 'The mission state has changed. Refresh and review it again.' }, { status: 409 });
  const entry = await enqueueReview(parsed.data);
  return Response.json({ id: entry.id, message: 'Review response queued. The bot will apply it when available.' }, { status: 202 });
}
