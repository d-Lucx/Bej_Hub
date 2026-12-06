import { hogwartsAccess, privateResponse } from '../../../../src/hogwarts/access.ts';
import { hostedOffice } from '../../../../src/hogwarts/connection.ts';
import { localRunnerHealth, readSecretaryBridge } from '../../../../src/hogwarts/secretary-status.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  const denial=await hogwartsAccess(request);if(denial)return denial;
  if(hostedOffice())return privateResponse({hub:'online',secretary:'not_connected',lastContact:null,runner:'unknown',availability:'unknown',
    remoteTransport:'not_configured',mode:'remote'});
  const [bridge,runner]=await Promise.all([readSecretaryBridge(),localRunnerHealth()]);
  const revoked=await hogwartsAccess(request);if(revoked)return revoked;
  return privateResponse({hub:'online',secretary:bridge.state,lastContact:bridge.lastContact,runner,availability:'unknown',
    remoteTransport:'not_configured',mode:'local'});
}
