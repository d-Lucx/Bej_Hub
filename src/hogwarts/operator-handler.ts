import { matchesConfiguredCodexReadiness, readLatestCodexReadiness, type OperatorCodexReadiness } from './codex-readiness-evidence.ts';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { trustedLocal } from './local-owner.ts';
import { privateLaunchOwnerAccess } from './codex-launch-operator.ts';
import { projectDirectory, readProjects } from './projects.ts';
import { ProjectError } from './project-contracts.ts';
import { readRunLedger, runLedgerDirectory } from './run-ledger.ts';
import {
  projectRunStatus,
  readOwnerWorkerRecovery,
  readOwnerWorkerStopStatus,
  readWorkerStopReview,
} from './run-status.ts';
import {
  applyWorkerAdmission,
  observeWorkerAdmission,
  reviewWorkerAdmission,
} from './worker-admission.ts';
import { recordWorkerStopRequest, readWorkerStopStatus, type StopTarget } from './worker-stop.ts';
import { RunStart } from './runtime-protocol.ts';
import {
  acknowledgeQaInboxReceipt,
  readOwnerQaInbox,
  reviewQaInboxAcknowledgment,
} from './agent-inbox.ts';
import {
  agentsDirectory,
  changeAgentRoster,
  readAgentRoster,
  seedAgentRoster,
  type AgentManifest,
  type AgentRosterState,
} from './agent-manifests.ts';
import { defaultEngineMatrix, type EngineDescriptor } from './engine-matrix.ts';
import { listCastleRooms, type CastleRoomDescriptor } from './castle-rooms.ts';
import { configuredMemoryVaultRoots, liveVaultStatus } from './live-vault.ts';
import { configuredLiveVaultRoot } from './live-vault-config.ts';
import { isQuietHoursManila } from './quiet-hours.ts';
import {
  readHeartbeatHealth,
  type HeartbeatHealth,
} from './remote-heartbeat.ts';
import { previewVaultLayout } from './vault-memory-broker.ts';
import { buildRedactedAuditExport, type RedactedAuditExport } from './audit-export.ts';
import {runLessonSummaries,type RunVaultAuditRecord} from './vault-run-contracts.ts';
import { gatewayOutboxDirectory } from './discord-lease.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';
import {
  askHeadmasterDumbledore,
  previewVaultPolicyDiff,
  searchVaultLibrary,
} from './rooms-workspace.ts';
import {
  changeTemporaryTeams,
  readTemporaryTeams,
  type TemporaryTeam,
} from './temporary-teams.ts';
import {
  readDiscordOutbox,
  reconcileDiscordUnknownDelivery,
  type DiscordOutboxEntry,
  type DiscordOutboxState,
} from './discord-outbox.ts';
import { runHogwartsSecurityAudit, type HogwartsSecurityAudit } from './security-audit.ts';
import { consumeActionApproval, previewActionApproval, type ActionApprovalPreview } from './action-approval.ts';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const entityId = z.string().regex(/^[a-f0-9]{24}$/);
const agentId = z.string().regex(/^[a-z][a-z0-9-]{2,63}$/);
const teamId = z.string().regex(/^[a-z][a-z0-9-]{2,48}$/);
const idempotencyKey = z.string().regex(/^[A-Za-z0-9_.:-]{4,128}$/);
const positiveInt = z.number().int().positive().safe();
const nonNegInt = z.number().int().nonnegative().safe();

const response = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });

async function boundedBody(request: Request) {
  if (!/^application\/json(?:\s*;.*)?$/i.test(request.headers.get('content-type') ?? '')) throw Error();
  const reader = request.body?.getReader();
  if (!reader) throw Error();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 4096) throw Error();
      chunks.push(part.value);
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export type RedactedAgent = Omit<AgentManifest, 'secretRefs'> & { secretCount: number; restedAt?: string };

