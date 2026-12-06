import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,rename,link} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {changeRunLedger,readRunLedger,runLedgerDirectory} from '../src/hogwarts/run-ledger.ts';
import {acknowledgeRunEvent,projectPendingRunEvents,reviewRunEventAcknowledgment} from '../src/hogwarts/run-outbox.ts';
import {acknowledgeDevelopmentInboxReceipt,readDevelopmentInbox,readOwnerDevelopmentInbox,recordDevelopmentHandoff,reviewDevelopmentHandoff,reviewDevelopmentInboxAcknowledgment} from '../src/hogwarts/development-inbox.ts';
import {changeProjects} from '../src/hogwarts/projects.ts';
import {executionDirectory} from '../src/hogwarts/execution-lease.ts';
import {projectRecoveryGuidance,projectRunStatus,projectWorkerStopReview,readOwnerWorkerRecovery,redactRunEvents,summarizeWorkerObservation,watchRunStatus} from '../src/hogwarts/run-status.ts';
import type {LedgerState} from '../src/hogwarts/run-ledger-contracts.ts';

const projectId='1'.repeat(24),taskId='2'.repeat(24),at='2026-11-17T18:00:00Z';
const limits={milliseconds:1800000,tokens:1000,costMicrousd:1000000};
const runStart=(runId='ledger-run-0001',approvalId='ledger-approval-001',remaining={milliseconds:600000,tokens:400,costMicrousd:400000})=>({version:1,runId,projectId,taskId,parentTaskId:taskId,requestId:'ledger-request-001',agentId:'ledger-agent-0001',role:'development',profileRevision:'3'.repeat(64),adapterId:'ledger-codex-001',adapterDescriptorDigest:'4'.repeat(64),approvalId,approvalDigest:'5'.repeat(64),taskRevision:'6'.repeat(64),workspaceRef:'workspace:'+'7'.repeat(64),inputManifestRef:'manifest:'+'8'.repeat(64),briefRef:'brief:'+'9'.repeat(64),policyRevision:1,policy:{model:'owner-model',allowedPaths:['src/a.ts'],tools:['read_files'],maxMinutes:30,tokenBudget:1000,maxCostUsd:1},remaining,delegationDepth:0,maxOutputBytes:2097152});
async function fixture(fn:(f:any)=>Promise<void>){const base=await mkdtemp(join(tmpdir(),'hw-run-ledger-'));try{const directory=join(base,'ledger'),options={directory,authorize:()=>true,now:()=>new Date(at)};await fn({base,directory,options});}finally{await rm(base,{recursive:true,force:true});}}
const register={action:'register_parent',projectId,taskId,authorizationDigest:'a'.repeat(64),limits,expectedRevision:0,idempotencyKey:'ledger-parent-001'};
const reserve=(revision=1,run=runStart(),key='ledger-reserve-001')=>({action:'reserve_run',run,expectedRevision:revision,idempotencyKey:key});
const usage=(sequence=1,elapsedMilliseconds=100000,tokens=100,costMicrousd=100000)=>({version:1,runId:'ledger-run-0001',parentTaskId:taskId,sequence,elapsedMilliseconds,kind:'measured',tokens,costMicrousd});
function guidance(state:LedgerState,lock:'present'|'absent'='absent',observedRevision=state.revision){
 const {worker}=projectRunStatus(state,lock);
 const inspection={state:lock==='present'?'unbound_lock':'no_lock'} as const;
 return projectRecoveryGuidance(state,{ledgerRevision:observedRevision,worker,inspection,...summarizeWorkerObservation(worker,inspection)});
}

test('emergency stop review binds the active fence and process identity and withholds uncertain targets',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);
 const {state}=await changeRunLedger(reserve(),f.options);
 const runId=state.activeRunId!;
 const worker=projectRunStatus(state,'present').worker;
 const recent={state:'recent',lastHeartbeatAt:at} as const;
 const inspection={state:'pid_present_before_lease',pid:123,runId,leaseStartedAt:at,
  processStartedAt:'2026-11-17T17:55:00Z',controllerHeartbeat:recent,stopProtocol:1} as const;
 const observe=(evidence:Parameters<typeof summarizeWorkerObservation>[1])=>({ledgerRevision:state.revision,worker,inspection:evidence,
  ...summarizeWorkerObservation(worker,evidence)});
 const observed=observe(inspection);
 const exact=projectWorkerStopReview(state,observed);
 assert.equal(exact.target?.runId,runId);
 assert.equal(exact.target?.fence,state.runs[0].fence);
 assert.equal(exact.target?.controller.pid,123);
 assert.equal(exact.target?.controller.processStartedAt,inspection.processStartedAt);
 assert.match(exact.digest??'',/^[a-f0-9]{64}$/);
 assert.equal(projectWorkerStopReview(state,observe({...inspection,controllerHeartbeat:{...recent,lastHeartbeatAt:'2026-11-17T18:00:05Z'}})).digest,exact.digest);
 assert.equal(projectWorkerStopReview({...state,revision:3},{...observed,ledgerRevision:3}).digest,exact.digest);
 assert.notEqual(projectWorkerStopReview({...state,runs:[{...state.runs[0],fence:state.runs[0].fence+1}]},observed).digest,exact.digest);
 assert.notEqual(projectWorkerStopReview(state,observe({...inspection,pid:456})).digest,exact.digest);
 assert.equal(projectWorkerStopReview(state,{...observed,ledgerRevision:state.revision-1}).blocker,'repeat_inspection');
 assert.equal(projectWorkerStopReview(state,observe({...inspection,runId:'other-run-0001'})).blocker,'controller_unverified');
 assert.equal(projectWorkerStopReview(state,{...observed,inspection:{...inspection,controllerHeartbeat:{state:'stale',lastHeartbeatAt:at}}}).blocker,'heartbeat_unverified');
 assert.equal(projectWorkerStopReview(state,{...observed,inspection:{...inspection,stopProtocol:undefined}}).blocker,'controller_stop_unsupported');
 assert.equal(projectWorkerStopReview(state,observe({state:'no_lock'})).blocker,'controller_unverified');
 const unknown=(await changeRunLedger({action:'mark_unknown',runId,reason:'termination_unconfirmed',expectedRevision:2,idempotencyKey:'stop-unknown-fixture'},f.options)).state;
 const uncertainWorker=projectRunStatus(unknown,'present').worker;
 assert.equal(projectWorkerStopReview(unknown,{ledgerRevision:unknown.revision,worker:uncertainWorker,inspection,
  ...summarizeWorkerObservation(uncertainWorker,inspection)}).blocker,'reservation_uncertain');
 const empty:LedgerState={version:1,revision:0,fence:0,activeRunId:null,parents:[],runs:[],outbox:[]};
 const idle=projectRunStatus(empty,'absent').worker, noLock={state:'no_lock'} as const;
 assert.deepEqual(projectWorkerStopReview(empty,{ledgerRevision:0,worker:idle,inspection:noLock,...summarizeWorkerObservation(idle,noLock)}),{
  version:1,ledgerRevision:0,blocker:'no_active_reservation',target:null,digest:null,
 });
}));

