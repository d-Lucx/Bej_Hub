import { randomBytes } from 'node:crypto';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { bytes, safeDirectory, stat } from './execution-migration-state.ts';
import { withProjectWriteLock } from './projects.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const idempotencyKey = z.string().regex(/^[A-Za-z0-9_.:-]{4,128}$/);
const nonNegInt = z.number().int().nonnegative().safe();
const positiveInt = z.number().int().positive().safe();

const ActorSourceSchema = z.enum(['hub', 'discord', 'cli']);
const ApprovalPreviewSchema = z
  .object({
    version: z.literal(1),
    domain: z.string().regex(/^[a-z][a-z0-9_-]{2,48}$/),
    action: z.string().regex(/^[a-z][a-z0-9_-]{2,48}$/),
    actorSource: ActorSourceSchema,
    resourceId: z.string().min(1).max(160),
    expectedRevision: nonNegInt,
    policyDigest: hash,
    payloadDigest: hash,
    issuedAt: z.iso.datetime(),
    expiresAt: z.iso.datetime(),
    digest: hash,
  })
  .strict();

export type ActionApprovalPreview = z.infer<typeof ApprovalPreviewSchema>;

const JournalSchema = z
  .object({
    version: z.literal(1),
    revision: nonNegInt,
    consumedDigests: z.record(
      hash,
      z.object({ revision: positiveInt, consumedAt: z.iso.datetime(), idempotencyKey }).strict(),
    ),
    receipts: z.record(
      idempotencyKey,
      z.object({ revision: positiveInt, approvedDigest: hash, consumedAt: z.iso.datetime() }).strict(),
    ),
  })
  .strict();

type JournalState = z.infer<typeof JournalSchema>;

export const approvalsDirectory = () => join(process.cwd(), 'data', 'hogwarts-projects');

function journalFile(directory: string) {
  return join(resolve(directory), 'action-approvals.json');
}

function loadJournalSync(directory: string): JournalState {
  const dir = resolve(directory);
  safeDirectory(dir);
  const file = journalFile(dir);
  if (!stat(file)) return { version: 1, revision: 0, consumedDigests: {}, receipts: {} };
  return JournalSchema.parse(JSON.parse(bytes(file, 262144).toString('utf8')));
}

async function publishJournal(directory: string, state: JournalState) {
  const dir = resolve(directory);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  safeDirectory(dir);
  const temp = join(dir, 'approval-pending-' + randomBytes(12).toString('hex') + '.tmp');
  const handle = await open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(JSON.stringify(state, null, 2));
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, journalFile(dir));
  } finally {
    await unlink(temp).catch(() => {});
  }
}

/** Creates a short-lived canonical preview digest binding actor, resource, revision, policy, and payload. */
export function previewActionApproval(
  input: {
    domain: string;
    action: string;
    actorSource: 'hub' | 'discord' | 'cli';
    resourceId: string;
    expectedRevision: number;
    policyDigest: string;
    payload: unknown;
    ttlSeconds?: number;
  },
  now: () => Date = () => new Date(),
): ActionApprovalPreview {
  const issued = now();
  const ttl = Math.max(30, Math.min(1800, Math.floor(input.ttlSeconds ?? 300)));
  const expires = new Date(issued.getTime() + ttl * 1000);
  const payloadDigest = ledgerDigest(input.payload ?? null);
  const core = {
    version: 1 as const,
    domain: input.domain,
    action: input.action,
    actorSource: input.actorSource,
    resourceId: input.resourceId,
    expectedRevision: nonNegInt.parse(input.expectedRevision),
    policyDigest: hash.parse(input.policyDigest),
    payloadDigest,
    issuedAt: issued.toISOString(),
    expiresAt: expires.toISOString(),
  };
  return ApprovalPreviewSchema.parse({ ...core, digest: ledgerDigest(core) });
}

/** Atomically validates exact digest, policy, revision, TTL, and single-use consumption across Hub/Discord/CLI. */
export async function consumeActionApproval(
  input: {
    preview: ActionApprovalPreview;
    approvedDigest: string;
    actualRevision: number;
    actualPolicyDigest: string;
    idempotencyKey: string;
  },
  { directory = approvalsDirectory(), now = () => new Date() }: { directory?: string; now?: () => Date } = {},
): Promise<{ consumed: true; replayed: boolean; revision: number }> {
  if (hostedOffice()) throw Error('Action approvals can only be consumed in the local office.');
  const preview = ApprovalPreviewSchema.parse(input.preview);
  const { digest: _d, ...core } = preview;
  if (ledgerDigest(core) !== preview.digest || preview.digest !== input.approvedDigest) {
    throw Error('Action approval digest mismatch.');
  }
  if (input.actualPolicyDigest !== preview.policyDigest) {
    throw Error('Policy changed since approval preview was generated (policy mismatch).');
  }
  if (input.actualRevision !== preview.expectedRevision) {
    throw Error(`Resource revision ${input.actualRevision} does not match approved revision ${preview.expectedRevision}.`);
  }
  const key = idempotencyKey.parse(input.idempotencyKey);
  return withProjectWriteLock(directory, async () => {
    const currentNow = now();
    const expiresAt = Date.parse(preview.expiresAt);
    const issuedAt = Date.parse(preview.issuedAt);
    if (expiresAt <= currentNow.getTime() || issuedAt > currentNow.getTime() ||
        expiresAt <= issuedAt || expiresAt - issuedAt > 1800_000) {
      throw Error('Approval preview has expired or has an invalid validity window; generate a fresh preview.');
    }
    const journal = loadJournalSync(directory);
    const existingReceipt = journal.receipts[key];
    if (existingReceipt) {
      if (existingReceipt.approvedDigest !== input.approvedDigest) {
        throw Error('Conflicting reuse of approval idempotencyKey.');
      }
      return { consumed: true as const, replayed: true, revision: existingReceipt.revision };
    }
    if (journal.consumedDigests[preview.digest]) {
      throw Error('Approval digest has already been consumed (spent).');
    }

    const nextRev = journal.revision + 1;
    const consumedAt = currentNow.toISOString();
    const consumedEntries = Object.entries({
      ...journal.consumedDigests,
      [preview.digest]: { revision: nextRev, consumedAt, idempotencyKey: key },
    });
    const receiptEntries = Object.entries({
      ...journal.receipts,
      [key]: { revision: nextRev, approvedDigest: preview.digest, consumedAt },
    });
    // Never evict a replay marker while its approval could still be accepted.
    const evicted = consumedEntries.slice(0, Math.max(0, consumedEntries.length - 256));
    if (evicted.some(([, used]) => Date.parse(used.consumedAt) + 1800_000 > currentNow.getTime())) {
      throw Error('Action approval journal is temporarily full. Review again after older approvals expire.');
    }

    const next = JournalSchema.parse({
      version: 1,
      revision: nextRev,
      consumedDigests: Object.fromEntries(consumedEntries.slice(-256)),
      receipts: Object.fromEntries(receiptEntries.slice(-256)),
    });
    await publishJournal(directory, next);
    return { consumed: true as const, replayed: false, revision: nextRev };
  }, 2000);
}
