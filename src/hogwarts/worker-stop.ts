import { randomBytes } from 'node:crypto';
import { closeSync, fsyncSync, openSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { bytes, safeDirectory, stat } from './execution-migration-state.ts';
import { projectDirectory, withProjectWriteLock } from './projects.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';
import { RunStart } from './runtime-protocol.ts';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const fenceNumber = z.number().int().positive().safe();
const Target = z.object({
  runId: RunStart.shape.runId, projectId: RunStart.shape.projectId, taskId: RunStart.shape.taskId,
  role: RunStart.shape.role, fence: fenceNumber, state: z.enum(['reserved', 'running']),
  controller: z.object({
    pid: z.number().int().min(1).max(2147483647),
    processStartedAt: z.iso.datetime(), leaseStartedAt: z.iso.datetime(),
  }).strict(),
}).strict();
export type StopTarget = z.infer<typeof Target>;
const Request = z.object({ version: z.literal(1), target: Target, digest: hash, requestedAt: z.iso.datetime() }).strict();
const Received = z.object({ version: z.literal(1), requestDigest: hash, receivedAt: z.iso.datetime() }).strict();
const Outcome = z.object({ version: z.literal(1), requestDigest: hash, recordedAt: z.iso.datetime(),
  termination: z.enum(['driver_confirmed', 'unconfirmed', 'no_job_started']),
}).strict();
export type WorkerStopSettlement = (termination: z.infer<typeof Outcome>['termination']) => void;
const Selection = z.object({ runId: RunStart.shape.runId, fence: fenceNumber, digest: hash }).strict();
const StatusSelection = Selection.omit({ digest: true });
type Review = () => Promise<{ target: StopTarget | null; digest: string | null }>;
type Lease = Pick<StopTarget, 'runId' | 'projectId' | 'taskId' | 'role' | 'fence'> & { leaseStartedAt: string };

export const workerStopDigest = (target: StopTarget) =>
  ledgerDigest({ version: 1, action: 'review_worker_emergency_stop', target: Target.parse(target) });

function paths(directory: string, runId: string, fence: number) {
  const store = join(resolve(directory), 'worker-stop-requests');
  const stem = join(store, ledgerDigest({ runId, fence }));
  safeDirectory(store);
  return { store, request: stem + '.json', received: stem + '.received.json', outcome: stem + '.outcome.json' };
}

function readRecord<T>(file: string, schema: z.ZodType<T>) {
  return stat(file) ? schema.parse(JSON.parse(bytes(file, 4096).toString('utf8'))) : null;
}

function requestAt(path: string, runId: string, fence: number) {
  const request = readRecord(path, Request);
  if (request && (request.target.runId !== runId || request.target.fence !== fence ||
      workerStopDigest(request.target) !== request.digest)) throw Error('Invalid worker stop request.');
  return request;
}

function records(location: ReturnType<typeof paths>, runId: string, fence: number) {
  // Reading in reverse publication order avoids transient orphan reports during a stop.
  const outcome = readRecord(location.outcome, Outcome);
  const received = readRecord(location.received, Received);
  const request = requestAt(location.request, runId, fence);
  if ((received && received.requestDigest !== request?.digest) ||
      (outcome && (!received || outcome.requestDigest !== request?.digest))) throw Error('Invalid worker stop evidence.');
  return { request, received, outcome };
}

export function readWorkerStopStatus(input: unknown, directory = projectDirectory()) {
  if (hostedOffice()) throw Error('Emergency stop status is available only in the local office.');
  const { runId, fence } = StatusSelection.parse(input);
  const evidence = records(paths(directory, runId, fence), runId, fence);
  const state: z.infer<typeof Outcome>['termination'] | 'received' | 'requested' | 'no_request' =
    evidence.outcome?.termination ?? (evidence.received ? 'received' : evidence.request ? 'requested' : 'no_request');
  return { version: 1, runId, fence, state, ...evidence };
}

function publish(store: string, file: string, record: object) {
  const temp = join(store, 'pending-' + randomBytes(12).toString('hex') + '.tmp');
  const fd = openSync(temp, 'wx', 0o600);
  try {
    try {
      writeFileSync(fd, JSON.stringify(record));
      fsyncSync(fd);
    } finally { closeSync(fd); }
    renameSync(temp, file);
  } finally {
    try { unlinkSync(temp); } catch { /* The published record already owns the contents. */ }
  }
}

export async function recordWorkerStopRequest(input: unknown, readReview: Review, directory = projectDirectory()) {
  if (hostedOffice()) throw Error('Emergency stop requests are available only in the local Hub terminal.');
  const { runId, fence, digest } = Selection.parse(input);
  const location = paths(directory, runId, fence);
  const replay = () => {
    const evidence = records(location, runId, fence);
    if (!evidence.request) return null;
    if (evidence.request.digest !== digest) throw Error('A different stop request already exists for this run and fence.');
    return { ...evidence, request: evidence.request, replayed: true };
  };
  const validate = async () => {
    const { target, digest: currentDigest } = await readReview();
    if (!target || currentDigest !== digest || workerStopDigest(target) !== digest ||
        target.runId !== runId || target.fence !== fence) throw Error('Emergency stop requires the exact current review.');
    return target;
  };
  const prior = replay();
  if (prior) return prior;
  await validate();
  // Use a separate lock so a controller blocked on a usage sample can still receive a stop.
  return withProjectWriteLock(location.store, async () => {
    safeDirectory(location.store);
    const prior = replay();
    if (prior) return prior;
    const target = await validate();
    safeDirectory(location.store);
    const request = Request.parse({ version: 1, target, digest, requestedAt: new Date().toISOString() });
    publish(location.store, location.request, request);
    return { request, received: null, outcome: null, replayed: false };
  }, 1000);
}

export function findWorkerStopRequest(directory: string, lease: Lease): (() => WorkerStopSettlement | null) | null {
  const location = paths(directory, lease.runId, lease.fence);
  const request = requestAt(location.request, lease.runId, lease.fence);
  if (!request) return null;
  const { target } = request;
  if (target.projectId !== lease.projectId || target.taskId !== lease.taskId || target.role !== lease.role ||
      target.controller.pid !== process.pid || target.controller.leaseStartedAt !== lease.leaseStartedAt ||
      stat(location.received) || stat(location.outcome)) return null;
  return () => {
    safeDirectory(location.store);
    const current = requestAt(location.request, lease.runId, lease.fence);
    if (current?.digest !== request.digest || stat(location.received) || stat(location.outcome)) return null;
    publish(location.store, location.received, Received.parse({ version: 1,
      requestDigest: request.digest, receivedAt: new Date().toISOString() }));
    return (termination: z.infer<typeof Outcome>['termination']) => {
      safeDirectory(location.store);
      publish(location.store, location.outcome, Outcome.parse({ version: 1,
        requestDigest: request.digest, termination, recordedAt: new Date().toISOString() }));
    };
  };
}
