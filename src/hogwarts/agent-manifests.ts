import { officeSkills } from './office-skills.ts';
import { randomBytes } from 'node:crypto';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { bytes, safeDirectory, stat } from './execution-migration-state.ts';
import { ProjectError, withProjectWriteLock } from './projects.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';

const agentId = z.string().regex(/^[a-z][a-z0-9-]{2,63}$/);
const entityId = z.string().regex(/^[a-f0-9]{24}$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const idempotencyKey = z.string().regex(/^[A-Za-z0-9_.:-]{4,128}$/);
const positiveInt = z.number().int().positive().safe();
const nonNegInt = z.number().int().nonnegative().safe();
const secretRef = z.string().regex(/^secret:[a-z0-9_-]{3,64}$/);

const Role = z.enum(['coordinator', 'planner', 'research', 'development', 'qa', 'custom']);
const TeamHouse = z.enum(['staff', 'gryffindor', 'ravenclaw', 'hufflepuff', 'slytherin']);
const Engine = z.enum(['codex', 'ollama', 'manual']);
const AutonomyPolicy = z.enum(['advisory_only', 'read_only', 'owner_approved_scope']);
const AgentStatus = z.enum(['active', 'paused', 'disabled']);
const AllowedTool = z.enum(['read_files', 'edit_files', 'run_tests', 'planning_read', 'coordination_advisory']);

const secretPatterns = [
  /\bsk-[A-Za-z0-9_-]{12,}\b/,
  /\bBearer\s+[A-Za-z0-9._-]{12,}\b/i,
  /\b(?:api[_-]?key|password|secret|cookie|token)\s*[:=]\s*\S+/i,
  /\.env(?:\.|$)/i,
  /auth\.json/i,
];

function rejectUnsafeText(text: string, label: string) {
  for (const pattern of secretPatterns) {
    if (pattern.test(text)) throw Error(`${label} cannot include raw credentials or secret references.`);
  }
}

function validateRelativeNamespace(value: string, label: string) {
  if (
    value !== value.trim() ||
    !value ||
    value.includes('..') ||
    value.includes('\\') ||
    value.startsWith('/') ||
    /^[A-Za-z]:/.test(value) ||
    /master vault/i.test(value)
  ) {
    throw Error(`${label} must stay within an isolated relative scope without path escapes.`);
  }
  return value;
}

const MemoryScope = z.string().min(1).max(160).refine(value => {
  try {
    const clean = validateRelativeNamespace(value, 'Memory scope');
    return /^(?:Hogwarts Office\/)?Agents\/[a-z][a-z0-9-]{2,63}\/?$/.test(clean);
  } catch {
    return false;
  }
}, 'Memory scope must point to an explicit per-agent Agents/<agent-id>/ namespace without path escapes.');

const WorkingDirectoryScope = z.string().min(1).max(120).refine(value => {
  try {
    const clean = validateRelativeNamespace(value, 'Working directory scope');
    return !/(?:^|\/)\.(?:git|ssh|aws|codex|env)(?:\/|$|\.)/i.test(clean) &&
      !/(?:^|\/)(?:secrets?|credentials?)(?:\/|$)/i.test(clean);
  } catch {
    return false;
  }
}, 'Working directory scope cannot escape or reference private credential paths.');

const TaskRef = z.object({ projectId: entityId, taskId: entityId }).strict();

const AgentDefinition = z.object({
  version: z.literal(1),
  agentId,
  manifestVersion: positiveInt,
  profileRevision: hash,
  displayName: z.string().min(1).max(80),
  role: Role,
  persona: z.string().min(1).max(160),
  supervisorId: agentId.nullable(),
  teamHouse: TeamHouse,
  avatar: z.string().min(1).max(120),
  profileSummary: z.string().min(1).max(400),
  instructions: z.string().min(1).max(4000),
  skills: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{1,63}$/)).max(32),
  allowedTools: z.array(AllowedTool).min(1).max(5).refine(tools => new Set(tools).size === tools.length),
  engine: Engine,
  model: z.string().min(1).max(100).nullable(),
  workingDirectoryScope: WorkingDirectoryScope,
  memoryScope: MemoryScope,
  schedule: z.object({
    timezone: z.string().min(3).max(64),
    workDays: z.string().min(3).max(40),
    workWindow: z.string().min(3).max(40),
  }).strict(),
  budget: z.object({
    mode: z.literal('observational'),
    hardStop: z.boolean(),
    maxMinutes: z.number().int().min(1).max(30).nullable(),
    tokenBudget: z.number().int().min(1).max(100000).nullable(),
    maxCostUsd: z.number().min(0).max(100).nullable(),
  }).strict(),
  autonomyPolicy: AutonomyPolicy,
  secretRefs: z.array(secretRef).max(8),
  status: AgentStatus,
  currentTask: TaskRef.nullable(),
}).strict();

