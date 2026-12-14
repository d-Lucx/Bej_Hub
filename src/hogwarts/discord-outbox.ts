import { randomBytes } from 'node:crypto';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { bytes, safeDirectory, stat } from './execution-migration-state.ts';
import { withProjectWriteLock } from './projects.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const idempotencyKey = z.string().regex(/^[A-Za-z0-9_.:-]{4,128}$/);
const entityId = z.string().regex(/^[a-f0-9]{24}$/);
const maxEntries = 512;
const maxStateBytes = 524288;

export const DiscordOutboxStatus = z.enum([
  'pending',
  'sending',
  'delivered',
  'unknown_delivery',
  'failed_exhausted',
]);

export const DiscordThreadCorrelation = z
  .object({
    projectId: entityId,
    taskId: entityId,
    runId: z.string().min(8).max(128).nullable(),
    threadId: z.string().regex(/^\d{5,32}$/).nullable(),
  })
  .strict();

export const DiscordDeliveryEvent=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('task_progress'),state:z.enum(['open','blocked','completed','cancelled','planned','awaiting_qa','changes_requested','verified'])}).strict(),
  z.object({kind:z.literal('agent_progress'),state:z.enum(['running','completed','failed','unknown','recovered']),role:z.enum(['research','development','qa']),
    milestone:z.object({agent:z.string().min(1).max(24),title:z.string().min(1).max(90),files:z.array(z.string().min(1).max(150)).max(6),
      check:z.enum(['passed','failed','output_limit','timeout','interrupted','pending','unavailable'])}).strict().optional()}).strict(),
  z.object({kind:z.literal('release_milestone'),version:z.literal('v1.0')}).strict(),
  z.object({kind:z.literal('approval_card'),cardId:z.string().regex(/^[a-f0-9]{32}$/),action:z.enum(['pause','resume']),
    revision:z.number().int().nonnegative(),expiresAt:z.iso.datetime(),ownerUrgent:z.boolean()}).strict(),
]);
export type DiscordDeliveryEvent=z.infer<typeof DiscordDeliveryEvent>;

export const DiscordOutboxEntrySchema = z
  .object({
    version: z.literal(1),
    idempotencyKey,
    action: z.enum(['assign', 'pause', 'resume', 'event_notice']),
    payloadDigest: hash,
    status: DiscordOutboxStatus,
    attempts: z.number().int().min(0).max(10),
    maxAttempts: z.number().int().min(1).max(10),
    correlation: DiscordThreadCorrelation.nullable(),
    lastError: z.string().max(240).nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    event: DiscordDeliveryEvent.optional(),
    messageId: z.string().regex(/^\d{17,20}$/).optional(),
    cardResolution: z.enum(['approve','deny','stale','expired']).optional(),
    retryAt: z.iso.datetime().optional(),
  })
  .strict();

export type DiscordOutboxEntry = z.infer<typeof DiscordOutboxEntrySchema>;

const OutboxStateSchema = z
  .object({
    version: z.literal(1),
    revision: z.number().int().nonnegative().safe(),
    entries: z.array(DiscordOutboxEntrySchema).max(maxEntries),
    checkpoint: z.object({projectRevision:z.number().int().nonnegative(),ledgerRevision:z.number().int().nonnegative(),
      tasks:z.record(z.string(),z.string())}).strict().optional(),
  })
  .strict();

export type DiscordOutboxState = z.infer<typeof OutboxStateSchema>;

function statePath(directory: string) {
  return join(resolve(directory), 'discord-outbox.json');
}

function loadSync(directory: string): DiscordOutboxState {
  const dir = resolve(directory);
  safeDirectory(dir);
  const file = statePath(dir);
  if (!stat(file)) return { version: 1, revision: 0, entries: [] };
  return OutboxStateSchema.parse(JSON.parse(bytes(file, maxStateBytes).toString('utf8')));
}

async function publishSync(directory: string, state: DiscordOutboxState) {
  const content = JSON.stringify(state);
  if (Buffer.byteLength(content) > maxStateBytes) throw Error('Discord outbox storage capacity reached.');
  const dir = resolve(directory);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  safeDirectory(dir);
  const temp = join(dir, `pending-${randomBytes(12).toString('hex')}.tmp`);
  const handle = await open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(content);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, statePath(dir));
  } finally {
    await unlink(temp).catch(() => {});
  }
}

export async function readDiscordOutbox(directory: string): Promise<DiscordOutboxState> {
  return loadSync(directory);
}