test('owner recovery guidance returns only display text and degrades safely when inspection fails',async()=>{
 const activeRunId='research-'+'a'.repeat(32);
 const base={version:1,ledgerRevision:19,activeRunId} as const;
 assert.equal(await readOwnerWorkerRecovery(async()=>({...base,activeRunId:null,next:'idle'})),
  'Worker is idle.');
 assert.equal(await readOwnerWorkerRecovery(async()=>({...base,next:'repeat_inspection'})),
  'Worker state changed during inspection. Refresh to check again.');
 assert.equal(await readOwnerWorkerRecovery(async()=>({...base,next:'review_unadmitted_research',
  preview:{script:'scripts/hogwarts-recover-research.ts',arguments:['preview',activeRunId]}})),
  'Research reservation needs review. Use the local run-status command to preview recovery.');
 assert.equal(await readOwnerWorkerRecovery(async()=>{throw Error('private error '+activeRunId);}),
  'Worker recovery status is unavailable. Check the local run-status command.');
});

test('watch emits an initial snapshot, all later events in order, and lock-only updates',async()=>{
 const events=Array.from({length:50},(_,index):LedgerState['outbox'][number]=>({
  revision:index+1,id:String(index).padStart(64,'0'),runId:null,projectId,taskId,kind:'parent.registered',at,
  payloadDigest:'a'.repeat(64),acknowledged:false,
 }));
 const state=(revision:number):LedgerState=>({version:1,revision,fence:0,activeRunId:null,parents:[],runs:[],outbox:events.slice(0,revision)});
 const snapshots=[{revision:21,lock:'absent'},{revision:21,lock:'absent'},{revision:50,lock:'absent'},{revision:50,lock:'present'}] as const;
 const controller=new AbortController();
 let reads=0;
 const stream=watchRunStatus(controller.signal,{intervalMs:1,read:async after=>{
  const snapshot=snapshots[reads++];
  assert.ok(snapshot);
  return projectRunStatus(state(snapshot.revision),snapshot.lock,after);
 }});
 const first=await stream.next();
 assert.deepEqual(first.value?.events.map(event=>event.revision),Array.from({length:20},(_,n)=>n+2));
 const changed=await stream.next();
 assert.equal(reads,3);
 assert.deepEqual(changed.value?.events.map(event=>event.revision),Array.from({length:29},(_,n)=>n+22));
 const lock=await stream.next();
 assert.equal(lock.value?.worker.lockObservation,'present');
 assert.deepEqual(lock.value?.events,[]);
 controller.abort();
 assert.equal((await stream.next()).done,true);
 assert.throws(()=>projectRunStatus(state(21),'absent',50),/revision moved backwards/i);
});

test('watch resumes exclusively after the last processed revision',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);
 await changeRunLedger(reserve(),f.options);
 const state=await readRunLedger({directory:f.directory});
 const controller=new AbortController();
 const stream=watchRunStatus(controller.signal,{afterRevision:1,read:async after=>projectRunStatus(state,'present',after)});
 assert.deepEqual((await stream.next()).value?.events.map(event=>event.revision),[2]);
 const snapshot=projectRunStatus(state,'present',1);
 const inspection={state:'pid_present_before_lease',pid:123,runId:state.activeRunId!,leaseStartedAt:at,processStartedAt:at} as const;
 assert.deepEqual(redactRunEvents({...snapshot,inspection}),{
  version:1,ledgerRevision:2,events:[{revision:2,kind:'run.reserved',at:new Date(at).toISOString()}],
 });
 controller.abort();
 assert.equal((await stream.next()).done,true);
 const future=watchRunStatus(new AbortController().signal,{afterRevision:3,read:async after=>projectRunStatus(state,'present',after)});
 await assert.rejects(future.next(),/revision moved backwards/i);
}));

test('worker watch emits admission changes independently of the ledger cursor',async()=>{
 const state:LedgerState={version:1,revision:0,fence:0,activeRunId:null,parents:[],runs:[],outbox:[]};
 const admissions=[{state:'open',revision:0},{state:'open',revision:0},{state:'paused',revision:1},
  {state:'unavailable',revision:null},{state:'open',revision:2}] as const;
 const controller=new AbortController();
 let reads=0;
 const stream=watchRunStatus(controller.signal,{intervalMs:1,afterRevision:0,read:async after=>{
  assert.equal(after,0);
  const admission=admissions[reads++];
  assert.ok(admission,'watch should emit only changed admission snapshots');
  return {...projectRunStatus(state,'absent',after),admission};
 }});
 for(const admission of [admissions[0],...admissions.slice(2)]){
  const {value}=await stream.next();
  assert.deepEqual(value?.admission,admission);
  assert.equal(value?.ledgerRevision,0);
  assert.deepEqual(value?.events,[]);
  assert.deepEqual(redactRunEvents(value!),{version:1,ledgerRevision:0,events:[]});
 }
 controller.abort();
 assert.equal((await stream.next()).done,true);
});

