import {createHash} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as adapter from '../src/hogwarts/codex-research-adapter.ts';
import {PassThrough,Writable} from 'node:stream';
import {AdapterFailureDiagnostic,ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {projectRunStatus} from '../src/hogwarts/run-status.ts';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {executeApprovedTask} from '../src/hogwarts/execution-lease.ts';
import {readRunLedger} from '../src/hogwarts/run-ledger.ts';
import {previewExecutionMigration,applyExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {createCodexDevelopmentAdapter,executeCodexDevelopment} from '../src/hogwarts/codex-development-adapter.ts';
import {executionFileId} from '../src/hogwarts/execution-read-broker.ts';
import {createExecutionArtifactStore} from '../src/hogwarts/execution-artifact-store.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import {createCodexQaAdapter} from '../src/hogwarts/codex-qa-adapter.ts';

const hash='a'.repeat(64),entity='b'.repeat(24);
function fixture(overrides:Record<string,unknown>={},autoComplete=false){
 const policy={model:'pinned-model',tools:['read_files'],allowedPaths:['a.md'],maxMinutes:6,tokenBudget:100,maxCostUsd:0,budgetControl:{mode:'observational',hardStop:false}};
 const inputManifest={version:1 as const,projectId:entity,taskId:entity,taskRevision:hash,policyDigest:hash,vaultBoundaryDigest:hash,repositoryIdentity:hash,files:[{path:'a.md',digest:hash,identity:hash,bytes:5}],digest:hash};
 const approval={version:2,state:'approved',approvalId:'approved-task-0001',projectId:entity,taskId:entity,policy,inputManifest,approvedAt:'2026-11-17T00:00:00Z',expiresAt:'2026-11-18T00:00:00Z',developmentRevision:0,network:false,vault:false,externalChanges:false};
 const run={version:1,runId:'research-run-0001',requestId:'research-request-001',agentId:'research-agent-001',role:'research',projectId:entity,taskId:entity,parentTaskId:entity,profileRevision:hash,adapterId:'research-adapter-001',adapterDescriptorDigest:hash,approvalId:approval.approvalId,approvalDigest:ledgerDigest(approval),taskRevision:hash,workspaceRef:'workspace:'+hash,inputManifestRef:'manifest:'+hash,briefRef:'brief:'+hash,policyRevision:1,policy,remaining:{milliseconds:360000,tokens:100,costMicrousd:0},...overrides};
 const requests:string[]=[];const frames:Record<string,any>[]=[];const output=new PassThrough(),stderr=new PassThrough();let modelCalls=0,stopped=0;let complete!:(v:unknown)=>void;const completion=new Promise(r=>complete=r);
 const input=new Writable({write(chunk,_encoding,callback){const f=JSON.parse(String(chunk));requests.push(f.method);frames.push(f);let result:unknown={};
 if(f.method==='account/read')result={account:{type:'chatgpt'},requiresOpenaiAuth:true,workspaceRouting:{chatgptAccountId:'selected-account'}};
 if(f.method==='model/list')result={data:[{id:'pinned-model',model:'pinned-model',hidden:false}],nextCursor:null};
 if(f.method==='permissionProfile/list')result={data:[{id:'bej-worker',allowed:true}],nextCursor:null};
 if(f.method==='thread/start')result={model:'pinned-model',cwd:'C:\\worker',activePermissionProfile:{id:'bej-worker'},approvalPolicy:'never',thread:{id:'fresh-thread',ephemeral:true,turns:[]}};
 if(f.method==='turn/start'){modelCalls++;result={turn:{id:'fresh-turn'}};}if(f.method&&f.id)output.write(JSON.stringify({id:f.id,result})+'\n');
 if(autoComplete&&f.method==='turn/start')output.write(JSON.stringify({method:'thread/tokenUsage/updated',params:{threadId:'fresh-thread',turnId:'fresh-turn',tokenUsage:{total:{totalTokens:7}}}})+'\n'+JSON.stringify({method:'turn/completed',params:{threadId:'fresh-thread',turn:{id:'fresh-turn',status:'completed',items:[{type:'agentMessage',text:'brief',phase:'final_answer'}]}}})+'\n');callback();}});
 const job={supervisorPid:99,controlManifestPath:'private',stdin:input,stdout:output,stderr,ready:Promise.resolve({pid:123}),completion,terminate:async()=>{stopped++;complete({confirmed:true,activeProcesses:0,exitCode:0,reason:'cancel'});return true;}};
 const store={publishSession:async()=> 'evidence:'+hash,publishTermination:async()=> 'evidence:'+hash,publishReadResult:async(_facts:{sessionRef:string;content:Buffer|null})=>({reference:'tool:'+hash,evidenceRef:'evidence:'+hash}),publishResearch:async()=>({reference:'manifest:'+hash,manifest:{version:1,artifactId:'research-artifact-001',projectId:entity,taskId:entity,parentTaskId:entity,producerRunId:run.runId,kind:'research_brief',inputManifestDigest:hash,taskRevision:hash,contentRef:'artifact:'+hash,digest:hash,bytes:5,mediaType:'text/markdown',state:'proposed'}})};
 const options={run,parentApproval:approval,context:{cwd:'C:\\worker',model:'pinned-model',accountRef:'account:'+createHash('sha256').update('selected-account').digest('hex'),executableDigest:hash,configurationDigest:hash,brief:'Read approved files.'},authorize:async()=>true,authorizeRun:()=>true,jobFactory:async()=>job,broker:{readFile:async(_request:unknown)=>({outcome:'denied',code:'scope_denied'})},store,credential:'c'.repeat(32),grantRef:'capability:'+hash,monotonicNow:()=>0};
 return {options,output,stderr,requests,frames,complete,get modelCalls(){return modelCalls;},get stopped(){return stopped;}};
}
test('native research preparation cannot start a model before admitted hook',async()=>{
 const f=fixture(),a=adapter.createCodexResearchAdapter(f.options as never),signal=new AbortController().signal;
 await a.accounting.prepareStart!(signal);assert.equal(f.modelCalls,0);
 await assert.rejects(a.run(f.options.run.policy as never,signal),/admi|gate/i);assert.equal(f.modelCalls,0);
 assert.ok(f.requests.indexOf('account/read')<f.requests.indexOf('thread/start'));assert.ok(f.requests.indexOf('model/list')<f.requests.indexOf('thread/start'));await a.terminate();
 const wrong=fixture();wrong.options.context.accountRef='account:'+'0'.repeat(64);const denied=adapter.createCodexResearchAdapter(wrong.options as never);await assert.rejects(denied.accounting.prepareStart!(signal),/discovery/i);assert.equal(wrong.requests.includes('thread/start'),false);await denied.terminate();
});

test('cancellation during the first authority check prevents native worker creation',async()=>{
 const f=fixture(),controller=new AbortController();
 let entered!:()=>void,release!:()=>void,jobStarts=0;
 const authorityEntered=new Promise<void>(resolve=>{entered=resolve;});
 const authorityReleased=new Promise<void>(resolve=>{release=resolve;});
 f.options.authorize=async()=>{entered();await authorityReleased;return true;};
 const jobFactory=f.options.jobFactory;
 f.options.jobFactory=async()=>{jobStarts++;return jobFactory();};
 const instance=adapter.createCodexResearchAdapter(f.options as never);
 const pending=instance.accounting.prepareStart!(controller.signal);
 const rejected=assert.rejects(pending,/cancel/i);
 await authorityEntered;
 controller.abort(Error('Canceled during authority check.'));
 release();
 await rejected;
 assert.equal(jobStarts,0);
});

test('research adapter refuses unsupported roles and write tools',()=>{
 for(const role of ['development','qa'])assert.throws(()=>adapter.createCodexResearchAdapter(fixture({role}).options as never),/research/);
 const f=fixture();f.options.run.policy.tools.push('edit_files');assert.throws(()=>adapter.createCodexResearchAdapter(f.options as never),/research|read_files/);
});


test('research tool requests use controller-owned identity and publish receipt before releasing content',async()=>{
 const f=fixture();let allowed=true;const events:string[]=[];let captured:unknown;
 f.options.authorize=async()=>allowed;
 f.options.broker.readFile=async(request:unknown)=>{captured=request;events.push('broker');return {outcome:'succeeded',digest:hash,content:Buffer.from('selected')} as never;};
 f.options.store.publishReadResult=async facts=>{events.push('publish');assert.equal(facts.sessionRef,'evidence:'+hash);assert.equal(facts.content!.toString(),'selected');return {reference:'tool:'+hash,evidenceRef:'evidence:'+hash};};
 const a=adapter.createCodexResearchAdapter(f.options as never),signal=new AbortController().signal;await a.accounting.prepareStart!(signal);a.accounting.admitted!();
 const pending=a.run(f.options.run.policy as never,signal);void pending.catch(()=>{});await new Promise(resolve=>setImmediate(resolve));
 f.output.write(JSON.stringify({id:'tool-1',method:'item/tool/call',params:{threadId:'fresh-thread',turnId:'fresh-turn',callId:'read-call-001',tool:'bej_hub_tool',arguments:{operation:'read_file',fileId:hash,expectedDigest:hash}}})+'\n');
 await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(events,['broker','publish']);
 assert.equal((captured as {runId:string}).runId,f.options.run.runId);assert.equal((captured as {grantRef:string}).grantRef,f.options.grantRef);
 allowed=false;await a.terminate();
});

test('revoked authority after session evidence publication never admits a turn',async()=>{
 const f=fixture();let allowed=true;f.options.authorize=async()=>allowed;f.options.store.publishSession=async()=>{allowed=false;return 'evidence:'+hash;};
 const a=adapter.createCodexResearchAdapter(f.options as never);await assert.rejects(a.accounting.prepareStart!(new AbortController().signal),/authority/);assert.equal(f.modelCalls,0);await a.terminate();
});

test('explicit adapter termination rejects a pending model turn instead of leaving it hung',async()=>{
 const f=fixture(),a=adapter.createCodexResearchAdapter(f.options as never),signal=new AbortController().signal;await a.accounting.prepareStart!(signal);a.accounting.admitted!();
 const running=a.run(f.options.run.policy as never,signal);await new Promise(resolve=>setImmediate(resolve));
 const rejected=assert.rejects(Promise.race([running,new Promise((_,reject)=>setTimeout(()=>reject(Error('hung')),50))]),/stopped|terminat/);
 await a.terminate();await rejected;await assert.rejects(a.accounting.collect(a.accounting.run),/telemetry|evidence/);
});

test('notifications in the same transport batch as turn response bind before completion',async()=>{
 const f=fixture({},true),a=adapter.createCodexResearchAdapter(f.options as never),signal=new AbortController().signal;await a.accounting.prepareStart!(signal);a.accounting.admitted!();assert.equal((await a.run(f.options.run.policy as never,signal)).terminated,true);
});

for(const [code,kind] of [['contextWindowExceeded','context_exhausted'],['rateLimitExceeded','rate_limited'],[null,'truncated']] as const){
 test(`confirmed ${kind} preserves bounded agent output and events in the private artifact store`,async()=>{
  const directory=await mkdtemp(join(tmpdir(),'hw-runner-fault-'));
  try{
   const f=fixture(code?{}:{maxOutputBytes:4096});
   const run=RunStart.parse(f.options.run);
   const store=createExecutionArtifactStore({run,directory,authorize:async()=>true});
   const instance=adapter.createCodexResearchAdapter({...f.options,store} as never);
   const signal=new AbortController().signal;
   const session=await instance.accounting.prepareStart!(signal);
   instance.accounting.admitted!();
   const running=instance.run(run.policy,signal);
   const rejected=assert.rejects(running,new RegExp(kind));
   await new Promise(resolve=>setImmediate(resolve));
   const bound={threadId:'fresh-thread',turnId:'fresh-turn'};
   f.output.write(JSON.stringify({method:'item/agentMessage/delta',params:{...bound,delta:'Partial research text.'}})+'\n');
   if(code)f.output.write(JSON.stringify({method:'error',params:{...bound,error:{codexErrorInfo:code,message:'private transport diagnostic'}}})+'\n');
   else f.output.write('x'.repeat(5000));
   await rejected;
   await assert.rejects(instance.accounting.collectFault!(run,kind),/unavailable/);
   assert.equal(await instance.terminate(kind),true);
   const result=await instance.accounting.collectFault!(run,kind);
   assert.equal(result.reportedTokens,null);
   const saved=await store.readRunnerFault(result.evidenceRef,session.sessionRef);
   assert.equal(saved.partialText,'Partial research text.');
   assert.deepEqual(saved.events,code?['item/agentMessage/delta','error']:['item/agentMessage/delta']);
   assert.equal(saved.captureLimited,code===null);
   assert.equal(saved.terminationRef,result.terminationEvidenceRef);
   await assert.rejects(store.readRunnerFault(result.evidenceRef,'evidence:'+'0'.repeat(64)),/refused/);
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}

test('fresh Codex QA denies edits, runs only one fixed check and records uncovered browser behavior',async()=>{
 const f=fixture({role:'qa',runId:'fresh-qa-run-001'}),{options}=f;
 options.run.policy.tools.push('run_tests');
 options.run.briefRef='brief:'+ledgerDigest(options.context.brief);
 const development={runId:'separate-development-run',manifestRef:'manifest:'+hash,changeDigest:hash,
  candidateRef:'change-workspace:'+hash,registrationRef:'check-registration:'+hash};
 const evidence={candidateRef:development.candidateRef,registrationRef:development.registrationRef,outcome:'passed',
  completion:{confirmed:true,activeProcesses:0}};
 let checks=0,published=false,checkPersisted=false;
 const qa=createCodexQaAdapter({...options,development,async runCheck(){
  checks++;return {evidence,evidenceDigest:ledgerDigest(evidence),stdout:Buffer.alloc(0),stderr:Buffer.alloc(0)};
 },store:{...options.store,async publishQaCheck(value:Parameters<ReturnType<typeof createExecutionArtifactStore>['publishQaCheck']>[0]){
  assert.equal(f.stopped,0);assert.equal(value.check.evidenceDigest,ledgerDigest(evidence));checkPersisted=true;
  return 'evidence:'+hash;
 },async publishQaReport(value:Parameters<ReturnType<typeof createExecutionArtifactStore>['publishQaReport']>[0]){
  assert.equal(f.stopped,1);assert.equal(value.development.runId,development.runId);
  assert.equal(value.checkEvidenceRef,'evidence:'+hash);
  assert.match(value.assessment.untested.join(' '),/Browser behavior was untested/);
  assert.match(value.assessment.summary,/Fixed check passed/);
  assert.match(value.assessment.defects[0],/Missing evidence/);
  published=true;
  const result=await options.store.publishResearch();
  return {...result,manifest:{...result.manifest,kind:'qa_report'}};
 }}} as never);
 const signal=new AbortController().signal;
 await qa.accounting.prepareStart!(signal);assert.equal(f.modelCalls,0);
 const start=f.frames.find(frame=>frame.method==='thread/start');
 assert.deepEqual(start?.params.dynamicTools[0].inputSchema.properties.operation.enum,['read_file','run_check']);
 qa.accounting.admitted!();
 const pending=qa.run(options.run.policy as never,signal);void pending.catch(()=>{});
 try{
  await new Promise(resolve=>setImmediate(resolve));
  const call=async(id:string,operation:string)=>{
   f.output.write(JSON.stringify({id,method:'item/tool/call',params:{threadId:'fresh-thread',turnId:'fresh-turn',
    callId:id,tool:'bej_hub_tool',arguments:{operation}}})+'\n');
   await new Promise(resolve=>setImmediate(resolve));
   return f.frames.find(frame=>frame.id===id)?.result?.success;
  };
  assert.equal(await call('denied-edit','apply_patch'),false);
  assert.equal(await call('fixed-check-1','run_check'),true);
  assert.equal(checkPersisted,true);
  assert.equal(await call('fixed-check-2','run_check'),false);
  f.output.write(JSON.stringify({method:'thread/tokenUsage/updated',params:{threadId:'fresh-thread',turnId:'fresh-turn',tokenUsage:{total:{totalTokens:7}}}})+'\n'+
   JSON.stringify({method:'turn/completed',params:{threadId:'fresh-thread',turn:{id:'fresh-turn',status:'completed',
    items:[{type:'agentMessage',phase:'final_answer',text:JSON.stringify({summary:{result:'Fixed check passed.'},
     defects:[{title:'Missing evidence',detail:'Browser verification pending'}],untested:[]})}]}}})+'\n');
  assert.equal((await pending).terminated,true);
  assert.equal(checks,1);assert.equal(published,true);
 }finally{if(!f.stopped)await qa.terminate();}
});

for(const mode of ['interactive','declined','automatic'] as const)test('Development check settlement for '+mode,async t=>{
 const decline=mode==='declined';
 const f=fixture({role:'development'});
 const {options}=f,policy=options.run.policy;
 policy.tools.push('edit_files','run_tests');
 policy.allowedPaths.push('view.md');
 const input=options.parentApproval.inputManifest;
 input.files.push({...input.files[0],path:'view.md'});
 options.run.approvalDigest=ledgerDigest(options.parentApproval);
 options.run.briefRef='brief:'+ledgerDigest(options.context.brief);
 const root=await mkdtemp(join(tmpdir(),'bej-development-adapter-'));
 assert.equal(dirname(resolve(root)),resolve(tmpdir()));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const directory=join(root,'execution');
 applyExecutionMigration({directory,reviewedDigest:previewExecutionMigration(directory).digest});
 const store=createExecutionArtifactStore({run:RunStart.parse(options.run),directory:join(root,'artifacts'),authorize:async()=>true});
 const reviewedInputs={projectId:entity,kind:'development_input_review',baseline:{files:[
  {...input.files[0],access:'proposed-edit'},{...input.files[1],access:'read'}
 ]}};
 const originalReview={...reviewedInputs,digest:ledgerDigest(reviewedInputs)};
 const fileId=executionFileId(input,'a.md'),patchRef='patch:'+hash;
 const candidateRef='change-workspace:'+hash,registrationRef='check-registration:'+hash;
 const checkReview={digest:hash,candidateRef,checkId:'attention-focused-tests'};
 const emptyDigest=createHash('sha256').update('').digest('hex');
 const checkEvidence={version:1,checkId:checkReview.checkId,candidateRef,registrationRef,outcome:'passed',
  completion:{confirmed:true,activeProcesses:0,reason:'exit',exitCode:0},limitExceeded:false,outputBytes:0,
  stdoutDigest:emptyDigest,stderrDigest:emptyDigest};
 let checks=0,patches=0;
 const bridge=createCodexDevelopmentAdapter({...options,input,review:originalReview,settleIncompleteRun:mode==='automatic',
  patchBroker:{async preparePatch(request:Record<string,unknown>,credential:string){
   patches++;assert.equal(request.operation,'prepare_patch');assert.equal(request.runId,options.run.runId);
   assert.equal(request.fileId,fileId);assert.equal(credential,options.credential);
   return {outcome:'proposed',requestId:request.requestId,patchRef,beforeDigest:hash,afterDigest:hash};
  }},
  registrationFor:async()=>decline?null:registrationRef,
  store:{...store,publishChangeSet:(receipt:Parameters<typeof store.publishChangeSet>[0])=>{
   assert.equal(f.stopped,1);return store.publishChangeSet(receipt);
  }}
 } as never);
 const cancellation=new AbortController();
 const pending=executeCodexDevelopment({adapter:bridge,signal:cancellation.signal,directory,authorizationDirectory:join(root,'authorization'),
  capabilities:{available:true,restrictedFiles:true,networkDenied:true,budgetObserved:true,budgetEnforced:false,processTreeTermination:true},
  now:()=>new Date('2026-11-17T01:00:00Z'),monotonicNow:()=>0,verifyInputs:async()=>{},
  loadTask:async()=>({id:entity,projectId:entity,development:[],executionApproval:options.parentApproval as never}),
  createCheck:admission=>{
   assert.match(admission.sessionRef,/^evidence:[a-f0-9]{64}$/);assert.equal(admission.fence,1);
   return {
    prepare:async(refs:string[])=>{assert.deepEqual(refs,[patchRef]);return checkReview;},
    execute:async(ref:string)=>{checks++;assert.equal(ref,registrationRef);return {
     publishable:true,evidence:checkEvidence,evidenceDigest:ledgerDigest(checkEvidence),stdout:Buffer.alloc(0),stderr:Buffer.alloc(0)
    };},terminate:async()=>true,recoveryManifestPath:()=>undefined
   } as never;
  }
 });
 void pending.catch(()=>{});
 async function call(id:string,args:unknown){
  const before=f.frames.length;
  f.output.write(JSON.stringify({id,method:'item/tool/call',params:{threadId:'fresh-thread',turnId:'fresh-turn',callId:id,tool:'bej_hub_tool',arguments:args}})+'\n');
  await new Promise(resolve=>setImmediate(resolve));
  return f.frames.slice(before).find(frame=>frame.id===id)?.result;
 }
 try{
  while(!f.modelCalls)await Promise.race([pending,new Promise(resolve=>setImmediate(resolve))]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal((await call('read-only-file',{operation:'prepare_patch',fileId:executionFileId(input,'view.md'),expectedDigest:hash,replacementBase64:'YQ=='})).success,false);
  assert.equal((await call('arbitrary-command',{operation:'run_check',command:'fixture'})).success,false);
  assert.equal((await call('patch',{operation:'prepare_patch',fileId,expectedDigest:hash,replacementBase64:'YQ=='})).success,true);
  if(mode!=='automatic'){
   const response=await call('candidate-check',{operation:'run_check'});
   assert.equal(response.success,!decline);
   if(decline)assert.deepEqual(JSON.parse(response.contentItems[0].text),{outcome:'declined_by_owner'});
   assert.equal((await call('candidate-check',{operation:'run_check'})).success,!decline);
  }
  assert.equal(checks,mode==='interactive'?1:0);
  assert.equal(patches,1);
  f.output.write(JSON.stringify({method:'thread/tokenUsage/updated',params:{threadId:'fresh-thread',turnId:'fresh-turn',tokenUsage:{total:{totalTokens:7}}}})+'\n'+
   JSON.stringify({method:'turn/completed',params:{threadId:'fresh-thread',turn:{id:'fresh-turn',status:'completed',items:[{type:'agentMessage',text:'Checked candidate',phase:'final_answer'}]}}})+'\n');
  if(decline){
   await assert.rejects(pending,/declined_by_owner/);
   const ledger=await readRunLedger({directory:join(directory,'ledger')});
   assert.equal(ledger.activeRunId,null);
   assert.equal(ledger.runs[0].failureKind,'declined_by_owner');
   assert.equal(ledger.runs[0].usage?.tokens,7);
   assert.equal(await store.hasPublishedChangeSet(),false);
   assert.match(ledger.runs[0].failureEvidenceRef??'',/^evidence:/);
   return;
  }
  const result=await pending;
  assert.equal(checks,1);
  assert.equal(await store.hasPublishedChangeSet(),true);
  const {changeSet}=await store.readChangeSet(result.artifactManifestRef);
  assert.equal(changeSet.check.evidence.candidateRef,candidateRef);
  assert.deepEqual(changeSet.patchRefs,[patchRef]);
  const ledger=await readRunLedger({directory:join(directory,'ledger')});
  assert.equal(ledger.runs[0].artifactManifestRef,result.artifactManifestRef);
  assert.equal(ledger.runs[0].state,'completed');
 }finally{cancellation.abort();await pending.catch(()=>{});}
});





test('admitted research survives delayed first token and settles publication elapsed using the shared clock',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});const directory=await mkdtemp(join(tmpdir(),'research-admission-'));let clock=0;
 try{
  applyExecutionMigration({directory,reviewedDigest:previewExecutionMigration(directory).digest});
  const f=fixture(),publish=f.options.store.publishResearch;f.options.store.publishResearch=async()=>{clock=250;return publish();};
  const a=adapter.createCodexResearchAdapter(f.options as never),task={id:entity,projectId:entity,development:[],executionApproval:f.options.parentApproval};
  const pending=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),loadTask:async()=>task as never,capabilities:{available:true,restrictedFiles:true,networkDenied:true,budgetEnforced:false,budgetObserved:true,processTreeTermination:true},verifyInputs:async()=>{},now:()=>new Date('2026-11-17T01:00:00Z'),monotonicNow:()=>{const observed=clock;if(clock===0)clock=100;return observed;},...a});let failed:unknown;void pending.catch(e=>{failed=e;});
  let state;do{if(failed)throw failed;await new Promise(resolve=>setImmediate(resolve));state=await readRunLedger({directory:join(directory,'ledger')});}while(state.runs[0]?.state!=='running'||!f.modelCalls);
  while((await readdir(join(directory,'authorization'))).includes('write.lock'))await new Promise(resolve=>setImmediate(resolve));
  await new Promise(resolve=>setImmediate(resolve));context.mock.timers.tick(1001);
  do{if(failed)throw failed;await new Promise(resolve=>setImmediate(resolve));state=await readRunLedger({directory:join(directory,'ledger')});}while(!state.runs[0].usage);
  assert.equal(state.runs[0].state,'running');assert.equal(state.runs[0].usage!.tokens,null);assert.equal(state.runs[0].usage!.elapsedMilliseconds,100);
  f.output.write(JSON.stringify({method:'thread/tokenUsage/updated',params:{threadId:'fresh-thread',turnId:'fresh-turn',tokenUsage:{total:{totalTokens:12,cachedInputTokens:10}}}})+'\n');
  f.output.write(JSON.stringify({method:'turn/completed',params:{threadId:'fresh-thread',turn:{id:'fresh-turn',status:'completed',items:[{type:'agentMessage',text:'brief',phase:'final_answer'}]}}})+'\n');
  await pending;state=await readRunLedger({directory:join(directory,'ledger')});assert.equal(state.runs[0].state,'completed');assert.equal(state.runs[0].usage!.tokens,12);assert.equal(state.runs[0].usage!.elapsedMilliseconds,250);assert.equal(state.runs[0].usage!.costMicrousd,null);assert.equal(f.stopped,1);
 }finally{await rm(directory,{recursive:true,force:true});}
});

