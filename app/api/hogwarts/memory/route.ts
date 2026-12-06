import { triageHandlers } from '../../../../src/hogwarts/triage-handler.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return triageHandlers.vaultStatus(request);
}

export async function POST(request: Request) {
  return triageHandlers.vault(request);
}
