import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  getCharacterAtlas,
  listAssetSpecifications,
  type AssetSpecification,
  type CharacterAtlasSpec,
} from './asset-catalog.ts';
import { containsUnsafeCredentialText } from './audit-export.ts';
import { projectAttention } from './attention.ts';
import { agentsDirectory, readAgentRoster, type AgentManifest } from './agent-manifests.ts';
import { listCastleRooms, type CastleRoomDescriptor } from './castle-rooms.ts';
import { matchesConfiguredCodexReadiness, readLatestCodexReadiness } from './codex-readiness-evidence.ts';
import { defaultEngineMatrix, type EngineDescriptor } from './engine-matrix.ts';
import { configuredMemoryVaultRoots } from './live-vault.ts';
import { canonicalVaultRoot, resolveVaultPath, sha256VaultBytes, vaultRelative } from './vault-filesystem.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';
import { hostedOffice } from './connection.ts';
import { ProjectError, type ProjectState } from './project-contracts.ts';
import { projectDirectory, readProjects } from './projects.ts';
import { readRunLedger, runLedgerDirectory } from './run-ledger.ts';
import { readRunWorkerInspection } from './run-status.ts';
import { observeWorkerAdmission } from './worker-admission.ts';
import { readTemporaryTeams, type TemporaryTeam } from './temporary-teams.ts';
import { runHogwartsSecurityAudit, type HogwartsSecurityAudit } from './security-audit.ts';
import {
  previewVaultLayout,
  proposePolicyOrSourceEdit,
  searchScopedVaultNotes,
  type VaultGrant,
} from './vault-memory-broker.ts';

// Library access does not enable vault startup, watches, or the general memory writer.
async function configuredLibraryVaultRoots() {
  const root = process.env.BEJ_HUB_LIBRARY_VAULT_ROOT;
  if (!root) return configuredMemoryVaultRoots();
  return process.platform === 'win32' && !hostedOffice() && !process.env.CI &&
    process.env.NODE_ENV !== 'test' && process.env.NODE_TEST_CONTEXT === undefined
    ? [await canonicalVaultRoot(root)] : [];
}

export interface CastleWingTelemetry {
  gryffindorTasks: number;
  ravenclawTasks: number;
  hufflepuffAttention: number;
  slytherinIntegrations: number;
}

export interface CastleRoomsWorkspace {
  version: 1;
  rooms: CastleRoomDescriptor[];
  attention: ReturnType<typeof projectAttention>;
  engines: EngineDescriptor[];
  agents: Array<Pick<AgentManifest, 'agentId' | 'displayName' | 'role' | 'teamHouse' | 'status' | 'engine' | 'model'>>;
  temporaryTeams: TemporaryTeam[];
  runCount: number;
  failedOrRecoveredCount: number;
  assets: AssetSpecification[];
  atlases: CharacterAtlasSpec[];
  securityAudit: HogwartsSecurityAudit;
  wingTelemetry: CastleWingTelemetry;
}

export interface RoomsWorkspaceDeps {
  readProjects?: () => Promise<ProjectState>;
  projectDirectory?: string;
  ledgerDirectory?: string;
  agentsDirectory?: string;
  diagnosticsDirectory?: string;
  vaultRoots?: () => Promise<string[]>;
  now?: () => Date;
}

