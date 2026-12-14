import { randomBytes } from 'node:crypto';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { containsUnsafeCredentialText } from './audit-export.ts';
import { hostedOffice } from './connection.ts';
import { bytes, safeDirectory, stat } from './execution-migration-state.ts';
import { withProjectWriteLock } from './projects.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';

const teamId = z.string().regex(/^[a-z][a-z0-9-]{2,48}$/);
const agentId = z.string().regex(/^[a-z][a-z0-9-]{2,63}$/);
const entityId = z.string().regex(/^[a-f0-9]{24}$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const idempotencyKey = z.string().regex(/^[A-Za-z0-9_.:-]{4,128}$/);
const nonNegInt = z.number().int().nonnegative().safe();
const positiveInt = z.number().int().positive().safe();

const TeamStatus = z.enum(['active', 'expired', 'archived']);

const TemporaryTeamSchema = z
  .object({
    teamId,
    title: z.string().min(1).max(80),
    projectId: entityId,
    memberIds: z
      .array(agentId)
      .min(1)
      .max(5)
      .refine(list => new Set(list).size === list.length),
    ttlMinutes: z.number().int().min(5).max(480),
    scopeNote: z.string().min(1).max(240),
    createdAt: z.iso.datetime(),
    expiresAt: z.iso.datetime(),
    status: TeamStatus,
  })
  .strict();

export type TemporaryTeam = z.infer<typeof TemporaryTeamSchema>;

const TeamsStateSchema = z
  .object({
    version: z.literal(1),
    revision: nonNegInt,
    archivedCount: nonNegInt,
    teams: z.array(TemporaryTeamSchema).max(16),
    receipts: z.record(idempotencyKey, z.object({ revision: positiveInt, commandDigest: hash }).strict()),
  })
  .strict();

export type TemporaryTeamsState = z.infer<typeof TeamsStateSchema>;

export type TemporaryTeamCommand =
  | {
      action: 'create_temporary_team';
      teamId: string;
      title: string;
      projectId: string;
      memberIds: string[];
      ttlMinutes: number;
      scopeNote: string;
      expectedRevision: number;
      idempotencyKey: string;
    }
  | {
      action: 'archive_temporary_team';
      teamId: string;
      expectedRevision: number;
      idempotencyKey: string;
    }
  | {
      action: 'cleanup_expired_teams';
      expectedRevision: number;
      idempotencyKey: string;
    };

export const temporaryTeamsDirectory = () => join(process.cwd(), 'data', 'hogwarts-agents');

function storeFile(directory: string) {
  return join(resolve(directory), 'temporary-teams.json');
}

function projectStatuses(state: TemporaryTeamsState, now: Date): TemporaryTeamsState {
  const nowMs = now.getTime();
  return {
    ...state,
    teams: state.teams.map(team => ({
      ...team,
      status:
        team.status === 'archived'
          ? 'archived'
          : Date.parse(team.expiresAt) <= nowMs
            ? 'expired'
            : 'active',
    })),
  };
}

function loadTeamsSync(directory: string, now: Date): TemporaryTeamsState {
  const dir = resolve(directory);
  safeDirectory(dir);
  const file = storeFile(dir);
  if (!stat(file)) {
    return { version: 1, revision: 0, archivedCount: 0, teams: [], receipts: {} };
  }
  const parsed = TeamsStateSchema.parse(JSON.parse(bytes(file, 262144).toString('utf8')));
  return projectStatuses(parsed, now);
}

async function publishTeams(directory: string, state: TemporaryTeamsState) {
  const dir = resolve(directory);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  safeDirectory(dir);
  const temp = join(dir, 'teams-pending-' + randomBytes(12).toString('hex') + '.tmp');
  const handle = await open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(JSON.stringify(state, null, 2));
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, storeFile(dir));
  } finally {
    await unlink(temp).catch(() => {});
  }
}