export interface OperatorProjectSummary {
  id: string;
  name: string;
  memoryScope: string;
  tasks: Array<{ id: string; title: string; status: string }>;
}

export interface OperatorRunHistoryItem {
  runId: string;
  projectId: string;
  taskId: string;
  role: string;
  state: string;
  fence: number;
  hasArtifact: boolean;
  hasTermination: boolean;
  reportedTokens: number | null;
  failureKind?: 'context_exhausted' | 'rate_limited' | 'truncated' | 'declined_by_owner' | 'incomplete_run';
  partialEvidenceSaved?: boolean;
  vaultMemory?: RunVaultAuditRecord;
}

export interface OperatorVaultLayout {
  existingFolders: string[];
  missingFolders: string[];
  preservedRootEntries: number;
  createsSecondScheduler: false;
  touchesExistingNotes: false;
  checkedAt?: string;
  changedAt?: string | null;
}

export interface OperatorHospitalWing {
  failedOrRecoveredCount: number;
  auditExport: RedactedAuditExport;
}

export interface OperatorDiscordOutbox {
  revision: number | null;
  legacyNeedsReview: boolean;
  unknownCount: number;
  pendingCount: number;
  entries: Array<DiscordOutboxEntry & { receiptDigest: string }>;
}

export interface OperatorSnapshot {
  version: 1;
  admission: { state: 'open' | 'paused' | 'unavailable'; revision: number | null };
  parentBudgets: ReturnType<typeof projectRunStatus>['parentBudgets'];
  stopReview: {
    version: 1;
    ledgerRevision: number;
    blocker: string | null;
    target: StopTarget | null;
    digest: string | null;
  };
  stopStatusMessage: string | null;
  recovery: string;
  qaInbox: Array<{ sourceEventRevision: number; acknowledged: boolean }> | null;
  roster: { revision: number; agents: RedactedAgent[] };
  engines: EngineDescriptor[];
  projectSummaries: OperatorProjectSummary[];
  codexReadiness: OperatorCodexReadiness | null;
  runHistory: OperatorRunHistoryItem[];
  vaultLayout: OperatorVaultLayout | null;
  remoteHeartbeat: HeartbeatHealth;
  quietHoursManilaActive: boolean;
  castleRooms: CastleRoomDescriptor[];
  temporaryTeams: { revision: number; archivedCount: number; teams: TemporaryTeam[] };
  hospitalWing: OperatorHospitalWing;
  discordOutbox: OperatorDiscordOutbox;
  securityAudit: HogwartsSecurityAudit;
}

function summarizeDiscordOutbox(state: DiscordOutboxState | null, legacyNeedsReview: boolean): OperatorDiscordOutbox {
  const newest = state?.entries.slice().reverse() ?? [];
  const unknown = newest.filter(entry => entry.status === 'unknown_delivery');
  const recent = [...unknown, ...newest.filter(entry => entry.status !== 'unknown_delivery')].slice(0, 12);
  return {
    revision: state?.revision ?? null,
    legacyNeedsReview,
    unknownCount: unknown.length,
    pendingCount: newest.filter(e => e.status === 'pending').length,
    entries: recent.map(entry => ({ ...entry, receiptDigest: ledgerDigest(entry) })),
  };
}

async function readOperatorDiscordOutbox(directory: string, projectDirectory: string) {
  const [state, legacyNeedsReview] = await Promise.all([
    readDiscordOutbox(directory).catch(() => null),
    readDiscordOutbox(projectDirectory).then(legacy => legacy.entries.length > 0).catch(() => true),
  ]);
  return summarizeDiscordOutbox(state, legacyNeedsReview);
}

function redactAgent(agent: AgentManifest): RedactedAgent {
  const { secretRefs, ...safe } = agent;
  return { ...safe, secretCount: secretRefs.length };
}

function redactRoster(state: AgentRosterState) {
  return {
    revision: state.revision,
    agents: state.agents.map(agent => {
      const restedAt = state.rest?.[agent.agentId];
      return { ...redactAgent(agent), ...(restedAt ? { restedAt } : {}) };
    }),
  };
}

const commandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('preview_admission'), direction: z.enum(['pause', 'resume']) }).strict(),
  z
    .object({
      action: z.literal('apply_admission'),
      direction: z.enum(['pause', 'resume']),
      approvedDigest: hash,
    })
    .strict(),
  z
    .object({
      action: z.literal('request_emergency_stop'),
      runId: RunStart.shape.runId,
      fence: positiveInt,
      digest: hash,
    })
    .strict(),
  z.object({ action: z.literal('seed_roster') }).strict(),
  z
    .object({
      action: z.literal('change_agent_status'),
      operation: z.enum(['pause_agent', 'resume_agent', 'disable_agent']),
      agentId,
      expectedRevision: nonNegInt,
      idempotencyKey,
    })
    .strict(),
  z
    .object({
      action: z.literal('reassign_agent_task'),
      agentId,
      currentTask: z.object({ projectId: entityId, taskId: entityId }).strict().nullable(),
      expectedRevision: nonNegInt,
      idempotencyKey,
    })
    .strict(),
  z
    .object({
      action: z.literal('preview_qa_ack'),
      sourceEventRevision: positiveInt,
    })
    .strict(),
  z
    .object({
      action: z.literal('apply_qa_ack'),
      eventId: hash,
      approvedDigest: hash,
    })
    .strict(),
  z
    .object({
      action: z.literal('create_temporary_team'),
      teamId,
      title: z.string().min(1).max(80),
      projectId: entityId,
      memberIds: z.array(agentId).min(1).max(5),
      ttlMinutes: z.number().int().min(5).max(480),
      scopeNote: z.string().min(1).max(240),
      expectedRevision: nonNegInt,
      idempotencyKey,
    })
    .strict(),
  z
    .object({
      action: z.literal('archive_temporary_team'),
      teamId,
      expectedRevision: nonNegInt,
      idempotencyKey,
    })
    .strict(),
  z
    .object({
      action: z.literal('cleanup_expired_teams'),
      expectedRevision: nonNegInt,
      idempotencyKey,
    })
    .strict(),
  z
    .object({
      action: z.literal('ask_headmaster'),
      query: z.string().min(1).max(200),
    })
    .strict(),
  z
    .object({
      action: z.literal('search_vault_library'),
      agentId,
      query: z.string().min(1).max(120),
    })
    .strict(),
  z
    .object({
      action: z.literal('preview_vault_policy_diff'),
      relativePath: z.string().min(3).max(200),
      proposedContent: z.string().min(1).max(2000),
    })
    .strict(),
  z
    .object({
      action: z.literal('reconcile_discord_outbox'),
      idempotencyKey,
      resolution: z.enum(['confirm_delivered', 'confirm_unsent']),
      receiptDigest: hash,
    })
    .strict(),
]);

type OperatorCommand = z.infer<typeof commandSchema>;
const approvalRequest = z.object({
  action: z.literal('preview_action_approval'), command: commandSchema,
}).strict();
const approvalFields = z.object({
  actionApprovalId: z.string().max(2048).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/),
  approvalDigest: hash,
});
const requestAction = z.object({ action: z.string() });
const commandEnvelope = z.looseObject({
  action: z.string(), ...approvalFields.partial().shape,
});

type OperatorStopReview = OperatorSnapshot['stopReview'];

export interface OperatorDeps {
  localMode?: () => boolean;
  authorize?: (request: Request) => Promise<boolean>;
  directory?: string;
  ledgerDirectory?: string;
  agentsDirectory?: string;
  discordGatewayDirectory?: string;
  diagnosticsDirectory?: string;
  readStopReview?: () => Promise<OperatorStopReview>;
  readStopStatusText?: () => Promise<string | null>;
  readRecovery?: () => Promise<string>;
  approvalNow?: () => Date;
}

