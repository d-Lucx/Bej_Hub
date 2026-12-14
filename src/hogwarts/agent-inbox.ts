import { randomBytes } from 'node:crypto';
import { mkdir, open, readdir, rename, unlink } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { bytes, safeDirectory, stat } from './execution-migration-state.ts';
import { projectDirectory, readProjects, withProjectWriteLock } from './projects.ts';
import { ledgerDigest, type LedgerState } from './run-ledger-contracts.ts';
import { readRunLedger, runLedgerDirectory } from './run-ledger.ts';
import { EventAck, RunEvent, type RuntimeEvent } from './runtime-protocol.ts';

type Options = { directory?: string; ledgerDirectory?: string };
type DeliveryOptions = { directory?: string; delegationDepth?: number; maxTaskHandoffs?: number };

const receiver = { kind: 'owner', id: 'qa-review-inbox' } as const;
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const recipientKey = z.string().regex(/^[A-Za-z0-9_-]{3,128}$/);
const nonNegInt = z.number().int().nonnegative().safe();

const CursorState = z.object({
  version: z.literal(1),
  recipientId: recipientKey,
  appliedSequence: nonNegInt,
  eventDigests: z.record(hash, hash),
  taskHandoffCounts: z.record(z.string().min(1).max(64), nonNegInt),
}).strict();

const Receipt = z.object({
  sourceEventRevision: z.number().int().positive().safe(),
  message: RunEvent,
  digest: hash,
  recordedAt: z.iso.datetime(),
}).strict();

const Acknowledgment = z.object({
  version: z.literal(1),
  action: z.literal('acknowledge_qa_inbox_receipt'),
  eventId: hash,
  handoffDigest: hash,
  receiptDigest: hash,
  digest: hash,
  acknowledgedAt: z.iso.datetime(),
}).strict();

const defaultMaxHandoffs = 8;
const qaInboxDir = (directory: string) => join(directory, 'qa-inbox');
const deliveryRoot = (directory: string, recipientId: string) =>
  join(resolve(directory), 'agent-inboxes', recipientKey.parse(recipientId));
const badReceipt = () => Error('A QA inbox receipt could not be verified.');

function localDirectory(options: { directory?: string }) {
  if (hostedOffice()) throw Error('The QA review inbox is available only in the local Hub terminal.');
  return resolve(options.directory ?? projectDirectory());
}

