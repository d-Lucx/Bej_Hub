import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readdir,readFile,mkdir,writeFile } from 'node:fs/promises';
import { dirname,join } from 'node:path';
import { tmpdir } from 'node:os';
import {setImmediate as nextTurn,setTimeout as pause} from 'node:timers/promises';
import { executeApprovedTask as admission,type ExecutionAccounting } from '../src/hogwarts/execution-lease.ts';
import {executeDevelopmentWorker} from '../src/hogwarts/development-worker-check.ts';
import {previewExecutionMigration,applyExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {readRunLedger} from '../src/hogwarts/run-ledger.ts';
import {changeProjects} from '../src/hogwarts/projects.ts';
import {createOwnerBootstrap,consumeOwnerBootstrap} from '../src/hogwarts/local-owner.ts';
import {createTriageHandlers} from '../src/hogwarts/triage-handler.ts';
import {createResearchLaunchHandlers} from '../src/hogwarts/research-launch-handler.ts';
import type { ExecutionApproval } from '../src/hogwarts/execution-policy.ts';
import {inspectWorkerLock} from '../src/hogwarts/worker-inspection.ts';
import {readWorkerHeartbeat} from '../src/hogwarts/worker-heartbeat.ts';
import {startWindowsJob} from '../src/hogwarts/windows-job.ts';
import {applyWorkerAdmission,observeWorkerAdmission,readWorkerAdmission,reviewWorkerAdmission} from '../src/hogwarts/worker-admission.ts';
import {findWorkerStopRequest,readWorkerStopStatus,recordWorkerStopRequest,workerStopDigest} from '../src/hogwarts/worker-stop.ts';
import {projectRunStatus,projectWorkerStopReview,readOwnerWorkerStopStatus,summarizeWorkerObservation} from '../src/hogwarts/run-status.ts';
const now=new Date('2026-11-16T18:00:00Z');
const capabilities={available:true,restrictedFiles:true,networkDenied:true,budgetEnforced:true,processTreeTermination:true};
const inputManifest={version:1 as const,projectId:'1'.repeat(24),taskId:'2'.repeat(24),taskRevision:'3'.repeat(64),policyDigest:'4'.repeat(64),vaultBoundaryDigest:'5'.repeat(64),repositoryIdentity:'6'.repeat(64),files:[{path:'src/a.ts',digest:'7'.repeat(64),identity:'8'.repeat(64),bytes:1}],digest:'9'.repeat(64)};
const approval:ExecutionApproval={version:2,inputManifest,approvalId:'allocation-key-001',projectId:'111111111111111111111111',taskId:'222222222222222222222222',state:'approved',approvedAt:now.toISOString(),expiresAt:'2026-11-17T18:00:00Z',developmentRevision:0,network:false,vault:false,externalChanges:false,policy:{model:'model',allowedPaths:['src/a.ts'],tools:['read_files'],maxMinutes:1,tokenBudget:100,maxCostUsd:0}};
const task={id:approval.taskId,projectId:approval.projectId,development:[],executionApproval:approval};
async function temporary(fn:(directory:string)=>Promise<void>){const d=await mkdtemp(join(tmpdir(),'hw-lease-'));try{applyExecutionMigration({directory:d,reviewedDigest:previewExecutionMigration(d).digest});await fn(d);}finally{await rm(d,{recursive:true,force:true});}}


function accountingFor(current=approval):ExecutionAccounting{
 let sequence=0;
 const run={version:1 as const,runId:'synthetic-run-0001',requestId:'synthetic-request-001',agentId:'synthetic-agent-0001',role:'development' as const,projectId:current.projectId,taskId:current.taskId,parentTaskId:current.taskId,profileRevision:'a'.repeat(64),adapterId:'synthetic-adapter-001',adapterDescriptorDigest:'b'.repeat(64),approvalId:current.approvalId,approvalDigest:ledgerDigest(current),taskRevision:current.inputManifest!.taskRevision,workspaceRef:'workspace:'+'c'.repeat(64),inputManifestRef:'manifest:'+current.inputManifest!.digest,briefRef:'brief:'+'d'.repeat(64),policyRevision:1,policy:current.policy,remaining:{milliseconds:60000,tokens:100,costMicrousd:0},delegationDepth:0 as const,maxOutputBytes:2097152};
 const sample=async()=>({version:1,runId:run.runId,parentTaskId:run.taskId,sequence:++sequence,kind:'measured',elapsedMilliseconds:0,tokens:0,costMicrousd:0});
 return {run,parentApproval:approval,sessionRef:'evidence:'+'e'.repeat(64),authorize:()=>true,sample,collect:async()=>({usage:await sample(),terminationEvidenceRef:'evidence:'+'f'.repeat(64),artifactManifestRef:'manifest:'+'a'.repeat(64)})};
}
// Every old fake run explicitly uses migrated storage and a synthetic accounting contract.
function executeApprovedTask<T>(options:Parameters<typeof admission<T>>[0]){return admission({monotonicNow:()=>0,accounting:accountingFor(),...options});}

test('confirmed native exit retains the worker lock when durable settlement fails',()=>temporary(async directory=>{
 const accounting=accountingFor();
 const ledgerPath=join(directory,'ledger','ledger.sqlite');
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,
  loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{
   await writeFile(ledgerPath,'fixture storage failure');
   return {terminated:true,value:'must not settle'};
  },terminate:async()=>{assert.fail('native exit was already confirmed');}}),/ledger storage/);
 assert.equal(existsSync(join(directory,'worker.lock')),true);
}));

test('global Busy rejects automatic admission before loading work',()=>temporary(async directory=>{
 const authorizationDirectory=join(directory,'authorization');
 await changeProjects({action:'set_agent_availability',available:false,expectedRevision:0,idempotencyKey:'fixture-busy-toggle'},{directory:authorizationDirectory});
 let loaded=false;
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory,loadTask:async()=>{loaded=true;return task;},capabilities,
  run:async()=>({terminated:true,value:'never'}),terminate:async()=>true}),/availability|busy/i);
 assert.equal(loaded,false);
 assert.equal((await readRunLedger({directory:join(directory,'ledger')})).activeRunId,null);
 assert.equal(await executeApprovedTask({directory,authorizationDirectory,pickup:'manual',loadTask:async()=>task,capabilities,
  verifyInputs:async()=>{},now:()=>now,run:async()=>({terminated:true,value:'manual'}),terminate:async()=>true}),'manual');
}));