export type AgentManifest = z.infer<typeof AgentDefinition>;

const RosterState = z.object({
  version: z.literal(1),
  revision: nonNegInt,
  agents: z.array(AgentDefinition).max(64),
  receipts: z.record(idempotencyKey, z.object({ revision: positiveInt, commandDigest: hash }).strict()),
  rest: z.record(agentId, z.iso.datetime()).optional(),
}).strict();

export type AgentRosterState = z.infer<typeof RosterState>;

const RosterBundle = z.object({
  version: z.literal(1),
  kind: z.literal('hogwarts_agent_roster_bundle'),
  exportedAt: z.iso.datetime(),
  agents: z.array(AgentDefinition).min(1).max(64),
  digest: hash,
}).strict();

export type AgentRosterBundle = z.infer<typeof RosterBundle>;

export type AgentRosterCommand =
  | { action: 'upsert_agent'; agent: AgentManifest; expectedRevision: number; idempotencyKey: string }
  | { action: 'pause_agent'; agentId: string; expectedRevision: number; idempotencyKey: string }
  | { action: 'resume_agent'; agentId: string; expectedRevision: number; idempotencyKey: string }
  | { action: 'disable_agent'; agentId: string; expectedRevision: number; idempotencyKey: string }
  | { action: 'rest_agent'; agentId: string; expectedRevision: number; idempotencyKey: string }
  | { action: 'reassign_agent_task'; agentId: string; currentTask: { projectId: string; taskId: string } | null; expectedRevision: number; idempotencyKey: string };

export const agentsDirectory = () => join(process.cwd(), 'data', 'hogwarts-agents');

function profileDigestFor(agent: Omit<AgentManifest, 'profileRevision'>) {
  const { manifestVersion: _mv, status: _st, currentTask: _ct, ...definition } = agent;
  return ledgerDigest({ ...definition });
}

function validateAgentSafety(agent: AgentManifest, knownAgentIds: ReadonlySet<string>) {
  rejectUnsafeText(agent.displayName, 'Display name');
  rejectUnsafeText(agent.persona, 'Persona');
  rejectUnsafeText(agent.profileSummary, 'Profile summary');
  rejectUnsafeText(agent.instructions, 'Instructions');
  validateRelativeNamespace(agent.workingDirectoryScope, 'Working directory scope');
  validateRelativeNamespace(agent.memoryScope, 'Memory scope');
  if (agent.supervisorId !== null) {
    if (agent.supervisorId === agent.agentId) throw Error('An agent cannot supervise itself.');
    if (!knownAgentIds.has(agent.supervisorId)) throw Error(`Unknown supervisorId "${agent.supervisorId}".`);
  }
  if (agent.status === 'disabled' && agent.currentTask !== null) {
    throw Error('Disabled agents cannot hold an assigned task.');
  }
}

function buildSeedAgent(spec: Omit<AgentManifest, 'version' | 'manifestVersion' | 'profileRevision'>): AgentManifest {
  const base = { ...spec, version: 1 as const, manifestVersion: 1 };
  return AgentDefinition.parse({ ...base, profileRevision: profileDigestFor(base) });
}