/** Shared authenticated snapshot reader for both `/hogwarts/operator` SSR and `/api/hogwarts/operator` GET. */
export async function readOperatorSnapshot(deps: OperatorDeps = {}): Promise<OperatorSnapshot> {
  const dir = deps.directory ?? projectDirectory();
  const lDir = deps.ledgerDirectory ?? runLedgerDirectory();
  const aDir = deps.agentsDirectory ?? agentsDirectory();
  const dDir = deps.diagnosticsDirectory ?? join(process.cwd(), 'data', 'diagnostics');

  let parentBudgets: OperatorSnapshot['parentBudgets'] = [];
  let runHistory: OperatorRunHistoryItem[] = [];
  let failedOrRecoveredCount = 0;
  let auditExport = buildRedactedAuditExport({ entries: [] });
  try {
    const ledgerState = await readRunLedger({ directory: lDir });
    parentBudgets = projectRunStatus(ledgerState, 'absent').parentBudgets;
    runHistory = ledgerState.runs.slice(-12).reverse().map(run => ({
      runId: run.start.runId,
      projectId: run.start.projectId,
      taskId: run.start.taskId,
      role: run.start.role,
      state: run.state,
      fence: run.fence,
      hasArtifact: Boolean(run.artifactManifestRef),
      hasTermination: Boolean(run.terminationEvidenceRef),
      reportedTokens: run.observedUsage?.tokens.reported ?? (run.usage?.kind === 'measured' || run.usage?.kind === 'reported' ? run.usage.tokens : null),
      ...(run.failureKind ? { failureKind: run.failureKind, partialEvidenceSaved: !!run.failureEvidenceRef } : {}),
      ...(run.vaultMemory ? {vaultMemory:run.vaultMemory} : {}),
    }));
    failedOrRecoveredCount = ledgerState.runs.filter(r => r.state === 'failed' || r.state === 'recovered' || r.state === 'unknown').length;
    auditExport = buildRedactedAuditExport({
      entries: ledgerState.outbox.slice(-8).reverse().map(ev => {
        const memory=ev.kind==='run.vault_memory'?ledgerState.runs.find(run=>run.start.runId===ev.runId)?.vaultMemory:undefined;
        return {revision:ev.revision,type:ev.kind,at:ev.at,runId:ev.runId,acknowledged:ev.acknowledged,
          ...(memory?{lessonOutcome:memory.outcome,lessonsSaved:Number(memory.outcome==='saved'),
            ...('lesson' in memory?{lessonSummary:runLessonSummaries[memory.lesson]}:{})}:{})};
      }),
    });
  } catch {
    parentBudgets = [];
    runHistory = [];
  }

  const readStopReview = async (): Promise<OperatorStopReview> => {
    if (deps.readStopReview) return deps.readStopReview();
    try {
      return await readWorkerStopReview();
    } catch {
      return { version: 1, ledgerRevision: 0, blocker: 'unavailable', target: null, digest: null };
    }
  };

  const [
    stopReview,
    stopStatusMessage,
    recovery,
    qaInbox,
    rosterState,
    projectsState,
    codexReadiness,
    vaultLayout,
    remoteHeartbeat,
    tempTeamsState,
    discordOutbox,
  ] = await Promise.all([
    readStopReview(),
    deps.readStopStatusText ? deps.readStopStatusText() : readOwnerWorkerStopStatus(),
    deps.readRecovery ? deps.readRecovery() : readOwnerWorkerRecovery(),
    readOwnerQaInbox({ directory: dir, ledgerDirectory: lDir }),
    readAgentRoster(aDir).catch(() => ({ version: 1 as const, revision: 0, agents: [], receipts: {} })),
    readProjects(dir).catch(() => ({ version: 1 as const, revision: 0, projects: [] })),
    readLatestCodexReadiness(dDir),
    configuredMemoryVaultRoots()
      .then(async roots => {
        if (!roots[0]) return null;
        const live = configuredLiveVaultRoot();
        const p = await previewVaultLayout(roots[0],live ? 'Hogwarts Office' : '');
        const freshness = live ? await liveVaultStatus(roots[0]) : undefined;
        return {
          existingFolders: p.existingFolders,
          missingFolders: p.missingFolders,
          preservedRootEntries: p.preservedRootEntries,
          createsSecondScheduler: p.createsSecondScheduler,
          touchesExistingNotes: p.touchesExistingNotes,
          checkedAt:freshness?.checkedAt,
          changedAt:freshness?.changedAt,
        };
      })
      .catch(() => null),
    readHeartbeatHealth(dDir),
    readTemporaryTeams(aDir).catch(() => ({ version: 1 as const, revision: 0, archivedCount: 0, teams: [], receipts: {} })),
    readOperatorDiscordOutbox(gatewayOutboxDirectory(deps.discordGatewayDirectory), dir),
  ]);

  const admission = observeWorkerAdmission(dir);
  const castleRooms = listCastleRooms();
  const chamber = castleRooms.find(r => r.roomId === 'chamber-of-secrets');
  const securityAudit = runHogwartsSecurityAudit({
    hosted: hostedOffice(),
    codexExecutableConfigured: Boolean(process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE?.trim()),
    codexReady: await matchesConfiguredCodexReadiness(codexReadiness),
    chamberDefaultEnabled: Boolean(chamber?.defaultEnabled),
    admissionState: admission.state,
    hasUnknownOrStuckLock: stopReview.blocker === 'unavailable' ? null :
      stopReview.blocker !== null && stopReview.blocker !== 'no_active_reservation',
    vaultConfigured: vaultLayout !== null,
    agentSecretCountTotal: rosterState.agents.reduce((sum, a) => sum + a.secretRefs.length, 0),
  });

  return {
    version: 1,
    admission,
    parentBudgets,
    stopReview,
    stopStatusMessage,
    recovery,
    qaInbox,
    roster: redactRoster(rosterState),
    engines: defaultEngineMatrix(),
    projectSummaries: projectsState.projects.map(project => ({
      id: project.id,
      name: project.name,
      memoryScope: project.memoryScope,
      tasks: project.tasks.map(task => ({ id: task.id, title: task.title, status: task.status })),
    })),
    codexReadiness,
    runHistory,
    vaultLayout,
    remoteHeartbeat,
    quietHoursManilaActive: isQuietHoursManila(),
    castleRooms,
    temporaryTeams: {
      revision: tempTeamsState.revision,
      archivedCount: tempTeamsState.archivedCount,
      teams: tempTeamsState.teams,
    },
    hospitalWing: {
      failedOrRecoveredCount,
      auditExport,
    },
    discordOutbox,
    securityAudit,
  };
}

