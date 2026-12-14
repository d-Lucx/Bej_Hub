import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { bytes, safeDirectory, stat } from './execution-migration-state.ts';
import { withProjectWriteLock } from './projects.ts';

const hash = z.string().regex(/^[a-f0-9]{64}$/);

export const HeartbeatPayloadSchema = z
  .object({
    version: z.literal(1),
    laptopInstanceId: z.string().regex(/^[a-z0-9][a-z0-9-]{2,63}$/),
    ledgerRevision: z.number().int().nonnegative().safe(),
    activeRunId: z.string().min(8).max(128).nullable(),
    admissionState: z.enum(['open', 'paused', 'unavailable']),
    sequence: z.number().int().positive().safe(),
    observedAt: z.iso.datetime(),
    expiresAfterMs: z.number().int().min(10_000).max(600_000),
  })
  .strict();

export const SignedHeartbeatSchema = z
  .object({
    payload: HeartbeatPayloadSchema,
    signature: hash,
  })
  .strict();

export type HeartbeatPayload = z.infer<typeof HeartbeatPayloadSchema>;
export type SignedHeartbeat = z.infer<typeof SignedHeartbeatSchema>;

function signPayload(payload: HeartbeatPayload, secret: string) {
  if (!secret || secret.length < 16) throw Error('Heartbeat signing secret must be at least 16 characters.');
  return createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
}

/** Signs a redacted local heartbeat status report with HMAC-SHA256. */
export function issueSignedHeartbeat(
  input: {
    laptopInstanceId: string;
    ledgerRevision: number;
    activeRunId: string | null;
    admissionState: 'open' | 'paused' | 'unavailable';
    sequence: number;
    now?: Date;
    expiresAfterMs?: number;
  },
  secret: string,
): SignedHeartbeat {
  const payload = HeartbeatPayloadSchema.parse({
    version: 1,
    laptopInstanceId: input.laptopInstanceId,
    ledgerRevision: input.ledgerRevision,
    activeRunId: input.activeRunId,
    admissionState: input.admissionState,
    sequence: input.sequence,
    observedAt: (input.now ?? new Date()).toISOString(),
    expiresAfterMs: input.expiresAfterMs ?? 90_000,
  });
  return { payload, signature: signPayload(payload, secret) };
}

/** Constant-time verification of a signed heartbeat envelope. */
export function verifySignedHeartbeat(envelope: unknown, secret: string): { valid: true; payload: HeartbeatPayload } | { valid: false } {
  const parsed = SignedHeartbeatSchema.safeParse(envelope);
  if (!parsed.success || !secret || secret.length < 16) return { valid: false };
  const expected = Buffer.from(signPayload(parsed.data.payload, secret), 'hex');
  const received = Buffer.from(parsed.data.signature, 'hex');
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { valid: false };
  }
  return { valid: true, payload: parsed.data.payload };
}

function heartbeatFile(directory: string) {
  return join(resolve(directory), 'remote-heartbeat.json');
}

export async function readRecordedHeartbeat(directory: string): Promise<HeartbeatPayload | null> {
  const dir = resolve(directory);
  safeDirectory(dir);
  const file = heartbeatFile(dir);
  if (!stat(file)) return null;
  return HeartbeatPayloadSchema.parse(JSON.parse(bytes(file, 32768).toString('utf8')));
}

/** Persists a fresh heartbeat from the recorded laptop with an advancing sequence. */
export async function recordVerifiedHeartbeat(
  envelope: SignedHeartbeat,
  secret: string,
  { directory, now = () => new Date() }: { directory: string; now?: () => Date },
): Promise<HeartbeatPayload> {
  const checked = verifySignedHeartbeat(envelope, secret);
  if (!checked.valid) throw Error('Invalid remote heartbeat signature.');
  const dir = resolve(directory);
  return withProjectWriteLock(dir, async () => {
    const existing = await readRecordedHeartbeat(dir);
    const observedAt = Date.parse(checked.payload.observedAt);
    const age = now().getTime() - observedAt;
    if (!Number.isFinite(age) || age < 0 || age >= checked.payload.expiresAfterMs) {
      throw Error('Heartbeat observation is outside its freshness window.');
    }
    if (existing && checked.payload.laptopInstanceId !== existing.laptopInstanceId) {
      throw Error('Heartbeat laptop differs from the recorded laptop.');
    }
    if (existing && checked.payload.sequence <= existing.sequence) {
      throw Error(`Stale or replayed heartbeat sequence ${checked.payload.sequence} <= ${existing.sequence}.`);
    }
    if (existing && observedAt < Date.parse(existing.observedAt)) {
      throw Error('Heartbeat observation precedes the last recorded contact.');
    }
    await mkdir(dir, { recursive: true, mode: 0o700 });
    safeDirectory(dir);
    const temp = join(dir, `pending-${randomBytes(12).toString('hex')}.tmp`);
    const handle = await open(temp, 'wx', 0o600);
    try {
      try {
        await handle.writeFile(JSON.stringify(checked.payload, null, 2));
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temp, heartbeatFile(dir));
    } finally {
      await unlink(temp).catch(() => {});
    }
    return checked.payload;
  });
}