/** Builds a safe, redacted multi-room Hogwarts snapshot across Castle rooms and wings. */
export async function readCastleRoomsWorkspace(deps: RoomsWorkspaceDeps = {}): Promise<CastleRoomsWorkspace> {
  if (hostedOffice()) throw Error('Castle rooms workspace is available only in the local office.');
  const pDir = deps.projectDirectory ?? projectDirectory();
  const loadProjects = deps.readProjects ?? (() => readProjects(pDir));
  const lDir = deps.ledgerDirectory ?? runLedgerDirectory();
  const aDir = deps.agentsDirectory ?? agentsDirectory();
  const now = deps.now?.() ?? new Date();

  const [projState, ledgerState, rosterState, tempTeams, worker, codexReady, vaultConfigured] = await Promise.all([
    loadProjects().catch(() => ({ version: 1 as const, revision: 0, projects: [] })),
    readRunLedger({ directory: lDir }).catch(() => null),
    readAgentRoster(aDir).catch(() => ({ version: 1 as const, revision: 0, agents: [], receipts: {} })),
    readTemporaryTeams(aDir, () => now).catch(() => ({ version: 1 as const, revision: 0, archivedCount: 0, teams: [], receipts: {} })),
    readRunWorkerInspection(lDir).catch(() => null),
    readLatestCodexReadiness(deps.diagnosticsDirectory).then(readiness => matchesConfiguredCodexReadiness(readiness)),
    (deps.vaultRoots ?? configuredLibraryVaultRoots)()
      .then(async ([root]) => Boolean(root && await previewVaultLayout(root)))
      .catch(() => false),
  ]);

  const rooms = listCastleRooms();
  const attention = projectAttention(projState, now);
  const engines = defaultEngineMatrix();
  const chamber = rooms.find(r => r.roomId === 'chamber-of-secrets');
  const allTasks = projState.projects.flatMap(p => p.tasks);
  const wingTelemetry: CastleWingTelemetry = {
    gryffindorTasks: allTasks.filter(t => t.status === 'awaiting_qa' || t.development.length > 0).length,
    ravenclawTasks: allTasks.filter(t => t.status === 'planned').length,
    hufflepuffAttention: attention.total,
    slytherinIntegrations: engines.filter(e => e.status === 'verified' || e.status === 'experimental').length,
  };
  const securityAudit = runHogwartsSecurityAudit({
    hosted: hostedOffice(),
    codexExecutableConfigured: Boolean(process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE?.trim()),
    codexReady,
    chamberDefaultEnabled: Boolean(chamber?.defaultEnabled),
    admissionState: observeWorkerAdmission(pDir).state,
    hasUnknownOrStuckLock: worker === null ? null :
      worker.recovery !== 'no_recovery_indicated' && worker.recovery !== 'reservation_present',
    vaultConfigured,
    agentSecretCountTotal: rosterState.agents.reduce((sum, a) => sum + a.secretRefs.length, 0),
    now,
  });

  return {
    version: 1,
    rooms,
    attention,
    engines,
    agents: rosterState.agents.map(a => ({
      agentId: a.agentId,
      displayName: a.displayName,
      role: a.role,
      teamHouse: a.teamHouse,
      status: a.status,
      engine: a.engine,
      model: a.model,
    })),
    temporaryTeams: tempTeams.teams,
    runCount: ledgerState?.runs.length ?? 0,
    failedOrRecoveredCount:
      ledgerState?.runs.filter(r => r.state === 'failed' || r.state === 'recovered' || r.state === 'unknown').length ?? 0,
    assets: listAssetSpecifications(),
    atlases: [
      getCharacterAtlas('dumbledore'),
      getCharacterAtlas('mcgonagall'),
      getCharacterAtlas('hermione'),
    ],
    securityAudit,
    wingTelemetry,
  };
}

/** Searches scoped Hogwarts Office vault notes/lessons for a specific agent without dumping personal diaries. */
export async function searchVaultLibrary(
  input: { agentId: string; query: string },
  deps: { vaultRoots?: () => Promise<string[]>; agentsDirectory?: string } = {},
): Promise<{
  version: 1;
  modelStarted: false;
  agentId: string;
  scopePrefixes: string[];
  hits: Array<{ path: string; digest: string; updatedAt: string; untrustedVaultContent: true }>;
}> {
  if (hostedOffice()) throw Error('Vault library search is available only in the local office.');
  const cleanAgent = input.agentId.trim();
  const cleanQuery = input.query.trim().slice(0, 120);
  if (!/^[a-z][a-z0-9-]{2,63}$/.test(cleanAgent)) throw Error('Invalid agent identifier.');
  if (!cleanQuery) throw Error('Enter a search keyword for the Library.');
  if (containsUnsafeCredentialText(cleanQuery)) {
    throw Error('Library search queries cannot contain credentials or secret references.');
  }
  const aDir = deps.agentsDirectory ?? agentsDirectory();
  const roster = await readAgentRoster(aDir);
  const agent = roster.agents.find(record => record.agentId === cleanAgent);
  const scope = agent?.memoryScope.replace(/\/$/, '');
  if (!agent || agent.status === 'disabled' ||
    (scope !== `Agents/${cleanAgent}` && scope !== `Hogwarts Office/Agents/${cleanAgent}`)) {
    throw Error('Library search requires a registered agent with its own enabled memory scope.');
  }
  const roots = await (deps.vaultRoots ?? configuredLibraryVaultRoots)();
  const vaultRoot = roots[0];
  if (!vaultRoot) throw Error('No configured Obsidian vault root is available.');

  const grant: VaultGrant = {
    version: 1,
    agentId: cleanAgent,
    projectId: '0'.repeat(24),
    readPrefixes: [`${scope}/`],
    writeLessonPrefix: `${scope}/lessons/`,
    explicitPersonalNotes: [],
    allowPolicyWrites: false,
    allowSourceEdits: false,
  };

  const hits = await searchScopedVaultNotes(vaultRoot, grant, cleanQuery);
  const currentAgent = (await readAgentRoster(aDir)).agents.find(record => record.agentId === cleanAgent);
  if (currentAgent?.profileRevision !== agent.profileRevision || currentAgent.status === 'disabled') {
    throw Error('The agent scope changed during search. Refresh the Library and try again.');
  }
  return {
    version: 1,
    modelStarted: false,
    agentId: cleanAgent,
    scopePrefixes: grant.readPrefixes,
    hits: hits.map(h => ({
      path: h.path,
      digest: h.digest,
      updatedAt: h.updatedAt,
      untrustedVaultContent: h.untrustedVaultContent,
    })),
  };
}

