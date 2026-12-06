import { randomBytes } from 'node:crypto';
import { mkdir, open, readdir, rename, unlink } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { bytes, safeDirectory, stat } from './execution-migration-state.ts';
import { projectDirectory, readProjects, withProjectWriteLock } from './projects.ts';
import { ledgerDigest, type LedgerState } from './run-ledger-contracts.ts';
import { readRunLedger, runLedgerDirectory } from './run-ledger.ts';
import { RunEvent } from './runtime-protocol.ts';

type Options = { directory?: string; ledgerDirectory?: string };
const receiver = { kind: 'owner', id: 'development-review-inbox' } as const;
const Receipt = z.object({
  sourceEventRevision: z.number().int().positive().safe(),
  message: RunEvent,
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  recordedAt: z.iso.datetime(),
}).strict();
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const Acknowledgment = z.object({
  version: z.literal(1),
  action: z.literal('acknowledge_development_inbox_receipt'),
  eventId: hash,
  handoffDigest: hash,
  receiptDigest: hash,
  digest: hash,
  acknowledgedAt: z.iso.datetime(),
}).strict();
const inbox = (directory: string) => join(directory, 'development-inbox');
const badReceipt = () => Error('A Development inbox receipt could not be verified.');

function localDirectory(options: Options) {
  if (hostedOffice()) throw Error('The Development review inbox is available only in the local Hub terminal.');
  return resolve(options.directory ?? projectDirectory());
}

function reviewFromLedger(ledger: LedgerState, sourceEventRevision: number) {
  const source = ledger.outbox.find(event => event.revision === sourceEventRevision && event.kind === 'run.finished');
  const run = source && ledger.runs.find(({ start, state }) => start.runId === source.runId && start.projectId === source.projectId &&
    start.taskId === source.taskId && start.role === 'research' && state === 'completed');
  if (!source || !run?.artifactManifestRef || !run.terminationEvidenceRef) {
    throw Error('Select an existing completed Research event with a recorded artifact and termination receipt.');
  }
  const message = RunEvent.parse({
    version: 1, runId: run.start.runId, taskId: source.taskId, projectId: source.projectId,
    eventId: ledgerDigest({ source: source.id, receiver }), sequence: 1, at: source.at,
    correlationId: run.start.requestId, causationId: source.id,
    sender: { kind: 'controller', id: 'hub-run-controller' }, recipient: receiver,
    type: 'run.completed', payloadRef: 'event:' + source.payloadDigest,
    terminationEvidenceRef: run.terminationEvidenceRef, artifactManifestRef: run.artifactManifestRef,
  });
  const body = { sourceEventRevision, message };
  return { ...body, digest: ledgerDigest(body) };
}

async function readReview(sourceEventRevision: number, directory: string, options: Options) {
  const ledger = await readRunLedger({ directory: options.ledgerDirectory ?? runLedgerDirectory() });
  const review = reviewFromLedger(ledger, sourceEventRevision);
  const { projects } = await readProjects(directory);
  if (!projects.find(project => project.id === review.message.projectId)?.tasks.some(task => task.id === review.message.taskId)) {
    throw Error('The completed Research event must match a saved project task.');
  }
  return { ledger, review };
}

export async function reviewDevelopmentHandoff(sourceEventRevision: number, options: Options = {}) {
  return (await readReview(sourceEventRevision, localDirectory(options), options)).review;
}

function checkedReceipt(file: string, ledger: LedgerState) {
  try {
    const receipt = Receipt.parse(JSON.parse(bytes(file, 4096).toString('utf8')));
    const review = reviewFromLedger(ledger, receipt.sourceEventRevision);
    if (basename(file) !== review.message.eventId + '.json' || receipt.digest !== review.digest ||
        ledgerDigest(receipt.message) !== ledgerDigest(review.message)) throw badReceipt();
    return receipt;
  } catch {
    throw badReceipt();
  }
}

function acknowledgmentReview(receipt: z.infer<typeof Receipt>) {
  const body = { version: 1 as const, action: 'acknowledge_development_inbox_receipt' as const,
    eventId: receipt.message.eventId, handoffDigest: receipt.digest, receiptDigest: ledgerDigest(receipt) };
  return { ...body, digest: ledgerDigest(body) };
}

