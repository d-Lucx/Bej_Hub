import { createHash, randomBytes } from 'node:crypto';
import { mkdir, open, readFile, readdir, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { Assignment, AssignmentCommand, type AssignCommand, type AssignmentMap, type AssignmentRecord } from './assignment-contracts.ts';
import type { SecretarySnapshot } from './contracts.ts';

export const assignmentDirectory = () => join(process.cwd(), 'data', 'hogwarts-assignments');
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const taskKey = (instance: string, source: string) => digest(JSON.stringify([instance, source]));
const Commit = z.object({
  schema: z.literal(1), sequence: z.number().int().positive(),
  idempotencyKey: z.string(), requestHash: z.string().regex(/^[a-f0-9]{64}$/),
  assignment: Assignment,
}).strict();
type CommitRecord = z.infer<typeof Commit>;

export class AssignmentError extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

async function journal(directory: string): Promise<CommitRecord[]> {
  let names: string[];
  try { names = await readdir(directory); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw new AssignmentError('Assignment storage is unavailable.', 503); }
  const files = names.filter(name => name.endsWith('.json')).sort();
  const commits: CommitRecord[] = [];
  const versions = new Map<string, number>();
  const keys = new Set<string>();
  try {
    for (const [index, name] of files.entries()) {
      if (!/^\d{12}\.json$/.test(name)) throw new Error();
      const raw = await readFile(join(directory, name), 'utf8');
      if (raw.length > 8192) throw new Error();
      const entry = Commit.parse(JSON.parse(raw));
      const a = entry.assignment;
      if (entry.sequence !== index + 1 || name !== `${String(entry.sequence).padStart(12, '0')}.json`
          || a.taskKey !== taskKey(a.secretaryInstanceId, a.sourceIdentity)
          || a.version !== (versions.get(a.taskKey) ?? 0) + 1 || keys.has(entry.idempotencyKey)) throw new Error();
      versions.set(a.taskKey, a.version); keys.add(entry.idempotencyKey); commits.push(entry);
    }
  } catch { throw new AssignmentError('Assignment storage needs recovery; no changes were saved.', 503); }
  return commits;
}

function latest(commits: CommitRecord[], key: string): AssignmentRecord | undefined {
  return commits.findLast(entry => entry.assignment.taskKey === key)?.assignment;
}

function replay(commits: CommitRecord[], command: AssignCommand) {
  const previous = commits.find(entry => entry.idempotencyKey === command.idempotencyKey);
  if (!previous) return null;
  if (previous.requestHash !== digest(JSON.stringify(command))) throw new AssignmentError('The idempotency key was already used for a different assignment.');
  return { assignment: previous.assignment, current: latest(commits, previous.assignment.taskKey)!, replayed: true };
}

export async function assignmentsForSnapshot(snapshot: SecretarySnapshot, directory = assignmentDirectory()): Promise<AssignmentMap> {
  const commits = await journal(directory);
  const result: AssignmentMap = {};
  for (const task of snapshot.plan?.tasks ?? []) {
    const assignment = latest(commits, taskKey(snapshot.secretaryInstanceId, task.sourceIdentity));
    if (assignment) result[task.id] = assignment;
  }
  return result;
}

export async function assignTask(input: unknown, options: {
  directory?: string;
  loadSnapshot: (date: string) => Promise<SecretarySnapshot>;
  now?: () => Date;
}) {
  const parsed = AssignmentCommand.safeParse(input);
  if (!parsed.success) throw new AssignmentError('Invalid assignment request.', 400);
  const command = parsed.data;
  const directory = options.directory ?? assignmentDirectory();
  const earlier = replay(await journal(directory), command);
  if (earlier) return earlier;
  const snapshot = await options.loadSnapshot(command.date);
  if (snapshot.snapshotVersion !== command.snapshotVersion || snapshot.secretaryInstanceId !== command.secretaryInstanceId || snapshot.date !== command.date) {
    throw new AssignmentError('The plan changed. Refresh it before assigning this task.');
  }
  if (!snapshot.plan?.tasks.some(task => task.id === command.taskId && task.sourceIdentity === command.sourceIdentity)) {
    throw new AssignmentError('This task is no longer in the selected plan.', 404);
  }
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const lockPath = join(directory, 'write.lock');
  let lock: Awaited<ReturnType<typeof open>> | undefined;
  let temporary: string | undefined;
  try {
    try { lock = await open(lockPath, 'wx', 0o600); }
    catch { throw new AssignmentError('Assignment storage is busy or locked. Retry after the current save finishes.', 503); }
    const commits = await journal(directory);
    const alreadySaved = replay(commits, command);
    if (alreadySaved) return alreadySaved;
    const key = taskKey(command.secretaryInstanceId, command.sourceIdentity);
    const previous = latest(commits, key);
    if ((previous?.version ?? 0) !== command.expectedVersion) throw new AssignmentError('The assignment changed. Refresh before saving your choice.');
    const assignment: AssignmentRecord = {
      taskKey: key, secretaryInstanceId: command.secretaryInstanceId, sourceIdentity: command.sourceIdentity,
      assignee: command.assignee, version: command.expectedVersion + 1,
      updatedAt: (options.now?.() ?? new Date()).toISOString(), execution: 'unavailable',
    };
    const entry = { schema: 1, sequence: commits.length + 1, idempotencyKey: command.idempotencyKey, requestHash: digest(JSON.stringify(command)), assignment };
    temporary = join(directory, `pending-${randomBytes(12).toString('hex')}.tmp`);
    const file = await open(temporary, 'wx', 0o600);
    try { await file.writeFile(JSON.stringify(entry)); await file.sync(); } finally { await file.close(); }
    // Immutable commit publication is the sole mutation boundary. A lost response can replay it.
    await rename(temporary, join(directory, `${String(entry.sequence).padStart(12, '0')}.json`));
    return { assignment, current: assignment, replayed: false };
  } catch (error) {
    if (error instanceof AssignmentError) throw error;
    throw new AssignmentError('Assignment storage is unavailable. Refresh before retrying the same request.', 503);
  } finally {
    if (temporary) await unlink(temporary).catch(() => {});
    if (lock) { await lock.close(); await unlink(lockPath).catch(() => {}); }
  }
}

/** Local explicit recovery only after Hub has stopped. Never discards journal records. */
export async function resetAssignmentLock(directory = assignmentDirectory()) {
  await unlink(join(directory, 'write.lock')).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