for(const confirmed of [true,false])test(`a fenced runner fault ${confirmed?'settles incomplete output after termination with unknown cost and tokens':'keeps the reservation if termination is unconfirmed'}`,()=>temporary(async directory=>{
 const authorizationDirectory=join(directory,'authorization'),ledgerDirectory=join(directory,'ledger');
 const current:ExecutionApproval={...approval,policy:{...approval.policy,budgetControl:{mode:'observational',hardStop:false}}};
 const accounting=accountingFor(current);
 accounting.parentApproval=current;
 const evidenceRef='evidence:'+'c'.repeat(64);
 const terminationEvidenceRef='evidence:'+'d'.repeat(64);
 let captured:string|undefined,stopped=false;
 accounting.collectFault=async(_run,kind)=>{assert.equal(stopped,true);captured=kind;return {evidenceRef,terminationEvidenceRef};};
 let enter!:()=>void;
 const entered=new Promise<void>(resolve=>{enter=resolve;});
 const execution=executeApprovedTask({directory,authorizationDirectory,accounting,capabilities:{...capabilities,budgetObserved:true},
  loadTask:async()=>({...task,executionApproval:current}),verifyInputs:async()=>{},now:()=>now,
  run:async(_policy,signal)=>{enter();return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));},
  terminate:async()=>{stopped=true;return confirmed;}});
 const rejected=assert.rejects(execution,confirmed?/truncated/i:/termination is unconfirmed/i);
 await entered;
 const competing=createResearchLaunchHandlers({authorize:async()=>true,controller:{preview:async()=>({}),approve:async()=>({}),revoke:async()=>({}),
  start:async()=>executeApprovedTask({directory,authorizationDirectory,loadTask:async()=>task,capabilities,now:()=>now,
   run:async()=>{assert.fail('a second worker must never dispatch');},terminate:async()=>true})}});
 assert.equal((await competing.POST(new Request('http://localhost:3000/api/hogwarts/research-launch',{method:'POST',
  headers:{host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json'},body:JSON.stringify({action:'start_research',projectId:task.projectId,runId:'research-'+'a'.repeat(32),registrationId:'b'.repeat(48)})}))).status,409);
 const state=await readRunLedger({directory:ledgerDirectory});
 const ownerDirectory=join(directory,'owner');
 const session=await consumeOwnerBootstrap(await createOwnerBootstrap(ownerDirectory),ownerDirectory);
 assert.ok(session);
 const api=createTriageHandlers({ownerDirectory,ledgerDirectory});
 const select={runId:accounting.run.runId,fence:state.fence,kind:'truncated',expectedRevision:state.revision};
 const request=(overrides:object={})=>new Request('http://localhost:3000/api/hogwarts/runner/failure',{method:'POST',
  headers:{host:'localhost:3000',origin:'http://localhost:3000',cookie:`bej_hogwarts=${session}`,'content-type':'application/json','idempotency-key':'runner-fault-fixture'},body:JSON.stringify({...select,...overrides})});
 assert.equal((await api.failure(request({expectedRevision:state.revision-1}))).status,409);
 assert.equal((await api.failure(request({fence:state.fence+1}))).status,409);
 assert.equal((await api.failure(request({reportedTokens:0}))).status,400);
 assert.equal((await api.failure(request())).status,202);
 await rejected;
 const settled=await readRunLedger({directory:ledgerDirectory});
 if(!confirmed){
  assert.equal(captured,undefined);
  assert.equal(settled.activeRunId,accounting.run.runId);
  assert.equal(settled.runs[0].unknownReason,'termination_unconfirmed');
  assert.equal((await readdir(directory)).includes('worker.lock'),true);
  const replay=await api.failure(request());
  assert.equal((await replay.json()).status,'requires_recovery');
  return;
 }
 assert.equal(captured,'truncated');
 assert.equal(settled.activeRunId,null);
 assert.equal(settled.runs[0].state,'failed');
 assert.equal(settled.runs[0].failureEvidenceRef,evidenceRef);
 assert.equal(settled.runs[0].observedUsage?.tokens.reported,null);
 assert.equal(settled.runs[0].observedUsage?.costMicrousd.reported,null);
 assert.equal((await readdir(directory)).includes('worker.lock'),false);
 const replay=await api.failure(request());
 assert.equal(replay.status,200);
 assert.equal((await replay.json()).replayed,true);
}));
async function waitForAdmission(directory:string){
 const deadline=performance.now()+5000;
 while((await readdir(join(directory,'authorization'))).includes('write.lock')){
  assert.ok(performance.now()<deadline,'admission must release its project lock before advancing the watchdog');await nextTurn();
 }
}

test('read-only emergency stop status separates absence, request, receipt and driver outcome',()=>temporary(async directory=>{
 const authorization=join(directory,'authorization'),run=accountingFor().run;
 const lease={runId:run.runId,projectId:run.projectId,taskId:run.taskId,role:run.role,fence:1,leaseStartedAt:now.toISOString()};
 const selection={runId:lease.runId,fence:lease.fence};
 const target={...selection,projectId:lease.projectId,taskId:lease.taskId,role:lease.role,state:'running' as const,
  controller:{pid:process.pid,processStartedAt:now.toISOString(),leaseStartedAt:lease.leaseStartedAt}};
 const review={target,digest:workerStopDigest(target)};
 const read=()=>readWorkerStopStatus(selection,authorization);
 const owner=()=>readOwnerWorkerStopStatus(async()=>read());
 assert.equal(read().state,'no_request');
 assert.equal(existsSync(authorization),false);
 assert.equal(await owner(),null);
 await recordWorkerStopRequest({...selection,digest:review.digest},async()=>review,authorization);
 assert.equal(read().state,'requested');
 assert.match(await owner()??'',/waiting for the controller/i);
 const receive=findWorkerStopRequest(authorization,lease);
 assert.ok(receive);
 const settle=receive();
 assert.ok(settle);
 assert.equal(read().state,'received');
 assert.match(await owner()??'',/waiting for the driver/i);
 settle('unconfirmed');
 assert.equal(read().state,'unconfirmed');
 assert.match(await owner()??'',/termination is unconfirmed/i);
 assert.equal(await readOwnerWorkerStopStatus(async()=>{throw Error('private path');}),'Emergency stop status is unavailable.');
}));

for(const phase of ['reserved','running'] as const)test('exact emergency stop interrupts '+phase+' and exposes only confirmed driver outcome',()=>temporary(async directory=>{
 const authorizationDirectory=join(directory,'authorization');
 const accounting=accountingFor();
 let enter!:()=>void;
 const entered=new Promise<void>(resolve=>{enter=resolve;});
 const blocked=async(signal:AbortSignal):Promise<never>=>{
  enter();
  return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
 };
 if(phase==='reserved')accounting.prepareStart=blocked;
 let stops=0,dispatches=0;
 const execution=executeApprovedTask({directory,authorizationDirectory,accounting,loadTask:async()=>task,capabilities,
  verifyInputs:async()=>{},now:()=>now,run:async(_policy,signal)=>{dispatches++;return blocked(signal);},
  terminate:async()=>{stops++;return phase==='reserved';}});
 const rejected=assert.rejects(execution,phase==='reserved'?/emergency stop/i:/termination is unconfirmed/i);
 await entered;
 const ledgerDirectory=join(directory,'ledger');
 const state=await readRunLedger({directory:ledgerDirectory});
 const {runId,projectId,taskId,role}=accounting.run;
 const target={runId,projectId,taskId,role,state:phase,fence:state.runs[0].fence,
  controller:{pid:process.pid,leaseStartedAt:now.toISOString(),processStartedAt:now.toISOString()}};
 const digest=workerStopDigest(target);
 const review=async()=>({target,digest});
 const select={runId,fence:target.fence,digest};
 await assert.rejects(recordWorkerStopRequest({...select,digest:'0'.repeat(64)},review,authorizationDirectory),/exact/i);
 let reviews=0;
 await assert.rejects(recordWorkerStopRequest(select,async()=>++reviews===1?review():{target:null,digest:null},authorizationDirectory),/exact current review/i);
 assert.equal((await recordWorkerStopRequest(select,review,authorizationDirectory)).replayed,false);
 const lease={runId,projectId,taskId,role,fence:target.fence,leaseStartedAt:target.controller.leaseStartedAt};
 assert.equal(findWorkerStopRequest(authorizationDirectory,{...lease,fence:lease.fence+1}),null);
 assert.equal(findWorkerStopRequest(authorizationDirectory,{...lease,leaseStartedAt:'2026-11-16T19:00:00.000Z'}),null);
 await rejected;
 const receipt=await recordWorkerStopRequest(select,async()=>{throw Error('Replay should not read a new target');},authorizationDirectory);
 assert.equal(receipt.replayed,true);
 assert.ok(receipt.received);
 assert.equal(receipt.outcome?.termination,phase==='reserved'?'driver_confirmed':'unconfirmed');
 assert.equal(dispatches,phase==='reserved'?0:1);
 assert.equal(stops,1);
 assert.equal((await readRunLedger({directory:ledgerDirectory})).runs[0].state,'unknown');
 assert.equal(existsSync(join(directory,'worker.lock')),phase==='running');
}));

for(const phase of ['reserved','running'] as const)test('native no-model emergency stop confirms zero active processes during '+phase,
 {skip:process.platform!=='win32',timeout:45000},()=>temporary(async directory=>{
 const authorizationDirectory=join(directory,'authorization'),ledgerDirectory=join(directory,'ledger');
 const lock=join(directory,'worker.lock'),controlDirectory=join(directory,'control');
 await mkdir(controlDirectory);
 const approvedAt=Date.now();
 const fresh={...approval,approvedAt:new Date(approvedAt).toISOString(),expiresAt:new Date(approvedAt+86400000).toISOString()};
 const accounting=accountingFor(fresh);
 accounting.parentApproval=fresh;
 const executable=process.execPath,executableSha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 const unrelated=spawn(executable,['-e',"console.log('ready'); setTimeout(()=>{},35000)"],{windowsHide:true,stdio:['ignore','pipe','ignore']});
 const exited=once(unrelated,'exit');
 const cancel=new AbortController();
 let job:Awaited<ReturnType<typeof startWindowsJob>>|undefined;
 let ready!:()=>void;
 const jobReady=new Promise<void>(resolve=>{ready=resolve;});
 let sampled!:()=>void;
 const sampleEntered=new Promise<void>(resolve=>{sampled=resolve;});
 accounting.sample=async()=>{sampled();return new Promise<never>(()=>{});};
 const startJob=async()=>{
  job=await startWindowsJob({executable,executableSha256,args:['-e','setTimeout(()=>{},30000)'],
   cwd:dirname(executable),environment:{SystemRoot:process.env.SystemRoot!},controlDirectory,
   workerReadableRoots:[dirname(executable)],timeoutMs:25000,terminalMode:'conpty-rpc'});
  job.pty?.resume();
  await job.ready;
  ready();
  return job.completion;
 };
 let nativeStarts=0;
 if(phase==='reserved')accounting.prepareStart=async()=>{await startJob();throw Error('Preparation worker stopped.');};
 try {
  await once(unrelated.stdout,'data',{signal:AbortSignal.timeout(5000)});
  const execution=executeApprovedTask({directory,authorizationDirectory,accounting,
   loadTask:async()=>({...task,executionApproval:fresh}),capabilities,verifyInputs:async()=>{},signal:cancel.signal,
   run:async()=>{nativeStarts++;const completed=await startJob();return {value:null,terminated:completed.confirmed};},
   terminate:async()=>job?job.terminate():true});
  const rejected=assert.rejects(execution,/emergency stop/i);
  await Promise.race([jobReady,execution]);
  if(phase==='running')await Promise.race([sampleEntered,execution]);
  const readReview=async()=>{
   const state=await readRunLedger({directory:ledgerDirectory});
   const worker=projectRunStatus(state,'present').worker;
   const inspection=await inspectWorkerLock(lock);
   return projectWorkerStopReview(state,{ledgerRevision:state.revision,worker,inspection,
    ...summarizeWorkerObservation(worker,inspection)});
  };
  const review=await readReview();
  assert.ok(review.target&&review.digest);
  assert.equal(review.target.state,phase);
  const {runId,fence}=review.target;
  const selection={runId,fence,digest:review.digest};
  await assert.rejects(recordWorkerStopRequest({...selection,fence:fence+1},readReview,authorizationDirectory),/exact current review/i);
  const request=await recordWorkerStopRequest(selection,readReview,authorizationDirectory);
  assert.equal(request.received,null);
  await rejected;
  const completion=await job!.completion;
  assert.equal(completion.confirmed,true);
  assert.equal(completion.reason,'cancel');
  assert.equal(completion.activeProcesses,0);
  const replay=await recordWorkerStopRequest(selection,readReview,authorizationDirectory);
  assert.ok(replay.received);
  assert.equal(replay.outcome?.termination,'driver_confirmed');
  assert.equal(replay.replayed,true);
  assert.equal(unrelated.exitCode,null);
  assert.equal(unrelated.signalCode,null);
  assert.equal(nativeStarts,phase==='running'?1:0);
  const state=await readRunLedger({directory:ledgerDirectory});
  assert.equal(state.runs[0].state,'unknown');
  assert.equal(state.runs[0].unknownReason,'telemetry_unavailable');
  assert.equal(existsSync(lock),false);
 } finally {
  cancel.abort();
  await job?.terminate();
  if(unrelated.exitCode===null&&unrelated.signalCode===null)unrelated.kill();
  await exited;
 }
}));

test('operator pause wins a race before reservation and exact replay cannot restore a resumed pause',()=>temporary(async directory=>{
 const authorizationDirectory=join(directory,'authorization');
 let entered!:()=>void, release!:()=>void, calls=0;
 const enteredLoad=new Promise<void>(resolve=>{entered=resolve;});
 const releaseLoad=new Promise<void>(resolve=>{release=resolve;});
 const opts={directory,authorizationDirectory,capabilities,verifyInputs:async()=>{},now:()=>now,
  run:async()=>{calls++;return {terminated:true,value:'done'};},terminate:async()=>true};
 const result=executeApprovedTask({...opts,loadTask:async()=>{entered();await releaseLoad;return task;}});
 const denied=assert.rejects(result,/admission is paused/i);
 await enteredLoad;
 const pause=reviewWorkerAdmission('pause',authorizationDirectory);
 await assert.rejects(applyWorkerAdmission('pause','a'.repeat(64),{directory:authorizationDirectory}),/control|admission changed/i);
 await applyWorkerAdmission('pause',pause.digest,{directory:authorizationDirectory,now:()=>now});
 assert.deepEqual(observeWorkerAdmission(authorizationDirectory),{state:'paused',revision:1});
 release();await denied;
 assert.equal(calls,0);
 assert.equal((await readRunLedger({directory:join(directory,'ledger')})).revision,0);
 assert.equal((await inspectWorkerLock(join(directory,'worker.lock'))).state,'no_lock');
 const resume=reviewWorkerAdmission('resume',authorizationDirectory);
 await applyWorkerAdmission('resume',resume.digest,{directory:authorizationDirectory,now:()=>now});
 assert.equal((await applyWorkerAdmission('pause',pause.digest,{directory:authorizationDirectory})).replayed,true);
 assert.equal(readWorkerAdmission(authorizationDirectory).state,'open');
 assert.deepEqual(observeWorkerAdmission(authorizationDirectory),{state:'open',revision:2});
 assert.equal(await executeApprovedTask({...opts,loadTask:async()=>task}),'done');
 await writeFile(join(authorizationDirectory,'worker-admission','000000000002.json'),'invalid');
 assert.deepEqual(observeWorkerAdmission(authorizationDirectory),{state:'unavailable',revision:null});
 await assert.rejects(executeApprovedTask({...opts,loadTask:async()=>task}),/admission control is unavailable/i);
}));

test('a newly paused controller preserves the already reserved run and blocks the next start',()=>temporary(async directory=>{
 const authorizationDirectory=join(directory,'authorization');
 let entered!:()=>void, release!:()=>void;
 const enteredRun=new Promise<void>(resolve=>{entered=resolve;});
 const releaseRun=new Promise<void>(resolve=>{release=resolve;});
 const opts={directory,authorizationDirectory,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,
  run:async()=>{entered();await releaseRun;return {terminated:true,value:'done'};},terminate:async()=>true};
 const result=executeApprovedTask(opts);
 await enteredRun;
 await waitForAdmission(directory);
 const review=reviewWorkerAdmission('pause',authorizationDirectory);
 try{await applyWorkerAdmission('pause',review.digest,{directory:authorizationDirectory,now:()=>now});}finally{release();}
 assert.equal(await result,'done');
 assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].state,'completed');
 await assert.rejects(executeApprovedTask(opts),/admission is paused/i);
}));

test('native no-model job keeps its heartbeat advancing through stalled usage sampling',
 {skip:process.platform!=='win32',timeout:45000},()=>temporary(async directory=>{
 const lock=join(directory,'worker.lock'),ledger=join(directory,'ledger'),controlDirectory=join(directory,'control');
 const approvedAt=Date.now();
 const leaseApproval={...approval,approvedAt:new Date(approvedAt).toISOString(),expiresAt:new Date(approvedAt+86400000).toISOString()};
 const accounting=accountingFor(leaseApproval);
 accounting.parentApproval=leaseApproval;
 let entered!:()=>void,release!:()=>void;
 const sampleEntered=new Promise<void>(resolve=>{entered=resolve;});
 const sampleReleased=new Promise<void>(resolve=>{release=resolve;});
 const sample=accounting.sample;
 accounting.sample=async run=>{entered();await sampleReleased;return sample(run);};
 await mkdir(controlDirectory);
 let job:Awaited<ReturnType<typeof startWindowsJob>>|undefined;
 try{
  await executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),
   loadTask:async()=>({...task,executionApproval:leaseApproval}),capabilities,verifyInputs:async()=>{},accounting,
   async run(){
    const executable=process.execPath;
    job=await startWindowsJob({executable,executableSha256:createHash('sha256').update(await readFile(executable)).digest('hex'),
     args:['-e',"process.stdin.once('data',()=>process.exit(0));"],cwd:dirname(executable),
     environment:{SystemRoot:process.env.SystemRoot!},controlDirectory,workerReadableRoots:[dirname(executable)],timeoutMs:25000});
    const child=await job.ready;
    assert.notEqual(child.pid,process.pid);
    const active=await readRunLedger({directory:ledger});
    assert.equal(active.activeRunId,accounting.run.runId);
    assert.equal(active.runs[0].state,'running');
    const inspection=await inspectWorkerLock(lock);
    assert.equal(inspection.state,'pid_present_before_lease');
    if(inspection.state==='pid_present_before_lease'){
     assert.equal(inspection.pid,process.pid);
     assert.equal('runId' in inspection?inspection.runId:null,active.activeRunId);
     assert.equal(inspection.controllerHeartbeat?.state,'recent');
    }
    await sampleEntered;
    const marker=JSON.parse(await readFile(lock,'utf8'));
    const leaseStartedAt=Date.parse(marker.startedAt);
    const first=await readWorkerHeartbeat(directory,marker.heartbeatId,leaseStartedAt);
    assert.equal(first.state,'recent');
    assert.ok(first.lastHeartbeatAt);
    let advanced:Awaited<ReturnType<typeof readWorkerHeartbeat>>=first;
    const deadline=Date.now()+12000;
    while(advanced.lastHeartbeatAt===first.lastHeartbeatAt&&Date.now()<deadline){
     await pause(100);
     advanced=await readWorkerHeartbeat(directory,marker.heartbeatId,leaseStartedAt);
    }
    assert.ok(advanced.lastHeartbeatAt&&advanced.lastHeartbeatAt>first.lastHeartbeatAt);
    assert.equal((await readRunLedger({directory:ledger})).revision,active.revision);
    assert.equal((await readWorkerHeartbeat(directory,marker.heartbeatId,leaseStartedAt,Date.parse(advanced.lastHeartbeatAt)+15000)).state,'stale');
    assert.equal((await readWorkerHeartbeat(directory,marker.heartbeatId,leaseStartedAt,Date.parse(advanced.lastHeartbeatAt)-1)).state,'clock_unverified');
    release();
    job.stdin.end('finish\n');
    const completion=await job.completion;
    assert.equal(completion.reason,'exit');
    assert.equal(completion.activeProcesses,0);
    return {terminated:completion.confirmed,value:true};
   },terminate:async()=>job?job.terminate():true});
  const settled=await readRunLedger({directory:ledger});
  assert.equal(settled.activeRunId,null);
  assert.equal(settled.runs[0].state,'completed');
  assert.equal((await inspectWorkerLock(lock)).state,'no_lock');
  assert.equal((await readdir(directory)).some(name=>name.startsWith('worker-heartbeat-')),false);
 }finally{release();await job?.terminate();}
}));