async function publishJson(store: string, target: string, record: object) {
  await mkdir(store, { recursive: true, mode: 0o700 });
  safeDirectory(store);
  const temp = join(store, 'pending-' + randomBytes(12).toString('hex') + '.tmp');
  const file = await open(temp, 'wx', 0o600);
  try {
    try {
      await file.writeFile(JSON.stringify(record));
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(temp, target);
  } finally {
    await unlink(temp).catch(() => {});
  }
}

function loadCursor(store: string, recipientId: string): z.infer<typeof CursorState> {
  safeDirectory(store);
  const file = join(store, 'cursor.json');
  if (!stat(file)) {
    return { version: 1, recipientId, appliedSequence: 0, eventDigests: {}, taskHandoffCounts: {} };
  }
  const parsed = CursorState.parse(JSON.parse(bytes(file, 65536).toString('utf8')));
  if (parsed.recipientId !== recipientId) throw Error('Agent inbox cursor recipient mismatch.');
  return parsed;
}

export async function readAgentInboxCursor(recipientId: string, directory = projectDirectory()) {
  if (hostedOffice()) throw Error('Agent inbox state is available only in the local Hub terminal.');
  return loadCursor(deliveryRoot(directory, recipientId), recipientId);
}

function buildAck(
  event: RuntimeEvent,
  status: z.infer<typeof EventAck>['status'],
  appliedSequence: number,
  reason: z.infer<typeof EventAck>['reason'],
) {
  return EventAck.parse({
    version: 1,
    ackId: ledgerDigest({ eventId: event.eventId, status, appliedSequence, reason }).slice(0, 32),
    eventId: event.eventId,
    runId: event.runId,
    payloadDigest: ledgerDigest(event),
    receiver: event.recipient,
    status,
    appliedSequence,
    expectedSequence: appliedSequence + 1,
    reason,
  });
}

function evaluateDelivery(
  event: RuntimeEvent,
  cursor: z.infer<typeof CursorState>,
  delegationDepth: number,
  maxTaskHandoffs: number,
) {
  const digest = ledgerDigest(event);
  if (!Number.isInteger(delegationDepth) || delegationDepth !== 0) {
    return buildAck(event, 'rejected', cursor.appliedSequence, 'unauthorized');
  }
  if (event.sender.id === event.recipient.id || event.causationId === event.eventId) {
    return buildAck(event, 'rejected', cursor.appliedSequence, 'unauthorized');
  }
  const existing = cursor.eventDigests[event.eventId];
  if (existing) {
    return existing === digest
      ? buildAck(event, 'duplicate', cursor.appliedSequence, null)
      : buildAck(event, 'rejected', cursor.appliedSequence, 'conflicting_reuse');
  }
  if (event.sequence > cursor.appliedSequence + 1) {
    return buildAck(event, 'gap', cursor.appliedSequence, 'sequence_gap');
  }
  if (event.sequence <= cursor.appliedSequence) {
    return buildAck(event, 'rejected', cursor.appliedSequence, 'conflicting_reuse');
  }
  const taskKey = `${event.projectId}:${event.taskId}`;
  const currentCount = cursor.taskHandoffCounts[taskKey] ?? 0;
  if (currentCount >= maxTaskHandoffs) {
    return buildAck(event, 'rejected', cursor.appliedSequence, 'unauthorized');
  }
  return buildAck(event, 'applied', event.sequence, null);
}

/** Deliver one RunEvent into an ordered durable inbox with EventAck semantics and loop/depth bounds. */
export async function deliverAgentInboxMessage(rawEvent: unknown, options: DeliveryOptions = {}) {
  const directory = localDirectory(options);
  const event = RunEvent.parse(rawEvent);
  const delegationDepth = options.delegationDepth ?? 0;
  const maxTaskHandoffs = options.maxTaskHandoffs ?? defaultMaxHandoffs;
  if (!Number.isInteger(maxTaskHandoffs) || maxTaskHandoffs < 1 || maxTaskHandoffs > 32) {
    throw Error('Bounded handoff limit must be between 1 and 32.');
  }
  const store = deliveryRoot(directory, event.recipient.id);
  return withProjectWriteLock(directory, async () => {
    const cursor = loadCursor(store, event.recipient.id);
    const ack = evaluateDelivery(event, cursor, delegationDepth, maxTaskHandoffs);
    if (ack.status !== 'applied') return ack;
    const taskKey = `${event.projectId}:${event.taskId}`;
    const nextCursor = CursorState.parse({
      version: 1,
      recipientId: cursor.recipientId,
      appliedSequence: event.sequence,
      eventDigests: { ...cursor.eventDigests, [event.eventId]: ledgerDigest(event) },
      taskHandoffCounts: { ...cursor.taskHandoffCounts, [taskKey]: (cursor.taskHandoffCounts[taskKey] ?? 0) + 1 },
    });
    await publishJson(store, join(store, `${event.eventId}.json`), event);
    await publishJson(store, join(store, 'cursor.json'), nextCursor);
    return ack;
  });
}

function reviewFromLedger(ledger: LedgerState, sourceEventRevision: number, sequence: number) {
  const source = ledger.outbox.find(event => event.revision === sourceEventRevision && event.kind === 'run.finished');
  const run = source && ledger.runs.find(({ start, state }) =>
    start.runId === source.runId && start.projectId === source.projectId &&
    start.taskId === source.taskId && start.role === 'development' && state === 'completed');
  if (!source || !run?.artifactManifestRef || !run.terminationEvidenceRef) {
    throw Error('Select an existing completed Development event with a recorded artifact and termination receipt.');
  }
  if (run.start.delegationDepth !== 0) {
    throw Error('Delegation depth beyond 0 is unsupported.');
  }
  const message = RunEvent.parse({
    version: 1,
    runId: run.start.runId,
    taskId: source.taskId,
    projectId: source.projectId,
    eventId: ledgerDigest({ source: source.id, receiver }),
    sequence,
    at: source.at,
    correlationId: run.start.requestId,
    causationId: source.id,
    sender: { kind: 'controller', id: 'hub-run-controller' },
    recipient: receiver,
    type: 'run.completed',
    payloadRef: 'event:' + source.payloadDigest,
    terminationEvidenceRef: run.terminationEvidenceRef,
    artifactManifestRef: run.artifactManifestRef,
  });
  const body = { sourceEventRevision, message };
  return { ...body, digest: ledgerDigest(body) };
}

async function readReview(sourceEventRevision: number, directory: string, options: Options, sequence?: number) {
  const ledger = await readRunLedger({ directory: options.ledgerDirectory ?? runLedgerDirectory() });
  const cursor = loadCursor(deliveryRoot(directory, receiver.id), receiver.id);
  const seq = sequence ?? (cursor.appliedSequence + 1);
  const review = reviewFromLedger(ledger, sourceEventRevision, seq);
  const { projects } = await readProjects(directory);
  if (!projects.find(project => project.id === review.message.projectId)?.tasks.some(task => task.id === review.message.taskId)) {
    throw Error('The completed Development event must match a saved project task.');
  }
  return { ledger, cursor, review };
}

export async function reviewQaHandoff(sourceEventRevision: number, options: Options = {}) {
  return (await readReview(sourceEventRevision, localDirectory(options), options)).review;
}

function checkedReceipt(file: string, ledger: LedgerState) {
  try {
    const receipt = Receipt.parse(JSON.parse(bytes(file, 4096).toString('utf8')));
    const review = reviewFromLedger(ledger, receipt.sourceEventRevision, receipt.message.sequence);
    if (basename(file) !== review.message.eventId + '.json' || receipt.digest !== review.digest ||
        ledgerDigest(receipt.message) !== ledgerDigest(review.message)) throw badReceipt();
    return receipt;
  } catch {
    throw badReceipt();
  }
}

function acknowledgmentReview(receipt: z.infer<typeof Receipt>) {
  const body = {
    version: 1 as const,
    action: 'acknowledge_qa_inbox_receipt' as const,
    eventId: receipt.message.eventId,
    handoffDigest: receipt.digest,
    receiptDigest: ledgerDigest(receipt),
  };
  return { ...body, digest: ledgerDigest(body) };
}

function checkedAcknowledgment(file: string, receipt: z.infer<typeof Receipt>) {
  try {
    const { acknowledgedAt, ...review } = Acknowledgment.parse(JSON.parse(bytes(file, 4096).toString('utf8')));
    if (ledgerDigest(review) !== ledgerDigest(acknowledgmentReview(receipt))) throw Error();
    return { ...review, acknowledgedAt };
  } catch {
    throw Error('The QA inbox acknowledgment could not be verified.');
  }
}

export async function readQaInbox(options: Options = {}) {
  const store = qaInboxDir(localDirectory(options));
  safeDirectory(store);
  if (!stat(store)) return [];
  const names = new Set((await readdir(store)).filter(name => !/^pending-[a-f0-9]{24}\.tmp$/.test(name)));
  const receipts = [...names].filter(name => /^[a-f0-9]{64}\.json$/.test(name));
  for (const name of names) {
    const marker = /^([a-f0-9]{64})\.ack\.json$/.exec(name);
    if (marker ? !names.has(marker[1] + '.json') : !/^[a-f0-9]{64}\.json$/.test(name)) throw badReceipt();
  }
  const ledger = await readRunLedger({ directory: options.ledgerDirectory ?? runLedgerDirectory() });
  return receipts.map(name => {
    const receipt = checkedReceipt(join(store, name), ledger);
    const marker = receipt.message.eventId + '.ack.json';
    return names.has(marker) ? { ...receipt, acknowledgment: checkedAcknowledgment(join(store, marker), receipt) } : receipt;
  }).sort((left, right) => left.sourceEventRevision - right.sourceEventRevision);
}

export async function readOwnerQaInbox(options: Options = {}) {
  try {
    return (await readQaInbox(options)).map(receipt => ({
      sourceEventRevision: receipt.sourceEventRevision,
      acknowledged: 'acknowledgment' in receipt,
    }));
  } catch {
    return null;
  }
}

async function readInboxSource(store: string, selection: string | number, options: Options & { expectedLedgerRevision?: number }) {
  safeDirectory(store);
  const ledger = await readRunLedger({ directory: options.ledgerDirectory ?? runLedgerDirectory() });
  if (options.expectedLedgerRevision !== undefined && ledger.revision !== options.expectedLedgerRevision) {
    throw Error('Run ledger revision changed. Review the current QA receipt.');
  }
  const missing = () => Error(typeof selection === 'number'
    ? `No saved QA inbox receipt for Development event ${selection}.`
    : 'Select a recorded handoff in the QA inbox.');
  let eventId: string;
  if (typeof selection === 'number') {
    if (!ledger.outbox.some(event => event.revision === selection)) throw missing();
    eventId = reviewFromLedger(ledger, selection, 1).message.eventId;
  } else {
    eventId = hash.parse(selection);
  }
  const source = join(store, eventId + '.json');
  if (!stat(source)) throw missing();
  return checkedReceipt(source, ledger);
}

export async function reviewQaInboxAcknowledgment(selection: string | number, options: Options = {}) {
  const store = qaInboxDir(localDirectory(options));
  const receipt = await readInboxSource(store, selection, options);
  const marker = join(store, receipt.message.eventId + '.ack.json');
  if (stat(marker)) {
    checkedAcknowledgment(marker, receipt);
    throw Error('This QA inbox receipt is already acknowledged.');
  }
  return acknowledgmentReview(receipt);
}

export async function acknowledgeQaInboxReceipt(eventId: string, approvedDigest: string,
  options: Options & { expectedLedgerRevision?: number } = {}) {
  const directory = localDirectory(options);
  const store = qaInboxDir(directory);
  const preview = await readInboxSource(store, eventId, options);
  if (acknowledgmentReview(preview).digest !== approvedDigest) throw Error('QA inbox acknowledgment requires the exact review digest.');
  return withProjectWriteLock(directory, async () => {
    const receipt = await readInboxSource(store, eventId, options);
    const review = acknowledgmentReview(receipt);
    if (review.digest !== approvedDigest) throw Error('QA inbox acknowledgment requires the exact review digest.');
    const target = join(store, review.eventId + '.ack.json');
    if (stat(target)) return { acknowledgment: checkedAcknowledgment(target, receipt), replayed: true };
    const acknowledgment = Acknowledgment.parse({ ...review, acknowledgedAt: new Date().toISOString() });
    await publishJson(store, target, acknowledgment);
    return { acknowledgment, replayed: false };
  });
}

export async function recordQaHandoff(sourceEventRevision: number, approvedDigest: string, options: Options = {}) {
  const directory = localDirectory(options);
  const store = qaInboxDir(directory);
  const inboxStore = deliveryRoot(directory, receiver.id);
  safeDirectory(store);
  return withProjectWriteLock(directory, async () => {
    const ledger = await readRunLedger({ directory: options.ledgerDirectory ?? runLedgerDirectory() });
    const eventIdProbe = reviewFromLedger(ledger, sourceEventRevision, 1).message.eventId;
    const target = join(store, eventIdProbe + '.json');
    safeDirectory(store);
    if (stat(target)) {
      const receipt = checkedReceipt(target, ledger);
      if (receipt.digest !== approvedDigest) throw Error('QA handoff requires the exact review digest.');
      const cursor = loadCursor(inboxStore, receiver.id);
      const ack = evaluateDelivery(receipt.message, cursor, 0, defaultMaxHandoffs);
      return { receipt, ack, replayed: true };
    }
    const { review: current, cursor } = await readReview(sourceEventRevision, directory, options);
    if (current.digest !== approvedDigest) throw Error('QA handoff requires the exact review digest.');
    const ack = evaluateDelivery(current.message, cursor, 0, defaultMaxHandoffs);
    if (ack.status !== 'applied') {
      throw Error(`QA inbox rejected delivery (${ack.reason ?? ack.status}).`);
    }
    const taskKey = `${current.message.projectId}:${current.message.taskId}`;
    const nextCursor = CursorState.parse({
      version: 1,
      recipientId: cursor.recipientId,
      appliedSequence: current.message.sequence,
      eventDigests: { ...cursor.eventDigests, [current.message.eventId]: ledgerDigest(current.message) },
      taskHandoffCounts: { ...cursor.taskHandoffCounts, [taskKey]: (cursor.taskHandoffCounts[taskKey] ?? 0) + 1 },
    });
    const receipt = Receipt.parse({ ...current, recordedAt: new Date().toISOString() });
    await publishJson(inboxStore, join(inboxStore, `${current.message.eventId}.json`), current.message);
    await publishJson(inboxStore, join(inboxStore, 'cursor.json'), nextCursor);
    await publishJson(store, target, receipt);
    return { receipt, ack, replayed: false };
  });
}