test('watch emits changed worker process evidence without replaying ledger events',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);
 await changeRunLedger(reserve(),f.options);
 const state=await readRunLedger({directory:f.directory});
 const observed={state:'pid_present_before_lease',pid:123,leaseStartedAt:at,processStartedAt:'2026-11-17T17:59:00Z'} as const;
 const observations=[observed,{...observed},{...observed,pid:456},{state:'pid_not_observed',pid:456,
  leaseStartedAt:at,processStartedAt:null}] as const;
 const controller=new AbortController();
 let reads=0;
 const stream=watchRunStatus(controller.signal,{afterRevision:1,intervalMs:1,read:async after=>{
  const inspection=observations[reads++];
  assert.ok(inspection);
  const recovery=inspection.state==='pid_not_observed'?'review_reservation':'reservation_present';
  return {...projectRunStatus(state,'present',after),inspection,recovery} as const;
 }});
 const initial=(await stream.next()).value;
 assert.equal(initial?.inspection?.state,'pid_present_before_lease');
 assert.deepEqual(initial?.events.map(event=>event.revision),[2]);
 const replaced=(await stream.next()).value;
 assert.equal(reads,3);
 assert.deepEqual(replaced?.inspection,observations[2]);
 assert.deepEqual(replaced?.events,[]);
 const missing=(await stream.next()).value;
 assert.equal(missing?.ledgerRevision,2);
 assert.equal(missing?.recovery,'review_reservation');
 assert.deepEqual(missing?.events,[]);
 controller.abort();
 assert.equal((await stream.next()).done,true);
}));

test('run status distinguishes reservations, recorded events and unknown cost without disclosing launch data',()=>fixture(async f=>{
 const budgetControl={mode:'observational',hardStop:false};
 const base=runStart();
 const run={...base,policy:{...base.policy,budgetControl}};
 await changeRunLedger({...register,budgetControl},f.options);
 await changeRunLedger(reserve(1,run),f.options);
 let status=projectRunStatus(await readRunLedger({directory:f.directory}),'present');
 assert.deepEqual(status.worker,{activeRunId:run.runId,ledgerState:'reserved',lockObservation:'present'});
 assert.deepEqual(status.supervision,{state:'awaiting_first_sample',lastUsageAt:null});
 assert.equal(status.runs[0].latestUsage,null);
 assert.equal(status.events.at(-1)?.kind,'run.reserved');
 await changeRunLedger({action:'start_run',runId:run.runId,sessionRef:'evidence:'+'b'.repeat(64),expectedRevision:2,idempotencyKey:'ledger-start-001'},f.options);
 await changeRunLedger({action:'record_usage',usage:{...usage(),kind:'reported',costMicrousd:null},expectedRevision:3,idempotencyKey:'ledger-usage-001'},f.options);
 const running=await readRunLedger({directory:f.directory});
 const sampledAt=Date.parse(at);
 const lastUsageAt=new Date(sampledAt).toISOString();
 assert.deepEqual(projectRunStatus(running,'present',undefined,sampledAt+29999).supervision,{state:'recent_usage',lastUsageAt});
 assert.equal(projectRunStatus(running,'present',undefined,sampledAt-1).supervision.state,'clock_unverified');
 const controller=new AbortController();
 let now=sampledAt;
 const stream=watchRunStatus(controller.signal,{intervalMs:1,read:async after=>projectRunStatus(running,'present',after,now)});
 assert.equal((await stream.next()).value?.supervision.state,'recent_usage');
 now=sampledAt+30000;
 const stale=await stream.next();
 assert.equal(stale.value?.supervision.state,'stale_usage');
 assert.deepEqual(stale.value?.events,[]);
 controller.abort();
 assert.equal((await stream.next()).done,true);
 await changeRunLedger({action:'mark_unknown',runId:run.runId,reason:'supervision_lost',expectedRevision:4,idempotencyKey:'ledger-unknown-001'},f.options);
 status=projectRunStatus(await readRunLedger({directory:f.directory}),'changed_during_read');
 assert.deepEqual(status.worker,{activeRunId:run.runId,ledgerState:'unknown',lockObservation:'changed_during_read'});
 assert.deepEqual(status.supervision,{state:'run_uncertain',lastUsageAt});
 assert.deepEqual(status.runs[0].latestUsage,{kind:'reported',elapsedMilliseconds:100000,tokens:100,costMicrousd:null});
 assert.equal(status.runs[0].unknownReason,'supervision_lost');
 assert.equal(status.events.at(-1)?.kind,'run.unknown');
 assert.doesNotMatch(JSON.stringify(status),/briefRef|workspaceRef|sessionRef|approvalDigest|allowedPaths|payloadDigest/);
}));

test('parent reservation and outbox survive reopen; exact retries never reserve twice',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);const command=reserve(),first=await changeRunLedger(command,f.options);
 assert.equal(first.state.activeRunId,'ledger-run-0001');assert.equal(first.state.runs.length,1);assert.equal(first.state.outbox.length,2);
 assert.deepEqual(await readRunLedger({directory:f.directory}),first.state);const replay=await changeRunLedger(command,f.options);assert.equal(replay.replayed,true);assert.deepEqual(replay.state,first.state);
 await assert.rejects(changeRunLedger({...command,run:{...command.run,approvalId:'different-approval'}},f.options),/key|different/i);
}));

test('one active run blocks roles/projects and uncertain outcomes retain all reserved resources',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);await changeRunLedger(reserve(),f.options);
 await assert.rejects(changeRunLedger(reserve(2,runStart('ledger-run-0002','ledger-approval-002'),'ledger-reserve-002'),f.options),/active|worker|reservation/i);
 const unknown=await changeRunLedger({action:'mark_unknown',runId:'ledger-run-0001',reason:'termination_unconfirmed',expectedRevision:2,idempotencyKey:'ledger-unknown-001'},f.options);
 await assert.rejects(changeRunLedger({action:'recover_unadmitted',runId:'ledger-run-0001',reviewDigest:'e'.repeat(64),expectedRevision:3,idempotencyKey:'unsafe-recovery-001'},f.options),/confirmed termination/i);
 assert.equal(unknown.state.activeRunId,'ledger-run-0001');assert.equal(unknown.state.runs[0].state,'unknown');
 await assert.rejects(changeRunLedger(reserve(3,runStart('ledger-run-0002','ledger-approval-002'),'ledger-reserve-002'),f.options));assert.deepEqual(await readRunLedger({directory:f.directory}),unknown.state);
}));