test('cancellation during initial task loading never dispatches',()=>temporary(async directory=>{
 const controller=new AbortController();let calls=0;
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>{controller.abort();return task;},signal:controller.signal,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true}),/cancel/i);
 assert.equal(calls,0);
}));

test('revocation during final collection cannot settle a completed adapter',()=>temporary(async directory=>{
 const current=structuredClone(task),accounting=accountingFor();const collect=accounting.collect;
 accounting.collect=async run=>{const result=await collect(run);current.executionApproval.state='revoked';return result;};
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>current,capabilities,verifyInputs:async()=>{},now:()=>now,accounting,run:async()=>({terminated:true,value:'done'}),terminate:async()=>true}),/revoked|approval|ready/i);
 assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].state,'unknown');
}));

test('content-bound admission requires trusted revalidation and refuses changed inputs before dispatch',()=>temporary(async directory=>{
 let calls=0;const opts={directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,now:()=>now,run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true};
 await assert.rejects(executeApprovedTask(opts),/input|revalid/i);
 await assert.rejects(executeApprovedTask({...opts,verifyInputs:async()=>{throw Error('Approved inputs changed');}}),/input|changed/i);
 assert.equal(calls,0);
}));

test('legacy callback alone cannot dispatch without migrated accounting authority',()=>temporary(async directory=>{
 let calls=0;
 await assert.rejects(admission({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,now:()=>now,verifyInputs:async()=>{},run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true}),/migration|accounting/i);
 assert.equal(calls,0);
}));