export function defaultHogwartsAgents(): AgentManifest[] {
  return [
    buildSeedAgent({
      agentId: 'albus-dumbledore',
      displayName: 'Albus Dumbledore',
      role: 'coordinator',
      persona: 'Headmaster · overall coordinator',
      supervisorId: null,
      teamHouse: 'staff',
      avatar: 'dumbledore',
      profileSummary: 'Monitors pending tasks, coordinates across project scopes, and surfaces attention items.',
      instructions: 'Coordinate project workspaces and surface owner decisions without claiming human approval authority.',
      skills: officeSkills['albus-dumbledore'],
      allowedTools: ['coordination_advisory', 'planning_read'],
      engine: 'manual',
      model: null,
      workingDirectoryScope: 'coordination-advisory',
      memoryScope: 'Hogwarts Office/Agents/albus-dumbledore/',
      schedule: { timezone: 'Asia/Manila', workDays: 'Mon-Fri', workWindow: '08:00-17:00' },
      budget: { mode: 'observational', hardStop: false, maxMinutes: null, tokenBudget: null, maxCostUsd: null },
      autonomyPolicy: 'advisory_only',
      secretRefs: [],
      status: 'active',
      currentTask: null,
    }),
    buildSeedAgent({
      agentId: 'minerva-mcgonagall',
      displayName: 'Minerva McGonagall',
      role: 'planner',
      persona: 'Deputy Head · Bej Secretary planning persona',
      supervisorId: 'albus-dumbledore',
      teamHouse: 'staff',
      avatar: 'mcgonagall',
      profileSummary: 'Owns local daily planning drafts and reminder status via Bej Secretary.',
      instructions: 'Keep Secretary scheduling local-first via Ollama and never trigger external edits without owner approval.',
      skills: officeSkills['minerva-mcgonagall'],
      allowedTools: ['planning_read'],
      engine: 'ollama',
      model: 'secretary-local',
      workingDirectoryScope: 'secretary-bridge',
      memoryScope: 'Hogwarts Office/Agents/minerva-mcgonagall/',
      schedule: { timezone: 'Asia/Manila', workDays: 'Mon-Fri', workWindow: '08:00-17:00' },
      budget: { mode: 'observational', hardStop: false, maxMinutes: null, tokenBudget: null, maxCostUsd: null },
      autonomyPolicy: 'read_only',
      secretRefs: [],
      status: 'active',
      currentTask: null,
    }),
    buildSeedAgent({
      agentId: 'hermione-granger',
      displayName: 'Hermione Granger',
      role: 'research',
      persona: 'Research specialist · read-only source analysis',
      supervisorId: 'albus-dumbledore',
      teamHouse: 'gryffindor',
      avatar: 'hermione',
      profileSummary: 'Inspects approved project inputs and delivers source-cited research briefs.',
      instructions: 'Read only explicitly sealed files and produce a cited research_brief.',
      skills: officeSkills['hermione-granger'],
      allowedTools: ['read_files'],
      engine: 'codex',
      model: 'gpt-6.2-sol',
      workingDirectoryScope: 'sealed-read-workspace',
      memoryScope: 'Hogwarts Office/Agents/hermione-granger/',
      schedule: { timezone: 'Asia/Manila', workDays: 'Mon-Fri', workWindow: '08:00-17:00' },
      budget: { mode: 'observational', hardStop: false, maxMinutes: null, tokenBudget: null, maxCostUsd: null },
      autonomyPolicy: 'owner_approved_scope',
      secretRefs: [],
      status: 'active',
      currentTask: null,
    }),
    buildSeedAgent({
      agentId: 'harry-potter',
      displayName: 'Harry Potter',
      role: 'development',
      persona: 'Implementation specialist · bounded code changes',
      supervisorId: 'albus-dumbledore',
      teamHouse: 'gryffindor',
      avatar: 'harry',
      profileSummary: 'Proposes exact text patches on approved files and runs registered checks.',
      instructions: 'Operate strictly on sealed editable inputs and registered check commands.',
      skills: officeSkills['harry-potter'],
      allowedTools: ['read_files', 'edit_files', 'run_tests'],
      engine: 'codex',
      model: 'gpt-6.2-sol',
      workingDirectoryScope: 'sealed-development-workspace',
      memoryScope: 'Hogwarts Office/Agents/harry-potter/',
      schedule: { timezone: 'Asia/Manila', workDays: 'Mon-Fri', workWindow: '08:00-17:00' },
      budget: { mode: 'observational', hardStop: false, maxMinutes: null, tokenBudget: null, maxCostUsd: null },
      autonomyPolicy: 'owner_approved_scope',
      secretRefs: [],
      status: 'active',
      currentTask: null,
    }),
    buildSeedAgent({
      agentId: 'cedric-diggory',
      displayName: 'Cedric Diggory',
      role: 'qa',
      persona: 'Independent QA reviewer · read/check-only verification',
      supervisorId: 'albus-dumbledore',
      teamHouse: 'hufflepuff',
      avatar: 'cedric',
      profileSummary: 'Reviews sealed development candidates in a fresh sequential session with fixed checks.',
      instructions: 'Verify acceptance criteria with read-only access and fixed checks; report defects and untested areas.',
      skills: officeSkills['cedric-diggory'],
      allowedTools: ['read_files', 'run_tests'],
      engine: 'codex',
      model: 'gpt-6.2-sol',
      workingDirectoryScope: 'sealed-qa-workspace',
      memoryScope: 'Hogwarts Office/Agents/cedric-diggory/',
      schedule: { timezone: 'Asia/Manila', workDays: 'Mon-Fri', workWindow: '08:00-17:00' },
      budget: { mode: 'observational', hardStop: false, maxMinutes: null, tokenBudget: null, maxCostUsd: null },
      autonomyPolicy: 'owner_approved_scope',
      secretRefs: [],
      status: 'active',
      currentTask: null,
    }),
    buildSeedAgent({
      agentId: 'ron-weasley',
      displayName: 'Ron Weasley',
      role: 'custom',
      persona: 'Operations and errands',
      supervisorId: 'albus-dumbledore',
      teamHouse: 'gryffindor',
      avatar: 'ron',
      profileSummary: 'Triages requests and tracks task status for the office.',
      instructions: 'Prepare updates for the authorized Discord relay. Never send messages directly.',
      skills: officeSkills['ron-weasley'],
      allowedTools: ['coordination_advisory'],
      engine: 'manual',
      model: null,
      workingDirectoryScope: 'coordination-advisory',
      memoryScope: 'Hogwarts Office/Agents/ron-weasley/',
      schedule: { timezone: 'Asia/Manila', workDays: 'Mon-Fri', workWindow: '08:00-17:00' },
      budget: { mode: 'observational', hardStop: false, maxMinutes: null, tokenBudget: null, maxCostUsd: null },
      autonomyPolicy: 'advisory_only',
      secretRefs: [],
      status: 'active',
      currentTask: null,
    }),
  ];
}