function checkedAcknowledgment(file: string, receipt: z.infer<typeof Receipt>) {
  try {
    const { acknowledgedAt, ...review } = Acknowledgment.parse(JSON.parse(bytes(file, 4096).toString('utf8')));
    if (ledgerDigest(review) !== ledgerDigest(acknowledgmentReview(receipt))) throw Error();
    return { ...review, acknowledgedAt };
  } catch {
    throw Error('The Development inbox acknowledgment could not be verified.');
  }
}

export async function readDevelopmentInbox(options: Options = {}) {
  const store = inbox(localDirectory(options));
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

export async function readOwnerDevelopmentInbox(options: Options = {}) {
  try {
    return (await readDevelopmentInbox(options)).map(receipt => ({
      sourceEventRevision: receipt.sourceEventRevision, acknowledged: 'acknowledgment' in receipt,
    }));
  } catch {
    return null;
  }
}

async function publishInboxRecord(store: string, target: string, record: z.infer<typeof Receipt> | z.infer<typeof Acknowledgment>) {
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

async function readInboxSource(store: string, selection: string | number, options: Options) {
  safeDirectory(store);
  const ledger = await readRunLedger({ directory: options.ledgerDirectory ?? runLedgerDirectory() });
  const missing = () => Error(typeof selection === 'number' ?
    `No saved Development inbox receipt for Research event ${selection}.` :
    'Select a recorded handoff in the Development inbox.');
  let eventId: string;
  if (typeof selection === 'number') {
    if (!ledger.outbox.some(event => event.revision === selection)) throw missing();
    eventId = reviewFromLedger(ledger, selection).message.eventId;
  } else {
    eventId = hash.parse(selection);
  }
  const source = join(store, eventId + '.json');
  if (!stat(source)) throw missing();
  return checkedReceipt(source, ledger);
}

export async function reviewDevelopmentInboxAcknowledgment(selection: string | number, options: Options = {}) {
  const store = inbox(localDirectory(options));
  const receipt = await readInboxSource(store, selection, options);
  const marker = join(store, receipt.message.eventId + '.ack.json');
  if (stat(marker)) {
    checkedAcknowledgment(marker, receipt);
    throw Error('This Development inbox receipt is already acknowledged.');
  }
  return acknowledgmentReview(receipt);
}

export async function acknowledgeDevelopmentInboxReceipt(eventId: string, approvedDigest: string, options: Options = {}) {
  const directory = localDirectory(options);
  const store = inbox(directory);
  const preview = await readInboxSource(store, eventId, options);
  if (acknowledgmentReview(preview).digest !== approvedDigest) throw Error('Inbox acknowledgment requires the exact review digest.');
  return withProjectWriteLock(directory, async () => {
    const receipt = await readInboxSource(store, eventId, options);
    const review = acknowledgmentReview(receipt);
    if (review.digest !== approvedDigest) throw Error('Inbox acknowledgment requires the exact review digest.');
    const target = join(store, review.eventId + '.ack.json');
    if (stat(target)) return { acknowledgment: checkedAcknowledgment(target, receipt), replayed: true };
    const acknowledgment = Acknowledgment.parse({ ...review, acknowledgedAt: new Date().toISOString() });
    await publishInboxRecord(store, target, acknowledgment);
    return { acknowledgment, replayed: false };
  });
}

export async function recordDevelopmentHandoff(sourceEventRevision: number, approvedDigest: string, options: Options = {}) {
  const directory = localDirectory(options);
  const store = inbox(directory);
  const { review: reviewed } = await readReview(sourceEventRevision, directory, options);
  if (reviewed.digest !== approvedDigest) throw Error('Development handoff requires the exact review digest.');
  safeDirectory(store);
  return withProjectWriteLock(directory, async () => {
    const { ledger, review: current } = await readReview(sourceEventRevision, directory, options);
    if (current.digest !== approvedDigest) throw Error('Development handoff requires the exact review digest.');
    const target = join(store, current.message.eventId + '.json');
    safeDirectory(store);
    if (stat(target)) return { receipt: checkedReceipt(target, ledger), replayed: true };
    await mkdir(store, { recursive: true, mode: 0o700 });
    safeDirectory(store);
    const receipt = Receipt.parse({ ...current, recordedAt: new Date().toISOString() });
    await publishInboxRecord(store, target, receipt);
    return { receipt, replayed: false };
  });
}
