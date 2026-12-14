import { attentionLabels, projectAttention } from './attention.ts';
import { dirname, join } from 'node:path';
import { redactAuditText } from './audit-export.ts';
import { readAgentRoster } from './agent-manifests.ts';
import { createExecutionArtifactStore } from './execution-artifact-store.ts';
import { executionFileId } from './execution-read-broker.ts';
import { ownerDirectory } from './local-owner.ts';
import type { ProjectState, ProjectTask } from './project-contracts.ts';
import { projectDirectory, readHistoricalProjectApproval, readProjects } from './projects.ts';
import { ledgerDigest, type LedgerState } from './run-ledger-contracts.ts';
import { readRunLedger } from './run-ledger.ts';
import type { RunStartRecord } from './runtime-protocol.ts';
import { taskWorkState } from './task-work.ts';
import { assertWindowsLaunchParent, assertWindowsLaunchPrivacy } from './windows-launch-privacy.ts';

export const officeAgents = [
  { id: 'albus-dumbledore', name: 'Dumbledore' },
  { id: 'hermione-granger', name: 'Hermione' },
  { id: 'harry-potter', name: 'Harry' },
  { id: 'ron-weasley', name: 'Ron' },
  { id: 'cedric-diggory', name: 'Cedric' },
  { id: 'minerva-mcgonagall', name: 'Minerva' },
] as const;
const aliases: ReadonlyMap<string, string> = new Map([
  ['dumbledore', 'albus-dumbledore'], ['mcgonagall','minerva-mcgonagall'], ['hermione', 'hermione-granger'], ['harry', 'harry-potter'],
  ['harry-development', 'harry-potter'], ['ron', 'ron-weasley'], ['cedric', 'cedric-diggory'],
]);
const canonical = (id: string) => aliases.get(id) ?? id;
export const milestoneAgentName = (run: RunStartRecord) =>
  officeAgents.find(agent => agent.id === canonical(run.agentId))?.name ??
  (canonical(run.agentId) === 'cedric-diggory' ? 'Cedric' : { research: 'Research agent', development: 'Development agent', qa: 'QA agent' }[run.role]);

type Roster = Pick<Awaited<ReturnType<typeof readAgentRoster>>, 'agents'>;
type Run = LedgerState['runs'][number];
const inFlight = (run: Run) => run.state === 'reserved' || run.state === 'running';
const taskKey = (projectId: string, taskId: string) => projectId + ':' + taskId;
const displayText = (text: string, size: number) => redactAuditText(text.slice(0, size * 2)).slice(0, size);
function ended(run: Run) {
  if (inFlight(run)) return 'Working';
  if (run.state === 'completed') return 'Completed';
  return 'Failed';
}