function rosterFile(directory: string) {
  return join(resolve(directory), 'roster.json');
}

function loadRosterSync(directory: string): AgentRosterState {
  const dir = resolve(directory);
  safeDirectory(dir);
  const file = rosterFile(dir);
  if (!stat(file)) {
    return { version: 1, revision: 0, agents: [], receipts: {} };
  }
  const parsed = RosterState.parse(JSON.parse(bytes(file, 524288).toString('utf8')));
  const ids = new Set(parsed.agents.map(a => a.agentId));
  if (ids.size !== parsed.agents.length) throw Error('Duplicate agentId in roster.');
  for (const agent of parsed.agents) validateAgentSafety(agent, ids);
  return parsed;
}

async function publishRoster(directory: string, state: AgentRosterState) {
  const dir = resolve(directory);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  safeDirectory(dir);
  const temp = join(dir, 'pending-' + randomBytes(12).toString('hex') + '.tmp');
  const handle = await open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(JSON.stringify(state, null, 2));
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, rosterFile(dir));
  } finally {
    await unlink(temp).catch(() => {});
  }
}

export async function readAgentRoster(directory = agentsDirectory()): Promise<AgentRosterState> {
  if (hostedOffice()) throw Error('Agent manifests are managed only in the local office.');
  return loadRosterSync(directory);
}