test('reviewed recovery closes only a terminated research reservation with no admitted session',()=>fixture(async f=>{
 const run={...runStart('research-'+'1'.repeat(32)),role:'research'};
 await changeRunLedger(register,f.options);
 await changeRunLedger(reserve(1,run),f.options);
 const reserved=await readRunLedger({directory:f.directory});
 assert.equal(guidance(reserved).next,'review_missing_worker_lock');
 const worker=projectRunStatus(reserved,'present').worker;
 const inspection={state:'pid_present_before_lease',pid:123,runId:run.runId,leaseStartedAt:at,processStartedAt:at} as const;
 assert.equal(projectRecoveryGuidance(reserved,{ledgerRevision:reserved.revision,worker,inspection,...summarizeWorkerObservation(worker,inspection)}).next,
  'observe_active_reservation');
 for(const state of ['recent','stale','clock_unverified','unavailable'] as const){
  const unhealthy=state!=='recent';
  const controllerHeartbeat=state==='unavailable'?{state,lastHeartbeatAt:null}:{state,lastHeartbeatAt:at};
  const sample={...inspection,controllerHeartbeat};
  const summary=summarizeWorkerObservation(worker,sample);
  assert.equal(summary.recovery,unhealthy?'review_controller_heartbeat':'reservation_present');
  assert.deepEqual(projectRecoveryGuidance(reserved,{ledgerRevision:reserved.revision,worker,inspection:sample,...summary}),{
   version:1,ledgerRevision:reserved.revision,activeRunId:run.runId,
   next:unhealthy?'review_controller_heartbeat':'observe_active_reservation',
  });
 }
 const recovery={action:'recover_unadmitted',runId:run.runId,reviewDigest:'e'.repeat(64),expectedRevision:3,idempotencyKey:'ledger-recovery-001'};
 const unknown=await changeRunLedger({action:'mark_unknown',runId:run.runId,reason:'telemetry_unavailable',expectedRevision:2,idempotencyKey:'ledger-unknown-001'},f.options);
 assert.deepEqual(guidance(unknown.state),{version:1,ledgerRevision:3,activeRunId:run.runId,next:'review_unadmitted_research',
  preview:{script:'scripts/hogwarts-recover-research.ts',arguments:['preview',run.runId]}});
 assert.equal(guidance(unknown.state,'present').next,'inspect_worker_lock');
 assert.equal(guidance(unknown.state,'absent',2).next,'repeat_inspection');
 await assert.rejects(changeRunLedger(recovery,{...f.options,authorize:()=>false}));
 const {state}=await changeRunLedger(recovery,f.options);
 assert.equal(state.activeRunId,null);
 assert.equal(state.runs[0].state,'recovered');
 assert.equal(state.runs[0].recoveryReviewDigest,recovery.reviewDigest);
 assert.equal(state.runs[0].usage,null);
 assert.equal(guidance(state).next,'idle');
 assert.deepEqual(state.parents[0].consumed,{milliseconds:0,tokens:0,costMicrousd:0});
 await assert.rejects(changeRunLedger(reserve(4,{...run,runId:'ledger-run-0002'},'ledger-reserve-002'),f.options),/approval|used/i);
}));

test('measured completion settles cumulative usage and another approval cannot reset parent limits',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);await changeRunLedger(reserve(),f.options);
 await changeRunLedger({action:'start_run',runId:'ledger-run-0001',sessionRef:'evidence:'+'b'.repeat(64),expectedRevision:2,idempotencyKey:'ledger-start-0001'},f.options);
 await changeRunLedger({action:'record_usage',usage:usage(),expectedRevision:3,idempotencyKey:'ledger-usage-0001'},f.options);
 const finished=await changeRunLedger({action:'finish_run',runId:'ledger-run-0001',outcome:'completed',terminationEvidenceRef:'evidence:'+'c'.repeat(64),artifactManifestRef:'manifest:'+'d'.repeat(64),expectedRevision:4,idempotencyKey:'ledger-finish-001'},f.options);
 assert.equal(finished.state.activeRunId,null);assert.deepEqual(finished.state.parents[0].consumed,{milliseconds:100000,tokens:100,costMicrousd:100000});
 await assert.rejects(changeRunLedger(reserve(5,runStart('ledger-run-0002','ledger-approval-002',{milliseconds:1700001,tokens:900,costMicrousd:900000}),'ledger-reserve-002'),f.options),/budget|remaining|limit/i);
 await assert.rejects(changeRunLedger({...register,expectedRevision:5,idempotencyKey:'ledger-parent-reset'},f.options),/parent|already|limit/i);
 await assert.rejects(changeRunLedger(reserve(5,runStart('ledger-run-0002'),'ledger-reserve-002'),f.options),/approval|used/i);
 const second=await changeRunLedger(reserve(5,runStart('ledger-run-0002','ledger-approval-002',{milliseconds:1700000,tokens:900,costMicrousd:900000}),'ledger-reserve-002'),f.options);assert.equal(second.state.runs.length,2);
}));

for(const role of ['development','qa'] as const)test('admitted '+role+' recovery links termination, settles usage once and consumes the original approval',()=>fixture(async f=>{
 const start=runStart(role+'-'+'1'.repeat(32)),budgetControl={mode:'observational',hardStop:false};
 const run={...start,role,policy:{...start.policy,tools:role==='qa'?['read_files','run_tests']:['read_files','edit_files','run_tests'],budgetControl}};
 const sessionRef='evidence:'+'b'.repeat(64),terminationEvidenceRef='evidence:'+'c'.repeat(64);
 await changeRunLedger({...register,budgetControl},f.options);
 await changeRunLedger(reserve(1,run),f.options);
 await changeRunLedger({action:'start_run',runId:run.runId,sessionRef,expectedRevision:2,idempotencyKey:'ledger-start-0001'},f.options);
 const recorded={...usage(1,100000,1200),runId:run.runId,kind:'reported',costMicrousd:null};
 await changeRunLedger({action:'record_usage',usage:recorded,expectedRevision:3,idempotencyKey:'ledger-usage-0001'},f.options);
 const command={action:role==='qa'?'recover_qa':'recover_development',runId:run.runId,sessionRef,terminationEvidenceRef,reviewDigest:'e'.repeat(64),
  expectedRevision:5,idempotencyKey:'ledger-recover-dev-1'};
 await assert.rejects(changeRunLedger({...command,expectedRevision:4},f.options));
 const unknown=await changeRunLedger({action:'mark_unknown',runId:run.runId,reason:'telemetry_unavailable',expectedRevision:4,idempotencyKey:'ledger-unknown-001'},f.options);
 assert.deepEqual(guidance(unknown.state),{version:1,ledgerRevision:5,activeRunId:run.runId,next:'obtain_native_termination_receipt',
  preview:{script:'scripts/hogwarts-recover-development.ts',arguments:['preview',run.runId,'<termination-receipt>']}});
 assert.equal(guidance({...unknown.state,runs:[{...unknown.state.runs[0],unknownReason:'termination_unconfirmed'}]}).next,'review_unsupported_reservation');
 await assert.rejects(changeRunLedger({...command,action:role==='qa'?'recover_development':'recover_qa'},f.options),/exact admitted reservation/i);
 await assert.rejects(changeRunLedger({...command,sessionRef:'evidence:'+'d'.repeat(64)},f.options));
 await assert.rejects(changeRunLedger(command,{...f.options,authorize:()=>false}));
 assert.deepEqual(await readRunLedger({directory:f.directory}),unknown.state);
 const {state}=await changeRunLedger(command,f.options),recovered=state.runs[0];
 assert.equal(state.activeRunId,null);
 assert.equal(recovered.state,'recovered');
 assert.equal(recovered.terminationEvidenceRef,terminationEvidenceRef);
 assert.equal(recovered.recoveryReviewDigest,command.reviewDigest);
 assert.equal(recovered.artifactManifestRef,undefined);
 assert.deepEqual(recovered.usage,recorded);
 assert.deepEqual(recovered.observedUsage,unknown.state.runs[0].observedUsage);
 assert.deepEqual(state.parents[0].consumed,{milliseconds:100000,tokens:1200,costMicrousd:0});
 assert.deepEqual(await changeRunLedger(command,f.options),{state,replayed:true});
 await assert.rejects(changeRunLedger(reserve(6,{...run,runId:'ledger-run-0002'},'ledger-reserve-002'),f.options),/approval|used/i);
}));