for(const code of ['rpc_framing','rpc_transport','invalid_notification','provider_retry','provider_error','native_stderr','child_exit',undefined] as const){
 test(`adapter failure diagnostic links a native receipt (${code??'fallback'})`,async()=>{
  const directory=await mkdtemp(join(tmpdir(),'hw-adapter-diagnostic-'));
  try{
   applyExecutionMigration({directory,reviewedDigest:previewExecutionMigration(directory).digest});
   const f=fixture(),run=RunStart.parse(f.options.run);
   const store=createExecutionArtifactStore({run,directory:join(directory,'artifacts'),authorize:async()=>true});
   const a=adapter.createCodexResearchAdapter({...f.options,store} as never);
   const pending=executeApprovedTask({directory,authorizationDirectory:join(directory,'authorization'),
    loadTask:async()=>({id:run.taskId,projectId:run.projectId,executionApproval:f.options.parentApproval,development:[]}) as never,
    capabilities:{available:true,restrictedFiles:true,networkDenied:true,budgetEnforced:false,budgetObserved:true,processTreeTermination:true},
    verifyInputs:async()=>{},now:()=>new Date('2026-11-17T01:00:00Z'),monotonicNow:()=>0, ...a});
   const rejected=assert.rejects(pending);
   for(let tries=0;f.modelCalls===0&&tries<500;tries++)await new Promise(resolve=>setTimeout(resolve,10));
   assert.equal(f.modelCalls,1);
   await new Promise(resolve=>setImmediate(resolve));
   const privateMarker='https://invalid.example/private?token=fixture-secret';
   if(code==='rpc_framing')f.output.write(privateMarker+'\n');
   else if(code==='rpc_transport')f.output.emit('error',Error(privateMarker));
   else if(code==='invalid_notification')f.output.write(JSON.stringify({method:'turn/completed',params:{threadId:privateMarker}})+'\n');
   else if(code==='provider_retry'||code==='provider_error')f.output.write(JSON.stringify({method:'error',params:{willRetry:code==='provider_retry',error:{message:privateMarker}}})+'\n');
   else if(code==='native_stderr')f.stderr.write(privateMarker);
   else if(code==='child_exit')f.complete({confirmed:true,activeProcesses:0,exitCode:1,reason:'exit'});
   else await a.terminate();
   if(code&&code!=='child_exit')f.complete({confirmed:true,activeProcesses:0,exitCode:1,reason:'cancel'});
   await rejected;
   const state=await readRunLedger({directory:join(directory,'ledger')}), saved=state.runs[0];
   assert.equal(saved.unknownReason,'telemetry_unavailable');
   assert.equal(state.activeRunId,run.runId);
   assert.equal((await readdir(directory)).includes('worker.lock'),false);
   if(!code){assert.equal(saved.adapterFailure,undefined);return;}
   assert.ok(saved.adapterFailure);
   const subtype=code==='rpc_framing'?'invalid_json_line':undefined;
   assert.deepEqual(saved.adapterFailure,{code,...(subtype?{subtype}:{}),sessionRef:saved.sessionRef,terminationEvidenceRef:saved.adapterFailure.terminationEvidenceRef});
   const projected=projectRunStatus(state,'absent').runs[0];
   assert.equal(projected.adapterFailureCode,code);
   assert.equal(projected.adapterFailureSubtype,subtype);
   assert.equal(JSON.stringify(projected).includes(privateMarker),false);
   assert.equal(JSON.stringify(projected).includes(saved.adapterFailure.terminationEvidenceRef),false);
   const {termination}=await store.readTermination(saved.adapterFailure.terminationEvidenceRef,saved.sessionRef!);
   assert.equal(termination.activeProcesses,0);
   assert.equal(JSON.stringify(state).includes(privateMarker),false);
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}

test('ledger failure subtype permits only an enum on rpc_framing and accepts historical records',()=>{
 const old={code:'rpc_framing',sessionRef:'evidence:'+'1'.repeat(64),terminationEvidenceRef:'evidence:'+'2'.repeat(64)};
 assert.deepEqual(AdapterFailureDiagnostic.parse(old),old);
 assert.equal(AdapterFailureDiagnostic.safeParse({...old,subtype:'raw JSON frame with token'}).success,false);
 assert.equal(AdapterFailureDiagnostic.safeParse({...old,code:'rpc_timeout',subtype:'invalid_json_line'}).success,false);
 assert.equal(AdapterFailureDiagnostic.safeParse({...old,subtype:'invalid_json_line',raw:'sensitive frame'}).success,false);
});
