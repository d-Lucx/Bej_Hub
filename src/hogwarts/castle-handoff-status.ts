import { privateResponse } from './access.ts';
import { castleHandoffAgents, type CastleHandoffSnapshot } from './castle-handoff.ts';
import { privateLaunchOwnerAccess } from './codex-launch-operator.ts';
import { hostedOffice } from './connection.ts';
import { readDevelopmentInbox } from './development-inbox.ts';
import { buildDevelopmentReview } from './development-review.ts';
import { trustedLocal } from './local-owner.ts';
import { projectDirectory, readHistoricalProjectApproval } from './projects.ts';
import { readPrivateResearchArtifact } from './research-handoff.ts';
import { ledgerDigest, type LedgerState } from './run-ledger-contracts.ts';
import { readRunLedger } from './run-ledger.ts';
import type { RunStartRecord } from './runtime-protocol.ts';

type Receipt = Awaited<ReturnType<typeof readDevelopmentInbox>>[number];
type Proof = {
  readApproval: (run: RunStartRecord) => ReturnType<typeof readHistoricalProjectApproval>;
  readReviewDigest: (run: RunStartRecord, reference: string) => Promise<string>;
};

/** The castle shows the latest verified receipt for this route and only its exact receiving run. */
export async function projectCastleHandoffStatus(
  ledger: LedgerState, receipts: readonly Receipt[], proof: Proof,
): Promise<CastleHandoffSnapshot> {
  const receipt = receipts.findLast(({ message, sourceEventRevision }) =>
    ledger.outbox.some(event => event.kind === 'run.finished' && event.revision === sourceEventRevision &&
      event.runId === message.runId && event.projectId === message.projectId && event.taskId === message.taskId) &&
    ledger.runs.some(({ start, state, artifactManifestRef }) => start.runId === message.runId &&
      start.role === 'research' && start.agentId === castleHandoffAgents.sender &&
      state === 'completed' && artifactManifestRef === message.artifactManifestRef));
  if (!receipt) return { handoffRevision: null, workingRevision: null };

  const { sourceEventRevision, message } = receipt;
  const delivered = { handoffRevision: sourceEventRevision, workingRevision: null };
  const active = ledger.runs.find(({ start }) => start.runId === ledger.activeRunId);
  if (active?.state !== 'running' || active.start.role !== 'development' ||
      active.start.agentId !== castleHandoffAgents.receiver || active.start.projectId !== message.projectId) return delivered;
  const started = ledger.outbox.find(event => event.kind === 'run.started' &&
    event.runId === active.start.runId && event.projectId === active.start.projectId &&
    event.taskId === active.start.taskId && event.revision > sourceEventRevision &&
    Date.parse(event.at) > Date.parse(receipt.recordedAt));
  if (!started || !message.artifactManifestRef) return delivered;

  const approval = await proof.readApproval(active.start);
  const input = approval?.inputManifest;
  if (approval?.version !== 2 || approval.state !== 'approved' || approval.approvalId !== active.start.approvalId ||
      ledgerDigest(approval) !== active.start.approvalDigest || !input?.sealedSource ||
      input.projectId !== active.start.projectId || input.taskId !== active.start.taskId ||
      input.taskRevision !== active.start.taskRevision || 'manifest:'+input.digest !== active.start.inputManifestRef) return delivered;
  const source = ledger.runs.find(({ start }) => start.runId === message.runId)!;
  const reviewDigest = await proof.readReviewDigest(source.start, message.artifactManifestRef);
  return input.sealedSource.reviewDigest === reviewDigest
    ? { handoffRevision: sourceEventRevision, workingRevision: started.revision }
    : delivered;
}

async function readStatus(authorize: () => Promise<boolean>) {
  const receipts = await readDevelopmentInbox();
  const ledger = await readRunLedger();
  const snapshot = await projectCastleHandoffStatus(ledger, receipts, {
    readApproval: run => readHistoricalProjectApproval(projectDirectory(), run.projectId, run.taskId, run.approvalId),
    async readReviewDigest(run, reference) {
      const { manifest } = await readPrivateResearchArtifact(run, reference, authorize);
      return (await buildDevelopmentReview({ run, artifactManifestRef: reference, artifactDigest: manifest.digest })).digest;
    },
  });
  if (snapshot.workingRevision !== null) {
    const latest = await readRunLedger();
    if (latest.revision < ledger.revision) throw Error('The run ledger moved backwards.');
    if (latest.activeRunId !== ledger.activeRunId ||
        !latest.runs.some(({ start, state }) => start.runId === ledger.activeRunId && state === 'running')) {
      return { handoffRevision: snapshot.handoffRevision, workingRevision: null };
    }
  }
  return snapshot;
}

type Dependencies = {
  local: () => boolean;
  authorize: (request: Request) => Promise<boolean>;
  read: typeof readStatus;
};

export function createCastleHandoffStatusHandler(deps: Partial<Dependencies> = {}) {
  const local = deps.local ?? (() => !hostedOffice());
  const authorize = deps.authorize ?? privateLaunchOwnerAccess;
  const read = deps.read ?? readStatus;
  const reconnect = () => privateResponse({ error: 'Connect the local owner session to see castle handoffs.' }, 401);
  return async function GET(request: Request) {
    if (request.method !== 'GET') return privateResponse({ error: 'Castle handoff status is read only.' }, 405);
    if (!local() || !trustedLocal(request)) return privateResponse({ error: 'Castle handoff status is local only.' }, 403);
    const owner = () => authorize(request);
    try {
      if (!await owner()) return reconnect();
      const status = await read(owner);
      return await owner() ? privateResponse(status) : reconnect();
    } catch {
      if (!await owner().catch(() => false)) return reconnect();
      return privateResponse({ error: 'Castle handoff records could not be verified.' }, 503);
    }
  };
}