/** Enqueues or replays an idempotent Discord command/event with strict payload digest checks. */
export async function enqueueDiscordOutbox(
  input: {
    idempotencyKey: string;
    action: DiscordOutboxEntry['action'];
    payload: unknown;
    maxAttempts?: number;
    correlation?: z.infer<typeof DiscordThreadCorrelation> | null;
    event?: DiscordDeliveryEvent;
  },
  { directory, now = () => new Date() }: { directory: string; now?: () => Date },
): Promise<{ status: 'enqueued' | 'duplicate'; entry: DiscordOutboxEntry; revision: number }> {
  const key = idempotencyKey.parse(input.idempotencyKey);
  const payloadDigest = ledgerDigest(input.event?{event:DiscordDeliveryEvent.parse(input.event),correlation:input.correlation??null}:input.payload);
  return withProjectWriteLock(directory, async () => {
    const state = loadSync(directory);
    const existing = state.entries.find(e => e.idempotencyKey === key);
    if (existing) {
      if (existing.payloadDigest !== payloadDigest || existing.action !== input.action) {
        throw Error('Conflicting reuse of Discord outbox idempotencyKey.');
      }
      return { status: 'duplicate', entry: existing, revision: state.revision };
    }
    if (state.entries.length >= maxEntries) throw Error('Discord outbox receipt capacity reached.');
    const timestamp = now().toISOString();
    const entry = DiscordOutboxEntrySchema.parse({
      version: 1,
      idempotencyKey: key,
      action: input.action,
      payloadDigest,
      status: 'pending',
      attempts: 0,
      maxAttempts: input.maxAttempts ?? 3,
      correlation: input.correlation ?? null,
      lastError: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      ...(input.event?{event:input.event}:{}),
    });
    const next: DiscordOutboxState = {
      version: 1,
      revision: state.revision + 1,
      entries: [...state.entries, entry],
      checkpoint:state.checkpoint,
    };
    await publishSync(directory, next);
    return { status: 'enqueued', entry, revision: next.revision };
  });
}

/** Records a bounded delivery outcome (delivered, transient failure up to maxAttempts, or unknown_delivery). */
export async function settleDiscordOutboxAttempt(
  keyInput: string,
  outcome:
    | { kind: 'delivered'; threadId?: string | null }
    | { kind: 'failed'; reason: string }
    | { kind: 'unknown'; reason: string },
  { directory, now = () => new Date() }: { directory: string; now?: () => Date },
): Promise<DiscordOutboxEntry> {
  const key = idempotencyKey.parse(keyInput);
  return withProjectWriteLock(directory, async () => {
    const state = loadSync(directory);
    const index = state.entries.findIndex(e => e.idempotencyKey === key);
    if (index < 0) throw Error('Unknown Discord outbox entry.');
    const current = state.entries[index];
    if (current.status === 'delivered') return current;
    if (current.status === 'unknown_delivery'||current.status==='sending') {
      throw Error('Cannot retry unknown_delivery without explicit reconciliation.');
    }
    if (current.status === 'failed_exhausted') {
      throw Error('Retry budget exhausted for this Discord outbox entry.');
    }

    const attempts = current.attempts + 1;
    let status: DiscordOutboxEntry['status'] = current.status;
    let lastError: string | null = current.lastError;
    let correlation = current.correlation;

    if (outcome.kind === 'delivered') {
      status = 'delivered';
      lastError = null;
      if (outcome.threadId && correlation) {
        correlation = { ...correlation, threadId: outcome.threadId };
      }
    } else if (outcome.kind === 'unknown') {
      status = 'unknown_delivery';
      lastError = outcome.reason.slice(0, 240);
    } else {
      lastError = outcome.reason.slice(0, 240);
      status = attempts >= current.maxAttempts ? 'failed_exhausted' : 'pending';
    }

    const updated = DiscordOutboxEntrySchema.parse({
      ...current,
      attempts,
      status,
      correlation,
      lastError,
      updatedAt: now().toISOString(),
    });
    const nextEntries = state.entries.slice();
    nextEntries[index] = updated;
    await publishSync(directory, { ...state, revision: state.revision + 1, entries: nextEntries });
    return updated;
  });
}

/** Explicitly reconciles an unknown_delivery entry after confirming whether the remote side received it. */
export async function reconcileDiscordUnknownDelivery(
  keyInput: string,
  resolution: 'confirm_delivered' | 'confirm_unsent',
  { directory, now = () => new Date(), review }: {
    directory: string;
    now?: () => Date;
    review?: { receiptDigest: string; authorize: () => Promise<boolean>; expectedRevision?: number };
  },
): Promise<DiscordOutboxEntry> {
  const key = idempotencyKey.parse(keyInput);
  return withProjectWriteLock(directory, async () => {
    const state = loadSync(directory);
    if (review?.expectedRevision !== undefined && state.revision !== review.expectedRevision) {
      throw Error('Discord outbox revision changed. Refresh and review its current state.');
    }
    const index = state.entries.findIndex(e => e.idempotencyKey === key);
    if (index < 0) throw Error('Unknown Discord outbox entry.');
    const current = state.entries[index];
    if (current.status !== 'unknown_delivery') {
      throw Error('Only unknown_delivery entries require explicit reconciliation.');
    }
    if (review && ledgerDigest(current) !== review.receiptDigest) {
      throw Error('Discord outbox receipt changed. Refresh and review its current state.');
    }
    const status: DiscordOutboxEntry['status'] =
      resolution === 'confirm_delivered'
        ? 'delivered'
        : current.attempts >= current.maxAttempts
          ? 'failed_exhausted'
          : 'pending';
    const updated = DiscordOutboxEntrySchema.parse({
      ...current,
      status,
      lastError: resolution === 'confirm_delivered' ? null : current.lastError,
      updatedAt: now().toISOString(),
    });
    const nextEntries = state.entries.slice();
    nextEntries[index] = updated;
    if (review && !await review.authorize()) throw Error('Owner session changed. Reconnect before reconciling.');
    await publishSync(directory, { ...state, revision: state.revision + 1, entries: nextEntries });
    return updated;
  });
}

