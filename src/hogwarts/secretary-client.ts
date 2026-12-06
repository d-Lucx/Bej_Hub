import { Snapshot, isoDay, type SecretarySnapshot } from './contracts.ts';
import { secretaryCredential } from './credentials.ts';
import { liveSecretaryEnabled } from './connection.ts';

export const secretaryBridgeBase = 'http://127.0.0.1:8766/bridge/hub/v1';
export class SecretarySnapshotFailure extends Error {
  constructor(message:string,public state:'disabled'|'disconnected'|'unpaired'|'incompatible') {super(message);}
}

export async function fetchSecretarySnapshot(day:string, dependencies:{credential?:()=>Promise<string>;request?:typeof fetch}={}):Promise<SecretarySnapshot> {
  if (!isoDay.safeParse(day).success) throw new Error('Invalid calendar date.');
  if (!(dependencies.credential && dependencies.request) && !liveSecretaryEnabled()) {
    throw new SecretarySnapshotFailure('The local Secretary bridge is disabled.','disabled');
  }
  let credential:string;
  try { credential=await (dependencies.credential??secretaryCredential)(); }
  catch { throw new SecretarySnapshotFailure('Pair the Secretary snapshot bridge locally.','unpaired'); }
  let response:Response;
  try {
    response=await (dependencies.request??fetch)(`${secretaryBridgeBase}/snapshot?date=${day}`,{method:'GET',headers:{Authorization:`Bearer ${credential}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(3000)});
  } catch { throw new SecretarySnapshotFailure('Secretary is unavailable. Check its separate local service.','disconnected'); }
  if (response.status===401) throw new SecretarySnapshotFailure('Pair the Secretary snapshot bridge locally.','unpaired');
  if (!response.ok) throw new SecretarySnapshotFailure('Secretary is unavailable.','disconnected');
  const reader=response.body?.getReader();
  if (!reader) throw new SecretarySnapshotFailure('Secretary returned an invalid snapshot.','incompatible');
  const chunks:Uint8Array[]=[];let size=0;
  try {
    for (;;) {const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1048576)throw new Error('Secretary snapshot is too large.');chunks.push(value);}
  } catch { await reader.cancel().catch(()=>{});throw new SecretarySnapshotFailure(
    size>1048576?'Secretary snapshot is too large.':'Secretary snapshot could not be read.',
    size>1048576?'incompatible':'disconnected'); }
  finally { reader.releaseLock(); }
  try { const result=Snapshot.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));if(result.date!==day)throw new Error();return result; }
  catch { throw new SecretarySnapshotFailure('Secretary returned an incompatible snapshot.','incompatible'); }
}
