import {mkdir,open,unlink} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {budgetLimitEnabled,executionReadiness,type ExecutionApproval,type ExecutionPolicy,type AdapterCapabilities,ExecutionPolicyInput} from './execution-policy.ts';
import {projectDirectory,readProjects,withProjectWriteLock,ProjectBusyError} from './projects.ts';
import {hostedOffice} from './connection.ts';
import type {TaskWorkState} from './task-work.ts';
import {RunStart,UsageRecord,type RunStartRecord} from './runtime-protocol.ts';
import {changeRunLedger,readRunLedger} from './run-ledger.ts';
import {AdapterFailureDiagnostic,ledgerDigest,observationalBudgetStatus,type LedgerCommand} from './run-ledger-contracts.ts';
import {assertExecutionMigration} from './execution-migration.ts';
import {startWorkerHeartbeat} from './worker-heartbeat.ts';
import {readWorkerAdmission} from './worker-admission.ts';
import {findWorkerStopRequest,type WorkerStopSettlement} from './worker-stop.ts';
import {RunnerFaultError,type RunnerSettlementKind} from '../lib/hogwarts/runner-failure.ts';
import {ProjectError} from './project-contracts.ts';

export type BudgetReaction='none'|'steer'|'constrain'|'stop';
export const executionDirectory=()=>join(process.cwd(),'data','hogwarts-execution');
/** Private authenticated controller interface, never HTTP/model fields. Implementations must bind
 * descriptor/profile/workspace/brief refs, process/session evidence and actual provider counters.
 * Synthetic fixtures prove controller behavior only, not OS/provider enforcement. */