test('revocation during input verification is checked again before dispatch',()=>temporary(async directory=>{
 const current=structuredClone(task);let calls=0;
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>current,capabilities,now:()=>now,verifyInputs:async()=>{current.executionApproval.state='revoked';},run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true}),/revoked|changed/i);
 assert.equal(calls,0);
}));

test('changed inputs during a running synthetic task cancel it and require confirmed termination',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});
 await temporary(async directory=>{
  let entered!:()=>void;const started=new Promise<void>(r=>entered=r);let stale=false,stopped=0;
  const running=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,now:()=>now,verifyInputs:async()=>{if(stale)throw Error('stale');},run:async()=>{entered();return new Promise(()=>{});},terminate:async()=>{stopped++;return true;}});
  await started;await waitForAdmission(directory);stale=true;const rejected=assert.rejects(running,/revoked|canceled|stale/i);context.mock.timers.tick(1001);await rejected;assert.equal(stopped,1);
 });
});
test('admission checks fresh approval and every adapter capability before dispatch',()=>temporary(async directory=>{
 let calls=0;const opts={directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'done'};},terminate:async()=>true};
 for(const cap of Object.keys(capabilities))await assert.rejects(executeApprovedTask({...opts,capabilities:{...capabilities,[cap]:false}}));
 await assert.rejects(executeApprovedTask({...opts,loadTask:async()=>({...task,executionApproval:{...approval,state:'revoked' as const}})}));
 assert.equal(calls,0);assert.equal((await executeApprovedTask(opts)),'done');assert.equal((await readdir(directory)).includes('attempts'),false);assert.equal((await readdir(directory)).includes('worker.lock'),false);
}));
test('the execution lease is global across projects and prevents a second adapter call',()=>temporary(async directory=>{
 let finish!:(v:{terminated:boolean;value:string})=>void;let entered!:()=>void;const started=new Promise<void>(r=>entered=r);
 const run=executeApprovedTask<string>({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{entered();return new Promise(r=>finish=r);},terminate:async()=>true});
 await started;let second=0;
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{second++;return {terminated:true,value:'bad'};},terminate:async()=>true}),/worker|locked/i);
 assert.equal(second,0);finish({terminated:true,value:'first'});assert.equal(await run,'first');assert.equal((await readdir(directory)).includes('attempts'),false);assert.equal((await readdir(directory)).includes('worker.lock'),false);
}));
test('cancellation requires confirmed termination; uncertain termination keeps the lease',()=>temporary(async directory=>{
 const controller=new AbortController();let started!:()=>void;const began=new Promise<void>(r=>started=r);let stopped=0;
 const run=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,signal:controller.signal,run:async()=>{started();return new Promise(()=>{});},terminate:async()=>{stopped++;return false;}});
 await began;controller.abort();await assert.rejects(run,/termination|recovery/i);assert.equal(stopped,1);assert.equal((await readdir(directory)).includes('attempts'),false);assert.equal((await readdir(directory)).includes('worker.lock'),true);
}));
test('a development check with unconfirmed termination keeps the office worker lock',()=>temporary(async directory=>{
 const current=structuredClone(approval);
 current.policy.tools=['read_files','edit_files','run_tests'];
 const accounting=accountingFor(current);
 accounting.parentApproval=current;
 let modelStops=0,checkStops=0;
 await assert.rejects(executeDevelopmentWorker({
  directory,authorizationDirectory:join(directory,'authorization'),accounting,capabilities,now:()=>now,
  verifyInputs:async()=>{},monotonicNow:()=>0,loadTask:async()=>({...task,executionApproval:current}),
  terminate:async()=>{modelStops++;return true;},
  createCheck:context=>{
   assert.equal(context.sessionRef,accounting.sessionRef);
   assert.equal(context.fence,1);
   assert.equal(context.ledgerDirectory,join(directory,'ledger'));
   return {
    prepare:async()=>{throw Error('unused fixture');},execute:async()=>{throw Error('unused fixture');},register:async()=>{throw Error('unused fixture');},
    recoveryManifestPath:()=>undefined,terminate:async()=>{checkStops++;return false;}
   };
  },
  run:async()=>({terminated:true,value:'synthetic model finished'})
 }),/termination.*unconfirmed/i);
 assert.equal(modelStops,1);
 assert.ok(checkStops>=1);
 assert.ok(existsSync(join(directory,'worker.lock')));
 assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].unknownReason,'termination_unconfirmed');
}));
test('adapter errors release the lease only after confirmed process-tree termination',()=>temporary(async directory=>{
 let stopped=0;
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{throw new Error('adapter failed');},terminate:async()=>{stopped++;return true;}}),/adapter failed/);
 assert.equal(stopped,1);assert.equal((await readdir(directory)).includes('attempts'),false);assert.equal((await readdir(directory)).includes('worker.lock'),false);
}));
test('an allocation cannot be reused for another dispatch after confirmed completion',()=>temporary(async directory=>{
 let calls=0;const options={directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'done'};},terminate:async()=>true};
 await executeApprovedTask(options);await assert.rejects(executeApprovedTask(options),/used|consumed|attempt/i);assert.equal(calls,1);
}));
test('revocation during admission storage prevents any adapter dispatch',()=>temporary(async directory=>{
 let current=structuredClone(task);let clockCalls=0,calls=0;
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>current,capabilities,verifyInputs:async()=>{},now:()=>{clockCalls++;if(clockCalls===2)current.executionApproval.state='revoked';return now;},run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true}),/approval|revok/i);
 assert.equal(calls,0);
}));
test('the approved deadline cancels the adapter and confirms termination',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});
 await temporary(async directory=>{
  let entered!:()=>void;const started=new Promise<void>(r=>entered=r);let stopped=0;
  const run=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{entered();return new Promise(()=>{});},terminate:async()=>{stopped++;return true;}});
  await started;const rejected=assert.rejects(run,/time limit/);context.mock.timers.tick(60001);await rejected;
  assert.equal(stopped,1);assert.equal((await readdir(directory)).includes('worker.lock'),false);
 });
});

