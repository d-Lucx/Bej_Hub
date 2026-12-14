import { privateResponse } from './access.ts';
import { readAgentRoster } from './agent-manifests.ts';
import { castleEmployeeIds } from './castle-ambient.ts';
import { privateLaunchOwnerAccess } from './codex-launch-operator.ts';
import { hostedOffice } from './connection.ts';
import { trustedLocal } from './local-owner.ts';
import { readRunLedger } from './run-ledger.ts';
import type { LedgerState } from './run-ledger-contracts.ts';

export type CastleDevelopmentActivity = { agentId: string; projectId: string; taskId: string };

export function projectCastleDevelopmentActivity({ activeRunId, runs }: Pick<LedgerState, 'activeRunId' | 'runs'>): CastleDevelopmentActivity | null {
  const active = runs.find(({ start }) => start.runId === activeRunId);
  if (!active || active.start.role !== 'development' || (active.state !== 'reserved' && active.state !== 'running')) return null;
  const { agentId, projectId, taskId } = active.start;
  return { agentId, projectId, taskId };
}

export function createCastleRosterStatusHandler({
  local = () => !hostedOffice(),
  authorize = privateLaunchOwnerAccess,
  read = () => readAgentRoster(),
  readLedger = () => readRunLedger(),
}: {
  local?: () => boolean;
  authorize?: (request: Request) => Promise<boolean>;
  read?: () => Promise<{ agents: readonly { agentId: string }[] }>;
  readLedger?: () => Promise<Pick<LedgerState, 'activeRunId' | 'runs'>>;
} = {}) {
  return async function GET(request: Request) {
    if (request.method !== 'GET') return privateResponse({ error: 'The castle roster is read only.' }, 405);
    if (!local() || !trustedLocal(request)) return privateResponse({ error: 'The castle roster is local only.' }, 403);
    const owner = () => authorize(request).catch(() => false);
    const reconnect = () => privateResponse({ error: 'Connect the local owner session to check employee links.' }, 401);
    if (!await owner()) return reconnect();
    try {
      const query = new URL(request.url).searchParams;
      if (query.size === 1 && query.get('view') === 'development') {
        const activity = projectCastleDevelopmentActivity(await readLedger());
        return await owner() ? privateResponse({ activity }) : reconnect();
      }
      if (query.size) return privateResponse({ error: 'Unknown castle roster view.' }, 400);
      const { agents } = await read();
      return await owner() ? privateResponse({ employeeIds: castleEmployeeIds(agents) }) : reconnect();
    } catch {
      return await owner() ? privateResponse({ error: 'The castle roster is unavailable.' }, 503) : reconnect();
    }
  };
}
