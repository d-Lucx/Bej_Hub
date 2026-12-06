import { privateResponse } from './access.ts';
import { readAgentRoster } from './agent-manifests.ts';
import { castleEmployeeIds } from './castle-ambient.ts';
import { privateLaunchOwnerAccess } from './codex-launch-operator.ts';
import { hostedOffice } from './connection.ts';
import { trustedLocal } from './local-owner.ts';

export function createCastleRosterStatusHandler({
  local = () => !hostedOffice(),
  authorize = privateLaunchOwnerAccess,
  read = () => readAgentRoster(),
}: {
  local?: () => boolean;
  authorize?: (request: Request) => Promise<boolean>;
  read?: () => Promise<{ agents: readonly { agentId: string }[] }>;
} = {}) {
  return async function GET(request: Request) {
    if (request.method !== 'GET') return privateResponse({ error: 'The castle roster is read only.' }, 405);
    if (!local() || !trustedLocal(request)) return privateResponse({ error: 'The castle roster is local only.' }, 403);
    const owner = () => authorize(request).catch(() => false);
    const reconnect = () => privateResponse({ error: 'Connect the local owner session to check employee links.' }, 401);
    if (!await owner()) return reconnect();
    try {
      const { agents } = await read();
      return await owner() ? privateResponse({ employeeIds: castleEmployeeIds(agents) }) : reconnect();
    } catch {
      return await owner() ? privateResponse({ error: 'The castle roster is unavailable.' }, 503) : reconnect();
    }
  };
}