test('every RunStart binding and fresh controller authority is checked before callback',()=>temporary(async directory=>{
 let calls=0;const opts={directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true};
 for(const field of ['projectId','taskId','approvalId','approvalDigest','taskRevision','inputManifestRef'] as const){
  const accounting=accountingFor();accounting.run[field]=field==='inputManifestRef'?'manifest:'+'f'.repeat(64):field==='projectId'||field==='taskId'?'f'.repeat(24):field==='approvalId'?'other-allocation-001':'f'.repeat(64);
  await assert.rejects(executeApprovedTask({...opts,accounting}),/RunStart|match/);
 }
 const accounting=accountingFor();accounting.run.policy={...accounting.run.policy,model:'other-model'};await assert.rejects(executeApprovedTask({...opts,accounting}),/RunStart|match/);
 const denied=accountingFor();denied.authorize=()=>false;await assert.rejects(executeApprovedTask({...opts,accounting:denied}),/authority/);assert.equal(calls,0);
}));

test('retry approvals share immutable cumulative parent budgets and cannot reset limits',()=>temporary(async directory=>{
 let calls=0;const opts={directory,authorizationDirectory:join(directory,'authorization'),capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'done'};},terminate:async()=>true};
 const first=accountingFor(),collect=first.collect;first.collect=async run=>{const final=await collect(run);return {...final,usage:{...(final.usage as object),tokens:80}};};
 await executeApprovedTask({...opts,loadTask:async()=>task,accounting:first});
 const nextApproval={...approval,approvalId:'next-allocation-001'},nextTask={...task,executionApproval:nextApproval};
 const second=accountingFor(nextApproval);second.run.runId='synthetic-run-0002';second.run.role='qa';
 await assert.rejects(executeApprovedTask({...opts,loadTask:async()=>nextTask,accounting:second}),/remaining parent budget/);
 second.run.remaining.tokens=20;await executeApprovedTask({...opts,loadTask:async()=>nextTask,accounting:second});
 const reset=accountingFor({...nextApproval,approvalId:'reset-allocation-001'});reset.run.runId='synthetic-run-0003';reset.parentApproval={...approval,policy:{...approval.policy,tokenBudget:1000}};
 await assert.rejects(executeApprovedTask({...opts,loadTask:async()=>({...task,executionApproval:{...nextApproval,approvalId:'reset-allocation-001'}}),accounting:reset}),/immutable parent/);
 assert.equal(calls,2);const state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(state.parents.length,1);assert.equal(state.parents[0].consumed.tokens,80);
}));