test('admitted research recovery retains elapsed time and unknown tokens without an artifact',()=>fixture(async f=>{
 const start=runStart('research-'+'9'.repeat(32)),budgetControl={mode:'observational',hardStop:false};
 const run={...start,role:'research',policy:{...start.policy,tools:['read_files'],budgetControl}};
 const sessionRef='evidence:'+'b'.repeat(64),terminationEvidenceRef='evidence:'+'c'.repeat(64);
 await changeRunLedger({...register,budgetControl},f.options);
 await changeRunLedger(reserve(1,run),f.options);
 await changeRunLedger({action:'start_run',runId:run.runId,sessionRef,expectedRevision:2,idempotencyKey:'ledger-start-res-1'},f.options);
 const recorded={version:1,runId:run.runId,parentTaskId:run.parentTaskId,kind:'reported',sequence:1,elapsedMilliseconds:20990,tokens:null,costMicrousd:null};
 await changeRunLedger({action:'record_usage',usage:recorded,expectedRevision:3,idempotencyKey:'ledger-usage-res-1'},f.options);
 const unknown=await changeRunLedger({action:'mark_unknown',runId:run.runId,reason:'telemetry_unavailable',expectedRevision:4,idempotencyKey:'ledger-unknown-res-1'},f.options);
 assert.deepEqual(guidance(unknown.state),{version:1,ledgerRevision:5,activeRunId:run.runId,next:'obtain_native_termination_receipt',
  preview:{script:'scripts/hogwarts-recover-research.ts',arguments:['preview',run.runId,'<termination-receipt>']}});
 const recovery={action:'recover_research',runId:run.runId,sessionRef,terminationEvidenceRef,reviewDigest:'e'.repeat(64),expectedRevision:5,idempotencyKey:'ledger-recover-res-1'};
 await assert.rejects(changeRunLedger({...recovery,expectedRevision:4},f.options),/ledger changed/i);
 await assert.rejects(changeRunLedger({...recovery,sessionRef:terminationEvidenceRef},f.options),/exact admitted session/i);
 assert.deepEqual(await readRunLedger(f.options),unknown.state);
 const {state}=await changeRunLedger(recovery,f.options);
 assert.equal(state.activeRunId,null);
 assert.equal(state.runs[0].state,'recovered');
 assert.equal(state.runs[0].terminationEvidenceRef,terminationEvidenceRef);
 assert.deepEqual(state.runs[0].usage,recorded);
 assert.deepEqual(state.runs[0].observedUsage,unknown.state.runs[0].observedUsage);
 assert.equal(state.runs[0].observedUsage?.tokens.reported,null);
 assert.equal(state.parents[0].consumed.milliseconds,20990);
 assert.deepEqual(await changeRunLedger(recovery,f.options),{state,replayed:true});
}));

test('usage is cumulative and sequenced; unknown or over-limit usage cannot silently refund a grant',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);await changeRunLedger(reserve(),f.options);await changeRunLedger({action:'start_run',runId:'ledger-run-0001',sessionRef:'evidence:'+'b'.repeat(64),expectedRevision:2,idempotencyKey:'ledger-start-0001'},f.options);
 await changeRunLedger({action:'record_usage',usage:usage(),expectedRevision:3,idempotencyKey:'ledger-usage-0001'},f.options);
 for(const value of [usage(1,120000,120,120000),usage(3),usage(2,99999)])await assert.rejects(changeRunLedger({action:'record_usage',usage:value,expectedRevision:4,idempotencyKey:'ledger-invalid-usage'},f.options),/usage|sequence|monotonic/i);
 const over=await changeRunLedger({action:'record_usage',usage:usage(2,600001,401,400001),expectedRevision:4,idempotencyKey:'ledger-usage-over'},f.options);assert.equal(over.state.runs[0].state,'unknown');assert.equal(over.state.activeRunId,'ledger-run-0001');
 await assert.rejects(changeRunLedger({action:'finish_run',runId:'ledger-run-0001',outcome:'failed',terminationEvidenceRef:'evidence:'+'c'.repeat(64),artifactManifestRef:'manifest:'+'d'.repeat(64),expectedRevision:5,idempotencyKey:'ledger-finish-001'},f.options));
}));

test('unknown telemetry is not measured zero and terminal settlement requires actual measured counters',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);await changeRunLedger(reserve(),f.options);await changeRunLedger({action:'start_run',runId:'ledger-run-0001',sessionRef:'evidence:'+'b'.repeat(64),expectedRevision:2,idempotencyKey:'ledger-start-0001'},f.options);
 const result=await changeRunLedger({action:'record_usage',usage:{version:1,runId:'ledger-run-0001',parentTaskId:taskId,sequence:1,elapsedMilliseconds:10,kind:'unknown',reason:'telemetry_unavailable',tokens:null,costMicrousd:null},expectedRevision:3,idempotencyKey:'ledger-usage-unknown'},f.options);
 assert.equal(result.state.runs[0].usage?.tokens,null);assert.equal(result.state.runs[0].state,'unknown');assert.equal(result.state.activeRunId,'ledger-run-0001');
}));

