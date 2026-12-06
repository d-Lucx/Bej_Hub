import { hostedOffice } from './connection.ts';
import { ledgerDigest, RunLedgerError, type LedgerState } from './run-ledger-contracts.ts';
import { changeRunLedger, readRunLedger, runLedgerDirectory } from './run-ledger.ts';

type RunEvent = LedgerState['outbox'][number];
const pendingPageSize = 20;
const isTerminal = (event: RunEvent) => event.kind === 'run.finished' || event.kind === 'run.recovered';

function eventSummary({ id, revision, kind, at, projectId, taskId, runId }: RunEvent) {
  return { id, revision, kind, at, projectId, taskId, runId };
}

function terminalEvent(state: LedgerState, eventRevision: number) {
  if (state.activeRunId !== null) throw new RunLedgerError('The worker ledger must be idle before acknowledging an event.');
  const event = state.outbox.find(entry => entry.revision === eventRevision);
  if (!event || !isTerminal(event)) {
    throw new RunLedgerError('Select an existing run completion or recovery event.');
  }
  return event;
}

function review(event: RunEvent, expectedLedgerRevision: number) {
  const body = { version: 1, action: 'acknowledge_run_event', expectedLedgerRevision,
    event: eventSummary(event) };
  return { ...body, digest: ledgerDigest({ ...body, payloadDigest: event.payloadDigest }) };
}

async function readLocalLedger(directory: string) {
  if (hostedOffice()) throw new RunLedgerError('Run event acknowledgment is available only in the local Hub terminal.');
  return readRunLedger({ directory });
}

export function projectPendingRunEvents(state: LedgerState, afterEventRevision = 0) {
  if (!Number.isSafeInteger(afterEventRevision) || afterEventRevision < 0 || afterEventRevision > state.revision) {
    throw new RunLedgerError('The event cursor is outside the current ledger.');
  }
  const pending = state.outbox.filter(event => event.revision > afterEventRevision && isTerminal(event) && !event.acknowledged)
    .sort((left, right) => left.revision - right.revision);
  const events = pending.slice(0, pendingPageSize).map(eventSummary);
  return { version: 1, ledgerRevision: state.revision, events,
    nextAfterRevision: pending.length > pendingPageSize ? events[events.length - 1].revision : null };
}

export async function readPendingRunEvents(afterEventRevision = 0, directory = runLedgerDirectory()) {
  return projectPendingRunEvents(await readLocalLedger(directory), afterEventRevision);
}

export async function reviewRunEventAcknowledgment(eventRevision: number, directory = runLedgerDirectory()) {
  const state = await readLocalLedger(directory);
  const event = terminalEvent(state, eventRevision);
  if (event.acknowledged) throw new RunLedgerError('This run event is already acknowledged.');
  return review(event, state.revision);
}

export async function acknowledgeRunEvent(eventRevision: number, expectedLedgerRevision: number,
  approvedDigest: string, directory = runLedgerDirectory()) {
  const state = await readLocalLedger(directory);
  const event = terminalEvent(state, eventRevision);
  if (!Number.isSafeInteger(expectedLedgerRevision) || expectedLedgerRevision < eventRevision ||
      review(event, expectedLedgerRevision).digest !== approvedDigest) {
    throw new RunLedgerError('The acknowledgment digest does not match the exact event and ledger revision.');
  }
  if (event.acknowledged ? state.revision <= expectedLedgerRevision : state.revision !== expectedLedgerRevision) {
    throw new RunLedgerError('The acknowledgment review is stale. Review the current event.');
  }
  const result = await changeRunLedger({ action: 'ack_event', eventId: event.id, expectedRevision: expectedLedgerRevision,
    idempotencyKey: 'outbox-ack-' + approvedDigest }, {
    directory,
    authorize: (_command, current) => {
      const target = terminalEvent(current, eventRevision);
      // An already acknowledged event may only succeed through the exact stored command receipt.
      return review(target, expectedLedgerRevision).digest === approvedDigest &&
        (target.acknowledged ? current.revision > expectedLedgerRevision : current.revision === expectedLedgerRevision);
    },
  });
  return { ledgerRevision: result.state.revision, eventRevision, acknowledged: true, replayed: result.replayed };
}