test('one approval cannot be reused under a fresh run identity',()=>temporary(async directory=>{
 let calls=0;const opts={directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'done'};},terminate:async()=>true};
 await executeApprovedTask(opts);const second=accountingFor();second.run.runId='synthetic-run-0002';await assert.rejects(executeApprovedTask({...opts,accounting:second}),/approval.*used/i);assert.equal(calls,1);
}));

test('revocation after durable reservation never dispatches and retains a recovery reservation without start evidence',()=>temporary(async directory=>{
 const current=structuredClone(task),accounting=accountingFor();let authorities=0,calls=0;
 accounting.authorize=()=>{if(++authorities===4)current.executionApproval.state='revoked';return true;};
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>current,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true}),/approval/);
 const state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(calls,0);assert.equal(state.runs[0].state,'unknown');assert.equal(state.runs[0].sessionRef,undefined);assert.equal(state.activeRunId,accounting.run.runId);
}));

test('remaining milliseconds drive timeout, with unknown SQL allocation retained across restart',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});await temporary(async directory=>{
  const accounting=accountingFor();accounting.run.remaining.milliseconds=25;let entered!:()=>void;const started=new Promise<void>(r=>entered=r);let stopped=0;
  const opts={directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{entered();return new Promise<{terminated:boolean;value:string}>(()=>{});},terminate:async()=>{stopped++;return true;}};
  const running=executeApprovedTask(opts);await started;const rejection=assert.rejects(running,/remaining.*time limit/);context.mock.timers.tick(26);await rejection;
  const state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(state.runs[0].state,'unknown');assert.equal(stopped,1);assert.equal((await readdir(directory)).includes('worker.lock'),false);
  const next=accountingFor({...approval,approvalId:'next-allocation-002'});next.run.runId='synthetic-run-0002';await assert.rejects(executeApprovedTask({...opts,accounting:next,loadTask:async()=>({...task,executionApproval:{...approval,approvalId:'next-allocation-002'}})}),/active|unknown/);
 });
});

test('controller elapsed floor rejects measured zero and keeps unspent-looking reservation unknown',()=>temporary(async directory=>{
 let clock=0;const accounting=accountingFor();await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,monotonicNow:()=>clock,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{clock=50;return {terminated:true,value:'bad'};},terminate:async()=>true}),/understates/);
 const state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(state.runs[0].state,'unknown');assert.equal(state.activeRunId,accounting.run.runId);assert.equal(state.parents[0].consumed.milliseconds,0);
}));