test('default ledger remains under the existing execution root without opening live storage',()=>{
 assert.equal(runLedgerDirectory(),join(executionDirectory(),'ledger'));
});

test('every mutation and replay authorizes inside the transaction using detached values',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);const before=await readRunLedger({directory:f.directory});let calls=0;
 const options={...f.options,authorize:(command:any,state:any)=>{calls++;command.action='ack_event';state.parents[0].limits.tokens=0;state.parents.length=0;return true;}};
 const result=await changeRunLedger(reserve(),options);assert.equal(calls,1);assert.equal(result.state.parents[0].limits.tokens,limits.tokens);assert.equal(result.state.runs.length,1);
 await changeRunLedger(reserve(),options);assert.equal(calls,2);
 await assert.rejects(changeRunLedger(reserve(),{...f.options,authorize:()=>false}),/authoriz/i);
 await assert.rejects(changeRunLedger({...register,idempotencyKey:'ledger-auth-denied',expectedRevision:2},{...f.options,authorize:(()=>Promise.resolve(true)) as any}),/authoriz/i);
 assert.deepEqual(await readRunLedger({directory:f.directory}),result.state);assert.equal(before.revision,1);
}));

test('missing and corrupt established storage never resets consumed accounting',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);const path=join(f.directory,'ledger.sqlite'),backup=join(f.base,'saved.sqlite');await rename(path,backup);
 await assert.rejects(readRunLedger({directory:f.directory}),/storage|recovery/i);await assert.rejects(changeRunLedger(register,f.options),/storage|recovery/i);
 await rename(backup,path);const db=new DatabaseSync(path);try{db.prepare('UPDATE ledger_state SET payload=?').run('{}');}finally{db.close();}
 await assert.rejects(readRunLedger({directory:f.directory}),/storage|recovery/i);await assert.rejects(changeRunLedger(register,f.options),/storage|recovery/i);
}));

test('database hard links refuse reads and mutations without altering either copy',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);const path=join(f.directory,'ledger.sqlite'),alias=join(f.base,'alias.sqlite');await link(path,alias);
 const before=await readFile(path);await assert.rejects(readRunLedger({directory:f.directory}),/storage|recovery/i);await assert.rejects(changeRunLedger(reserve(),f.options),/storage|recovery/i);assert.deepEqual(await readFile(alias),before);
}));

test('estimated usage retains the worker slot and prevents measured settlement',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);await changeRunLedger(reserve(),f.options);await changeRunLedger({action:'start_run',runId:'ledger-run-0001',sessionRef:'evidence:'+'b'.repeat(64),expectedRevision:2,idempotencyKey:'ledger-start-0001'},f.options);
 await changeRunLedger({action:'record_usage',usage:usage(),expectedRevision:3,idempotencyKey:'ledger-measured-001'},f.options);
 await assert.rejects(changeRunLedger({action:'record_usage',usage:{...usage(2,100000,99),kind:'estimated'},expectedRevision:4,idempotencyKey:'ledger-estimated-low'},f.options),/monotonic/i);
 const result=await changeRunLedger({action:'record_usage',usage:{...usage(2),kind:'estimated'},expectedRevision:4,idempotencyKey:'ledger-estimated-001'},f.options);
 assert.equal(result.state.runs[0].state,'unknown');assert.equal(result.state.activeRunId,'ledger-run-0001');
 await assert.rejects(changeRunLedger({action:'record_usage',usage:usage(3),expectedRevision:5,idempotencyKey:'ledger-measured-002'},f.options));
 assert.deepEqual(await readRunLedger({directory:f.directory}),result.state);
}));

test('outbox ack is durable and idempotent, without creating an infinite acknowledgment outbox',()=>fixture(async f=>{
 const registered=await changeRunLedger(register,f.options),eventId=registered.state.outbox[0].id;
 const command={action:'ack_event',eventId,expectedRevision:1,idempotencyKey:'ledger-ack-00001'};
 const ack=await changeRunLedger(command,f.options);assert.equal(ack.state.outbox.length,1);assert.equal(ack.state.outbox[0].acknowledged,true);assert.equal((await changeRunLedger(command,f.options)).replayed,true);
 assert.deepEqual(await readRunLedger({directory:f.directory}),ack.state);
}));

test('terminal outbox acknowledgment binds the exact event and revision without changing run history',()=>fixture(async f=>{
 await changeRunLedger(register,f.options);
 await assert.rejects(reviewRunEventAcknowledgment(1,f.directory),/completion or recovery/i);
 await changeRunLedger(reserve(),f.options);
 await assert.rejects(reviewRunEventAcknowledgment(2,f.directory),/idle/i);
 await changeRunLedger({action:'start_run',runId:'ledger-run-0001',sessionRef:'evidence:'+'b'.repeat(64),expectedRevision:2,idempotencyKey:'ledger-start-001'},f.options);
 await changeRunLedger({action:'record_usage',usage:usage(),expectedRevision:3,idempotencyKey:'ledger-usage-001'},f.options);
 await changeRunLedger({action:'finish_run',runId:'ledger-run-0001',outcome:'completed',terminationEvidenceRef:'evidence:'+'c'.repeat(64),artifactManifestRef:'manifest:'+'d'.repeat(64),expectedRevision:4,idempotencyKey:'ledger-finish-001'},f.options);
 const before=await readRunLedger({directory:f.directory});
 const review=await reviewRunEventAcknowledgment(5,f.directory);
 assert.equal(review.expectedLedgerRevision,5);
 assert.equal(review.event.kind,'run.finished');
 assert.deepEqual(await readRunLedger({directory:f.directory}),before);
 await assert.rejects(acknowledgeRunEvent(5,5,'0'.repeat(64),f.directory),/digest/i);
 await changeRunLedger({...register,taskId:'3'.repeat(24),expectedRevision:5,idempotencyKey:'other-parent-key'},f.options);
 await assert.rejects(acknowledgeRunEvent(5,5,review.digest,f.directory),/stale/i);
 const current=await reviewRunEventAcknowledgment(5,f.directory);
 const pending=await readRunLedger({directory:f.directory});
 const result=await acknowledgeRunEvent(5,6,current.digest,f.directory);
 assert.deepEqual(result,{ledgerRevision:7,eventRevision:5,acknowledged:true,replayed:false});
 const persisted=await readRunLedger({directory:f.directory});
 assert.deepEqual(persisted,{...pending,revision:7,outbox:pending.outbox.map(event=>event.revision===5?{...event,acknowledged:true}:event)});
 assert.equal((await acknowledgeRunEvent(5,6,current.digest,f.directory)).replayed,true);
 await assert.rejects(acknowledgeRunEvent(5,5,review.digest,f.directory),/ledger changed/i);
 await assert.rejects(reviewRunEventAcknowledgment(5,f.directory),/already acknowledged/i);
}));