export async function seedAgentRoster({ directory = agentsDirectory(), expectedRevision }: {
  directory?: string; expectedRevision?: number;
} = {}): Promise<AgentRosterState> {
  if (hostedOffice()) throw Error('Agent manifests are managed only in the local office.');
  return withProjectWriteLock(directory, async () => {
    const existing = loadRosterSync(directory);
    if (expectedRevision !== undefined && existing.revision !== expectedRevision) {
      throw Error('Agent roster revision changed. Review the current roster.');
    }
    if (existing.revision > 0 || existing.agents.length > 0) return existing;
    const seeded = RosterState.parse({
      version: 1,
      revision: 1,
      agents: defaultHogwartsAgents(),
      receipts: {},
    });
    await publishRoster(directory, seeded);
    return seeded;
  });
}

function trimReceipts(receipts: AgentRosterState['receipts']) {
  const entries = Object.entries(receipts);
  if (entries.length <= 256) return receipts;
  return Object.fromEntries(entries.slice(-256));
}

export async function changeAgentRoster(
  command: AgentRosterCommand,
  { directory = agentsDirectory(), authorize, now = () => new Date() }: { directory?: string; authorize?: () => Promise<boolean>; now?: () => Date } = {},
): Promise<{ state: AgentRosterState; replayed: boolean }> {
  if (hostedOffice()) throw Error('Agent manifests are managed only in the local office.');
  const key = idempotencyKey.parse(command.idempotencyKey);
  const { expectedRevision, idempotencyKey: _k, ...payload } = command;
  const commandDigest = ledgerDigest(payload);
  return withProjectWriteLock(directory, async () => {
    if (authorize && !await authorize()) throw new ProjectError('Connect your local owner session.', 401);
    const current = loadRosterSync(directory);
    const receipt = current.receipts[key];
    if (receipt) {
      if (receipt.commandDigest !== commandDigest) {
        throw new ProjectError('Conflicting reuse of idempotencyKey for agent roster.');
      }
      return { state: current, replayed: true };
    }
    if (current.revision !== expectedRevision) {
      throw new ProjectError(`Stale agent roster revision ${expectedRevision}; current revision is ${current.revision}.`);
    }
    const agents = current.agents.map(a => structuredClone(a));
    let rest = current.rest;
    if (command.action === 'upsert_agent') {
      const candidate = AgentDefinition.parse(command.agent);
      const ids = new Set(agents.map(a => a.agentId));
      ids.add(candidate.agentId);
      validateAgentSafety(candidate, ids);
      const index = agents.findIndex(a => a.agentId === candidate.agentId);
      const nextVersion = index >= 0 ? agents[index].manifestVersion + 1 : candidate.manifestVersion;
      const updated = AgentDefinition.parse({
        ...candidate,
        manifestVersion: nextVersion,
        profileRevision: profileDigestFor({ ...candidate, manifestVersion: nextVersion }),
      });
      if (index >= 0) agents[index] = updated;
      else agents.push(updated);
    } else {
      const index = agents.findIndex(a => a.agentId === command.agentId);
      if (index < 0) throw new ProjectError(`Unknown agentId "${command.agentId}".`, 404);
      const target = agents[index];
      const nextVersion = target.manifestVersion + 1;
      if (command.action === 'pause_agent') {
        if (target.status === 'disabled') throw Error('Cannot pause a disabled agent; resume it first.');
        agents[index] = AgentDefinition.parse({ ...target, status: 'paused', manifestVersion: nextVersion });
      } else if (command.action === 'resume_agent') {
        agents[index] = AgentDefinition.parse({ ...target, status: 'active', manifestVersion: nextVersion });
      } else if (command.action === 'disable_agent') {
        agents[index] = AgentDefinition.parse({ ...target, status: 'disabled', currentTask: null, manifestVersion: nextVersion });
      } else if (command.action === 'rest_agent') {
        if (target.status === 'disabled') throw new ProjectError('A disabled agent cannot record rest.');
        rest = { ...rest, [target.agentId]: now().toISOString() };
      } else {
        if (target.status !== 'active') {
          throw Error(`Cannot reassign task while agent "${target.agentId}" is ${target.status}; only active agents accept tasks.`);
        }
        const task = command.currentTask ? TaskRef.parse(command.currentTask) : null;
        agents[index] = AgentDefinition.parse({ ...target, currentTask: task, manifestVersion: nextVersion });
      }
    }
    const nextRevision = current.revision + 1;
    const nextState = RosterState.parse({
      version: 1,
      revision: nextRevision,
      agents,
      ...(rest ? { rest } : {}),
      receipts: trimReceipts({ ...current.receipts, [key]: { revision: nextRevision, commandDigest } }),
    });
    if (authorize && !await authorize()) throw new ProjectError('Connect your local owner session.', 401);
    await publishRoster(directory, nextState);
    return { state: nextState, replayed: false };
  });
}

