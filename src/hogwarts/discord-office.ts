import { authorized } from '../discord.ts';
import { attentionKinds,attentionLabels,projectAttention } from './attention.ts';
import { manilaDay,type SecretarySnapshot } from './contracts.ts';
import type { ProjectState } from './project-contracts.ts';
import { secretaryReviewLink } from './secretary-review.ts';
import { consumeActionApproval, previewActionApproval, type ActionApprovalPreview } from './action-approval.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';
import { enqueueDiscordOutbox, readDiscordOutbox, settleDiscordOutboxAttempt } from './discord-outbox.ts';
import { containsUnsafeCredentialText } from './audit-export.ts';

type Settings={DISCORD_GUILD_ID:string;DISCORD_CHANNEL_ID:string;DISCORD_ALLOWED_USER_IDS:string[]};
type Identity={guildId:string|null;channelId:string|null;userId:string};
type Reads={readProjects:()=>Promise<ProjectState>;readSnapshot:(date:string)=>Promise<SecretarySnapshot>;now?:()=>Date;remote?:boolean};
export const hogwartsReadViews=['status','today','attention','review'] as const;
// Titles are allowed context. Neutralize Discord formatting, mentions and links and bound each line.
export const discordOfficeTitle=(text:string)=>containsUnsafeCredentialText(text)||
  /restricted[\s_-]+section|\btranscript\b|\baudio recording\b|[a-z]:[\\/]|\\\\|file:\/\/|\.obsidian|\.md\b|github_pat_|\b[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{20,}\b|-----BEGIN/i.test(text)
  ? 'Private task' : text.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/https?:\/\/\S+/gi,'[link]').replace(/[@<>`*_~|\[\]\\]/g,'').replace(/\s+/g,' ').slice(0,90);
const title=discordOfficeTitle;
const reminderState=(value:string)=>['pending','sent','delivered','failed','cancelled','canceled','paused','skipped','suppressed','missed'].includes(value)?value:'unknown';

/** Strictly read-only; owner/guild/channel checks happen before invoking any data dependency. */
export async function hogwartsReadCommand(identity:Identity,settings:Settings,view:string,reads:Reads):Promise<string> {
  if(settings.DISCORD_ALLOWED_USER_IDS.length!==1||!authorized(identity.guildId,identity.channelId,identity.userId,settings))return 'Hogwarts is restricted to the single configured owner in the configured office channel and server.';
  if(!(hogwartsReadViews as readonly string[]).includes(view))return 'Hogwarts is read-only. Choose status, today, attention or review.';
  const runtime='Runtime unavailable: live agent execution is not connected.';
  if(reads.remote)return `Laptop unavailable from this process. Open your local office for saved planning records.\n${runtime}`;
  if(view==='review')return `Use your authenticated Secretary workspace on your laptop; open it from the tray or Start-Bej launcher if needed. Authentication stays in that workspace tab.\nSource inbox: ${secretaryReviewLink('sources')}\nToday / Outlook review: ${secretaryReviewLink('outlook')}\nReview the exact preview in Secretary before approving an edit or publication. Discord cannot approve or write changes.\n${runtime}`;
  const now=reads.now?.()??new Date();const day=manilaDay(now);
  if(view==='today'){
    try{
      const snapshot=await reads.readSnapshot(day);
      const lines=[`Saved plan · ${day} · Asia/Manila · sources not rescanned`,runtime];
      if(!snapshot.plan)return [...lines,'No saved plan for this date.'].join('\n');
      lines.push(`${snapshot.plan.tasks.length} tasks · ${snapshot.plan.reminders.filter(r=>r.state==='pending').length} pending reminders`);
      const visible=snapshot.plan.tasks.filter(task=>task.category==='work');
      for(const task of visible.slice(0,5)){
        const reminders=snapshot.plan.reminders.filter(r=>r.taskId===task.id).slice(0,2).map(r=>`${r.channel}: ${reminderState(r.state)}`).join('; ');
        lines.push(`${task.start??'Unplaced'}${task.end?`–${task.end}`:''} · ${title(task.title)}${reminders?` · ${reminders}`:''}`);
      }
      if(snapshot.plan.tasks.length>5||visible.length!==snapshot.plan.tasks.length)lines.push('More tasks are available in the private office.');
      return lines.join('\n').slice(0,1900);
    }catch{return `Secretary unavailable. No saved plan could be read; reminder delivery is unconfirmed.\n${runtime}`;}
  }
  if(view==='attention'){
    try{
      const summary=projectAttention(await reads.readProjects(),now);
      return [`Saved project attention · ${day} · Asia/Manila`,`${summary.total} tasks · ${summary.completed} owner-completed · ${summary.cancelled} cancelled`,...attentionKinds.map(kind=>`${attentionLabels[kind]}: ${summary.counts[kind]}`),runtime,'Open the private Hub office for task details and decisions.'].join('\n');
    }catch{return `Saved project attention unavailable.\n${runtime}`;}
  }
  const [projects,secretary]=await Promise.allSettled([reads.readProjects(),reads.readSnapshot(day)]);
  return [`Hogwarts saved planning status · ${day} · Asia/Manila`,projects.status==='fulfilled'?`Projects: ${projects.value.projects.length} saved`:'Projects unavailable',secretary.status==='fulfilled'?(secretary.value.plan?`Secretary: saved plan · ${secretary.value.plan.tasks.length} tasks · sources not rescanned`:'Secretary: no saved plan'):'Secretary unavailable',runtime,'Read-only. Use /hogwarts view:today, view:attention or view:review.'].join('\n');
}

export const hogwartsExtendedCommands = ['status', 'today', 'attention', 'review', 'inbox', 'ask', 'assign', 'pause'] as const;
export type HogwartsExtendedAction = (typeof hogwartsExtendedCommands)[number];

export type ExtendedDiscordInput = {
  action: string;
  query?: string;
  taskId?: string;
  assignee?: string;
  targetState?: 'pause' | 'resume';
  confirmationDigest?: string;
  idempotencyKey?: string;
};

export type ExtendedDiscordDeps = Reads & {
  readInbox?: () => Promise<{ development: number; qa: number; pendingAck: number }>;
  onAssign?: (input: { taskId: string; assignee: string; confirmationDigest: string;
    version?: {projectRevision:number;rosterRevision:number;expiresAt:number} }) => Promise<{ summary: string }>;
  assignmentVersion?:()=>Promise<{projectRevision:number;rosterRevision:number}>;
  reviewAdmission?: (direction: 'pause' | 'resume') => { expectedRevision: number; digest: string };
  onPause?: (input: { targetState: 'pause' | 'resume'; confirmationDigest: string }) => Promise<{ summary: string }>;
  outboxDirectory?: string;
  approvalDirectory?: string;
};

async function runDiscordMutation(
  input: Parameters<typeof enqueueDiscordOutbox>[0],
  directory: string,
  now: Date,
  replayMessage: string,
  mutate: () => Promise<{ summary: string }>,
) {
  const store = { directory, now: () => now };
  const queued = await enqueueDiscordOutbox(input, store);
  if (queued.status === 'duplicate') {
    if (queued.entry.status === 'delivered') return replayMessage;
    return `Prior Discord command is ${queued.entry.status}. Review its receipt before retrying.`;
  }
  let result: { summary: string };
  try {
    result = await mutate();
  } catch {
    await settleDiscordOutboxAttempt(input.idempotencyKey, { kind: 'unknown', reason: 'Command outcome could not be confirmed.' }, store);
    return 'Discord command outcome could not be confirmed. Review its receipt before retrying.';
  }
  await settleDiscordOutboxAttempt(input.idempotencyKey, { kind: 'delivered' }, store);
  return title(result.summary);
}

/**
 * Extended namespaced Hogwarts Discord command handler (`today`/`status`/`attention`/`review`/`inbox`/`ask`/`assign`/`pause`).
 * Owner-only + preview-first for mutating actions (`assign`/`pause`), bound by exact confirmation digest and durable outbox.
 */
export async function hogwartsExtendedCommand(
  identity: Identity,
  settings: Settings,
  input: ExtendedDiscordInput,
  deps: ExtendedDiscordDeps,
): Promise<string> {
  if (settings.DISCORD_ALLOWED_USER_IDS.length !== 1 || !authorized(identity.guildId, identity.channelId, identity.userId, settings)) {
    return 'Hogwarts is restricted to the single configured owner in the configured office channel and server.';
  }
  if (!(hogwartsExtendedCommands as readonly string[]).includes(input.action)) {
    return 'Unsupported Hogwarts subcommand. Choose status, today, attention, review, inbox, ask, assign, or pause.';
  }
  if ((hogwartsReadViews as readonly string[]).includes(input.action)) {
    return hogwartsReadCommand(identity, settings, input.action, deps);
  }
  const runtime = 'Runtime note: saved-state office boundary enforced; live execution remains owner-gated.';
  if (deps.remote) {
    return `Laptop unavailable from this process. Open your local office for saved planning records.\n${runtime}`;
  }

  const now = deps.now?.() ?? new Date();
  const day = manilaDay(now);
  // Reconstruct the exact preview from the current five-minute window and resource versions.
  const issuedAt = new Date(Math.floor(now.getTime() / 300_000) * 300_000);
  const policyDigest = ledgerDigest({ version: 1, surface: 'discord_office', identity });
  const canonical = (domain: string, action: string, resourceId: string, expectedRevision: number, payload: unknown) =>
    deps.approvalDirectory === undefined ? undefined : previewActionApproval({
      domain, action, actorSource: 'discord', resourceId, expectedRevision, policyDigest, payload,
    }, () => issuedAt);
  const spend = async (preview: ActionApprovalPreview | undefined, approvedDigest: string) => {
    if (!preview) return true;
    try {
      const result = await consumeActionApproval({
        preview, approvedDigest, actualRevision: preview.expectedRevision, actualPolicyDigest: policyDigest,
        idempotencyKey: 'discord-' + approvedDigest,
      }, { directory: deps.approvalDirectory, now: deps.now });
      return !result.replayed;
    } catch {
      return false;
    }
  };
  const refused = 'Approval expired, changed, or was already consumed. Generate a fresh preview.';


  if (input.action === 'inbox') {
    if (!deps.readInbox) return `Inbox summary unavailable.\n${runtime}`;
    try {
      const counts = await deps.readInbox();
      return [
        `Hogwarts handoff inbox · ${day} · Asia/Manila`,
        `Development receipts: ${counts.development} · QA receipts: ${counts.qa} · Awaiting acknowledgment: ${counts.pendingAck}`,
        'Apply acknowledgments from the local Hub operator console or CLI.',
      ].join('\n');
    } catch {
      return `Inbox status unavailable.\n${runtime}`;
    }
  }

  if (input.action === 'ask') {
    const cleanQuery = title(input.query ?? '');
    if (!cleanQuery) return 'Provide a concise saved-state question without secrets.';
    try {
      const [projState, snap] = await Promise.all([deps.readProjects(), deps.readSnapshot(day)]);
      const needle = cleanQuery.toLowerCase();
      const matchingTasks = projState.projects
        .flatMap(p => p.tasks)
        .filter(t => t.source?.category!=='personal'&&title(t.title)!=='Private task'&&t.title.toLowerCase().includes(needle))
        .slice(0, 4)
        .map(t => `${title(t.title)} (${t.status})`);
      const summary = projectAttention(projState, now);
      return [
        `Saved-state answer · ${day} (no model run started)`,
        `Projects: ${projState.projects.length} · Tasks: ${summary.total} · Blocked: ${summary.counts.blocked ?? 0}`,
        matchingTasks.length ? `Matches: ${matchingTasks.join('; ')}` : 'Matches: none in saved project titles.',
        snap.plan ? `Today plan: ${snap.plan.tasks.length} tasks saved.` : 'Today plan: none saved.',
      ]
        .join('\n')
        .slice(0, 1900);
    } catch {
      return `Saved-state query unavailable.\n${runtime}`;
    }
  }

  if (input.action === 'assign') {
    const taskId = title(input.taskId ?? '');
    const assignee = title(input.assignee ?? '');
    if (!taskId || !assignee) {
      return 'Specify both taskId and assignee to preview an assignment.';
    }
    // Keep a bounded deterministic window and bind both resource versions to the exact selection.
    const version=deps.assignmentVersion?{...await deps.assignmentVersion(),expiresAt:(Math.floor(now.getTime()/300000)+1)*300000}:undefined;
    const previewBody = { action: 'assign' as const, taskId, assignee, day,...(version?{version}:{}) };
    if (deps.approvalDirectory !== undefined && !version) return 'Assignment version is unavailable.';
    const approval = canonical('agent_roster', 'reassign_agent_task', assignee, version?.rosterRevision ?? 0, previewBody);
    const digest = approval?.digest ?? ledgerDigest(previewBody);
    if (!input.confirmationDigest) {
      return [
        `Preview assign (no mutation applied): task ${taskId} -> ${assignee}`,
        `Confirm by re-running with confirmationDigest: ${digest}${version?` · expires <t:${version.expiresAt/1000}:R>`:''}`,
      ].join('\n');
    }
    if (input.confirmationDigest !== digest) {
      return 'Assignment confirmation digest mismatch. Run assign without a digest to generate a current preview.';
    }
    const { onAssign, outboxDirectory } = deps;
    if (!onAssign) return 'Assignment handler is not wired in this session.';
    if (outboxDirectory && !input.idempotencyKey) return 'Assignment requires a durable Discord interaction ID.';
    if (!(await spend(approval, digest))) return refused;
    const assign = () => onAssign({ taskId, assignee, confirmationDigest: digest, ...(version?{version}:{}) });
    if (outboxDirectory) {
      if (!input.idempotencyKey) return 'Assignment requires a durable Discord interaction ID.';
      return runDiscordMutation(
        { idempotencyKey: input.idempotencyKey, action: 'assign', payload: previewBody },
        outboxDirectory, now,
        `Replayed confirmed assignment: task ${taskId} -> ${assignee} (no duplicate change).`,
        assign,
      );
    }
    return title((await assign()).summary);
  }

  // input.action === 'pause'
  const targetState = input.targetState === 'resume' ? 'resume' : 'pause';
  const { reviewAdmission, onPause, outboxDirectory } = deps;
  if (!reviewAdmission || !onPause) return 'Worker admission handler is not wired in this session.';
  const confirmationDigest = input.confirmationDigest;
  if (deps.approvalDirectory !== undefined) {
    let review: ReturnType<typeof reviewAdmission>;
    try { review = reviewAdmission(targetState); }
    catch { return refused; }
    const approval = canonical('worker_admission', 'apply_admission', 'office-worker', review.expectedRevision,
      { targetState, nativeDigest: review.digest });
    if (!approval) return refused;
    if (!confirmationDigest) {
      return `Preview admission ${targetState} at revision ${review.expectedRevision} (no mutation applied).\nConfirm with confirmationDigest: ${approval.digest} · expires <t:${Date.parse(approval.expiresAt)/1000}:R>`;
    }
    if (outboxDirectory && !input.idempotencyKey) return 'Admission change requires a durable Discord interaction ID.';
    if (confirmationDigest !== approval.digest || !(await spend(approval, confirmationDigest))) return refused;
    const pause = () => onPause({ targetState, confirmationDigest: review.digest });
    if (outboxDirectory && input.idempotencyKey) {
      return runDiscordMutation({ idempotencyKey: input.idempotencyKey, action: targetState,
        payload: { targetState, confirmationDigest } }, outboxDirectory, now, refused, pause);
    }
    return title((await pause()).summary);
  }
  if (!confirmationDigest) {
    let review;
    try { review = reviewAdmission(targetState); }
    catch { return 'No admission transition is available for this direction. Check the local office.'; }
    return [
      `Preview admission ${targetState} at revision ${review.expectedRevision} (no mutation applied).`,
      `Confirm with confirmationDigest: ${review.digest}`,
    ].join('\n');
  }
  const mismatch = 'Admission confirmation digest mismatch. Preview again before confirming.';
  if (!/^[a-f0-9]{64}$/.test(confirmationDigest)) return mismatch;
  const { idempotencyKey } = input;
  if (outboxDirectory && !idempotencyKey) return 'Admission change requires a durable Discord interaction ID.';
  const hasReceipt = outboxDirectory && (await readDiscordOutbox(outboxDirectory)).entries.some(entry => entry.idempotencyKey === idempotencyKey);
  if (!hasReceipt) {
    try { if (reviewAdmission(targetState).digest !== confirmationDigest) return mismatch; }
    catch { return mismatch; }
  }
  const pause = () => onPause({ targetState, confirmationDigest });
  if (outboxDirectory && idempotencyKey) {
    return runDiscordMutation(
      { idempotencyKey, action: targetState, payload: { targetState, confirmationDigest } },
      outboxDirectory, now,
      `Replayed confirmed admission ${targetState} (no duplicate change).`,
      pause,
    );
  }
  return title((await pause()).summary);
}