test('pending terminal events are paged in revision order and omit acknowledged and nonterminal events',()=>{
 const outbox=Array.from({length:25},(_,index):LedgerState['outbox'][number]=>({
  id:String(index).padStart(64,'0'),revision:index+1,projectId,taskId,runId:'ledger-run-0001',at,
  kind:index===0?'run.started':index===24?'run.recovered':'run.finished',payloadDigest:'a'.repeat(64),acknowledged:index===1,
 })).reverse();
 const state:LedgerState={version:1,revision:26,fence:0,activeRunId:null,parents:[],runs:[],outbox};
 const first=projectPendingRunEvents(state);
 assert.equal(first.ledgerRevision,26);
 assert.deepEqual(first.events.map(event=>event.revision),Array.from({length:20},(_,index)=>index+3));
 assert.equal(first.nextAfterRevision,22);
 assert.doesNotMatch(JSON.stringify(first),/payloadDigest|idempotencyKey/);
 const second=projectPendingRunEvents(state,first.nextAfterRevision!);
 assert.deepEqual(second.events.map(event=>event.revision),[23,24,25]);
 assert.equal(second.nextAfterRevision,null);
 assert.throws(()=>projectPendingRunEvents(state,27),/cursor/i);
});

test('the Development review inbox records one exact completed Research handoff and refuses corrupt receipts',()=>fixture(async f=>{
 const directory=join(f.base,'projects');
 const {state:created}=await changeProjects({expectedRevision:0,idempotencyKey:'inbox-project-fixture',
  action:'create_project',name:'Inbox project',repository:''},{directory});
 const id=created.projects[0].id;
 const {state:withTask}=await changeProjects({expectedRevision:1,idempotencyKey:'inbox-task-fixture',
  action:'create_task',projectId:id,title:'Inbox task',brief:'Read fixture.',acceptance:'Confirm receipt.'},{directory});
 const sourceTask=withTask.projects[0].tasks[0].id;
 const options={directory,ledgerDirectory:f.directory};
 const run={...runStart('research-'+'2'.repeat(32)),role:'research',projectId:id,taskId:sourceTask,parentTaskId:sourceTask};
 await changeRunLedger({...register,projectId:id,taskId:sourceTask},f.options);
 await changeRunLedger(reserve(1,run),f.options);
 await assert.rejects(reviewDevelopmentHandoff(2,options),/completed Research/i);
 await changeRunLedger({action:'start_run',runId:run.runId,sessionRef:'evidence:'+'b'.repeat(64),expectedRevision:2,idempotencyKey:'ledger-start-001'},f.options);
 await changeRunLedger({action:'record_usage',usage:{...usage(),runId:run.runId,parentTaskId:sourceTask},expectedRevision:3,idempotencyKey:'ledger-usage-001'},f.options);
 const complete=await changeRunLedger({action:'finish_run',runId:run.runId,outcome:'completed',terminationEvidenceRef:'evidence:'+'c'.repeat(64),artifactManifestRef:'manifest:'+'d'.repeat(64),expectedRevision:4,idempotencyKey:'ledger-finish-001'},f.options);
 const reviewed=await reviewDevelopmentHandoff(5,options);
 assert.equal(reviewed.message.causationId,complete.state.outbox[4].id);
 assert.equal(reviewed.message.artifactManifestRef,complete.state.runs[0].artifactManifestRef);
 assert.deepEqual(await readDevelopmentInbox(options),[]);
 assert.deepEqual(await readOwnerDevelopmentInbox(options),[]);
 await assert.rejects(recordDevelopmentHandoff(5,'0'.repeat(64),options),/exact review/i);
 const recorded=await recordDevelopmentHandoff(5,reviewed.digest,options);
 assert.equal(recorded.replayed,false);
 assert.deepEqual(await readDevelopmentInbox(options),[recorded.receipt]);
 assert.deepEqual(await readOwnerDevelopmentInbox(options),[{sourceEventRevision:5,acknowledged:false}]);
 assert.deepEqual(await recordDevelopmentHandoff(5,reviewed.digest,options),{...recorded,replayed:true});
 const eventId=recorded.receipt.message.eventId;
 await assert.rejects(reviewDevelopmentInboxAcknowledgment('f'.repeat(64),options),/recorded handoff/i);
 const preview=await reviewDevelopmentInboxAcknowledgment(eventId,options);
 assert.deepEqual(await reviewDevelopmentInboxAcknowledgment(5,options),preview);
 await assert.rejects(reviewDevelopmentInboxAcknowledgment(493,options),/no saved.*493/i);
 assert.deepEqual(await readDevelopmentInbox(options),[recorded.receipt]);
 await assert.rejects(acknowledgeDevelopmentInboxReceipt(eventId,'0'.repeat(64),options),/exact review/i);
 const acknowledged=await acknowledgeDevelopmentInboxReceipt(eventId,preview.digest,options);
 assert.equal(acknowledged.replayed,false);
 assert.deepEqual(await acknowledgeDevelopmentInboxReceipt(eventId,preview.digest,options),{...acknowledged,replayed:true});
 assert.deepEqual(await readDevelopmentInbox(options),[{...recorded.receipt,acknowledgment:acknowledged.acknowledgment}]);
 assert.deepEqual(await readOwnerDevelopmentInbox(options),[{sourceEventRevision:5,acknowledged:true}]);
 await assert.rejects(reviewDevelopmentInboxAcknowledgment(eventId,options),/already acknowledged/i);
 const orphan=join(directory,'development-inbox','f'.repeat(64)+'.ack.json');
 await writeFile(orphan,JSON.stringify(acknowledged.acknowledgment));
 await assert.rejects(readDevelopmentInbox(options),/inbox receipt/i);
 await rm(orphan);
 const acknowledgmentPath=join(directory,'development-inbox',eventId+'.ack.json');
 await writeFile(acknowledgmentPath,JSON.stringify({...acknowledged.acknowledgment,receiptDigest:'a'.repeat(64)}));
 await assert.rejects(readDevelopmentInbox(options),/inbox acknowledgment/i);
 assert.equal(await readOwnerDevelopmentInbox(options),null);
 await assert.rejects(acknowledgeDevelopmentInboxReceipt(eventId,preview.digest,options),/inbox acknowledgment/i);
 assert.deepEqual(await readRunLedger({directory:f.directory}),complete.state);
 const path=join(directory,'development-inbox',reviewed.message.eventId+'.json');
 await writeFile(path,'invalid');
 await assert.rejects(readDevelopmentInbox(options),/inbox receipt/i);
 await assert.rejects(recordDevelopmentHandoff(5,reviewed.digest,options),/inbox receipt/i);
}));