export function createOperatorHandlers(deps: OperatorDeps = {}) {
  const authorize = deps.authorize ?? privateLaunchOwnerAccess;
  const projectsDir = () => deps.directory ?? projectDirectory();
  const ledgerDir = () => deps.ledgerDirectory ?? runLedgerDirectory();
  const agentsDir = () => deps.agentsDirectory ?? agentsDirectory();
  const approvalKey = randomBytes(32);
  const signApproval = (request: Request, claims: string) => createHmac('sha256', approvalKey)
    .update(claims).update('\0')
    .update(request.headers.get('cookie')?.match(/(?:^|;\s*)bej_hogwarts=([^;]*)/)?.[1] ?? '')
    .digest();

  const access = async (request: Request, mutation: boolean) => {
    if (!(deps.localMode?.() ?? !hostedOffice()) || !trustedLocal(request, mutation)) {
      return response({ error: 'Operator controls require the local office and same origin.' }, 403);
    }
    if (!(await authorize(request))) {
      return response({ error: 'Reconnect a current owner session with verified private Windows storage.' }, 401);
    }
    return null;
  };

  const readStopReview = async (): Promise<OperatorStopReview> => {
    if (deps.readStopReview) return deps.readStopReview();
    try {
      return await readWorkerStopReview();
    } catch {
      return { version: 1, ledgerRevision: 0, blocker: 'unavailable', target: null, digest: null };
    }
  };

  async function approvalBinding(command: OperatorCommand) {
    const dir = projectsDir();
    const aDir = agentsDir();
    switch (command.action) {
      case 'apply_admission': {
        const review = reviewWorkerAdmission(command.direction, dir);
        if (review.digest !== command.approvedDigest) throw Error('Review the current admission transition.');
        return { domain: 'worker_admission', resourceId: 'office-worker', revision: review.expectedRevision };
      }
      case 'request_emergency_stop': {
        const review = await readStopReview();
        if (review.digest !== command.digest || review.target?.runId !== command.runId ||
            review.target.fence !== command.fence) throw Error('Review the current emergency stop target.');
        return { domain: 'worker_stop', resourceId: `${command.runId}:${command.fence}`, revision: review.ledgerRevision };
      }
      case 'seed_roster':
        return { domain: 'agent_roster', resourceId: 'roster', revision: (await readAgentRoster(aDir)).revision };
      case 'change_agent_status':
      case 'reassign_agent_task':
        return { domain: 'agent_roster', resourceId: command.agentId, revision: (await readAgentRoster(aDir)).revision };
      case 'create_temporary_team':
      case 'archive_temporary_team':
      case 'cleanup_expired_teams': {
        const state = await readTemporaryTeams(aDir);
        return { domain: 'temporary_teams', resourceId: 'teamId' in command ? command.teamId : 'expired-teams',
          revision: state.revision, cleanupTeamIds: command.action === 'cleanup_expired_teams'
            ? state.teams.filter(team => team.status !== 'active').map(team => team.teamId) : undefined };
      }
      case 'apply_qa_ack': {
        const options = { directory: dir, ledgerDirectory: ledgerDir() };
        const review = await reviewQaInboxAcknowledgment(command.eventId, options);
        if (review.digest !== command.approvedDigest) throw Error('Review the current QA receipt.');
        return { domain: 'qa_inbox', resourceId: command.eventId, revision: (await readRunLedger({ directory: ledgerDir() })).revision };
      }
      case 'reconcile_discord_outbox': {
        const outbox = await readDiscordOutbox(gatewayOutboxDirectory(deps.discordGatewayDirectory));
        const entry = outbox.entries.find(candidate => candidate.idempotencyKey === command.idempotencyKey);
        if (!entry || entry.status !== 'unknown_delivery' || ledgerDigest(entry) !== command.receiptDigest) {
          throw Error('Review the current Discord outbox receipt.');
        }
        return { domain: 'discord_outbox', resourceId: command.idempotencyKey, revision: outbox.revision };
      }
      default:
        return null;
    }
  }

  return {
    async GET(request: Request) {
      if (request.method !== 'GET') return response({ error: 'Use GET to inspect operator state.' }, 405);
      try {
        const denied = await access(request, false);
        if (denied) return denied;
        if (new URL(request.url).search) {
          return response({ error: 'Operator snapshot does not accept query parameters.' }, 400);
        }
        const snapshot = await readOperatorSnapshot(deps);
        if (!(await authorize(request))) {
          return response({ error: 'Owner session changed. Reconnect before viewing.' }, 401);
        }
        return response(snapshot);
      } catch {
        return response({ error: 'Operator state could not be loaded cleanly.' }, 409);
      }
    },

    async POST(request: Request) {
      if (request.method !== 'POST') return response({ error: 'Use POST for operator actions.' }, 405);
      let action: string | undefined;
      try {
        const denied = await access(request, true);
        if (denied) return denied;
        if (new URL(request.url).search) {
          return response({ error: 'Confirm operator actions without query overrides.' }, 400);
        }
        let parsed: OperatorCommand;
        let previewOnly: boolean;
        let approval: z.infer<typeof approvalFields> | undefined;
        try {
          const raw: unknown = await boundedBody(request);
          previewOnly = requestAction.parse(raw).action === 'preview_action_approval';
          if (previewOnly) {
            parsed = approvalRequest.parse(raw).command;
          } else {
            const { actionApprovalId, approvalDigest, ...command } = commandEnvelope.parse(raw);
            if (actionApprovalId !== undefined || approvalDigest !== undefined) {
              approval = approvalFields.parse({ actionApprovalId, approvalDigest });
            }
            parsed = commandSchema.parse(command);
          }
          action = parsed.action;
        } catch {
          return response({ error: 'Provide a valid operator action payload.' }, 400);
        }

        const dir = projectsDir();
        const lDir = ledgerDir();
        const aDir = agentsDir();
        let approvedRevision: number | undefined;
        let cleanupTeamIds: string[] | undefined;

        if (previewOnly || approval) {
          let approved: ActionApprovalPreview | undefined;
          if (approval) {
            const [claims, signature] = approval.actionApprovalId.split('.');
            const given = Buffer.from(signature, 'base64url');
            const expected = signApproval(request, claims);
            if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
              return response({ error: 'This approval does not belong to the current owner session.' }, 403);
            }
            approved = JSON.parse(Buffer.from(claims, 'base64url').toString('utf8')) as ActionApprovalPreview;
          }
          const binding = await approvalBinding(parsed);
          if (!binding) return response({ error: 'This Operator action does not mutate state.' }, 400);
          const policyDigest = ledgerDigest({ version: 1, surface: 'local_owner_operator',
            preserveNativeGuards: true, cleanupTeamIds: binding.cleanupTeamIds ?? null });
          if ('expectedRevision' in parsed && parsed.expectedRevision !== binding.revision) {
            throw Error('Operator resource revision changed. Review the current state.');
          }
          if (previewOnly) {
            const preview = previewActionApproval({
              domain: binding.domain, action: parsed.action, actorSource: 'hub',
              resourceId: binding.resourceId, expectedRevision: binding.revision, policyDigest, payload: parsed,
            }, deps.approvalNow);
            const claims = Buffer.from(JSON.stringify(preview)).toString('base64url');
            return response({ preview, actionApprovalId: claims + '.' + signApproval(request, claims).toString('base64url'),
              approvalDigest: preview.digest, cleanupTeamIds: binding.cleanupTeamIds, writes: 0 });
          }
          if (!approved || !approval || approved.actorSource !== 'hub' || approved.domain !== binding.domain ||
              approved.action !== parsed.action || approved.resourceId !== binding.resourceId ||
              approved.payloadDigest !== ledgerDigest(parsed)) {
            throw Error('Operator action does not match the reviewed resource or payload.');
          }
          if (!(await authorize(request))) return response({ error: 'Owner session changed. Reconnect before applying.' }, 401);
          const result = await consumeActionApproval({
            preview: approved, approvedDigest: approval.approvalDigest, actualRevision: binding.revision,
            actualPolicyDigest: policyDigest, idempotencyKey: 'operator-' + approved.digest,
          }, { directory: dir, now: deps.approvalNow });
          if (result.replayed) throw Error('Operator action approval has already been consumed.');
          approvedRevision = binding.revision;
          cleanupTeamIds = binding.cleanupTeamIds;
          if (!(await authorize(request))) return response({ error: 'Owner session changed. Reconnect and review again.' }, 401);
        }

        switch (parsed.action) {
          case 'preview_admission':
            return response(reviewWorkerAdmission(parsed.direction, dir));
          case 'apply_admission':
            return response(await applyWorkerAdmission(parsed.direction, parsed.approvedDigest, { directory: dir }));
          case 'request_emergency_stop': {
            const result = await recordWorkerStopRequest(
              { runId: parsed.runId, fence: parsed.fence, digest: parsed.digest },
              async () => {
                const review = await readStopReview();
                if (approvedRevision !== undefined && review.ledgerRevision !== approvedRevision) {
                  throw Error('Worker ledger revision changed. Review the current emergency stop target.');
                }
                return { target: review.target, digest: review.digest };
              },
              dir,
            );
            const current = readWorkerStopStatus({ runId: parsed.runId, fence: parsed.fence }, dir);
            return response({
              status: 'stop_recorded',
              replayed: result.replayed,
              stopState: current.state,
            });
          }
          case 'seed_roster': {
            const state = await seedAgentRoster({ directory: aDir, expectedRevision: approvedRevision });
            return response({ roster: redactRoster(state) });
          }
          case 'change_agent_status': {
            const { state, replayed } = await changeAgentRoster(
              {
                action: parsed.operation,
                agentId: parsed.agentId,
                expectedRevision: parsed.expectedRevision,
                idempotencyKey: parsed.idempotencyKey,
              },
              { directory: aDir },
            );
            return response({ replayed, roster: redactRoster(state) });
          }
          case 'reassign_agent_task': {
            const { state, replayed } = await changeAgentRoster(
              {
                action: 'reassign_agent_task',
                agentId: parsed.agentId,
                currentTask: parsed.currentTask,
                expectedRevision: parsed.expectedRevision,
                idempotencyKey: parsed.idempotencyKey,
              },
              { directory: aDir },
            );
            return response({ replayed, roster: redactRoster(state) });
          }
          case 'preview_qa_ack':
            return response(
              await reviewQaInboxAcknowledgment(parsed.sourceEventRevision, {
                directory: dir,
                ledgerDirectory: lDir,
              }),
            );
          case 'apply_qa_ack':
            return response(
              await acknowledgeQaInboxReceipt(parsed.eventId, parsed.approvedDigest, {
                directory: dir,
                ledgerDirectory: lDir,
                expectedLedgerRevision: approvedRevision,
              }),
            );
          case 'create_temporary_team':
          case 'archive_temporary_team':
          case 'cleanup_expired_teams': {
            const { state, replayed } = await changeTemporaryTeams(parsed, { directory: aDir, expectedCleanupIds: cleanupTeamIds });
            return response({
              replayed,
              temporaryTeams: { revision: state.revision, archivedCount: state.archivedCount, teams: state.teams },
            });
          }
          case 'ask_headmaster':
            return response(
              await askHeadmasterDumbledore(parsed.query, {
                readProjects: () => readProjects(dir),
              }),
            );
          case 'search_vault_library':
            return response(
              await searchVaultLibrary({
                agentId: parsed.agentId,
                query: parsed.query,
              }, { agentsDirectory: aDir }),
            );
          case 'preview_vault_policy_diff':
            return response(
              await previewVaultPolicyDiff({
                relativePath: parsed.relativePath,
                proposedContent: parsed.proposedContent,
              }),
            );
          case 'reconcile_discord_outbox': {
            const directory = gatewayOutboxDirectory(deps.discordGatewayDirectory);
            await reconcileDiscordUnknownDelivery(parsed.idempotencyKey, parsed.resolution, {
              directory,
              review: { receiptDigest: parsed.receiptDigest, authorize: () => authorize(request),
                expectedRevision: approvedRevision },
            });
            return response({ discordOutbox: await readOperatorDiscordOutbox(directory, dir) });
          }
        }
      } catch (error) {
        if (action === 'preview_vault_policy_diff' || action === 'search_vault_library') {
          return error instanceof ProjectError ? response({error:error.message},error.status)
            : response({error:'The vault selection is unavailable. Check the local vault and scope.'},409);
        }
        const message = error instanceof Error && error.message ? error.message : 'Operator action refused.';
        return response({ error: message }, 409);
      }
    },
  };
}
