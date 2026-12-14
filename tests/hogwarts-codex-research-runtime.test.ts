import {initializeCodexLaunchRegistry,openCodexLaunchRegistry} from '../src/hogwarts/codex-launch-registry.ts';
import {existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,mkdir,writeFile,readFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PassThrough,Writable} from 'node:stream';
import {protectWindowsLaunchDirectory} from '../src/hogwarts/windows-launch-privacy.ts';
import {changeProjects,readProjects,previewProjectExecution} from '../src/hogwarts/projects.ts';
import {taskInputContext,bindingDigest,policyBinding,taskBinding} from '../src/hogwarts/execution-binding.ts';
import {sealExecutionWorkspace,sealReboundExecutionWorkspace} from '../src/hogwarts/execution-workspaces.ts';
import {executionFileId} from '../src/hogwarts/execution-read-broker.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {changeRunLedger,readRunLedger} from '../src/hogwarts/run-ledger.ts';
import {previewExecutionMigration,applyExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {createExecutionArtifactStore} from '../src/hogwarts/execution-artifact-store.ts';
import {createCodexResearchRuntime,createCodexDevelopmentRuntime} from '../src/hogwarts/codex-research-runtime.ts';
import {createHash} from 'node:crypto';
import type {ExecutionPolicy} from '../src/hogwarts/execution-policy.ts';
import type {WindowsJobHandle} from '../src/hogwarts/windows-job.ts';
import {readAgentRoster,seedAgentRoster} from '../src/hogwarts/agent-manifests.ts';
import {reviewRunVaultMemory,saveRunVaultLesson} from '../src/hogwarts/vault-run-memory.ts';
import {projectRunStatus} from '../src/hogwarts/run-status.ts';

const windowsTest=process.platform==='win32'?test:test.skip;
let root:string;
if(process.platform==='win32')before(async()=>{root=await mkdtemp(join(await realpath(tmpdir()),'hw-runtime-suite-'));await protectWindowsLaunchDirectory(root);});
after(async()=>{if(root)await rm(root,{recursive:true,force:true});});
async function fixture(fn:(f:any)=>Promise<void>,config:{reference?:boolean;minutes?:number;advanceToRead?:number;development?:boolean;expiredParent?:boolean;memory?:boolean;fault?:boolean}={}){const base=await mkdtemp(join(root,'case-'));try{
 const repository=join(base,'repo'),vault=join(base,'vault'),projects=join(base,'projects'),workspaces=join(base,'snapshots'),execution=join(base,'execution'),artifacts=join(base,'artifacts'),sourceHome=join(base,'source');
 for(const path of [repository,vault,artifacts,sourceHome])await mkdir(path);await writeFile(join(repository,'a.ts'),'approved source only');
 let clockOffset=0;const now=()=>new Date(Date.parse('2026-11-17T01:00:00Z')+(config.advanceToRead?clockOffset++:0)),projectOptions={directory:projects,now,vaultRoots:async()=>[vault]};
 let {state}=await changeProjects({action:'create_project',name:'Runtime fixture',repository,expectedRevision:0,idempotencyKey:'runtime-project-001'},projectOptions);const projectId=state.projects[0].id;
 ({state}=await changeProjects({action:'create_task',projectId,title:'Research fixture',brief:'Inspect approved source',acceptance:'Cite exact selected inputs',expectedRevision:1,idempotencyKey:'runtime-task-001'},projectOptions));let taskId=state.projects[0].tasks[0].id;
 let policy:ExecutionPolicy={model:'pinned-model',allowedPaths:['a.ts'],tools:['read_files'],maxMinutes:config.minutes??6,tokenBudget:100,maxCostUsd:0,budgetControl:{mode:'observational' as const,hardStop:false,...(config.reference?{limits:{time:false,tokens:false,cost:false}}:{})}};
 let manifest=await previewProjectExecution({action:'preview_execution',projectId,taskId,policy,expectedRevision:2,idempotencyKey:'runtime-preview-001'},projectOptions);
 ({state}=await changeProjects({action:'approve_bound_execution',projectId,taskId,policy,inputManifestDigest:manifest.digest,expectedRevision:2,idempotencyKey:'runtime-approval-001'},projectOptions));
 let approval=state.projects[0].tasks[0].executionApproval!,snapshot=await sealExecutionWorkspace(taskInputContext(state,projectId,taskId,policy,[vault]),manifest,{directory:workspaces});
 let development;
 if(config.development){
  const original=manifest,baseline=snapshot;
  ({state}=await changeProjects({action:'create_task',projectId,title:'Development fixture',brief:'Propose an edit',acceptance:'Record check',expectedRevision:3,idempotencyKey:'runtime-development-task'},projectOptions));
  const task=state.projects[0].tasks[1];taskId=task.id;
  policy={...policy,tools:['read_files','edit_files','run_tests']};
  const source={version:1 as const,kind:'development_input_review' as const,projectId,
   baseline:{kind:'sealed_reproduction' as const,workspaceRef:baseline.reference,inputManifestRef:'manifest:'+original.digest,
    files:original.files.map(({path,bytes,digest})=>({path,bytes,digest,access:'proposed-edit' as const}))}};
  const review={...source,digest:ledgerDigest(source)};
  const {digest,...body}=original;
  const derived={...body,taskId,taskRevision:taskBinding(projectId,task),policyDigest:policyBinding(policy),sealedSource:{
   workspaceRef:baseline.reference,inputManifestDigest:digest,reviewDigest:review.digest,editablePaths:['a.ts']
  }};
  manifest={...derived,digest:ledgerDigest(derived)};
  ({state}=await changeProjects({action:'approve_bound_execution',projectId,taskId,policy,inputManifestDigest:manifest.digest,
   sealedReviewDigest:review.digest,expectedRevision:4,idempotencyKey:'runtime-development-approval'},
  {...projectOptions,resolveSealedInputs:async()=>manifest}));
  approval=state.projects[0].tasks[1].executionApproval!;
  snapshot=await sealReboundExecutionWorkspace(manifest,async()=>{},{directory:workspaces});
  development={review,originalInput:original,ownerRoot:base,supportRef:'check-support:'+'a'.repeat(64),
   dependencyRef:'check-dependencies:'+'a'.repeat(64),approveCheck:async(review:{digest:string})=>review.digest};
 }
 applyExecutionMigration({directory:execution,reviewedDigest:previewExecutionMigration(execution).digest});
 const brief=config.development?'Propose a patch and run the check.':'Inspect a.ts; no edits or external operations.',hash='a'.repeat(64),run=RunStart.parse({version:1,runId:'runtime-run-0001',requestId:'runtime-request-001',agentId:config.memory?'hermione-research':'runtime-agent-001',role:config.development?'development':'research',projectId,taskId,parentTaskId:taskId,profileRevision:hash,adapterId:'runtime-adapter-001',adapterDescriptorDigest:hash,approvalId:approval.approvalId,approvalDigest:ledgerDigest(approval),taskRevision:manifest.taskRevision,workspaceRef:snapshot.reference,inputManifestRef:'manifest:'+manifest.digest,briefRef:'brief:'+bindingDigest(brief),policyRevision:1,policy,remaining:{milliseconds:(config.minutes??6)*60000,tokens:100,costMicrousd:0},delegationDepth:0,maxOutputBytes:2097152});
 const parentApproval=config.expiredParent?{...approval,approvalId:'runtime-original-allocation',approvedAt:'2026-11-15T23:00:00Z',expiresAt:'2026-11-16T23:00:00Z'}:approval;
 if(config.expiredParent)await changeRunLedger({action:'register_parent',projectId,taskId,authorizationDigest:ledgerDigest(parentApproval),
  budgetControl:run.policy.budgetControl,limits:run.remaining,expectedRevision:0,idempotencyKey:'runtime-original-parent'},
 {directory:join(execution,'ledger'),authorize:()=>true,now});
 const executable=join(base,'codex.exe'),authFile=join(sourceHome,'auth.json');await writeFile(executable,'synthetic binary');await writeFile(authFile,JSON.stringify({auth_mode:'chatgpt',OPENAI_API_KEY:null,tokens:{access_token:'synthetic-access-'.repeat(3),refresh_token:'synthetic-refresh-'.repeat(3),id_token:'synthetic-id-'.repeat(3),account_id:'selected-account'}}));
 let approvedDigest='',allowed=true,spawns=0,models=0,stops=0,content='',prompt='',revokeOnAccount=false,revokeOnOutput=false,loseMigrationOnTool=false,threads=0;
 const startJob=async()=>{
  spawns++;const reserved=await readRunLedger({directory:join(execution,'ledger')});assert.equal(reserved.runs[0].state,'reserved');
  const output=new PassThrough(),stderr=new PassThrough();let complete!:(value:any)=>void;const completion=new Promise<any>(resolve=>complete=resolve);
  const tool=(id:string,arguments_:unknown)=>output.write(JSON.stringify({id,method:'item/tool/call',params:{threadId:'runtime-thread',
   turnId:'runtime-turn',callId:id,tool:'bej_hub_tool',arguments:arguments_}})+'\n');
  const input=new Writable({write(chunk,_encoding,callback){void(async()=>{const frame=JSON.parse(String(chunk));let result:any={};
   if(frame.method==='permissionProfile/list')result={data:[{id:'bej-worker',allowed:true}],nextCursor:null};
   if(frame.method==='account/read'){if(revokeOnAccount)allowed=false;result={account:{type:'chatgpt'},requiresOpenaiAuth:true,workspaceRouting:{chatgptAccountId:'selected-account'}};}
   if(frame.method==='model/list')result={data:[{id:'pinned-model',model:'pinned-model',hidden:false}],nextCursor:null};
   if(frame.method==='thread/start'){threads++;}if(frame.method==='thread/start')result={model:'pinned-model',cwd:join(workspaces,snapshot.reference.slice(10),'inputs'),activePermissionProfile:{id:'bej-worker'},approvalPolicy:'never',thread:{id:'runtime-thread',ephemeral:true,turns:[]}};
   if(frame.method==='turn/start'){models++;prompt=frame.params.input[0].text;const running=await readRunLedger({directory:join(execution,'ledger')});assert.equal(running.runs[0].state,'running');result={turn:{id:'runtime-turn'}};}
   if(frame.id&&frame.method)output.write(JSON.stringify({id:frame.id,result})+'\n');
   if(frame.method==='turn/start')setImmediate(()=>{void(async()=>{if(loseMigrationOnTool)await rm(join(execution,'migration.active.json'));if(config.advanceToRead)clockOffset+=config.advanceToRead;output.write(JSON.stringify({id:'read-one',method:'item/tool/call',params:{threadId:'runtime-thread',turnId:'runtime-turn',callId:'read-call-one',tool:'bej_hub_tool',arguments:{operation:'read_file',fileId:executionFileId(manifest,'a.ts'),expectedDigest:manifest.files[0].digest}}})+'\n');})().catch(error=>output.destroy(error));});
   if(frame.id==='read-one'&&frame.result?.success)content=frame.result.contentItems[0].text;
   if(config.development&&frame.id==='read-one'&&frame.result){
    assert.equal(frame.result.success,true);
    tool('patch-one',{operation:'prepare_patch',fileId:executionFileId(manifest,'a.ts'),expectedDigest:manifest.files[0].digest,
     edits:[{find:'approved source only',replace:'patched'}]});
   }else if(config.development&&frame.id==='patch-one'&&frame.result){
    assert.equal(frame.result.success,true);tool('check-one',{operation:'run_check'});
   }else if((config.development?frame.id==='check-one':frame.id==='read-one')&&frame.result){
    if(config.development)assert.equal(frame.result.success,true);
    if(config.fault)output.write(JSON.stringify({method:'error',params:{threadId:'runtime-thread',turnId:'runtime-turn',error:{codexErrorInfo:'rateLimitExceeded',message:'Bearer synthetic-private-token'}}})+'\n');
    else output.write(JSON.stringify({method:'thread/tokenUsage/updated',params:{threadId:'runtime-thread',turnId:'runtime-turn',tokenUsage:{total:{totalTokens:12}}}})+'\n'+JSON.stringify({method:'turn/completed',params:{threadId:'runtime-thread',turn:{id:'runtime-turn',status:'completed',items:[{type:'agentMessage',phase:'final_answer',text:config.memory?'Reproduced a regression and verified the fix. Bearer synthetic-private-token C:/private/notes.md':'Cited a.ts: approved source only'}]}}})+'\n');
   }
   callback();})().catch(callback);}});
  return {stdin:input,stdout:output,stderr,supervisorPid:123,controlManifestPath:'private-fixture',ready:Promise.resolve({pid:456}),completion,terminate:async()=>{stops++;complete({confirmed:true,activeProcesses:0,exitCode:0,reason:'cancel'});return true;}} satisfies WindowsJobHandle;
 };
 const options={launch:{run,brief,executable,authFile,inputs:join(workspaces,snapshot.reference.slice(10),'inputs'),launchDirectory:join(base,'launch')},parentApproval,identity:{adapterId:run.adapterId,adapterDescriptorDigest:hash,profileRevision:hash},directories:{execution,projects,workspaces,artifacts},vaultRoots:async()=>[vault],authorizeRegistration:(_run:unknown,digest:string)=>{if(revokeOnOutput&&allowed&&existsSync(join(artifacts,'artifacts.sqlite'))){const db=new DatabaseSync(join(artifacts,'artifacts.sqlite'),{readOnly:true});try{if((db.prepare("SELECT COUNT(*) AS n FROM publications WHERE kind='read_file'").get() as {n:number}).n>0)allowed=false;}finally{db.close();}}return allowed&&digest===approvedDigest;},startJob,now,monotonicNow:()=>0};
 await fn({base,vault,options,development,run,authFile,approve:(digest:string)=>approvedDigest=digest,revokeOnAccount:()=>revokeOnAccount=true,revokeOnOutput:()=>revokeOnOutput=true,loseMigrationOnTool:()=>loseMigrationOnTool=true,get threads(){return threads;},get spawns(){return spawns;},get models(){return models;},get stops(){return stops;},get content(){return content;},get prompt(){return prompt;},readLedger:()=>readRunLedger({directory:join(execution,'ledger')}),readProjects:()=>readProjects(projects)});
}finally{await rm(base,{recursive:true,force:true});}}


async function persistedRuntime(f:any){
 const registrationDirectory=join(f.base,'registry');await initializeCodexLaunchRegistry(registrationDirectory);
 const writer=await openCodexLaunchRegistry({directory:registrationDirectory,now:f.options.now,authorizeMutation:()=>true});
 const {authorizeRegistration:_callback,...persistentOptions}=f.options;
 const options={...persistentOptions,registrationDirectory};
 const runtime=f.development?await createCodexDevelopmentRuntime({...options,development:f.development}):await createCodexResearchRuntime(options);
 const review=await runtime.review();assert.equal(f.spawns,0);
 const m=review.manifest;const p=writer.change({action:'record_probe',expectedRevision:0,idempotencyKey:'runtime-probe-cmd',probe:{version:1,probeId:'runtime-probe-001',launchDigest:review.digest,runDigest:ledgerDigest(f.run),executableDigest:m.executableDigest,configurationDigest:m.configurationDigest,profileRevision:f.run.profileRevision,adapterDescriptorDigest:f.run.adapterDescriptorDigest,ancestryDigest:m.ancestryDigest,evidenceRef:'evidence:'+'a'.repeat(64),observedAt:'2026-11-17T01:00:00Z',expiresAt:'2026-11-17T01:30:00Z',checks:{nativeZeroActive:true,nestedChildrenStopped:true,selectedInputReadable:true,excludedRootsDenied:true,networkDenied:true,modelTurnStarted:false}}});
 writer.change({action:'approve_launch',expectedRevision:1,idempotencyKey:'runtime-registry-approve',registrationId:'runtime-registration-001',run:f.run,review,probeRef:p.probeRef,credentialStaging:true,expiresAt:'2026-11-17T01:20:00Z'});
 return {runtime,review,writer};
}
windowsTest('assembled runtime uses persisted approval, reserves before native startup and settles a durable scoped artifact',()=>fixture(async f=>{
 const {runtime}=await persistedRuntime(f);
 const result=await runtime.execute();assert.equal(f.content,'approved source only');assert.equal(f.models,1);assert.equal(f.stops,1);
 const ledger=await f.readLedger();assert.equal(ledger.runs[0].state,'completed');assert.equal(ledger.runs[0].usage.tokens,12);assert.equal(ledger.runs[0].usage.costMicrousd,null);
 const store=createExecutionArtifactStore({run:f.run,directory:f.options.directories.artifacts,authorize:async()=>true});const artifact=await store.readResearch(result.artifactManifestRef);assert.equal(artifact.manifest.state,'proposed');assert.match(artifact.content.toString(),/Cited a.ts/);
 assert.deepEqual(Object.keys(runtime).sort(),['execute','review']);await assert.rejects(runtime.execute(),/used|refused|once/i);
 assert.equal((await f.readProjects()).projects[0].tasks[0].status,'planned');
}));

async function setupVaultMemory(f:any){
 const directory=join(f.base,'roster');
 await seedAgentRoster({directory});
 const vaultFixture={root:f.vault,loadRoster:()=>readAgentRoster(directory)};
 const request={run:f.run,vaultRoots:[f.vault],fixture:vaultFixture,evidenceRef:'evidence:'+'a'.repeat(64),authorize:async()=>true};
 const review=()=>reviewRunVaultMemory(f.run,f.options.launch.brief,[f.vault],vaultFixture);
 return {vaultFixture,request,review};
}

windowsTest('the assembled Codex run injects reviewed lesson context and audits a sanitized, deduplicated lesson',()=>fixture(async f=>{
 const {vaultFixture,request,review}=await setupVaultMemory(f);
 const prior=await review();
 assert.equal((await saveRunVaultLesson({...request,expected:prior!.review,lesson:'stale-input'})).outcome,'saved');
 await mkdir(join(f.vault,'Daily'));
 await writeFile(join(f.vault,'Daily','secret.md'),'PRIVATE PERSONAL NOTE');
 const memory=await review();
 await assert.rejects(reviewRunVaultMemory({...f.run,agentId:'cedric-diggory'},'anything',[f.vault],vaultFixture),{status:403});
 await assert.rejects(saveRunVaultLesson({...request,expected:{...memory!.review,grantDigest:'0'.repeat(64)},lesson:'regression-check'}),{status:403});
 f.options={...f.options,vaultFixture,launch:{...f.options.launch,vaultMemory:memory!.review}};
 const {runtime}=await persistedRuntime(f);
 await runtime.execute();
 assert.match(f.prompt,/Reviewed project lessons.*read-only/);
 assert.match(f.prompt,/change a reviewed input/);
 assert.doesNotMatch(f.prompt,/PRIVATE PERSONAL NOTE|synthetic-private-token/);
 const ledger=await f.readLedger();
 assert.equal(ledger.runs[0].state,'completed');
 assert.deepEqual(projectRunStatus(ledger,'absent').runs[0].vaultMemory,{outcome:'saved',lesson:'regression-check'});
 assert.ok(ledger.outbox.some((event:{kind:string})=>event.kind==='run.vault_memory'));
 const lessonsDir=join(f.vault,'Hogwarts Office','Agents','hermione-granger','lessons');
 const records=await Promise.all((await readdir(lessonsDir)).map(name=>readFile(join(lessonsDir,name),'utf8')));
 assert.equal(records.length,2);
 assert.doesNotMatch(records.join('\n'),/synthetic-private-token|C:\/private\/notes.md/);
 assert.equal((await saveRunVaultLesson({...request,expected:memory!.review,lesson:'regression-check'})).outcome,'deduplicated');
 assert.equal((await readdir(lessonsDir)).length,2);
},{memory:true}));

windowsTest('a durably settled structured Codex fault records only its bounded lesson',()=>fixture(async f=>{
 const {vaultFixture,review}=await setupVaultMemory(f);
 f.options={...f.options,vaultFixture,launch:{...f.options.launch,vaultMemory:(await review())!.review}};
 const {runtime}=await persistedRuntime(f);
 await assert.rejects(runtime.execute());
 const {runs}=await f.readLedger();
 assert.equal(runs[0].failureKind,'rate_limited');
 assert.deepEqual(runs[0].vaultMemory,{outcome:'saved',lesson:'rate-limited'});
},{memory:true,fault:true}));

windowsTest('changing the selected lesson context after approval prevents Codex startup',()=>fixture(async f=>{
 const {vaultFixture,request,review}=await setupVaultMemory(f);
 const initial=(await review())!.review;
 f.options={...f.options,vaultFixture,launch:{...f.options.launch,vaultMemory:initial}};
 const {runtime}=await persistedRuntime(f);
 await saveRunVaultLesson({...request,expected:initial,lesson:'stale-input'});
 await assert.rejects(runtime.execute(),{status:403});
 assert.equal(f.spawns,0);
 assert.equal((await f.readLedger()).runs.length,0);
},{memory:true}));

windowsTest('Development runtime admits a sealed patch and publishes a change set after exact check approval',()=>fixture(async f=>{
 const calls:string[]=[],hash='a'.repeat(64),draft={checkId:'attention-focused-tests',digest:hash,candidateRef:'change-workspace:'+hash},registrationRef='check-registration:'+hash;
 f.development.approveCheck=async (review:typeof draft)=>{
  assert.deepEqual(review,draft);calls.push('approve');return hash;
 };
 f.development.createCheck=()=>({
  async prepare(refs:string[]){
   const ledger=await f.readLedger();assert.equal(ledger.runs[0].state,'running');
   assert.equal(refs.length,1);assert.equal(ledger.patchProposals[0].patchRef,refs[0]);calls.push('prepare');return draft;
  },
  async register(digest:string){assert.equal(digest,hash);calls.push('register');return registrationRef;},
  async execute(ref:string){
   assert.equal(ref,registrationRef);calls.push('execute');
   const emptyDigest=createHash('sha256').update('').digest('hex');
   const evidence={version:1,checkId:'attention-focused-tests',candidateRef:draft.candidateRef,registrationRef,outcome:'passed',
    completion:{confirmed:true,activeProcesses:0,reason:'exit',exitCode:0},limitExceeded:false,outputBytes:0,stdoutDigest:emptyDigest,stderrDigest:emptyDigest};
   return {publishable:true,evidence,evidenceDigest:ledgerDigest(evidence),stdout:Buffer.alloc(0),stderr:Buffer.alloc(0)};
  },
  terminate:async()=>true,recoveryManifestPath:()=>undefined
 });
 const {runtime}=await persistedRuntime(f);
 const result=await runtime.execute();assert.deepEqual(calls,['prepare','approve','register','execute']);
 assert.equal(f.content,'approved source only');assert.equal(f.models,1);assert.equal(f.stops,1);
 const ledger=await f.readLedger();assert.equal(ledger.activeRunId,null);assert.equal(ledger.runs[0].state,'completed');
 const store=createExecutionArtifactStore({run:f.run,directory:f.options.directories.artifacts,authorize:async()=>true});
 const artifact=await store.readChangeSet(result.artifactManifestRef);assert.equal(artifact.manifest.state,'proposed');
}, {development:true,expiredParent:true}));

windowsTest('persisted revocation and exact brief/root/identity gates reject before native or credential staging',()=>fixture(async f=>{
 const {runtime,writer}=await persistedRuntime(f);writer.change({action:'revoke_launch',registrationId:'runtime-registration-001',expectedRevision:2,idempotencyKey:'runtime-registry-revoke'});await assert.rejects(runtime.execute(),/registration|refused|approval/i);assert.equal(f.spawns,0);assert.equal((await f.readLedger()).revision,0);await assert.rejects(readdir(f.options.launch.launchDirectory),/ENOENT/);
 for(const patch of [{launch:{...f.options.launch,brief:'changed'}},{launch:{...f.options.launch,inputs:f.base}},{identity:{...f.options.identity,profileRevision:'f'.repeat(64)}}])await assert.rejects(async()=>{const invalid=await createCodexResearchRuntime({...f.options,...patch});await invalid.review();},/refused|bound|identity/i);
}));

windowsTest('registration revocation during native preparation prevents a thread or turn and retains unknown ledger evidence',()=>fixture(async f=>{
 const runtime=await createCodexResearchRuntime(f.options),review=await runtime.review();f.approve(review.digest);f.revokeOnAccount();const original=await readFile(f.authFile);
 await assert.rejects(runtime.execute(),/refused|authority|revok|registration|termination/i);assert.equal(f.models,0);assert.equal(f.threads,0);assert.equal(f.stops,1);assert.equal((await f.readLedger()).runs[0].state,'unknown');assert.deepEqual(await readFile(f.authFile),original);
}));

windowsTest('revocation after durable read receipt suppresses private tool output and retains recovery evidence',()=>fixture(async f=>{
 const runtime=await createCodexResearchRuntime(f.options),review=await runtime.review();f.approve(review.digest);f.revokeOnOutput();
 await assert.rejects(runtime.execute(),/termination|refused|closed/i);assert.equal(f.models,1);assert.equal(f.content,'');assert.equal(f.stops,1);assert.equal((await f.readLedger()).runs[0].state,'unknown');
 const db=new DatabaseSync(join(f.options.directories.artifacts,'artifacts.sqlite'),{readOnly:true});try{assert.equal((db.prepare("SELECT COUNT(*) AS n FROM publications WHERE kind='read_file'").get() as {n:number}).n,1);assert.equal((db.prepare("SELECT COUNT(*) AS n FROM publications WHERE kind='research'").get() as {n:number}).n,0);}finally{db.close();}
}));

windowsTest('lost migration evidence during a turn denies tool content and retains the worker for recovery',()=>fixture(async f=>{
 const runtime=await createCodexResearchRuntime(f.options),review=await runtime.review();f.approve(review.digest);f.loseMigrationOnTool();
 await assert.rejects(runtime.execute(),/migration|termination|refused|closed/i);assert.equal(f.content,'');assert.equal(f.stops,1);
 const ledger=await f.readLedger();assert.equal(ledger.activeRunId,f.run.runId);assert.notEqual(ledger.runs[0].state,'completed');assert.ok((await readdir(f.options.directories.execution)).includes('worker.lock'));
}));

 windowsTest('reference-default and thirty-minute runs renew bounded read grants under advancing wall clocks',async()=>{for(const reference of [true,false])await fixture(async f=>{const {runtime,review}=await persistedRuntime(f);assert.equal(review.manifest.timeoutMilliseconds,reference?null:1800000);await runtime.execute();assert.equal(f.content,'approved source only');assert.equal((await f.readLedger()).runs[0].state,'completed');},{reference,minutes:30,advanceToRead:660000});});