export function projectOfficeActivity(projects: ProjectState, ledger: LedgerState, roster: Roster, failedChecks: ReadonlySet<string> = new Set()) {
  const active = ledger.runs.find(run => run.start.runId === ledger.activeRunId && inFlight(run));
  const assignments = new Map(roster.agents.flatMap(agent => agent.currentTask
    ? [[taskKey(agent.currentTask.projectId, agent.currentTask.taskId), agent] as const] : []));
  const timeline = new Map<string, { start: string | null; end: string | null; latest: number }>();
  for (const event of ledger.outbox) {
    if (!event.runId) continue;
    const facts = timeline.get(event.runId) ?? { start: null, end: null, latest: 0 };
    if (event.kind === 'run.started' || event.kind === 'run.reserved' && !facts.start) facts.start = event.at;
    if (event.kind === 'run.finished' || event.kind === 'run.recovered' || event.kind === 'run.unknown') facts.end = event.at;
    facts.latest = Math.max(facts.latest, Date.parse(event.at));
    timeline.set(event.runId, facts);
  }
  const runTime = (run: Run) => {
    const facts = timeline.get(run.start.runId);
    return { startedAt: facts?.start ?? null,
      elapsedMs: inFlight(run) ? null : run.usage?.elapsedMilliseconds ??
        (facts?.start && facts.end ? Math.max(0, Date.parse(facts.end) - Date.parse(facts.start)) : null) };
  };
  const runsByTask = new Map<string, Run[]>();
  for (const run of ledger.runs) {
    const key = taskKey(run.start.projectId, run.start.taskId);
    const group = runsByTask.get(key) ?? [];
    group.push(run);
    runsByTask.set(key, group);
  }
  const attention = new Map(projectAttention(projects).items.map(item => [taskKey(item.projectId,item.taskId),item]));
  const rows = projects.projects.flatMap(project => project.tasks.map(task => {
    const key = taskKey(project.id, task.id);
    const run = runsByTask.get(key)?.at(-1);
    const assignment = assignments.get(key);
    const assignedId = run?.start.agentId ?? assignment?.agentId ?? task.coordination?.assignee;
    const work = taskWorkState(task);
    const status = run ? ended(run) : work === 'completed' || task.status === 'verified' ? 'Completed' :
      work === 'blocked' || work === 'cancelled' ? 'Failed' : 'Queued';
    const attentionItem = attention.get(key);
    const review = work !== 'completed' && work !== 'cancelled' && task.status !== 'verified' &&
      (task.status === 'awaiting_qa' || task.status === 'changes_requested' || run?.state === 'unknown' ||
       run?.state === 'failed' || run?.state === 'recovered' || !!run && failedChecks.has(run.start.runId));
    const findings = task.status === 'changes_requested' ? task.reviews.at(-1)?.findings : undefined;
    const note = work === 'blocked' ? task.workHistory?.at(-1)?.note : undefined;
    const question = [findings,note].find(text => text?.includes('?'));
    const pending = attentionItem && attentionItem.kind !== 'runtime_pending' &&
      !(run && attentionItem.kind === 'approval_required');
    const request = status !== 'Working' && (review || pending) ? {
      label: question ? 'Question' : review ? 'Needs Review' : attentionLabels[attentionItem!.kind],
      context: displayText(question || findings || note || (pending ? attentionItem.reason : 'Check the latest run log before deciding what to do next.'), 360),
      lastReply: displayText(task.triage?.comments?.at(-1)?.text ?? '', 220),
    } : null;
    return { request, projectId: project.id, taskId: task.id, title: displayText(task.title, 160), status,
      startedAt: run ? runTime(run).startedAt : null, elapsedMs: run ? runTime(run).elapsedMs : null,
      agentId: assignedId ? canonical(assignedId) : null,
      agentName: run ? milestoneAgentName(run.start) : assignment ? displayText(assignment.displayName, 60) :
        officeAgents.find(agent => agent.id === (assignedId ? canonical(assignedId) : null))?.name ??
        (assignedId === 'owner' ? 'Owner' : assignedId === 'cedric' ? 'Cedric' : 'Unassigned'),
      runId: run?.start.runId ?? null, needsReview: review,
      latest: Math.max(Date.parse(task.createdAt ?? '') || 0, Date.parse(task.triage?.comments?.at(-1)?.timestamp ?? '') || 0, run ? timeline.get(run.start.runId)?.latest ?? 0 : 0,
        Date.parse(task.workHistory?.at(-1)?.recordedAt ?? '') || 0) };
  }));
  rows.sort((a, b) => Number(b.status === 'Working') - Number(a.status === 'Working') ||
    Number(b.status === 'Queued') - Number(a.status === 'Queued') || b.latest - a.latest);
  const agents = officeAgents.map(agent => {
    const working = active && canonical(active.start.agentId) === agent.id;
    const state = working ? 'Working' : rows.some(row => row.agentId === agent.id && row.needsReview)
      ? 'Needs Review' : 'Idle';
    return { ...agent, state, startedAt: working ? runTime(active).startedAt : null };
  });
  const { revision: ledgerRevision } = ledger;
  const open = rows.filter(row => row.status === 'Working' || row.status === 'Queued').slice(0, 16);
  const recent = rows.filter(row => row.status === 'Completed' || row.status === 'Failed').slice(0, Math.max(8, 24 - open.length));
  const inbox = rows.flatMap(row => row.request ? [{ ...row.request, projectId:row.projectId,
    taskId:row.taskId, title:row.title, agent:row.agentName, runId:row.runId }] : []);
  return { agents, inbox, projectRevision:projects.revision, ledgerRevision, activity: active?.start.role === 'development' ?
    { agentId: active.start.agentId, projectId: active.start.projectId, taskId: active.start.taskId } : null,
    tasks: [...open, ...recent].map(({ latest, request, ...row }) => row) };
}

const checkOutcomes = new Map<string, boolean>();

export async function readOfficeActivity(authorize: () => Promise<boolean> = async () => true) {
  const [projects, ledger, roster] = await Promise.all([readProjects(), readRunLedger(), readAgentRoster()]);
  const latestRuns = new Map(ledger.runs.map(run => [taskKey(run.start.projectId, run.start.taskId), run]));
  const failedChecks = new Set<string>();
  const readCheck = officeCheckReader(authorize);
  for (const run of [...latestRuns.values()].reverse().filter(run =>
    run.state === 'completed' && run.start.role !== 'research' && run.artifactManifestRef).slice(0, 16)) {
    const ref = run.artifactManifestRef!;
    let failed = checkOutcomes.get(ref);
    if (failed === undefined) {
      const evidence = await readCheck(run).catch(() => null);
      if (!evidence) continue;
      failed = evidence.check.evidence.outcome !== 'passed';
      if (checkOutcomes.size >= 64) checkOutcomes.delete(checkOutcomes.keys().next().value!);
      checkOutcomes.set(ref, failed);
    }
    if (failed) failedChecks.add(run.start.runId);
  }
  return projectOfficeActivity(projects, ledger, roster, failedChecks);
}

