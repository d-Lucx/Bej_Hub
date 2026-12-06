import { liveSecretaryEnabled } from './connection.ts';
import { manilaDay, type SecretarySnapshot } from './contracts.ts';
import { createSecretaryBridgeStore } from './secretary-bridge-store.ts';
import { fetchSecretarySnapshot, SecretarySnapshotFailure } from './secretary-client.ts';
import { readRunWorkerInspection } from './run-status.ts';

const empty = {lastContact:null,outageSince:null,pending:[],catchup:null,catchupDeferred:false,outboxUnavailable:false} as const;

export async function readSecretaryBridge(day=manilaDay(), options:{
  enabled?:boolean; snapshot?:typeof fetchSecretarySnapshot; store?:ReturnType<typeof createSecretaryBridgeStore>;
}={}) {
  if (!(options.enabled??liveSecretaryEnabled())) {
    return {state:'disabled' as const,snapshot:null,message:'The local Secretary bridge is disabled.',...empty};
  }
  const store=options.store??createSecretaryBridgeStore();
  const load=options.snapshot??fetchSecretarySnapshot;
  let snapshot:SecretarySnapshot;
  try {
    snapshot=await load(day);
  } catch(error) {
    const state=error instanceof SecretarySnapshotFailure?error.state:'disconnected';
    const saved=(()=>{try{return {...empty,...(state==='disconnected'?store.disconnected():store.status())};}
      catch{return {...empty,outboxUnavailable:true};}})();
    return {state,snapshot:null,message:error instanceof SecretarySnapshotFailure?error.message:'Secretary snapshot or local bridge status is unavailable.',...saved};
  }
  try {
    const dates=snapshot.remindersReconciledThrough?store.catchupDates():[];
    const extra=await Promise.allSettled(dates.filter(date=>date!==day).map(date=>load(date)));
    return {state:'online' as const,snapshot,message:null,...empty,
      ...store.contacted(snapshot,extra.flatMap(result=>result.status==='fulfilled'?[result.value]:[]))};
  } catch {
    return {state:'online' as const,snapshot,message:null,...empty,lastContact:new Date().toISOString(),outboxUnavailable:true};
  }
}

export type SecretaryBridgeView=Omit<Awaited<ReturnType<typeof readSecretaryBridge>>,'snapshot'>;

export async function localRunnerHealth() {
  try {
    const result=await readRunWorkerInspection();
    if (result.reservationBinding==='matched'&&result.inspection.state==='pid_present_before_lease'&&
      result.inspection.controllerHeartbeat?.state==='recent') return 'active';
    if (result.inspection.state==='no_lock'&&!result.worker.activeRunId) return 'idle';
    return 'unverified';
  }catch{return 'unknown';}
}