export type ExecutionAccounting={
 run:RunStartRecord;parentApproval:ExecutionApproval;sessionRef?:string;
 /** Private native preparation; must not start a model turn. */
 prepareStart?:(signal:AbortSignal,timing?:{startedAt:number;monotonicNow:()=>number})=>Promise<{sessionRef:string}>;
 /** Synchronous controller gate released after durable admission. */
 admitted?:()=>void;
 /** Synchronous fresh controller authority, rechecked inside admission SQLite transactions. */
 authorize:(run:RunStartRecord,approval:ExecutionApproval,parentApproval:ExecutionApproval)=>boolean;
 sample:(run:RunStartRecord)=>Promise<unknown>;
 collect:(run:RunStartRecord)=>Promise<{usage:unknown;terminationEvidenceRef:string;artifactManifestRef:string}>;
 collectFault?:(run:RunStartRecord,kind:RunnerSettlementKind)=>Promise<{evidenceRef:string;terminationEvidenceRef:string;reportedTokens?:number|null}>;
 /** First redacted adapter failure, available after the matching native receipt is published. */
 failureDiagnostic?:()=>AdapterFailureDiagnostic|undefined;
 /** Controller-only follow-up after durable settlement, while the worker lease is still held. */
 afterSettlement?:()=>Promise<void>;
 /** Advisory reaction callback when observational parent usage changes breaker level. */
 onBudgetReaction?:(reaction:BudgetReaction)=>void;
};
type Options<T>={
 directory?:string;authorizationDirectory?:string;pickup?:'automatic'|'manual';
 loadTask:()=>Promise<{id:string;projectId:string;workState?:TaskWorkState;coordination?:{dependencies:string[]};dependencyBlockers?:string[];executionApproval?:ExecutionApproval;development:{revision:number}[]}>;
 capabilities:AdapterCapabilities;verifyInputs?:(approval:ExecutionApproval)=>Promise<void>;accounting?:ExecutionAccounting;
 run:(policy:ExecutionPolicy,signal:AbortSignal)=>Promise<{terminated:boolean;value:T}>;
 terminate:(fault?:RunnerSettlementKind)=>Promise<boolean>;now?:()=>Date;signal?:AbortSignal;
 /** Controller-owned monotonic clock; override only for deterministic synthetic tests. */
 monotonicNow?:()=>number;
};
type Mutation=LedgerCommand extends infer C?C extends LedgerCommand?Omit<C,'expectedRevision'|'idempotencyKey'>:never:never;
/** The sole adapter admission path: worker → project → SQLite, reserve durably before callback. */
export async function executeApprovedTask<T>(options:Options<T>):Promise<T>{
 options.signal?.throwIfAborted();if(hostedOffice())throw Error('Agent dispatch is restricted to the local laptop.');
 const authorizationDirectory=options.authorizationDirectory??projectDirectory();
 const assertAdmissionOpen=async()=>{
  if(readWorkerAdmission(authorizationDirectory).state==='paused')throw Error('Worker admission is paused. Review the local operator control.');
  if(options.pickup!=='manual'&&(await readProjects(authorizationDirectory)).agentsAvailable===false)throw Error('Agent availability is Busy. Automatic task pickup is paused.');
 };
 await assertAdmissionOpen();
 const initialTask=await options.loadTask(),initialReady=executionReadiness(initialTask,options.capabilities,options.now?.()??new Date());
 if(!initialReady.ready)throw Error(initialReady.reasons.join(' '));
 const directory=options.directory??executionDirectory();assertExecutionMigration(directory);
 const accounting=options.accounting;
 if(!accounting||typeof accounting.authorize!=='function'||typeof accounting.sample!=='function'||typeof accounting.collect!=='function')throw Error('Trusted execution accounting is required before dispatch.');
 const start=RunStart.parse(structuredClone(accounting.run)),parentApproval=structuredClone(accounting.parentApproval);
 if(!accounting.prepareStart&&!/^evidence:[a-f0-9]{64}$/.test(accounting.sessionRef??''))throw Error('Bound session evidence is required.');
 await mkdir(directory,{recursive:true,mode:0o700});
 const lockPath=join(directory,'worker.lock');let lease:Awaited<ReturnType<typeof open>>;
 try{lease=await open(lockPath,'wx',0o600);}catch(error){
  if((error as NodeJS.ErrnoException).code==='EEXIST')throw new ProjectError('The single worker is busy or locked. Inspect recovery before retrying.',409);
  throw error;
 }
 let dispatched=false,confirmed=false,reserved=false,settled=false,active=true,unsettledFault=false,startedAt=0,stoppedAt:number|undefined;
 const heartbeatId=randomBytes(16).toString('hex');
 let leaseStartedAt:string;
 let fence:number|undefined,stopPoll:ReturnType<typeof setInterval>|undefined,stopReading=false;
 const stopRequest:{settle?:WorkerStopSettlement}={};
 let stopHeartbeat:Awaited<ReturnType<typeof startWorkerHeartbeat>>|undefined;
 const monotonic=options.monotonicNow??(()=>performance.now());
 let timer:ReturnType<typeof setTimeout>|undefined,poll:ReturnType<typeof setTimeout>|undefined,polling:Promise<void>|undefined;
 const controller=new AbortController(),ledgerDirectory=join(directory,'ledger');
 const cancel=()=>controller.abort(Error('Execution canceled or approval revoked.'));
 options.signal?.addEventListener('abort',cancel,{once:true});
 if(options.signal?.aborted)cancel();
 const observe=async<R>(promise:Promise<R>)=>{
  let remove=()=>{};
  const aborted=new Promise<never>((_,reject)=>{const listener=()=>reject(controller.signal.reason);controller.signal.addEventListener('abort',listener,{once:true});remove=()=>controller.signal.removeEventListener('abort',listener);if(controller.signal.aborted)listener();});
  try{return await Promise.race([promise,aborted]);}finally{remove();}
 };
 let approval:ExecutionApproval;
 const authority=async()=>{
  assertExecutionMigration(directory);
  const task=await options.loadTask(),ready=executionReadiness(task,options.capabilities,options.now?.()??new Date());
  if(!ready.ready)throw Error(ready.reasons.join(' '));
  if(!options.verifyInputs)throw Error('Trusted execution input revalidation is required before dispatch.');
  const current=task.executionApproval!;
  if(task.id!==start.taskId||task.projectId!==start.projectId||current.version!==2||current.approvalId!==start.approvalId||ledgerDigest(current)!==start.approvalDigest||JSON.stringify(ExecutionPolicyInput.parse(current.policy))!==JSON.stringify(start.policy)||current.inputManifest!.taskRevision!==start.taskRevision||'manifest:'+current.inputManifest!.digest!==start.inputManifestRef)throw Error('RunStart does not match the current owner approval, policy or input revision.');
  if(parentApproval.version!==2||parentApproval.state!=='approved'||parentApproval.projectId!==start.projectId||parentApproval.taskId!==start.taskId||!ExecutionPolicyInput.safeParse(parentApproval.policy).success)throw Error('A valid owner-approved parent allocation is required.');
  if(accounting.authorize(structuredClone(start),structuredClone(current),structuredClone(parentApproval))!==true)throw Error('Fresh trusted controller authority is required.');
  approval=structuredClone(current);await options.verifyInputs(approval);
  const fresh=await options.loadTask();if(JSON.stringify(fresh.executionApproval)!==JSON.stringify(approval)||!executionReadiness(fresh,options.capabilities,options.now?.()??new Date()).ready)throw Error('The approval was revoked or changed before dispatch.');
 };
 // After revocation the controller must still persist usage/unknown state. No new spending authority.
 const mutate=async(command:Mutation,key:string,requireAuthority=false)=>{
  assertExecutionMigration(directory);const state=await readRunLedger({directory:ledgerDirectory});
  return changeRunLedger({...command,expectedRevision:state.revision,idempotencyKey:key},{directory:ledgerDirectory,now:options.now,authorize:()=>!requireAuthority||accounting.authorize(structuredClone(start),structuredClone(approval),structuredClone(parentApproval))===true});
 };
 const locked=<R>(fn:()=>Promise<R>)=>withProjectWriteLock(authorizationDirectory,fn);
 const key=(kind:string,suffix='')=>ledgerDigest([start.runId,kind,suffix]);
 const unknown=async(reason:'termination_unconfirmed'|'telemetry_unavailable'|'supervision_lost')=>locked(async()=>{
  const s=await readRunLedger({directory:ledgerDirectory}),r=s.runs.find(r=>r.start.runId===start.runId);
  if(!r||r.fence!==fence)throw Error('Durable settlement could not be verified.');
  if(['reserved','running'].includes(r.state)){
   const diagnostic=reason==='telemetry_unavailable'&&r.state==='running'
    ?AdapterFailureDiagnostic.safeParse(accounting.failureDiagnostic?.()):undefined;
   const adapterFailure=diagnostic?.success&&diagnostic.data.sessionRef===r.sessionRef&&diagnostic.data.terminationEvidenceRef!==r.sessionRef
    ?diagnostic.data:undefined;
   await mutate({action:'mark_unknown',runId:start.runId,reason,...(adapterFailure?{adapterFailure}:{})},key('unknown',reason));
  }
 });
 const usage=async(value:unknown)=>{
  const measured=UsageRecord.parse(value);
  if(measured.runId!==start.runId||measured.parentTaskId!==start.parentTaskId)throw Error('Trusted usage does not match the reserved run.');
  const elapsed=(stoppedAt??monotonic())-startedAt;
  if(!Number.isFinite(elapsed)||elapsed<0||measured.elapsedMilliseconds<Math.floor(elapsed))throw Error('Trusted usage understates independently observed execution time.');
  const result=await mutate({action:'record_usage',usage:measured},key('usage',String(measured.sequence)));
  if(start.policy.budgetControl?.mode==='observational'){
   accounting.onBudgetReaction?.(observationalBudgetStatus(result.state,start.projectId,start.taskId).reaction);
  }
  if(result.state.runs.find(r=>r.start.runId===start.runId)?.state==='unknown')throw Error('Trusted measured usage is unavailable or exceeds the reserved budget.');
 };
 const check=async()=>{
  try{await locked(async()=>{await observe(authority());controller.signal.throwIfAborted();await usage(await observe(accounting.sample(structuredClone(start))));});}catch(error){
   if(error instanceof ProjectBusyError){try{await observe(authority());}catch(failure){controller.abort(failure);}}
   else controller.abort(error);
  }
  if(active&&!controller.signal.aborted)poll=setTimeout(()=>{polling=check();},1000);
 };
 const checkOperatorStop=async()=>{
  if(stopReading||!active||controller.signal.aborted||fence===undefined)return;
  const leaseFence=fence;
  stopReading=true;
  try{
   const receive=findWorkerStopRequest(authorizationDirectory,{runId:start.runId,projectId:start.projectId,taskId:start.taskId,
    role:start.role,fence:leaseFence,leaseStartedAt});
   const state=await readRunLedger({directory:ledgerDirectory});
   const run=state.runs.find(run=>run.start.runId===start.runId&&run.fence===leaseFence&&(run.state==='reserved'||run.state==='running'));
   if(!active||controller.signal.aborted||state.activeRunId!==start.runId||!run)return;
   const settle=receive?.();
   if(settle){
    stopRequest.settle=settle;
    controller.abort(Error('Execution canceled by an exact operator emergency stop request.'));
   }else if(run.failureKind)controller.abort(new RunnerFaultError(run.failureKind));
  }catch{/* Unverified stop evidence cannot signal this controller. */}finally{stopReading=false;}
 };
 try{
  leaseStartedAt=(options.now?.()??new Date()).toISOString();
  await lease.writeFile(JSON.stringify({version:2,runId:start.runId,pid:process.pid,startedAt:leaseStartedAt,heartbeatId,stopProtocol:1}));await lease.sync();
  await locked(async()=>{
   await assertAdmissionOpen();
   await authority();controller.signal.throwIfAborted();
   const state=await readRunLedger({directory:ledgerDirectory});
   if(state.runs.some(r=>r.start.runId===start.runId))throw Error('This run reservation was already used; replay never dispatches.');
   if(state.activeRunId)throw Error('An active or unknown reservation requires explicit recovery before another run.');
   const parent=state.parents.find(p=>p.projectId===start.projectId&&p.taskId===start.taskId);
   const limits={milliseconds:parentApproval.policy.maxMinutes*60000,tokens:parentApproval.policy.tokenBudget,costMicrousd:Math.round(parentApproval.policy.maxCostUsd*1000000)};
   if(parent){if(parent.authorizationDigest!==ledgerDigest(parentApproval)||JSON.stringify(parent.limits)!==JSON.stringify(limits)||JSON.stringify(parent.budgetControl)!==JSON.stringify(parentApproval.policy.budgetControl))throw Error('The immutable parent allocation cannot be reset by another approval.');}
   else{
    if(JSON.stringify(parentApproval)!==JSON.stringify(approval))throw Error('Initial parent allocation must be the current owner approval.');
    await mutate({action:'register_parent',projectId:start.projectId,taskId:start.taskId,authorizationDigest:ledgerDigest(parentApproval),limits,...(parentApproval.policy.budgetControl?{budgetControl:parentApproval.policy.budgetControl}:{})},key('parent'),true);
   }
   await authority();controller.signal.throwIfAborted();
   const result=await mutate({action:'reserve_run',run:start},key('reserve'),true);reserved=true;
   if(result.replayed)throw Error('This run reservation was already used; replay never dispatches.');
   fence=result.state.fence;
   await authority();controller.signal.throwIfAborted();
   if(budgetLimitEnabled(start.policy.budgetControl,'time'))timer=setTimeout(()=>controller.abort(Error('The reserved remaining task time limit was reached.')),start.remaining.milliseconds);
   startedAt=monotonic();
  });
  stopHeartbeat=await startWorkerHeartbeat(directory,heartbeatId).catch(()=>undefined);
  stopPoll=setInterval(()=>{void checkOperatorStop();},250);
  let sessionRef=accounting.sessionRef;
  if(accounting.prepareStart){
   dispatched=true;
   const prepared=await observe(accounting.prepareStart(controller.signal,{startedAt,monotonicNow:monotonic}));
   sessionRef=prepared.sessionRef;
  }
  if(!/^evidence:[a-f0-9]{64}$/.test(sessionRef??''))throw Error('Bound native session evidence is required.');
  const admitted=await locked(async()=>{
   await assertAdmissionOpen();
   await observe(authority());controller.signal.throwIfAborted();
   await mutate({action:'start_run',runId:start.runId,sessionRef:sessionRef!},key('start'),true);
   await observe(authority());controller.signal.throwIfAborted();
   accounting.admitted?.();dispatched=true;
   const outcome=options.run(approval.policy,controller.signal);void outcome.catch(()=>{});
   // Arm before releasing admission so supervision cannot miss the gate handoff.
   poll=setTimeout(()=>{polling=check();},1000);
   return {outcome};
  });
  let removeAbort=()=>{};
  const aborted=new Promise<never>((_,reject)=>{const listener=()=>reject(controller.signal.reason);controller.signal.addEventListener('abort',listener,{once:true});removeAbort=()=>controller.signal.removeEventListener('abort',listener);if(controller.signal.aborted)listener();});void aborted.catch(()=>{});
  try{
   const outcome=await Promise.race([admitted.outcome,aborted]);confirmed=outcome.terminated;if(confirmed)stoppedAt=monotonic();
   if(!confirmed)throw Error('Adapter completion did not confirm process-tree termination.');
   active=false;if(poll)clearTimeout(poll);await polling;
   controller.signal.throwIfAborted();
   await locked(async()=>{const final=await observe(accounting.collect(structuredClone(start)));await usage(final.usage);await observe(authority());controller.signal.throwIfAborted();await mutate({action:'finish_run',runId:start.runId,outcome:'completed',terminationEvidenceRef:final.terminationEvidenceRef,artifactManifestRef:final.artifactManifestRef},key('finish'),true);settled=true;});
   return outcome.value;
  }finally{removeAbort();}
 }catch(error){
  active=false;if(poll)clearTimeout(poll);controller.abort(error);
  if(dispatched&&!confirmed){
   const fault=error instanceof RunnerFaultError?error.kind:reserved&&accounting.collectFault
    ?(await readRunLedger({directory:ledgerDirectory}).catch(()=>null))?.runs.find(run=>run.start.runId===start.runId&&run.fence===fence)?.failureKind:undefined;
   unsettledFault=!!fault;
   let stopTimer:ReturnType<typeof setTimeout>|undefined;
   try{confirmed=await Promise.race([options.terminate(fault),new Promise<boolean>(resolve=>{stopTimer=setTimeout(()=>resolve(false),10000);})]);if(confirmed)stoppedAt=monotonic();}catch{confirmed=false;}finally{if(stopTimer)clearTimeout(stopTimer);}
  }
  await polling;
  let settledFault:RunnerSettlementKind|undefined;
  if(reserved&&confirmed&&accounting.collectFault){
   try{await locked(async()=>{
    const state=await readRunLedger({directory:ledgerDirectory});
    const run=state.runs.find(r=>r.start.runId===start.runId&&r.fence===fence);
    const kind=run?.failureKind??(error instanceof RunnerFaultError?error.kind:undefined);
    if(!kind||!run?.sessionRef||state.activeRunId!==start.runId||run.state!=='running')return;
    unsettledFault=true;
    const final=await accounting.collectFault!(structuredClone(start),kind);
    const elapsedMilliseconds=Math.ceil((stoppedAt??monotonic())-startedAt);
    await mutate({action:'settle_runner_fault',runId:start.runId,fence:run.fence,kind,sessionRef:run.sessionRef,
     elapsedMilliseconds,reportedTokens:final.reportedTokens??null,terminationEvidenceRef:final.terminationEvidenceRef,failureEvidenceRef:final.evidenceRef},key('fault',kind));
    settledFault=kind;
    settled=true;
    unsettledFault=false;
   });}catch{/* Failed evidence collection leaves the durable reservation blocking. */}
  }
  if(reserved&&!settledFault){try{await unknown(confirmed?'telemetry_unavailable':dispatched?'termination_unconfirmed':'supervision_lost');settled=true;}catch{/* Durable reservation and worker lock remain blocking if storage is unavailable. */}}
  try{stopRequest.settle?.(dispatched?(confirmed?'driver_confirmed':'unconfirmed'):'no_job_started');}catch{/* Stop evidence remains received without a verified outcome. */}
  if(dispatched&&!confirmed)throw Error('Process-tree termination is unconfirmed. The worker remains locked for explicit recovery.');
  if(settledFault)throw new RunnerFaultError(settledFault);
  throw error;
 }finally{
  active=false;if(timer)clearTimeout(timer);if(poll)clearTimeout(poll);if(stopPoll)clearInterval(stopPoll);options.signal?.removeEventListener('abort',cancel);
  if(reserved&&settled&&accounting.afterSettlement){
   await locked(accounting.afterSettlement).catch(()=>console.warn('Codex run vault audit could not be recorded.'));
  }
  const release=(!dispatched||confirmed)&&(!reserved||settled)&&!unsettledFault;
  await stopHeartbeat?.(release).catch(()=>{});
  await lease.close();if(release)await unlink(lockPath);
 }
}