type Store={directory:string;now?:()=>Date};
export async function saveDiscordCheckpoint(checkpoint:NonNullable<DiscordOutboxState['checkpoint']>,directory:string){
  await withProjectWriteLock(directory,async()=>{
    const state=loadSync(directory);
    if(state.checkpoint&&(state.checkpoint.projectRevision>checkpoint.projectRevision||state.checkpoint.ledgerRevision>checkpoint.ledgerRevision))return;
    await publishSync(directory,{...state,revision:state.revision+1,checkpoint});
  });
}

/** Mark a durable send claim before invoking Discord. A crash after this commit requires reconciliation. */
export async function claimDiscordDelivery(key:string,{directory,now=()=>new Date()}:Store){
  return withProjectWriteLock(directory,async()=>{
    const state=loadSync(directory),at=now();
    const entry=state.entries.find(item=>item.idempotencyKey===key);
    if(!entry?.event||entry.status!=='pending'||entry.attempts>=entry.maxAttempts||entry.retryAt&&Date.parse(entry.retryAt)>at.getTime())return null;
    const claimed:DiscordOutboxEntry={...entry,status:'sending',attempts:entry.attempts+1,updatedAt:at.toISOString()};
    await publishSync(directory,{...state,revision:state.revision+1,entries:state.entries.map(item=>item===entry?claimed:item)});
    return claimed;
  });
}

export async function finishDiscordDelivery(claim:DiscordOutboxEntry,
  outcome:{status:'delivered';messageId?:string;threadId?:string}|{status:'unknown_delivery'|'pending'|'failed_exhausted'},
  {directory,now=()=>new Date()}:Store){
  return withProjectWriteLock(directory,async()=>{
    const state=loadSync(directory),at=now();
    const entry=state.entries.find(item=>item.idempotencyKey===claim.idempotencyKey);
    if(!entry?.event||entry.status!=='sending'||entry.attempts!==claim.attempts)throw Error('Delivery claim changed.');
    const status=outcome.status==='pending'&&entry.attempts>=entry.maxAttempts?'failed_exhausted':outcome.status;
    const updated:DiscordOutboxEntry={...entry,status,updatedAt:at.toISOString(),
      lastError:status==='unknown_delivery'?'Discord delivery outcome requires review.':status==='pending'?'Discord declined the request; retry scheduled.':status==='failed_exhausted'?'Delivery was refused or the retry budget expired.':null,
      retryAt:status==='pending'?new Date(at.getTime()+30_000*entry.attempts).toISOString():undefined,
      ...(outcome.status==='delivered'?{messageId:outcome.messageId,
        correlation:entry.correlation&&outcome.threadId?{...entry.correlation,threadId:outcome.threadId}:entry.correlation}:{})};
    DiscordOutboxEntrySchema.parse(updated);
    await publishSync(directory,{...state,revision:state.revision+1,entries:state.entries.map(item=>item===entry?updated:item)});
  });
}

/** Call only while holding the single Gateway lease. */
export async function recoverDiscordDeliveryClaims(directory:string,now=new Date()){
  await withProjectWriteLock(directory,async()=>{
    const state=loadSync(directory);
    if(!state.entries.some(entry=>entry.status==='sending'))return;
    const entries=state.entries.map(entry=>entry.status==='sending'?{...entry,status:'unknown_delivery' as const,
      updatedAt:now.toISOString(),lastError:'Gateway stopped before delivery could be confirmed.'}:entry);
    await publishSync(directory,{...state,revision:state.revision+1,entries});
  });
}

export async function recordDiscordCardResolution(entry:DiscordOutboxEntry,resolution:NonNullable<DiscordOutboxEntry['cardResolution']>,
  {directory,now=()=>new Date()}:Store){
  await withProjectWriteLock(directory,async()=>{
    const state=loadSync(directory);
    const current=state.entries.find(item=>item.idempotencyKey===entry.idempotencyKey);
    if(!current||current.event?.kind!=='approval_card'||current.status!=='delivered'||current.messageId!==entry.messageId)throw Error('Card receipt changed.');
    if(current.cardResolution===resolution)return;
    await publishSync(directory,{...state,revision:state.revision+1,entries:state.entries.map(item=>item===current?
      {...item,cardResolution:resolution,updatedAt:now().toISOString()}:item)});
  });
}