test('missing, estimated and overrun final telemetry never settles or refunds the SQL slot',async()=>{
 for(const kind of ['missing','estimated','overrun'])await temporary(async directory=>{
  const accounting=accountingFor(),collect=accounting.collect;accounting.collect=async run=>{const final=await collect(run);return {...final,usage:kind==='missing'?null:{...(final.usage as object),...(kind==='estimated'?{kind:'estimated'}:{tokens:101})}};};
  await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>({terminated:true,value:'bad'}),terminate:async()=>true}));
  const state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(state.runs[0].state,'unknown');assert.equal(state.activeRunId,accounting.run.runId);
 });
});

test('supervision overrun cancels the adapter and keeps the unknown reservation',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});await temporary(async directory=>{
  const accounting=accountingFor(),sample=accounting.sample;accounting.sample=async run=>({...await sample(run) as object,tokens:101});let entered!:()=>void;const started=new Promise<void>(r=>entered=r);let stopped=0;
  const running=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{entered();return new Promise(()=>{});},terminate:async()=>{stopped++;return true;}});
  await started;await waitForAdmission(directory);const rejection=assert.rejects(running,/usage|reserved budget/);context.mock.timers.tick(1001);await rejection;assert.equal(stopped,1);assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].unknownReason,'budget_exceeded');
 });
});

test('a stalled telemetry sample cannot delay the remaining-time termination watchdog',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});await temporary(async directory=>{
  const accounting=accountingFor();accounting.run.remaining.milliseconds=2000;let sampled!:()=>void;const sampleEntered=new Promise<void>(r=>sampled=r);accounting.sample=async()=>{sampled();return new Promise(()=>{});};let entered!:()=>void;const started=new Promise<void>(r=>entered=r);let stopped=0;
  const running=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{entered();return new Promise(()=>{});},terminate:async()=>{stopped++;return true;}});
  await started;await waitForAdmission(directory);context.mock.timers.tick(1001);await sampleEntered;const rejection=assert.rejects(running,/time limit/);context.mock.timers.tick(1000);await rejection;assert.equal(stopped,1);assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].state,'unknown');
 });
});

test('transaction authorization errors roll back a reservation without invoking the adapter',()=>temporary(async directory=>{
 const accounting=accountingFor();let checks=0,calls=0;accounting.authorize=()=>{if(++checks===4)throw Error('synthetic controller IO failure');return true;};
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true}),/unavailable|failure/);
 const state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(state.runs.length,0);assert.equal(state.activeRunId,null);assert.equal(state.revision,1);assert.equal(calls,0);
}));

test('observational CLI admission uses observation capability and finishes partial overrun without claiming USD zero',()=>temporary(async directory=>{
 const current=structuredClone(approval);current.policy.budgetControl={mode:'observational',hardStop:false};
 const accounting=accountingFor(current);accounting.parentApproval=current;
 accounting.collect=async()=>({usage:{version:1,runId:accounting.run.runId,parentTaskId:current.taskId,sequence:1,elapsedMilliseconds:0,kind:'reported',tokens:150,costMicrousd:null},terminationEvidenceRef:'evidence:'+'f'.repeat(64),artifactManifestRef:'manifest:'+'a'.repeat(64)});
 const value=await executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>({...task,executionApproval:current}),capabilities:{...capabilities,budgetEnforced:false,budgetObserved:true},verifyInputs:async()=>{},now:()=>now,accounting,run:async()=>({terminated:true,value:'done'}),terminate:async()=>true});
 assert.equal(value,'done');const state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(state.parents[0].budgetControl?.hardStop,false);assert.equal(state.parents[0].consumed.tokens,150);assert.equal(state.runs[0].usage?.costMicrousd,null);
}));

test('observational admission requires trusted observation even with enforced-budget capability',()=>temporary(async directory=>{
 const current=structuredClone(approval);current.policy.budgetControl={mode:'observational',hardStop:false};const accounting=accountingFor(current);accounting.parentApproval=current;let calls=0;
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>({...task,executionApproval:current}),capabilities,verifyInputs:async()=>{},now:()=>now,accounting,run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true}),/observation/i);assert.equal(calls,0);
}));

test('explicit observational hard stop cancels on reported overrun while advisory mode keeps the worker running',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});
 for(const hardStop of [false,true])await temporary(async directory=>{
  const current=structuredClone(approval);current.policy.budgetControl={mode:'observational',hardStop};const accounting=accountingFor(current);accounting.parentApproval=current;let sequence=0,stopped=0;
  accounting.sample=async()=>({version:1,runId:accounting.run.runId,parentTaskId:current.taskId,sequence:++sequence,elapsedMilliseconds:0,kind:'reported',tokens:101,costMicrousd:null});
  let entered!:()=>void,finish!:(result:{terminated:boolean;value:string})=>void;const started=new Promise<void>(r=>entered=r);
  const result=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>({...task,executionApproval:current}),capabilities:{...capabilities,budgetEnforced:false,budgetObserved:true},verifyInputs:async()=>{},now:()=>now,accounting,run:async()=>{entered();return new Promise<{terminated:boolean;value:string}>(r=>finish=r);},terminate:async()=>{stopped++;return true;}});
  const rejected=hardStop?assert.rejects(result,/budget/i):undefined;
  await started;await waitForAdmission(directory);
  for(let i=1;i<=(hardStop?3:1);i++){context.mock.timers.tick(1001);let sampled;do{await nextTurn();sampled=await readRunLedger({directory:join(directory,'ledger')});}while((sampled.runs[0].usage?.sequence??0)<i);if(i<3){assert.equal(sampled.runs[0].state,'running');assert.equal(stopped,0);}await waitForAdmission(directory);await nextTurn();}
  if(hardStop){await rejected;assert.equal(stopped,1);assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].unknownReason,'budget_exceeded');}
  else{let state;do{await nextTurn();state=await readRunLedger({directory:join(directory,'ledger')});}while(!state.runs[0].usage);assert.equal(state.runs[0].state,'running');assert.equal(stopped,0);accounting.collect=async()=>({usage:await accounting.sample(accounting.run),terminationEvidenceRef:'evidence:'+'f'.repeat(64),artifactManifestRef:'manifest:'+'a'.repeat(64)});finish({terminated:true,value:'done'});assert.equal(await result,'done');}
 });
});