test('transaction failure rolls back state, command receipt and outbox together',async context=>fixture(async f=>{
 await changeRunLedger(register,f.options);const before=await readRunLedger({directory:f.directory}),original=DatabaseSync.prototype.prepare;let injected=false;
 context.mock.method(DatabaseSync.prototype,'prepare',function(this:DatabaseSync,sql:string){const statement=Reflect.apply(original,this,[sql]);if(sql.startsWith('INSERT INTO ledger_events'))context.mock.method(statement,'run',()=>{injected=true;throw Error('synthetic failed outbox write');});return statement;});
 try{await assert.rejects(changeRunLedger(reserve(),f.options));assert.equal(injected,true);}finally{context.mock.restoreAll();}
 assert.deepEqual(await readRunLedger({directory:f.directory}),before);assert.equal((await changeRunLedger(reserve(),f.options)).state.runs.length,1);
}));

test('legacy receipts and missing controller authorization refuse mutation without deleting evidence',()=>fixture(async f=>{
 await assert.rejects(changeRunLedger(register,{directory:f.directory,authorize:()=>false}),/authoriz/i);
 const attempts=join(f.base,'attempts');await mkdir(attempts);await writeFile(join(attempts,'legacy.json'),'consumed unknown allocation');
 await assert.rejects(changeRunLedger(register,f.options),/legacy|reconcil/i);assert.equal(await readFile(join(attempts,'legacy.json'),'utf8'),'consumed unknown allocation');
}));

const patchCommand=(revision=3)=>({action:'record_patch_proposal',runId:'ledger-run-0001',projectId,taskId,workspaceRef:'workspace:'+'7'.repeat(64),inputManifestRef:'manifest:'+'8'.repeat(64),requestId:'ledger-patch-request',fileId:'a'.repeat(64),beforeDigest:'b'.repeat(64),afterDigest:'c'.repeat(64),patchRef:'patch:'+'d'.repeat(64),expectedRevision:revision,idempotencyKey:'ledger-patch-00001'});
async function runningPatch(f:any){await changeRunLedger(register,f.options);const start=runStart();start.policy.tools.push('edit_files');await changeRunLedger(reserve(1,start),f.options);await changeRunLedger({action:'start_run',runId:start.runId,sessionRef:'evidence:'+'b'.repeat(64),expectedRevision:2,idempotencyKey:'ledger-start-0001'},f.options);}
test('patch receipts bind active running scope, replay exactly and preserve allocation/state',()=>fixture(async f=>{
 await runningPatch(f);const before=await readRunLedger({directory:f.directory}),command=patchCommand(),result=await changeRunLedger(command,f.options);
 assert.equal(result.state.patchProposals!.length,1);assert.equal(result.state.patchProposals![0].patchRef,command.patchRef);assert.equal(result.state.outbox.at(-1)!.kind,'patch.proposed');
 assert.deepEqual(result.state.parents,before.parents);assert.deepEqual(result.state.runs,before.runs);assert.equal(result.state.activeRunId,before.activeRunId);
 assert.deepEqual(await readRunLedger({directory:f.directory}),result.state);assert.equal((await changeRunLedger(command,f.options)).replayed,true);
 await assert.rejects(changeRunLedger({...command,afterDigest:'e'.repeat(64)},f.options));
 await assert.rejects(changeRunLedger({...command,expectedRevision:4,idempotencyKey:'duplicate-request-key'},f.options));
 assert.deepEqual(await readRunLedger({directory:f.directory}),result.state);
}));
test('patch ledger rejects wrong run/project/task/workspace/manifest and unavailable state',()=>fixture(async f=>{
 await runningPatch(f);const before=await readRunLedger({directory:f.directory});
 for(const change of [{runId:'wrong-run-00001'},{projectId:'0'.repeat(24)},{taskId:'0'.repeat(24)},{workspaceRef:'workspace:'+'0'.repeat(64)},{inputManifestRef:'manifest:'+'0'.repeat(64)}])await assert.rejects(changeRunLedger({...patchCommand(),...change},f.options));
 assert.deepEqual(await readRunLedger({directory:f.directory}),before);
 await changeRunLedger({action:'mark_unknown',runId:'ledger-run-0001',reason:'supervision_lost',expectedRevision:3,idempotencyKey:'ledger-unknown-patch'},f.options);await assert.rejects(changeRunLedger(patchCommand(4),f.options));
}));
test('patch receipt outbox failure rolls metadata and idempotency back together',async context=>fixture(async f=>{
 await runningPatch(f);const before=await readRunLedger({directory:f.directory}),original=DatabaseSync.prototype.prepare;
 context.mock.method(DatabaseSync.prototype,'prepare',function(this:DatabaseSync,sql:string){const statement=Reflect.apply(original,this,[sql]);if(sql.startsWith('INSERT INTO ledger_events'))context.mock.method(statement,'run',()=>{throw Error('failed patch outbox');});return statement;});
 try{await assert.rejects(changeRunLedger(patchCommand(),f.options));}finally{context.mock.restoreAll();}
 assert.deepEqual(await readRunLedger({directory:f.directory}),before);assert.equal((await changeRunLedger(patchCommand(),f.options)).replayed,false);
}));

test('exact patch receipt replay still requires an active running development run',()=>fixture(async f=>{
 await runningPatch(f);const command=patchCommand();await changeRunLedger(command,f.options);
 const unknown=await changeRunLedger({action:'mark_unknown',runId:'ledger-run-0001',reason:'supervision_lost',expectedRevision:4,idempotencyKey:'patch-replay-unknown'},f.options);
 await assert.rejects(changeRunLedger(command,f.options),/running|scope|active/i);assert.deepEqual(await readRunLedger({directory:f.directory}),unknown.state);
}));
