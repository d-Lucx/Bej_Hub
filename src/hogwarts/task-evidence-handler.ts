import { privateResponse } from './access.ts';
import { hostedOffice } from './connection.ts';
import { readHistoricalEvidence } from './historical-evidence.ts';
import { localOwnerAccess, trustedLocal } from './local-owner.ts';
import { matchQueueIntentRun, readQueueIntents } from './queue-intents.ts';
import type { LedgerState } from './run-ledger-contracts.ts';
import { readTaskLedgerSnapshot } from './task-run-evidence.ts';

type Link = NonNullable<Awaited<ReturnType<typeof readHistoricalEvidence>>>;
export type TaskEvidenceSummary = {
  recordedAt: string;
  developmentRunId: string;
  qaRunId: string;
  verdict: Link['qa']['verdict'];
  checkOutcome: Link['qa']['checkOutcome'];
};
type QueuedRun = NonNullable<ReturnType<typeof matchQueueIntentRun>>;
type TerminalEvent = { revision: number; acknowledged: boolean };
export type QueuedRunSummary = QueuedRun & { terminalEvent?: TerminalEvent };
export type TaskEvidenceResponse = {
  evidence: TaskEvidenceSummary | null;
  queuedRuns?: QueuedRunSummary[];
  queuedRunsUnavailable?: true;
};

export function queuedRunReceipt(run: QueuedRun, projectId: string, taskId: string, events: LedgerState['outbox']) {
  const kind = run.state === 'recovered' ? 'run.recovered' :
    run.state === 'completed' || run.state === 'failed' ? 'run.finished' : null;
  if (kind === null) return;
  const event = events.find(event => event.kind === kind && event.projectId === projectId &&
    event.taskId === taskId && event.runId === run.runId);
  if (event) return { revision: event.revision, acknowledged: event.acknowledged };
}

async function queueMatches(projectId: string, taskId: string): Promise<QueuedRunSummary[]> {
  const entries = await readQueueIntents(projectId, taskId);
  if (!entries.some(entry => entry.state === 'pending_launch_review')) return [];
  const { ledger } = await readTaskLedgerSnapshot(projectId, taskId);
  return entries.flatMap(entry => {
    const matched = matchQueueIntentRun(entry, ledger.runs);
    return matched ? [{ ...matched, terminalEvent: queuedRunReceipt(matched, projectId, taskId, ledger.outbox) }] : [];
  });
}

const id = /^[a-f0-9]{24}$/;

export function createTaskEvidenceHandler({ local = () => !hostedOffice(), access = localOwnerAccess,
  read = readHistoricalEvidence, readQueuedRuns = queueMatches }: { local?: () => boolean;
    access?: (request: Request) => Promise<boolean>; read?: typeof readHistoricalEvidence;
    readQueuedRuns?: typeof queueMatches } = {}) {
  return async (request: Request) => {
    if (!local() || !trustedLocal(request)) return privateResponse({ error: 'Available in the local office only.' }, 403);
    const reconnect = () => privateResponse({ error: 'Connect your local owner session.' }, 401);
    try {
      if (!await access(request)) return reconnect();
      const query = new URL(request.url).searchParams;
      const projectId = query.get('projectId') ?? '';
      const taskId = query.get('taskId') ?? '';
      if (query.size !== 2 || !id.test(projectId) || !id.test(taskId)) {
        return privateResponse({ error: 'Select one saved project task.' }, 400);
      }
      const [link, matches] = await Promise.all([read(projectId, taskId), readQueuedRuns(projectId, taskId).catch(() => null)]);
      if (!await access(request)) return reconnect();
      const evidence: TaskEvidenceSummary | null = link && { recordedAt: link.recordedAt,
        developmentRunId: link.development.runId, qaRunId: link.qa.runId, verdict: link.qa.verdict,
        checkOutcome: link.qa.checkOutcome };
      const body: TaskEvidenceResponse = { evidence };
      if (matches === null) body.queuedRunsUnavailable = true;
      else if (matches.length) body.queuedRuns = matches.map(({ runId, state, terminalEvent }) => ({
        runId, state,
        ...(terminalEvent && { terminalEvent: { revision: terminalEvent.revision, acknowledged: terminalEvent.acknowledged } }),
      }));
      return privateResponse(body);
    } catch {
      return privateResponse({ error: 'Historical run evidence is unavailable.' }, 503);
    }
  };
}