/** Computes an exact-diff owner approval preview for shared Hogwarts Office policies/notes without mutating files. */
export async function previewVaultPolicyDiff(
  input: { relativePath: string; proposedContent: string },
  deps: { vaultRoots?: () => Promise<string[]> } = {},
) {
  if (hostedOffice()) throw Error('Vault policy diff preview is available only in the local office.');
  const cleanPath = input.relativePath.replace(/\\/g, '/').trim();
  if (!cleanPath.startsWith('Hogwarts Office/')) {
    throw new ProjectError('Policy or source edit previews must stay inside Hogwarts Office/.',403);
  }
  if (containsUnsafeCredentialText(input.proposedContent)) {
    throw new ProjectError('Policy or source proposals cannot contain credentials or secret references.',403);
  }
  const roots = await (deps.vaultRoots ?? configuredLibraryVaultRoots)();
  const vaultRoot = roots[0];
  if (!vaultRoot) throw Error('No configured Obsidian vault root is available.');
  try {
    const proposal = await proposePolicyOrSourceEdit(vaultRoot, cleanPath, input.proposedContent);
    return { ...proposal, changeKind: 'update' as const, mutated: false as const, writes: 0 as const,
      changed: proposal.beforeDigest !== proposal.afterDigest };
  } catch (error) {
    // Preview absence only for new policy Markdown under an existing, verified directory.
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const targetPath = vaultRelative(cleanPath);
    if (!targetPath.startsWith('Hogwarts Office/Policies/') || !targetPath.endsWith('.md')) throw error;
    const {absolutePath} = await resolveVaultPath(vaultRoot, targetPath, { missingLeaf: true });
    const present = await lstat(absolutePath).then(() => true, (failure: NodeJS.ErrnoException) => {
      if (failure.code !== 'ENOENT') throw failure;
      return false;
    });
    if (present) throw error;
    const afterDigest = sha256VaultBytes(input.proposedContent);
    return { version: 1 as const, targetPath, beforeDigest: null, afterDigest, beforeStamp: null,
      proposedContent: input.proposedContent, requiresOwnerApproval: true as const,
      diffDigest: ledgerDigest({ targetPath, beforeDigest: null, afterDigest }),
      changeKind: 'create' as const, changed: true, mutated: false as const, writes: 0 as const };
  }
}

/** Synchronous Headmaster's Office saved-state advisory Q&A; never starts a model turn or exposes briefs. */
export function askHeadmasterDumbledore(
  query: string,
  deps: { readProjects?: () => Promise<ProjectState>; now?: () => Date } = {},
): Promise<{ version: 1; modelStarted: false; answer: string }> {
  const clean = query.trim().slice(0, 200);
  if (!clean) {
    return Promise.resolve({
      version: 1,
      modelStarted: false,
      answer: 'Enter a saved-state question for Dumbledore (e.g. blocked tasks, pending reviews, or project readiness).',
    });
  }
  if (containsUnsafeCredentialText(clean)) {
    throw Error('Headmaster questions cannot contain credentials or secret references.');
  }
  const loadProjects = deps.readProjects ?? (() => readProjects(projectDirectory()));
  const now = deps.now?.() ?? new Date();
  return loadProjects().then(state => {
    const att = projectAttention(state, now);
    const needle = clean.toLowerCase();
    const matches = state.projects
      .flatMap(p => p.tasks.map(t => ({ project: p.name, title: t.title, status: t.status })))
      .filter(t => t.title.toLowerCase().includes(needle) || t.status.toLowerCase().includes(needle))
      .slice(0, 5)
      .map(t => `${t.project}: ${t.title} [${t.status}]`);
    const lines = [
      `Saved-state summary (no model run started): ${state.projects.length} project(s), ${att.total} tasks tracked, ${att.counts.blocked} blocked, ${att.counts.approval_required} needing approval, ${att.counts.awaiting_qa} awaiting QA.`,
      matches.length ? `Matching tasks: ${matches.join(' | ')}` : 'No saved task titles/statuses matched that keyword directly.',
    ];
    return { version: 1 as const, modelStarted: false as const, answer: lines.join(' ') };
  });
}