/** Reads Room-of-Requirement bounded temporary teams and evaluates TTL expiry cleanly. */
export async function readTemporaryTeams(
  directory = temporaryTeamsDirectory(),
  now: () => Date = () => new Date(),
): Promise<TemporaryTeamsState> {
  if (hostedOffice()) throw Error('Temporary teams are managed only in the local office.');
  return loadTeamsSync(directory, now());
}

/** Applies an idempotent, revision-checked Room-of-Requirement team mutation. */
export async function changeTemporaryTeams(
  command: TemporaryTeamCommand,
  { directory = temporaryTeamsDirectory(), now = () => new Date(), expectedCleanupIds }: {
    directory?: string; now?: () => Date; expectedCleanupIds?: string[];
  } = {},
): Promise<{ state: TemporaryTeamsState; replayed: boolean }> {
  if (hostedOffice()) throw Error('Temporary teams are managed only in the local office.');
  const key = idempotencyKey.parse(command.idempotencyKey);
  const { expectedRevision, idempotencyKey: _k, ...payload } = command;
  const commandDigest = ledgerDigest(payload);

  return withProjectWriteLock(directory, async () => {
    const currentNow = now();
    const current = loadTeamsSync(directory, currentNow);
    const receipt = current.receipts[key];
    if (receipt) {
      if (receipt.commandDigest !== commandDigest) {
        throw Error('Conflicting reuse of idempotencyKey for temporary teams.');
      }
      return { state: current, replayed: true };
    }
    if (current.revision !== expectedRevision) {
      throw Error(`Stale temporary teams revision ${expectedRevision}; current revision is ${current.revision}.`);
    }

    let nextTeams = current.teams.map(t => structuredClone(t));
    let archivedCount = current.archivedCount;

    if (command.action === 'create_temporary_team') {
      if (containsUnsafeCredentialText(command.title) || containsUnsafeCredentialText(command.scopeNote)) {
        throw Error('Temporary team fields cannot include raw credentials or secret references.');
      }
      if (nextTeams.some(t => t.teamId === command.teamId && t.status === 'active')) {
        throw Error(`Active temporary team "${command.teamId}" already exists.`);
      }
      const createdAt = currentNow.toISOString();
      const expiresAt = new Date(currentNow.getTime() + command.ttlMinutes * 60_000).toISOString();
      const entry = TemporaryTeamSchema.parse({
        teamId: command.teamId,
        title: command.title.trim(),
        projectId: command.projectId,
        memberIds: command.memberIds,
        ttlMinutes: command.ttlMinutes,
        scopeNote: command.scopeNote.trim(),
        createdAt,
        expiresAt,
        status: 'active',
      });
      nextTeams = [...nextTeams.filter(t => t.teamId !== command.teamId), entry];
      if (nextTeams.length > 16) throw Error('Maximum active/retained temporary teams (16) reached; run cleanup.');
    } else if (command.action === 'archive_temporary_team') {
      const idx = nextTeams.findIndex(t => t.teamId === command.teamId);
      if (idx < 0) throw Error(`Unknown temporary team "${command.teamId}".`);
      nextTeams[idx] = { ...nextTeams[idx], status: 'archived' };
    } else {
      if (expectedCleanupIds !== undefined &&
          ledgerDigest(nextTeams.filter(t => t.status !== 'active').map(t => t.teamId)) !== ledgerDigest(expectedCleanupIds)) {
        throw Error('The cleanup target set changed. Review the current temporary teams.');
      }
      const remaining = nextTeams.filter(t => t.status === 'active');
      archivedCount += nextTeams.length - remaining.length;
      nextTeams = remaining;
    }

    const nextRevision = current.revision + 1;
    const receiptEntries = Object.entries({ ...current.receipts, [key]: { revision: nextRevision, commandDigest } });
    const nextState = TeamsStateSchema.parse({
      version: 1,
      revision: nextRevision,
      archivedCount,
      teams: nextTeams,
      receipts: Object.fromEntries(receiptEntries.slice(-256)),
    });
    await publishTeams(directory, nextState);
    return { state: nextState, replayed: false };
  });
}