/** Export portable agent profiles stripped of secrets, personal memory, and live task assignments. */
export function exportAgentRosterBundle(state: AgentRosterState, now = new Date()): AgentRosterBundle {
  const agents = state.agents.map(agent => {
    const clean = {
      ...structuredClone(agent),
      secretRefs: [] as string[],
      currentTask: null,
    };
    return AgentDefinition.parse({ ...clean, profileRevision: profileDigestFor(clean) });
  });
  const body = {
    version: 1 as const,
    kind: 'hogwarts_agent_roster_bundle' as const,
    exportedAt: now.toISOString(),
    agents,
  };
  return RosterBundle.parse({ ...body, digest: ledgerDigest(body) });
}

export async function importAgentRosterBundle(
  rawBundle: unknown,
  {
    directory = agentsDirectory(),
    expectedRevision,
    idempotencyKey: rawKey,
  }: { directory?: string; expectedRevision: number; idempotencyKey: string },
): Promise<{ state: AgentRosterState; replayed: boolean }> {
  if (hostedOffice()) throw Error('Agent manifests are managed only in the local office.');
  const key = idempotencyKey.parse(rawKey);
  const parsed = RosterBundle.parse(rawBundle);
  const { digest, ...body } = parsed;
  if (ledgerDigest(body) !== digest) throw Error('Agent roster bundle digest mismatch.');
  const incomingIds = new Set(parsed.agents.map(a => a.agentId));
  if (incomingIds.size !== parsed.agents.length) throw Error('Duplicate agentId in imported bundle.');

  return withProjectWriteLock(directory, async () => {
    const current = loadRosterSync(directory);
    const commandDigest = ledgerDigest({ action: 'import_bundle', digest });
    const receipt = current.receipts[key];
    if (receipt) {
      if (receipt.commandDigest !== commandDigest) throw Error('Conflicting reuse of idempotencyKey for bundle import.');
      return { state: current, replayed: true };
    }
    if (current.revision !== expectedRevision) {
      throw Error(`Stale agent roster revision ${expectedRevision}; current revision is ${current.revision}.`);
    }
    const merged = new Map(current.agents.map(a => [a.agentId, structuredClone(a)]));
    const combinedIds = new Set([...merged.keys(), ...incomingIds]);
    for (const agent of parsed.agents) {
      validateAgentSafety(agent, combinedIds);
      const prev = merged.get(agent.agentId);
      const nextVersion = prev ? prev.manifestVersion + 1 : agent.manifestVersion;
      const sanitized = AgentDefinition.parse({
        ...agent,
        secretRefs: [...agent.secretRefs],
        currentTask: null,
        manifestVersion: nextVersion,
        profileRevision: profileDigestFor({ ...agent, manifestVersion: nextVersion, currentTask: null }),
      });
      merged.set(agent.agentId, sanitized);
    }
    const nextRevision = current.revision + 1;
    const nextState = RosterState.parse({
      version: 1,
      revision: nextRevision,
      agents: [...merged.values()],
      ...(current.rest ? { rest: current.rest } : {}),
      receipts: trimReceipts({ ...current.receipts, [key]: { revision: nextRevision, commandDigest } }),
    });
    await publishRoster(directory, nextState);
    return { state: nextState, replayed: false };
  });
}