test('native preparation publishes its session and arms supervision before releasing admission',async context=>temporary(async directory=>{
 let armed=false;const originalTimer=globalThis.setTimeout;context.mock.method(globalThis,'setTimeout',((callback:()=>void,milliseconds?:number,...args:unknown[])=>{if(milliseconds===1000){assert.equal(existsSync(join(directory,'authorization','write.lock')),true,'supervision must arm before the admission lock is released');armed=true;}return originalTimer(callback,milliseconds,...args);}) as typeof setTimeout);
 const accounting=accountingFor();let released=false;
 accounting.prepareStart=async()=>{assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].state,'reserved');return {sessionRef:'evidence:'+'9'.repeat(64)};};
 accounting.admitted=()=>{released=true;};
 const value=await executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{const state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(state.runs[0].state,'running');assert.equal(state.runs[0].sessionRef,'evidence:'+'9'.repeat(64));assert.equal(released,true);return {terminated:true,value:'done'};},terminate:async()=>true});
 assert.equal(value,'done');assert.equal(armed,true);
}));

test('unconfirmed native preparation keeps unknown reservation and never opens the gate',()=>temporary(async directory=>{
 const accounting=accountingFor();accounting.prepareStart=async()=>{throw Error('native session unavailable');};let calls=0;
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>false}),/termination|recovery/);
 assert.equal(calls,0);assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].state,'unknown');assert.ok((await readdir(directory)).includes('worker.lock'));
}));

test('stalled native termination is bounded and retains unknown reservation and worker lock',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});await temporary(async directory=>{
  let stopping!:()=>void;const entered=new Promise<void>(r=>stopping=r);
  const result=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{throw Error('failed');},terminate:async()=>{stopping();return new Promise<boolean>(()=>{});}});
  await entered;const rejected=assert.rejects(result,/termination|recovery/);context.mock.timers.tick(10001);
  await rejected;assert.ok((await readdir(directory)).includes('worker.lock'));assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].state,'unknown');
 });
});

test('native preparation releases the project lock and rechecks revocation before recording start',()=>temporary(async directory=>{
 const accounting=accountingFor(),current=structuredClone(task);let calls=0;
 accounting.prepareStart=async()=>{assert.equal((await readdir(join(directory,'authorization'))).includes('write.lock'),false);current.executionApproval.state='revoked';return {sessionRef:'evidence:'+'9'.repeat(64)};};
 await assert.rejects(executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>current,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{calls++;return {terminated:true,value:'bad'};},terminate:async()=>true}),/approval|revok/);
 assert.equal(calls,0);const state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(state.runs[0].state,'unknown');assert.equal(state.runs[0].sessionRef,undefined);
}));

test('adapter failure while telemetry is stalled aborts polling before waiting for native termination',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});await temporary(async directory=>{
  const accounting=accountingFor();let sampled!:()=>void;const sampleEntered=new Promise<void>(r=>sampled=r);accounting.sample=async()=>{sampled();return new Promise(()=>{});};
  let fail!:(e:Error)=>void,entered!:()=>void;const began=new Promise<void>(r=>entered=r);let stops=0;
  const result=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>task,capabilities,verifyInputs:async()=>{},now:()=>now,run:async()=>{entered();return new Promise((_,reject)=>fail=reject);},terminate:async()=>{stops++;return true;}});
  await began;await waitForAdmission(directory);context.mock.timers.tick(1001);await sampleEntered;
  const rejected=assert.rejects(Promise.race([result,new Promise((_,reject)=>{const deadline=setInterval(()=>{clearInterval(deadline);reject(Error('stalled polling'));},1000);})]),/adapter failed/);
  fail(Error('adapter failed'));await rejected;assert.equal(stops,1);assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].state,'unknown');
 });
});

test('explicit unset time leaves budget timer unarmed while owner cancellation still terminates',async context=>temporary(async directory=>{
 const current=structuredClone(task);current.executionApproval.policy.budgetControl={mode:'observational',hardStop:false,limits:{time:false,tokens:false,cost:false}};
 const accounting=accountingFor(current.executionApproval);accounting.parentApproval=current.executionApproval;let armed=false;const original=globalThis.setTimeout;
 context.mock.method(globalThis,'setTimeout',((callback:()=>void,milliseconds?:number,...args:unknown[])=>{if(milliseconds===accounting.run.remaining.milliseconds)armed=true;return original(callback,milliseconds,...args);}) as typeof setTimeout);
 const controller=new AbortController();let entered!:()=>void;const began=new Promise<void>(r=>entered=r);let stops=0;
 const running=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),accounting,loadTask:async()=>current,capabilities:{...capabilities,budgetObserved:true},verifyInputs:async()=>{},now:()=>now,signal:controller.signal,run:async(_policy,signal)=>{entered();return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));},terminate:async()=>{stops++;return true;}});
 const rejected=assert.rejects(running,/Execution canceled/);await began;await waitForAdmission(directory);assert.equal(armed,false);controller.abort(Error('owner canceled'));await rejected;assert.equal(stops,1);assert.equal(existsSync(join(directory,'worker.lock')),false);
}));

test('supervision retries ordinary project-lock contention but still checks revocation',async context=>temporary(async directory=>{
 context.mock.timers.enable({apis:['setTimeout']});
 let abortObserved=false;const current=structuredClone(task),controller=new AbortController();let entered!:()=>void;const began=new Promise<void>(r=>entered=r);
 const running=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>current,capabilities,verifyInputs:async()=>{},now:()=>now,signal:controller.signal,run:async(_policy,signal)=>{entered();return new Promise((_,reject)=>signal.addEventListener('abort',()=>{abortObserved=true;reject(signal.reason);},{once:true}));},terminate:async()=>true});
 const rejected=assert.rejects(running,/approval|revok/i);await began;await waitForAdmission(directory);
 const {withProjectWriteLock}=await import('../src/hogwarts/projects.ts');let release!:()=>void,held!:()=>void;const acquired=new Promise<void>(r=>held=r);
 const holding=withProjectWriteLock(join(directory,'authorization'),async()=>{held();await new Promise<void>(r=>release=r);});await acquired;
 let rescheduled=false;const original=globalThis.setTimeout;context.mock.method(globalThis,'setTimeout',((callback:()=>void,delay?:number,...args:unknown[])=>{if(delay===1000)rescheduled=true;return original(callback,delay,...args);}) as typeof setTimeout);
 context.mock.timers.tick(1001);const deadline=performance.now()+5000;while(!rescheduled){assert.ok(performance.now()<deadline,'busy supervision must retry');await nextTurn();}
 assert.equal((await readRunLedger({directory:join(directory,'ledger')})).runs[0].state,'running');
 current.executionApproval.state='revoked';context.mock.timers.tick(1001);try{const revokeDeadline=performance.now()+5000;while(!abortObserved){assert.ok(performance.now()<revokeDeadline,'revocation must abort while the project lock is still held');await nextTurn();}}finally{if(!abortObserved)controller.abort();release();await holding;}await rejected;
}));