export async function recordedRunFiles(run: RunStartRecord, ledger: LedgerState) {
  const receipts = ledger.patchProposals?.filter(receipt => receipt.runId === run.runId &&
    receipt.projectId === run.projectId && receipt.taskId === run.taskId &&
    receipt.workspaceRef === run.workspaceRef && receipt.inputManifestRef === run.inputManifestRef) ?? [];
  if (!receipts.length) return [];
  const approval = await readHistoricalProjectApproval(projectDirectory(), run.projectId, run.taskId, run.approvalId);
  const manifest = approval?.inputManifest;
  if (!approval || ledgerDigest(approval) !== run.approvalDigest || !manifest || 'manifest:' + manifest.digest !== run.inputManifestRef) return [];
  return manifest.files.filter(file => receipts.some(receipt =>
    receipt.fileId === executionFileId(manifest, file.path) && receipt.beforeDigest === file.digest))
    .map(file => file.path);
}

export function checkOutputSummary(stdoutBase64: string, stderrBase64: string) {
  const tap = [stdoutBase64, stderrBase64].map(data => Buffer.from(data, 'base64').toString('utf8')).join('\n');
  const count = (kind: 'pass' | 'fail') => Number(tap.match(new RegExp('^# ' + kind + ' (\\d+)$', 'm'))?.[1] ?? 0);
  const codes = [...new Set(tap.match(/\b(?:ERR_[A-Z0-9_]{3,40}|EPERM|EACCES|ENOENT|AssertionError)\b/g) ?? [])].slice(0, 5);
  return { passed: count('pass'), failed: count('fail'), codes };
}

function officeCheckReader(authorize: () => Promise<boolean>) {
  const directory = join(dirname(ownerDirectory()), 'artifacts');
  let verified: Promise<void> | undefined;
  const verify = async () => {
    if (!await authorize()) return false;
    verified ??= (async () => {
      await assertWindowsLaunchParent(directory);
      await assertWindowsLaunchPrivacy([directory, join(directory, 'artifacts.sqlite')]);
    })();
    await verified;
    return true;
  };
  return async (run: Run) => {
    if (!run.artifactManifestRef || run.start.role === 'research') return null;
    const store = createExecutionArtifactStore({ run: run.start, directory, authorize: verify });
    if (run.start.role === 'development') {
      const { changeSet } = await store.readChangeSet(run.artifactManifestRef);
      return { check: changeSet.check, summary: changeSet.summary };
    }
    const { report } = await store.readQaReport(run.artifactManifestRef);
    return { check: report.check, summary: report.assessment.summary };
  };
}

export async function readOfficeCheck(run: Run, authorize: () => Promise<boolean>) {
  return officeCheckReader(authorize)(run);
}

export function projectRunLog(task: Pick<ProjectTask, 'title' | 'brief' | 'acceptance'>, run?: Run, files: string[] = [],
  evidence?: Awaited<ReturnType<typeof readOfficeCheck>>) {
  const saved = evidence?.check;
  return {
    title: displayText(task.title, 160), request: displayText(task.brief, 4000), acceptance: displayText(task.acceptance, 2000),
    summary: evidence ? displayText(evidence.summary, 2400) : null,
    settlement: run?.state === 'recovered' ? 'Worker recovered' : run?.state === 'unknown' ? 'Needs recovery review' :
      run ? ended(run) : 'Queued', files, check: saved ? {
      name: saved.evidence.checkId, result: saved.evidence.outcome, ...checkOutputSummary(saved.stdoutBase64, saved.stderrBase64),
    } : null,
    technical: run ? { runId: run.start.runId, role: run.start.role, inputSeal: run.start.inputManifestRef,
      artifact: run.artifactManifestRef ?? null } : null,
  };
}

export async function readOfficeRunLog(projectId: string, taskId: string, runId: string | null, authorize: () => Promise<boolean>) {
  const [projects, ledger] = await Promise.all([readProjects(), readRunLedger()]);
  const task = projects.projects.find(project => project.id === projectId)?.tasks.find(item => item.id === taskId);
  if (!task) return null;
  const matching = ledger.runs.filter(run => run.start.projectId === projectId && run.start.taskId === taskId);
  const run = runId ? matching.find(item => item.start.runId === runId) : matching.at(-1);
  if (runId && !run) return null;
  if (!run) return { ...projectRunLog(task), recentRuns: [] };
  const [files, evidence] = await Promise.all([
    recordedRunFiles(run.start, ledger).catch(() => []), readOfficeCheck(run, authorize).catch(() => null),
  ]);
  const recentRuns = matching.slice(-8).reverse().map(item => ({
    id: item.start.runId, role: item.start.role, state: ended(item),
    date: ledger.outbox.findLast(event => event.runId === item.start.runId && event.kind === 'run.started')?.at ?? null,
  }));
  return { ...projectRunLog(task, run, files, evidence), recentRuns };
}

export type OfficeActivitySnapshot = ReturnType<typeof projectOfficeActivity>;
export type OfficeRunLog = NonNullable<Awaited<ReturnType<typeof readOfficeRunLog>>>;
