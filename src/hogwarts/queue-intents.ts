import { randomBytes } from 'node:crypto';
import { lstat, mkdir, open, readdir, realpath, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { projectDirectory, withProjectWriteLock } from './projects.ts';
import { readQueueReview } from './queue-review.ts';
import { ledgerDigest, type LedgerState } from './run-ledger-contracts.ts';

const entity = z.string().regex(/^[a-f0-9]{24}$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const revision = z.number().int().nonnegative().safe();
const Selection = z.object({ projectId: entity, taskId: entity, approvedDigest: digest }).strict();
const WithdrawalSelection = z.object({ projectId: entity, taskId: entity, intentDigest: digest }).strict();
const Intent = z.object({ version: z.literal(1), projectId: entity, taskId: entity,
  projectRevision: revision, ledgerRevision: revision, approvalId: z.string().regex(/^[\w-]{12,128}$/),
  approvalDigest: digest, inputManifestDigest: digest, expiresAt: z.iso.datetime(), digest }).strict();
const QueueEntry = z.object({ intent: Intent, state: z.literal('pending_launch_review'), recordedAt: z.iso.datetime() }).strict();
const Withdrawal = WithdrawalSelection.extend({ version: z.literal(1), withdrawnAt: z.iso.datetime() });
type Intent = z.infer<typeof Intent>;
type PendingEntry = z.infer<typeof QueueEntry>;
type Entry = PendingEntry | (Omit<PendingEntry, 'state'> & { state: 'withdrawn'; withdrawnAt: string });
type LedgerRun = LedgerState['runs'][number];
type QueueRun = { state: LedgerRun['state']; start: Pick<LedgerRun['start'],
  'runId' | 'projectId' | 'taskId' | 'approvalId' | 'approvalDigest' | 'inputManifestRef'> };
const maxBytes = 4096;

function taskStores(directory: string, projectId: string, taskId: string) {
  const root = join(resolve(directory), 'pending-run-intents');
  return { root, task: join(root, `${entity.parse(projectId)}-${entity.parse(taskId)}`) };
}

async function checkDirectory(path: string) {
  const entry = await lstat(path);
  const actual = await realpath(path);
  const matches = process.platform === 'win32' ? actual.toLowerCase() === path.toLowerCase() : actual === path;
  if (!entry.isDirectory() || entry.isSymbolicLink() || !matches) throw Error('Invalid queue intent directory.');
}

async function readDocument(path: string): Promise<unknown> {
  const before = await lstat(path, { bigint: true });
  if (!before.isFile() || before.ino === 0n || before.nlink !== 1n || before.size > BigInt(maxBytes)) throw Error('Invalid queue intent file.');
  const file = await open(path, 'r');
  try {
    const opened = await file.stat({ bigint: true });
    const bytes = Buffer.alloc(maxBytes + 1);
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    const after = await lstat(path, { bigint: true });
    const stable = [opened, after].every(item => item.dev === before.dev && item.ino === before.ino && item.ctimeNs === before.ctimeNs);
    if (!stable || BigInt(bytesRead) !== before.size) throw Error('Queue intent changed during read.');
    return JSON.parse(bytes.subarray(0, bytesRead).toString('utf8'));
  } finally {
    await file.close();
  }
}

export async function readQueueIntents(projectId: string, taskId: string, directory = projectDirectory()): Promise<Entry[]> {
  if (hostedOffice()) throw Error('Queue intents are available only in the local Hub terminal.');
  const { task } = taskStores(directory, projectId, taskId);
  let names: string[];
  try {
    await checkDirectory(task);
    names = await readdir(task);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const entries = new Map<string, Entry>();
  const withdrawals: string[] = [];
  for (const name of names.sort()) {
    if (/^pending-[a-f0-9]{24}\.tmp$/.test(name)) continue;
    if (/^[a-f0-9]{64}\.withdrawn\.json$/.test(name)) { withdrawals.push(name); continue; }
    if (!/^[a-f0-9]{64}\.json$/.test(name)) throw Error('Invalid queue intent name.');
    const entry = QueueEntry.parse(await readDocument(join(task, name)));
    const { digest, ...body } = entry.intent;
    if (name !== `${digest}.json` || ledgerDigest(body) !== digest || body.projectId !== projectId || body.taskId !== taskId) {
      throw Error('Queue intent evidence does not match its recorded scope.');
    }
    entries.set(digest, entry);
  }
  for (const name of withdrawals) {
    const withdrawal = Withdrawal.parse(await readDocument(join(task, name)));
    const entry = entries.get(withdrawal.intentDigest);
    if (!entry || name !== `${withdrawal.intentDigest}.withdrawn.json` || withdrawal.projectId !== projectId || withdrawal.taskId !== taskId) {
      throw Error('Queue withdrawal does not match its recorded intent.');
    }
    entries.set(withdrawal.intentDigest, { ...entry, state: 'withdrawn', withdrawnAt: withdrawal.withdrawnAt });
  }
  return [...entries.values()];
}

export async function readPendingQueueIntents(projectId: string, taskId: string, directory = projectDirectory()) {
  return (await readQueueIntents(projectId, taskId, directory)).filter(entry => entry.state === 'pending_launch_review');
}

export function matchQueueIntentRun(entry: Entry, runs: readonly QueueRun[]) {
  if (entry.state === 'withdrawn') return;
  const { intent } = entry;
  const matched = runs.find(({ start }) => start.projectId === intent.projectId && start.taskId === intent.taskId &&
    start.approvalId === intent.approvalId && start.approvalDigest === intent.approvalDigest &&
    start.inputManifestRef === `manifest:${intent.inputManifestDigest}`);
  if (matched) return { runId: matched.start.runId, state: matched.state };
}

export function projectQueueIntentStatus(entry: Entry, review: { intent: Intent | null; blockers: string[] },
  now = new Date(), runs: readonly QueueRun[] = []) {
  if (entry.state === 'withdrawn') return { ...entry, reviewState: 'withdrawn', blockers: [] } as const;
  const matchedRun = matchQueueIntentRun(entry, runs);
  if (matchedRun) return { ...entry, reviewState: 'matched_run', blockers: [], matchedRun } as const;
  const time = now.getTime();
  if (!Number.isFinite(time) || time < Date.parse(entry.recordedAt)) {
    return { ...entry, reviewState: 'clock_unverified', blockers: [] } as const;
  }
  if (time >= Date.parse(entry.intent.expiresAt)) return { ...entry, reviewState: 'expired', blockers: [] } as const;
  if (!review.intent) return { ...entry, reviewState: 'blocked', blockers: review.blockers } as const;
  return { ...entry, reviewState: review.intent.digest === entry.intent.digest ? 'current' : 'preview_changed', blockers: [] } as const;
}

async function publishQueueDocument(directory: string, name: string, value: unknown) {
  const temp = join(directory, `pending-${randomBytes(12).toString('hex')}.tmp`);
  const file = await open(temp, 'wx', 0o600);
  try {
    try {
      await file.writeFile(JSON.stringify(value));
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(temp, join(directory, name));
  } finally {
    await unlink(temp).catch(() => {});
  }
}

export async function recordQueueIntent(input: unknown, options: { directory?: string; now?: () => Date;
  review?: (projectId: string, taskId: string) => Promise<{ intent: Intent | null }> } = {}) {
  if (hostedOffice()) throw Error('Queue intents are available only in the local Hub terminal.');
  const { projectId, taskId, approvedDigest } = Selection.parse(input);
  const directory = resolve(options.directory ?? projectDirectory());
  await checkDirectory(directory);
  return withProjectWriteLock(directory, async () => {
    const entries = await readQueueIntents(projectId, taskId, directory);
    const prior = entries.find(entry => entry.intent.digest === approvedDigest);
    if (prior) return { entry: prior, replayed: true };

    const { intent: candidate } = await (options.review ?? readQueueReview)(projectId, taskId);
    if (!candidate) throw Error('A current owner-approved queue preview is required.');
    const intent = Intent.parse(candidate);
    const { digest, ...body } = intent;
    if (digest !== approvedDigest || ledgerDigest(body) !== digest || intent.projectId !== projectId || intent.taskId !== taskId) {
      throw Error('The current queue preview differs from the approved queue preview.');
    }
    const now = (options.now ?? (() => new Date()))();
    if (now.getTime() >= Date.parse(intent.expiresAt)) throw Error('The approved queue preview expired.');
    if (entries.some(entry => entry.state === 'pending_launch_review' && entry.intent.approvalId === intent.approvalId)) {
      throw Error('This approval already has a recorded queue intent.');
    }

    const entry = QueueEntry.parse({ intent, state: 'pending_launch_review', recordedAt: now.toISOString() });
    const { root, task } = taskStores(directory, projectId, taskId);
    for (const path of [root, task]) {
      await mkdir(path, { mode: 0o700 }).catch(error => {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      });
      await checkDirectory(path);
    }
    await publishQueueDocument(task, `${digest}.json`, entry);
    return { entry, replayed: false };
  });
}

export async function withdrawQueueIntent(input: unknown, options: { directory?: string; now?: () => Date } = {}) {
  if (hostedOffice()) throw Error('Queue intents are available only in the local Hub terminal.');
  const selection = WithdrawalSelection.parse(input);
  const { projectId, taskId, intentDigest } = selection;
  const directory = resolve(options.directory ?? projectDirectory());
  await checkDirectory(directory);
  return withProjectWriteLock(directory, async () => {
    const entries = await readQueueIntents(projectId, taskId, directory);
    const original = entries.find(entry => entry.intent.digest === intentDigest);
    if (!original) throw Error('No recorded queue intent matches this selection.');
    if (original.state === 'withdrawn') return { entry: original, replayed: true };

    const withdrawnAt = (options.now?.() ?? new Date()).toISOString();
    const { task } = taskStores(directory, projectId, taskId);
    await checkDirectory(task);
    await publishQueueDocument(task, `${intentDigest}.withdrawn.json`, Withdrawal.parse({ ...selection, version: 1, withdrawnAt }));
    return { entry: { ...original, state: 'withdrawn', withdrawnAt }, replayed: false } as const;
  });
}
