import { hogwartsAccess, privateResponse } from '../../../../src/hogwarts/access.ts';
import { hostedOffice, liveOutlookEnabled, liveSecretaryActionsEnabled } from '../../../../src/hogwarts/connection.ts';
import { isoDay, manilaDay } from '../../../../src/hogwarts/contracts.ts';
import { localRunnerHealth, readSecretaryBridge } from '../../../../src/hogwarts/secretary-status.ts';
import { assignmentsForSnapshot } from '../../../../src/hogwarts/assignments.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  const denial=await hogwartsAccess(request);if(denial)return denial;
  if(hostedOffice())return privateResponse({mode:'remote',snapshot:null,state:'not_connected',message:'Laptop connection not configured. Plans stay on your laptop.'});
  const params=new URL(request.url).searchParams;
  if([...params.keys()].some(key=>key!=='date')||params.getAll('date').length>1)return privateResponse({error:'Supply one date only.'},400);
  const day=params.get('date')??manilaDay();if(!isoDay.safeParse(day).success)return privateResponse({error:'Invalid calendar date.'},400);
  const [{snapshot,...bridge},runner]=await Promise.all([readSecretaryBridge(day),localRunnerHealth()]);
  const revoked=await hogwartsAccess(request);if(revoked)return revoked;
  if(!snapshot)return privateResponse({mode:'local',hub:'online',runner,bridge,state:bridge.state,snapshot:null,message:bridge.message});
  try {
    const assignments=await assignmentsForSnapshot(snapshot);
    const revoked=await hogwartsAccess(request);if(revoked)return revoked;
    return privateResponse({mode:'local',hub:'online',runner,state:'online',bridge,availability:'unknown',
      snapshot,assignments,receivedAt:bridge.lastContact,
      outlookEnabled:liveOutlookEnabled(),reminderActionsEnabled:liveSecretaryActionsEnabled()});
  }catch{
    const revoked=await hogwartsAccess(request);if(revoked)return revoked;
    return privateResponse({mode:'local',hub:'online',runner,bridge,state:'unavailable',snapshot:null,message:'The Hub assignment view is unavailable.'});
  }
}