export interface HeartbeatHealth {
  laptopInstanceId?: string;
  sequence?: number;
  status: 'online' | 'stale' | 'offline' | 'unconfigured' | 'unavailable';
  lastContactAt: string | null;
  ageSeconds: number | null;
  activeRunId: string | null;
  ledgerRevision: number | null;
}

export async function readHeartbeatHealth(directory: string, now = () => new Date()): Promise<HeartbeatHealth> {
  try {
    return evaluateHeartbeatHealth(await readRecordedHeartbeat(directory), now());
  } catch {
    return { ...evaluateHeartbeatHealth(null), status: 'unavailable' };
  }
}

/** Projects verified heartbeat recency into explicit online / stale / offline / unconfigured states. */
export function evaluateHeartbeatHealth(
  latest: HeartbeatPayload | null,
  now = new Date(),
  offlineAfterMs = 300_000,
): HeartbeatHealth {
  if (!latest) {
    return { status: 'unconfigured', lastContactAt: null, ageSeconds: null, activeRunId: null, ledgerRevision: null };
  }
  const ageMs = now.getTime() - Date.parse(latest.observedAt);
  const ageSeconds = Number.isFinite(ageMs) ? Math.max(0, Math.round(ageMs / 1000)) : null;
  let status: HeartbeatHealth['status'];
  if (!Number.isFinite(ageMs) || ageMs < 0) status = 'stale';
  else if (ageMs >= offlineAfterMs) status = 'offline';
  else if (ageMs >= latest.expiresAfterMs) status = 'stale';
  else status = 'online';

  return {
    status,
    laptopInstanceId: latest.laptopInstanceId,
    sequence: latest.sequence,
    lastContactAt: latest.observedAt,
    ageSeconds,
    activeRunId: latest.activeRunId,
    ledgerRevision: latest.ledgerRevision,
  };
}

/**
 * Reconciles task revisions, pending approvals, and missed reminders on laptop reconnect
 * without falling back to unattended cloud execution.
 */
export function reconcileReconnectState(input: {
  expectedProjectRevision: number;
  actualProjectRevision: number;
  pendingApprovals: Array<{ id: string; expiresAt: string; taskRevision: string }>;
  currentTaskRevision: string;
  missedReminderIds: string[];
  now?: Date;
}) {
  const nowMs = (input.now ?? new Date()).getTime();
  const validApprovalIds: string[] = [];
  const invalidatedApprovalIds: string[] = [];

  for (const approval of input.pendingApprovals) {
    const expiry = Date.parse(approval.expiresAt);
    const expired = !Number.isFinite(expiry) || !Number.isFinite(nowMs) || expiry <= nowMs;
    const staleRevision = approval.taskRevision !== input.currentTaskRevision;
    if (expired || staleRevision) invalidatedApprovalIds.push(approval.id);
    else validApprovalIds.push(approval.id);
  }

  return {
    allowCloudFallback: false as const,
    versionConflict: input.expectedProjectRevision !== input.actualProjectRevision,
    validApprovalIds,
    invalidatedApprovalIds,
    missedReminderIds: [...input.missedReminderIds],
  };
}

/** Signs and delivers an authenticated loopback heartbeat packet to `/api/hogwarts/heartbeat`. */
export async function sendSignedHeartbeat(input: {
  url: string;
  secret: string;
  laptopInstanceId: string;
  ledgerRevision: number;
  activeRunId: string | null;
  admissionState: 'open' | 'paused' | 'unavailable';
  sequence: number;
  now?: () => Date;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; health: HeartbeatHealth }> {
  const signed = issueSignedHeartbeat(
    {
      laptopInstanceId: input.laptopInstanceId,
      ledgerRevision: input.ledgerRevision,
      activeRunId: input.activeRunId,
      admissionState: input.admissionState,
      sequence: input.sequence,
      now: input.now?.(),
    },
    input.secret,
  );
  const fetcher = input.fetchImpl ?? fetch;
  const res = await fetcher(input.url, {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(signed),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; health?: HeartbeatHealth; error?: string };
  if (!res.ok || !body.health) {
    throw Error(body.error ?? `Heartbeat delivery failed (HTTP ${res.status}).`);
  }
  return { ok: Boolean(body.ok), health: body.health };
}
