import { join } from 'node:path';
import { hostedOffice } from '../src/hogwarts/connection.ts';
import { readRunLedger, runLedgerDirectory } from '../src/hogwarts/run-ledger.ts';
import { observeWorkerAdmission } from '../src/hogwarts/worker-admission.ts';
import {
  issueSignedHeartbeat,
  readRecordedHeartbeat,
  sendSignedHeartbeat,
} from '../src/hogwarts/remote-heartbeat.ts';

async function main() {
  if (hostedOffice()) throw Error('Run laptop heartbeat CLI only on the local host.');
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--send' && args[0] !== '--preview')) {
    throw Error('Use --preview or --send.');
  }
  const mode = args[0] === '--send' ? 'send' : 'preview';
  const instanceId = process.env.HOGWARTS_LAPTOP_ID?.trim() || 'bej-laptop-01';
  const url = process.env.HOGWARTS_HEARTBEAT_URL?.trim() || 'http://127.0.0.1:3000/api/hogwarts/heartbeat';

  const ledger = await readRunLedger({ directory: runLedgerDirectory() });
  const admission = observeWorkerAdmission();
  const prev = await readRecordedHeartbeat(join(process.cwd(), 'data', 'diagnostics')).catch(() => null);
  const sequence = (prev?.sequence ?? 0) + 1;

  if (mode === 'preview') {
    const sample = process.env.HOGWARTS_HEARTBEAT_SECRET?.trim()
      ? issueSignedHeartbeat(
          {
            laptopInstanceId: instanceId,
            ledgerRevision: ledger.revision,
            activeRunId: ledger.activeRunId,
            admissionState: admission.state,
            sequence,
          },
          process.env.HOGWARTS_HEARTBEAT_SECRET.trim(),
        ).payload
      : {
          laptopInstanceId: instanceId,
          ledgerRevision: ledger.revision,
          activeRunId: ledger.activeRunId,
          admissionState: admission.state,
          sequence,
        };
    console.log(JSON.stringify({ mode: 'preview', writes: 0, targetUrl: url, payload: sample }, null, 2));
    return;
  }

  const secret = process.env.HOGWARTS_HEARTBEAT_SECRET?.trim();
  if (!secret) throw Error('Set HOGWARTS_HEARTBEAT_SECRET before sending signed laptop heartbeats.');
  const result = await sendSignedHeartbeat({
    url,
    secret,
    laptopInstanceId: instanceId,
    ledgerRevision: ledger.revision,
    activeRunId: ledger.activeRunId,
    admissionState: admission.state,
    sequence,
  });
  console.log(JSON.stringify({ mode: 'sent', ...result }, null, 2));
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : 'Heartbeat command failed.');
  process.exitCode = 1;
});
