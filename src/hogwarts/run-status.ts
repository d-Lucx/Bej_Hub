import { lstat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { hostedOffice } from './connection.ts';
import { readRunLedger, runLedgerDirectory } from './run-ledger.ts';
import { recoverableAdmittedRun, recoverableResearchRun, observationalBudgetStatus, type LedgerState } from './run-ledger-contracts.ts';
import { inspectWorkerLock } from './worker-inspection.ts';
import { observeWorkerAdmission } from './worker-admission.ts';
import { readWorkerStopStatus, workerStopDigest, type StopTarget } from './worker-stop.ts';

type LockObservation='present'|'absent'|'changed_during_read';
const recentLimit=20;
const usageStaleAfterMs=30_000;

function supervisionStatus(active:LedgerState['runs'][number]|undefined,lastUsageAt:string|null,now:number){
 if(!active)return {state:'no_reservation',lastUsageAt:null} as const;
 if(active.state==='unknown')return {state:'run_uncertain',lastUsageAt} as const;
 if(lastUsageAt===null)return {state:'awaiting_first_sample',lastUsageAt} as const;
 const age=now-Date.parse(lastUsageAt);
 if(!Number.isFinite(age)||age<0)return {state:'clock_unverified',lastUsageAt} as const;
 return {state:age>=usageStaleAfterMs?'stale_usage':'recent_usage',lastUsageAt} as const;
}

/** Project verified ledger records explicitly. A reservation or lock is not a process heartbeat. */
export function projectRunStatus(state:LedgerState,lockObservation:LockObservation,afterRevision?:number,now=Date.now()){
 if(afterRevision!==undefined&&state.revision<afterRevision)throw Error('The run ledger revision moved backwards. Start a fresh status watch.');
 const active=state.runs.find(run=>run.start.runId===state.activeRunId);
 const ordered=[...state.outbox].sort((a,b)=>a.revision-b.revision);
 const lastUsageAt=ordered.findLast(event=>event.kind==='usage.recorded'&&event.runId===state.activeRunId)?.at??null;
 const events=afterRevision===undefined?ordered.slice(-recentLimit):ordered.filter(event=>event.revision>afterRevision);
 return {
  version:1,ledgerRevision:state.revision,worker:{activeRunId:state.activeRunId,ledgerState:active?.state??'no_reservation',lockObservation},
  supervision:supervisionStatus(active,lastUsageAt,now),
  runCount:state.runs.length,eventCount:state.outbox.length,
  runs:state.runs.slice(-recentLimit).map(({start,state,usage,unknownReason,observedUsage,failureKind,failureEvidenceRef,adapterFailure,vaultMemory})=>({
   runId:start.runId,projectId:start.projectId,taskId:start.taskId,role:start.role,state,
   unknownReason:unknownReason??null,
   latestUsage:usage?{kind:usage.kind,elapsedMilliseconds:usage.elapsedMilliseconds,tokens:usage.tokens,costMicrousd:usage.costMicrousd}:null,
   observedUsage:observedUsage??null,
   ...(failureKind?{failureKind,partialEvidenceSaved:!!failureEvidenceRef}:{}),
   ...(adapterFailure?{adapterFailureCode:adapterFailure.code}:{}),
   ...(adapterFailure?.subtype?{adapterFailureSubtype:adapterFailure.subtype}:{}),
   ...(vaultMemory?{vaultMemory}:{}),
  })),
  events:events.map(({revision,runId,projectId,taskId,kind,at,acknowledged})=>({
   revision,runId,projectId,taskId,kind,at,acknowledged,
  })),
  parentBudgets:state.parents.filter(p=>p.budgetControl?.mode==='observational').map(p=>{
   const budget=observationalBudgetStatus(state,p.projectId,p.taskId);
   return {
    projectId:p.projectId,taskId:p.taskId,reaction:budget.reaction,breached:budget.breached,
    hardStop:p.budgetControl!.hardStop,tokens:budget.tokens,costMicrousd:budget.costMicrousd,
   };
  }),
 };
}

async function lockIdentity(path:string){
 try{
  const info=await lstat(path,{bigint:true});
  if(!info.isFile()||info.nlink!==1n)throw Error('Invalid lock file');
  return [info.dev,info.ino,info.ctimeNs].join(':');
 }catch(error){
  if((error as NodeJS.ErrnoException).code==='ENOENT')return null;
  throw Error('The local worker lock could not be inspected.');
 }
}

async function readRunStatusSample(afterRevision?:number,directory=runLedgerDirectory()){
 if(hostedOffice())throw Error('Run status is available only in the local Hub terminal.');
 const lock=join(dirname(directory),'worker.lock');
 const before=await lockIdentity(lock);
 const state=await readRunLedger({directory});
 const after=await lockIdentity(lock);
 const status=projectRunStatus(state,before!==after?'changed_during_read':after===null?'absent':'present',afterRevision);
 return {state,status,lockIdentity:after};
}

export async function readRunStatus(afterRevision?:number){
 return (await readRunStatusSample(afterRevision)).status;
}

type WorkerInspection=Awaited<ReturnType<typeof inspectWorkerLock>>|{state:'snapshot_changed'};

export function summarizeWorkerObservation(worker:ReturnType<typeof projectRunStatus>['worker'],inspection:WorkerInspection){
 const runId='runId' in inspection?inspection.runId:undefined;
 const reservationBinding=worker.activeRunId===null?'no_reservation':!runId?'unverified':
  runId===worker.activeRunId?'matched':'mismatch';
 if(inspection.state==='lock_changed'||inspection.state==='snapshot_changed')return {reservationBinding,recovery:'snapshot_changed'} as const;
 if(worker.ledgerState==='no_reservation')return {reservationBinding,recovery:inspection.state==='no_lock'?'no_recovery_indicated':'review_worker_lock'} as const;
 if(worker.ledgerState==='unknown'||inspection.state!=='pid_present_before_lease'||reservationBinding!=='matched'){
  return {reservationBinding,recovery:'review_reservation'} as const;
 }
 const heartbeat=inspection.controllerHeartbeat;
 return {reservationBinding,recovery:heartbeat&&heartbeat.state!=='recent'?'review_controller_heartbeat':'reservation_present'} as const;
}

type WorkerStatusSample=Pick<Awaited<ReturnType<typeof readRunStatusSample>>,'status'|'lockIdentity'>;

export function workerObservationChanged(before:WorkerStatusSample,after:WorkerStatusSample,expectedLock:'absent'|'present'){
 const earlier=before.status.worker,current=after.status.worker;
 return before.status.ledgerRevision>after.status.ledgerRevision||
  earlier.activeRunId!==current.activeRunId||earlier.ledgerState!==current.ledgerState||
  before.lockIdentity!==after.lockIdentity||earlier.lockObservation!==expectedLock||current.lockObservation!==expectedLock;
}

async function readRunWorkerSample(afterRevision?:number,directory=runLedgerDirectory()){
 const before=await readRunStatusSample(undefined,directory);
 const inspection=await inspectWorkerLock(join(dirname(directory),'worker.lock'));
 const after=await readRunStatusSample(afterRevision,directory);
 const expectedLock=inspection.state==='no_lock'?'absent':'present';
 const changed=workerObservationChanged(before,after,expectedLock);
 const observation=changed?{state:'snapshot_changed' as const}:inspection;
 return {state:after.state,snapshot:{...after.status,inspection:observation,...summarizeWorkerObservation(after.status.worker,observation)}};
}

export async function readRunStatusWithWorker(afterRevision?:number){
 return {...(await readRunWorkerSample(afterRevision)).snapshot,admission:observeWorkerAdmission()};
}

export async function readRunWorkerInspection(directory?:string){
 const {snapshot:{ledgerRevision,worker,inspection,reservationBinding,recovery}}=await readRunWorkerSample(undefined,directory);
 return {ledgerRevision,worker,inspection,reservationBinding,recovery};
}

export function projectWorkerStopReview(state:LedgerState,observation:Awaited<ReturnType<typeof readRunWorkerInspection>>){
 const base={version:1 as const,ledgerRevision:state.revision};
 const blocked=(blocker:'repeat_inspection'|'no_active_reservation'|'unexpected_worker_lock'|'reservation_uncertain'|
  'controller_unverified'|'heartbeat_unverified'|'controller_stop_unsupported')=>({...base,blocker,target:null,digest:null});
 const {worker,inspection}=observation;
 if(observation.ledgerRevision!==state.revision||worker.activeRunId!==state.activeRunId||
  inspection.state==='snapshot_changed'||inspection.state==='lock_changed')return blocked('repeat_inspection');
 if(state.activeRunId===null){
  return blocked(inspection.state==='no_lock'&&worker.lockObservation==='absent'?'no_active_reservation':'unexpected_worker_lock');
 }
 const run=state.runs.find(({start})=>start.runId===state.activeRunId);
 if(!run||(run.state!=='reserved'&&run.state!=='running')||worker.ledgerState!==run.state)return blocked('reservation_uncertain');
 if(worker.lockObservation!=='present'||inspection.state!=='pid_present_before_lease'||inspection.runId!==run.start.runId||
  observation.reservationBinding!=='matched'||!inspection.processStartedAt)return blocked('controller_unverified');
 if(inspection.controllerHeartbeat?.state!=='recent')return blocked('heartbeat_unverified');
 if(inspection.stopProtocol!==1)return blocked('controller_stop_unsupported');
 const {runId,projectId,taskId,role}=run.start;
 const target:StopTarget={runId,projectId,taskId,role,fence:run.fence,state:run.state,
  controller:{pid:inspection.pid,processStartedAt:inspection.processStartedAt,leaseStartedAt:inspection.leaseStartedAt}};
 return {...base,blocker:null,target,digest:workerStopDigest(target)};
}

export async function readWorkerStopReview(){
 if(process.platform!=='win32'||hostedOffice())throw Error('Emergency stop review is available only in the local Windows terminal.');
 const {state,snapshot}=await readRunWorkerSample();
 return projectWorkerStopReview(state,snapshot);
}

async function readCurrentWorkerStopStatus(){
 if(hostedOffice())return null;
 const state=await readRunLedger();
 const run=state.activeRunId ? state.runs.find(entry=>entry.start.runId===state.activeRunId) : state.runs.at(-1);
 return run ? readWorkerStopStatus({runId:run.start.runId,fence:run.fence}) : null;
}

const ownerStopMessage={
 no_request:null,
 requested:'Emergency stop requested. Waiting for the controller to receive it.',
 received:'The controller received the emergency stop request. Waiting for the driver to report termination.',
 driver_confirmed:'The driver confirmed the Windows job stopped. Check recovery guidance before retrying.',
 unconfirmed:'Emergency stop termination is unconfirmed. Check recovery guidance.',
 no_job_started:'The controller accepted the emergency stop before starting a job.',
} satisfies Record<ReturnType<typeof readWorkerStopStatus>['state'],string|null>;

export async function readOwnerWorkerStopStatus(read:()=>Promise<ReturnType<typeof readWorkerStopStatus>|null>=readCurrentWorkerStopStatus){
 try{
  const status=await read();
  return status ? ownerStopMessage[status.state] : null;
 }catch{
  return 'Emergency stop status is unavailable.';
 }
}

export function projectRecoveryGuidance(state:LedgerState,observation:Awaited<ReturnType<typeof readRunWorkerInspection>>){
 const base={version:1,ledgerRevision:state.revision,activeRunId:state.activeRunId};
 if(state.revision!==observation.ledgerRevision||state.activeRunId!==observation.worker.activeRunId||
  observation.recovery==='snapshot_changed')return {...base,next:'repeat_inspection'} as const;
 if(observation.recovery==='reservation_present')return {...base,next:'observe_active_reservation'} as const;
 if(observation.recovery==='review_controller_heartbeat')return {...base,next:'review_controller_heartbeat'} as const;
 if(observation.inspection.state!=='no_lock'||observation.worker.lockObservation!=='absent'){
  return {...base,next:'inspect_worker_lock'} as const;
 }
 const active=state.runs.find(run=>run.start.runId===state.activeRunId);
 if(!active)return {...base,next:'idle'} as const;
 if(active.state!=='unknown')return {...base,next:'review_missing_worker_lock'} as const;
 const {runId,role}=active.start;
 if(/^(research|development|qa)-[a-f0-9]{32}$/.test(runId)&&runId.startsWith(role+'-')){
  try{
   if(role==='research'){
    try{
     recoverableResearchRun(state,runId);
     return {...base,next:'review_unadmitted_research',preview:{script:'scripts/hogwarts-recover-research.ts',arguments:['preview',runId]}} as const;
    }catch{
     recoverableAdmittedRun(state,runId,'research');
     return {...base,next:'obtain_native_termination_receipt',preview:{script:'scripts/hogwarts-recover-research.ts',arguments:['preview',runId,'<termination-receipt>']}} as const;
    }
   }
   recoverableAdmittedRun(state,runId,role);
   return {...base,next:'obtain_native_termination_receipt',preview:{script:'scripts/hogwarts-recover-development.ts',arguments:['preview',runId,'<termination-receipt>']}} as const;
  }catch{/* Unsupported reservation shape requires operator review. */}
 }
 return {...base,next:'review_unsupported_reservation'} as const;
}

export async function readRecoveryGuidance(){
 if(process.platform!=='win32'||hostedOffice())throw Error('Worker recovery review is available only in the local Windows terminal.');
 const {state,snapshot}=await readRunWorkerSample();
 return projectRecoveryGuidance(state,snapshot);
}

const ownerRecoveryMessage={
 idle:'Worker is idle.',
 repeat_inspection:'Worker state changed during inspection. Refresh to check again.',
 observe_active_reservation:'A worker reservation is active. Monitor it in the local terminal.',
 review_controller_heartbeat:'The controller heartbeat needs review. Use the local run-status command.',
 inspect_worker_lock:'The worker lock needs review. Use the local run-status command.',
 review_missing_worker_lock:'The worker reservation has no matching lock. Use the local run-status command.',
 review_unadmitted_research:'Research reservation needs review. Use the local run-status command to preview recovery.',
 obtain_native_termination_receipt:'Recovery requires a native termination receipt. Review the reservation in the local terminal.',
 review_unsupported_reservation:'The reservation needs manual review in the local terminal.',
} satisfies Record<Awaited<ReturnType<typeof readRecoveryGuidance>>['next'],string>;

export async function readOwnerWorkerRecovery(read=readRecoveryGuidance){
 try{
  const {next}=await read();
  return ownerRecoveryMessage[next];
 }catch{
  return 'Worker recovery status is unavailable. Check the local run-status command.';
 }
}

type WatchSnapshot=Awaited<ReturnType<typeof readRunStatus>>&Partial<Pick<
 Awaited<ReturnType<typeof readRunStatusWithWorker>>,'inspection'|'reservationBinding'|'recovery'|'admission'>>;

export function redactRunEvents(snapshot:WatchSnapshot){
 return {
  version:1,
  ledgerRevision:snapshot.ledgerRevision,
  events:snapshot.events.map(({revision,kind,at})=>({revision,kind,at})),
 };
}

export async function* watchRunStatus(signal:AbortSignal,{read=readRunStatus,intervalMs=2000,afterRevision}:
 {read?:(afterRevision?:number)=>Promise<WatchSnapshot>;intervalMs?:number;afterRevision?:number}={}){
 let previous:WatchSnapshot|undefined;
 let previousInspection:string|undefined;
 while(!signal.aborted){
  const snapshot=await read(previous?.ledgerRevision??afterRevision);
  if(signal.aborted)return;
  const inspection=snapshot.inspection&&JSON.stringify(snapshot.inspection);
  if(!previous||snapshot.ledgerRevision!==previous.ledgerRevision||snapshot.worker.lockObservation!==previous.worker.lockObservation||
   snapshot.supervision.state!==previous.supervision.state||inspection!==previousInspection||
   snapshot.reservationBinding!==previous.reservationBinding||snapshot.recovery!==previous.recovery||
   snapshot.admission?.state!==previous.admission?.state||snapshot.admission?.revision!==previous.admission?.revision||
   JSON.stringify(snapshot.parentBudgets??[])!==JSON.stringify(previous.parentBudgets??[])){
   previous=snapshot;
   previousInspection=inspection;
   yield snapshot;
  }
  if(signal.aborted)return;
  try{await delay(intervalMs,undefined,{signal});}
  catch(error){if(signal.aborted)return;throw error;}
 }
}
