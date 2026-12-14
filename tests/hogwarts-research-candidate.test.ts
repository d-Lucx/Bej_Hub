import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {protectWindowsLaunchDirectory} from '../src/hogwarts/windows-launch-privacy.ts';
import {prepareResearchCandidateStorage,reviewResearchCandidate,CANDIDATE_CONTROLLER_FILES,DEVELOPMENT_CONTROLLER_FILES,QA_CONTROLLER_FILES,researchCandidateMarkdown,storeResearchCandidate,probeApprovedResearchCandidate} from '../src/hogwarts/research-candidate.ts';
import {PILOT_FILES,researchTaskScope,supportsDifferentialResearch,WORKER_INSPECTION_FILES,WORKER_INSPECTION_TASK_KEY,WORKER_BINDING_TASK_KEY,QUEUE_INTENT_TASK_KEY,EMERGENCY_STOP_LIVE_TASK_KEY,EMERGENCY_STOP_LIVE_DEDICATED_TASK_KEY,EMERGENCY_STOP_LIVE_MULTIPASS_TASK_KEY,EMERGENCY_STOP_LIVE_OWNER_CONSOLE_TASK_KEY,EMERGENCY_STOP_LIVE_OWNER_CONSOLE_RETRY_TASK_KEY,STALE_INPUT_RESEARCH_TASK_KEY,LIVE_LESSON_RETRIEVAL_TASK_KEY,RECONNECT_REPLAY_TASK_KEY,type ResearchPurpose} from '../src/hogwarts/pilot-review.ts';
import {extractRunLesson} from '../src/hogwarts/vault-run-memory.ts';
import {seedAgentRoster} from '../src/hogwarts/agent-manifests.ts';
import {referenceBudgetControl} from '../src/hogwarts/execution-policy.ts';
import {changeProjects,previewProjectExecution} from '../src/hogwarts/projects.ts';
import {taskInputContext} from '../src/hogwarts/execution-binding.ts';
import {readExecutionWorkspaceFile,readOriginalExecutionSeal,sealExecutionWorkspace} from '../src/hogwarts/execution-workspaces.ts';
import {previewExecutionMigration,applyExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {createCodexResearchRuntime} from '../src/hogwarts/codex-research-runtime.ts';
import {openCodexLaunchRegistry} from '../src/hogwarts/codex-launch-registry.ts';
import {changeRunLedger} from '../src/hogwarts/run-ledger.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {createExecutionArtifactStore} from '../src/hogwarts/execution-artifact-store.ts';
import {buildDevelopmentReview} from '../src/hogwarts/development-review.ts';
import {approveSealedDevelopmentScope,prepareSealedDevelopmentScope,stageApprovedDevelopmentScope} from '../src/hogwarts/development-scope.ts';
import {approveDevelopmentRetry,reviewDevelopmentCandidate,reviewDevelopmentRetry} from '../src/hogwarts/development-candidate.ts';
import {readRunLedger} from '../src/hogwarts/run-ledger.ts';
import {executionFileId} from '../src/hogwarts/execution-read-broker.ts';
import {publishExecutionPatch} from '../src/hogwarts/execution-patches.ts';
import {stageRecordedDevelopmentPatches} from '../src/hogwarts/development-patch-workspace.ts';
import {approveIndependentQaRetry,approveIndependentQaScope,readApprovedIndependentQaScope,readIndependentQaResult,reviewIndependentQaRetry,reviewIndependentQaScope,stageApprovedIndependentQaScope} from '../src/hogwarts/independent-qa-scope.ts';
import {readProjects} from '../src/hogwarts/projects.ts';
import {createHash} from 'node:crypto';
import {PassThrough,Writable} from 'node:stream';
import {createCodexQaRuntime} from '../src/hogwarts/codex-research-runtime.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import type {WindowsJobHandle,WindowsJobCompletion} from '../src/hogwarts/windows-job.ts';

const windowsTest=process.platform==='win32'?test:test.skip;
let suite:string;
if(process.platform==='win32')before(async()=>{suite=await mkdtemp(join(await realpath(tmpdir()),'bej-candidate-test-'));await protectWindowsLaunchDirectory(suite);});
after(async()=>{if(suite)await rm(suite,{recursive:true,force:true});});
async function fixture(fn:(f:any)=>Promise<void>,purpose?:ResearchPurpose){const base=await mkdtemp(join(suite,'case-'));try{
 const repository=join(base,'repo'),vault=join(base,'vault'),root=join(base,'private'),owner=join(root,'owner'),source=join(base,'codex-home'),executable=join(base,'codex.exe');
 for(const dir of [repository,vault,root,source])await mkdir(dir);await mkdir(owner);
 await writeFile(executable,'synthetic executable');const authFile=join(source,'auth.json');await writeFile(authFile,JSON.stringify({auth_mode:'chatgpt',tokens:{access_token:'access-fixture-'.repeat(3),refresh_token:'refresh-fixture-'.repeat(3),id_token:'id-fixture-'.repeat(4),account_id:'private-fixture-account'}}));
 const now=()=>new Date('2026-11-18T09:00:00Z'),projects=join(repository,'data','hogwarts-projects'),execution=join(repository,'data','hogwarts-execution'),projectOptions={directory:projects,now,vaultRoots:async()=>[vault]};
 let {state}=await changeProjects({action:'create_project',name:'Candidate project',repository,expectedRevision:0,idempotencyKey:'candidate-project-001'},projectOptions);
 const projectId=state.projects[0].id,{task,files:selectedFiles}=researchTaskScope(projectId,purpose);
 for(const path of new Set([...selectedFiles,...CANDIDATE_CONTROLLER_FILES])){
  await mkdir(dirname(join(repository,path)),{recursive:true});
  const bytes=purpose==='reconnect-replay-regression'&&selectedFiles.includes(path)?await readFile(join(process.cwd(),path)):'// selected fixture\n';
  await writeFile(join(repository,path),bytes);
 }
 const taskKeys={ 'worker-binding':WORKER_BINDING_TASK_KEY,'worker-inspection':WORKER_INSPECTION_TASK_KEY,'queue-intent':QUEUE_INTENT_TASK_KEY,'emergency-stop-live':EMERGENCY_STOP_LIVE_TASK_KEY,'emergency-stop-live-dedicated':EMERGENCY_STOP_LIVE_DEDICATED_TASK_KEY,'emergency-stop-live-multipass':EMERGENCY_STOP_LIVE_MULTIPASS_TASK_KEY,'emergency-stop-live-owner-console':EMERGENCY_STOP_LIVE_OWNER_CONSOLE_TASK_KEY,'emergency-stop-live-owner-console-retry':EMERGENCY_STOP_LIVE_OWNER_CONSOLE_RETRY_TASK_KEY,'stale-input-approval-regression':STALE_INPUT_RESEARCH_TASK_KEY,'live-lesson-retrieval':LIVE_LESSON_RETRIEVAL_TASK_KEY,'reconnect-replay-regression':RECONNECT_REPLAY_TASK_KEY };
 const idempotencyKey=purpose?taskKeys[purpose]:'pilot-research-'+projectId;
 ({state}=await changeProjects({action:'create_task',projectId,title:task.title,brief:task.brief,acceptance:task.acceptance,expectedRevision:1,idempotencyKey},projectOptions));
 const policy={model:'pinned-model',allowedPaths:[...selectedFiles],tools:['read_files'] as ['read_files'],maxMinutes:30,tokenBudget:100000,maxCostUsd:0,budgetControl:referenceBudgetControl()};
 const manifest=await previewProjectExecution({action:'preview_execution',projectId,taskId:task.id,policy,expectedRevision:2,idempotencyKey:'candidate-preview-001'},projectOptions);
 ({state}=await changeProjects({action:'approve_bound_execution',projectId,taskId:task.id,policy,inputManifestDigest:manifest.digest,expectedRevision:2,idempotencyKey:'candidate-approval-001'},projectOptions));
 applyExecutionMigration({directory:execution,reviewedDigest:previewExecutionMigration(execution).digest});await sealExecutionWorkspace(taskInputContext(state,projectId,task.id,policy,[vault]),manifest,{directory:join(execution,'workspaces')});
 const options={repository,ownerDirectory:owner,executable,authFile,vaultRoots:[vault],now};const storage=await prepareResearchCandidateStorage(owner);await fn({options,storage,projects,execution,state,projectOptions,taskId:task.id,projectId,authFile,manifest,vault});
 }finally{await rm(base,{recursive:true,force:true});}}
windowsTest('dedicated emergency-stop candidate uses the fresh fixed task and preserves legacy selection',()=>fixture(async f=>{
 const purpose='emergency-stop-live-dedicated';
 const legacy=researchTaskScope(f.projectId,'emergency-stop-live');
 const dedicated=researchTaskScope(f.projectId,purpose);
 assert.equal(legacy.task.id,'625f7fee333523ff6a098d8a');
 assert.equal(dedicated.task.id,'16259d4ac304dfb8e6020e8d');
 assert.deepEqual(dedicated.files,legacy.files);
 assert.equal(supportsDifferentialResearch(purpose),true);
 const candidate=await reviewResearchCandidate({...f.options,purpose,windowsLoopbackComparison:true});
 assert.equal(candidate.run.taskId,dedicated.task.id);
 assert.equal(candidate.run.inputManifestRef,'manifest:'+f.manifest.digest);
 assert.equal(candidate.windowsLoopbackComparison,true);
 await assert.rejects(reviewResearchCandidate({...f.options,purpose:'emergency-stop-live'}),/candidate refused/i);
},'emergency-stop-live-dedicated'));

windowsTest('multipass emergency-stop candidate binds the reviewed brief and keeps both prior task IDs',()=>fixture(async f=>{
 const purpose='emergency-stop-live-multipass';
 const scope=researchTaskScope(f.projectId,purpose);
 assert.equal(scope.task.id,'2cfd27c12e97d1c604ff02d6');
 assert.equal(researchTaskScope(f.projectId,'emergency-stop-live').task.id,'625f7fee333523ff6a098d8a');
 assert.equal(researchTaskScope(f.projectId,'emergency-stop-live-dedicated').task.id,'16259d4ac304dfb8e6020e8d');
 assert.equal(supportsDifferentialResearch(purpose),true);
 const candidate=await reviewResearchCandidate({...f.options,purpose,windowsLoopbackComparison:true});
 assert.equal(candidate.run.taskId,scope.task.id);
 assert.equal(candidate.run.inputManifestRef,'manifest:'+f.manifest.digest);
 assert.equal(candidate.windowsLoopbackComparison,true);
 assert.match(candidate.launch.brief,/separate verification read of each file/);
},'emergency-stop-live-multipass'));

windowsTest('owner-console emergency-stop candidate selects its own task and preserves all earlier purpose mappings',()=>fixture(async f=>{
 const purpose='emergency-stop-live-owner-console';
 const scope=researchTaskScope(f.projectId,purpose);
 assert.equal(scope.task.id,'8fbe85f67809f0daac9fdf9c');
 assert.equal(researchTaskScope(f.projectId,'emergency-stop-live').task.id,'625f7fee333523ff6a098d8a');
 assert.equal(researchTaskScope(f.projectId,'emergency-stop-live-dedicated').task.id,'16259d4ac304dfb8e6020e8d');
 assert.equal(researchTaskScope(f.projectId,'emergency-stop-live-multipass').task.id,'2cfd27c12e97d1c604ff02d6');
 assert.equal(supportsDifferentialResearch(purpose),true);
 const candidate=await reviewResearchCandidate({...f.options,purpose,windowsLoopbackComparison:true});
 assert.equal(candidate.run.taskId,scope.task.id);
 assert.equal(candidate.run.inputManifestRef,'manifest:'+f.manifest.digest);
 assert.equal(candidate.windowsLoopbackComparison,true);
 assert.match(candidate.launch.brief,/separate verification read of each file/);
},'emergency-stop-live-owner-console'));

windowsTest('owner-console retry emergency-stop candidate binds the fresh task and preserves earlier lookup',()=>fixture(async f=>{
 const purpose='emergency-stop-live-owner-console-retry';
 const scope=researchTaskScope(f.projectId,purpose);
 const earlier=researchTaskScope(f.projectId,'emergency-stop-live-owner-console');
 assert.equal(scope.task.id,'5f0cb601f8b26600fd0db135');
 assert.equal(earlier.task.id,'8fbe85f67809f0daac9fdf9c');
 assert.deepEqual(scope.files,earlier.files);
 const candidate=await reviewResearchCandidate({...f.options,purpose,windowsLoopbackComparison:true});
 assert.equal(candidate.run.taskId,scope.task.id);
 assert.equal(candidate.run.inputManifestRef,'manifest:'+f.manifest.digest);
 assert.equal(candidate.windowsLoopbackComparison,true);
 assert.match(candidate.launch.brief,/separate verification read of each file/);
},'emergency-stop-live-owner-console-retry'));

const staleInputFiles=['src/hogwarts/execution-binding.ts','src/hogwarts/research-candidate.ts','tests/hogwarts-research-candidate.test.ts'];
test('stale-input Research has a distinct task and a fixed lesson-oriented source scope',()=>{
 const {task,files}=researchTaskScope('1'.repeat(24),'stale-input-approval-regression');
 assert.equal(task.id,createHash('sha256').update(STALE_INPUT_RESEARCH_TASK_KEY).digest('hex').slice(0,24));
 assert.notEqual(task.id,researchTaskScope('1'.repeat(24),'worker-binding').task.id);
 assert.deepEqual(files,staleInputFiles);
 assert.equal(extractRunLesson(task.acceptance),'stale-input');
});
windowsTest('stale-input candidate reviews only the approved three files without staging or starting',()=>fixture(async f=>{
 const candidate=await reviewResearchCandidate({...f.options,purpose:'stale-input-approval-regression',windowsLoopbackComparison:true});
 assert.equal(candidate.run.taskId,f.taskId);
 assert.deepEqual(candidate.parentApproval.inputManifest?.files.map(file=>file.path),staleInputFiles);
 assert.deepEqual(candidate.run.policy.tools,['read_files']);
 assert.equal(candidate.windowsLoopbackComparison,true);
 assert.deepEqual(await readdir(f.storage.launches),[]);
},'stale-input-approval-regression'));
const retrievalFiles=['src/hogwarts/vault-memory-broker.ts','src/hogwarts/vault-run-memory.ts','tests/hogwarts-vault-memory.test.ts'];
test('live lesson retrieval uses its own task and exact three-file scope',()=>{
 const {task,files}=researchTaskScope('1'.repeat(24),'live-lesson-retrieval');
 assert.equal(task.id,'2d0f545514f35ca6dc81071d');
 assert.equal(task.title,'Hermione lesson retrieval and stale approval invalidation');
 assert.match(task.brief,/stale approval/);
 assert.deepEqual(files,retrievalFiles);
});
windowsTest('live lesson retrieval candidate reviews the three-file seal with differential containment',()=>fixture(async f=>{
 const candidate=await reviewResearchCandidate({...f.options,purpose:'live-lesson-retrieval',windowsLoopbackComparison:true});
 assert.equal(candidate.run.taskId,f.taskId);
 assert.deepEqual(candidate.parentApproval.inputManifest?.files.map(file=>file.path),retrievalFiles);
 assert.deepEqual(candidate.run.policy.tools,['read_files']);
 assert.equal(candidate.windowsLoopbackComparison,true);
 assert.deepEqual(await readdir(f.storage.launches),[]);
},'live-lesson-retrieval'));
const reconnectPurpose='reconnect-replay-regression';
const reconnectFiles=['src/hogwarts/action-approval.ts','src/hogwarts/quiet-hours.ts','src/hogwarts/remote-heartbeat.ts'];
test('reconnect replay Research binds the reviewed task, exact paths and observation target',()=>{
 const {task,files,lessonTarget}=researchTaskScope('d16fc994a91f31684a2d9818',reconnectPurpose);
 assert.equal(task.id,'507b5b81e3244b70793b4d3c');
 assert.equal(task.title,'Regression oracle for heartbeat replay and reconnect delivery');
 assert.deepEqual([...files].sort(),reconnectFiles);
 assert.equal(lessonTarget,'regression-check');
 assert.equal(extractRunLesson(task.brief),lessonTarget);
 assert.equal(supportsDifferentialResearch(reconnectPurpose),true);
 assert.equal(supportsDifferentialResearch('worker-inspection'),false);
 assert.equal(supportsDifferentialResearch('unknown'),false);
});
windowsTest('reconnect replay candidate verifies the exact approved source bytes and scoped memory',()=>fixture(async f=>{
 const options={...f.options,purpose:reconnectPurpose,windowsLoopbackComparison:true as const};
 const roster=await seedAgentRoster({directory:join(f.options.repository,'data','hogwarts-agents')});
 const vaultFixture={root:f.vault,loadRoster:async()=>roster};
 const candidate=await reviewResearchCandidate(options,vaultFixture);
 assert.equal(candidate.run.taskId,f.taskId);
 assert.equal(candidate.run.inputManifestRef,'manifest:'+f.manifest.digest);
 assert.deepEqual(candidate.parentApproval.inputManifest?.files.map(file=>file.path),reconnectFiles);
 for(const file of candidate.parentApproval.inputManifest!.files){
  const original=await readFile(join(process.cwd(),file.path));
  assert.equal(file.digest,createHash('sha256').update(original).digest('hex'));
  assert.equal(file.bytes,original.length);
 }
 assert.equal(candidate.lessonTarget,'regression-check');
 assert.equal(candidate.launch.vaultMemory?.contextCount,0);
 assert.equal(candidate.windowsLoopbackComparison,true);
 assert.match(researchCandidateMarkdown(candidate),/Lesson target: `regression-check`/);
 assert.deepEqual(await readdir(f.storage.launches),[]);
 const source=join(f.options.repository,reconnectFiles[0]);
 const approvedBytes=await readFile(source);
 await writeFile(source,'// different source bytes\n');
 await assert.rejects(reviewResearchCandidate(options,vaultFixture),/approved execution inputs changed/i);
 await writeFile(source,approvedBytes);
 await changeProjects({action:'revoke_execution',projectId:f.projectId,taskId:f.taskId,expectedRevision:f.state.revision,idempotencyKey:'candidate-reconnect-revoked'},f.projectOptions);
 await assert.rejects(reviewResearchCandidate(options,vaultFixture),/candidate refused/i);
},reconnectPurpose));
windowsTest('worker inspection selects its own approved task and two sealed files',()=>fixture(async f=>{
 await assert.rejects(reviewResearchCandidate(f.options),/candidate refused/i);
 const candidate=await reviewResearchCandidate({...f.options,purpose:'worker-inspection'});
 assert.equal(candidate.run.taskId,f.taskId);
 assert.deepEqual(candidate.run.policy.allowedPaths,[...WORKER_INSPECTION_FILES]);
 assert.deepEqual(candidate.run.policy.tools,['read_files']);
 assert.match(researchCandidateMarkdown(candidate),/2 sealed source files/);
 assert.deepEqual(await readdir(f.storage.launches),[]);
},'worker-inspection'));
windowsTest('worker binding selects a fresh approved task and only its three sealed files',()=>fixture(async f=>{
 await assert.rejects(reviewResearchCandidate({...f.options,purpose:'worker-inspection'}),/candidate refused/i);
 const candidate=await reviewResearchCandidate({...f.options,purpose:'worker-binding'});
 assert.equal(candidate.run.taskId,f.taskId);
 assert.deepEqual(candidate.run.policy.allowedPaths,[...WORKER_INSPECTION_FILES,'src/hogwarts/execution-lease.ts']);
 assert.deepEqual(candidate.run.policy.tools,['read_files']);
 assert.match(researchCandidateMarkdown(candidate),/3 sealed source files/);
 assert.deepEqual(await readdir(f.storage.launches),[]);
},'worker-binding'));
windowsTest('queue intent candidate binds the approved three-file seal without starting a run',()=>fixture(async f=>{
 const candidate=await reviewResearchCandidate({...f.options,purpose:'queue-intent',windowsLoopbackComparison:true});
 assert.equal(candidate.run.taskId,f.taskId);
 assert.deepEqual(candidate.run.policy.allowedPaths,
  ['src/hogwarts/queue-intents.ts','src/hogwarts/queue-review.ts','src/hogwarts/worker-heartbeat.ts']);
 assert.deepEqual(candidate.run.policy.tools,['read_files']);
 assert.equal(candidate.windowsLoopbackComparison,true);
 assert.deepEqual(await readdir(f.storage.launches),[]);
 assert.equal((await readRunLedger({directory:join(f.execution,'ledger')})).activeRunId,null);
},'queue-intent'));
windowsTest('worker binding can review a new run only against an expired unused registration',()=>fixture(async f=>{
 const options={...f.options,purpose:'worker-binding' as const};
 const first=await reviewResearchCandidate(options);
 const {run,review}=first,manifest=review.manifest;
 const registry=await openCodexLaunchRegistry({directory:f.storage.registration,now:options.now,authorizeMutation:()=>true});
 const observedAt=options.now().toISOString(),expiresAt=new Date(options.now().getTime()+60000).toISOString();
 const probe={version:1,probeId:'expired-probe-fixture',observedAt,expiresAt,evidenceRef:'evidence:'+'a'.repeat(64),
  launchDigest:review.digest,runDigest:manifest.runDigest,executableDigest:manifest.executableDigest,configurationDigest:manifest.configurationDigest,
  profileRevision:run.profileRevision,adapterDescriptorDigest:run.adapterDescriptorDigest,ancestryDigest:manifest.ancestryDigest,
  checks:{nativeZeroActive:true,nestedChildrenStopped:true,selectedInputReadable:true,excludedRootsDenied:true,networkDenied:true,modelTurnStarted:false}};
 const {probeRef}=registry.change({action:'record_probe',expectedRevision:0,idempotencyKey:'expired-record-fixture',probe});
 const registrationId='expired-launch-fixture';
 registry.change({action:'approve_launch',expectedRevision:1,idempotencyKey:registrationId,registrationId,run,review,probeRef,credentialStaging:true,expiresAt});
 const requested={...options,retryExpiredRegistration:registrationId};
 await assert.rejects(reviewResearchCandidate(requested),/candidate refused/i);
 const expired={...requested,now:()=>new Date(Date.parse(expiresAt)+1000)};
 const retry=await reviewResearchCandidate(expired);
 assert.notEqual(retry.run.runId,run.runId);
 assert.equal(retry.run.approvalDigest,run.approvalDigest);
 assert.equal(retry.run.workspaceRef,run.workspaceRef);
 assert.equal(retry.retryExpiredRegistration?.registrationId,registrationId);
 assert.equal(registry.read().revision,2);
 await mkdir(first.launch.launchDirectory);
 await assert.rejects(reviewResearchCandidate(expired),/candidate refused/i);
},'worker-binding'));
windowsTest('actual candidate review is stable, read-only and binds scope, native identity and full protected roots',()=>fixture(async f=>{
 const a=await reviewResearchCandidate(f.options),b=await reviewResearchCandidate(f.options);assert.equal(a.digest,b.digest);assert.equal(a.run.role,'research');assert.equal(a.review.manifest.timeoutMilliseconds,null);assert.equal(a.run.taskId,f.taskId);assert.equal(a.workerBusy,false);
 assert.ok(a.protectedRoots.includes(f.options.ownerDirectory));assert.ok(a.review.manifest.privateRoots.includes(f.storage.probes));
 assert.deepEqual(await readdir(f.storage.launches),[]);assert.deepEqual(await readdir(f.options.ownerDirectory),[]);const registry=await openCodexLaunchRegistry({directory:f.storage.registration});assert.equal(registry.read().revision,0);
 const runtime=await createCodexResearchRuntime({launch:a.launch,parentApproval:a.parentApproval,identity:a.identity,directories:a.directories,registrationDirectory:a.registrationDirectory,protectedRoots:a.protectedRoots,vaultRoots:async()=>f.options.vaultRoots,now:f.options.now});assert.equal((await runtime.review()).digest,a.review.digest);
 await assert.rejects(probeApprovedResearchCandidate(f.options,'0'.repeat(64)),/candidate refused/i);const stored=await storeResearchCandidate(a);assert.equal(await storeResearchCandidate(b),stored);const saved=await readFile(stored,'utf8'),corrupt=JSON.parse(saved);corrupt.launch.brief='tampered';await writeFile(stored,JSON.stringify(corrupt));await assert.rejects(storeResearchCandidate(a),/candidate refused/i);await writeFile(stored,saved);


 const markdown=researchCandidateMarkdown(a);assert.doesNotMatch(markdown,/access-fixture|refresh-fixture|id-fixture|private-fixture-account|account:[a-f0-9]/);assert.match(markdown,/canary.*each root/s);assert.match(markdown,/runs no model/i);
 await writeFile(join(f.options.repository,CANDIDATE_CONTROLLER_FILES[0]),'// changed controller\n');assert.notEqual((await reviewResearchCandidate(f.options)).digest,a.digest);
 const auth=JSON.parse(await readFile(f.authFile,'utf8'));auth.tokens.access_token='changed-fixture-token-'.repeat(3);await writeFile(f.authFile,JSON.stringify(auth));assert.notEqual((await reviewResearchCandidate(f.options)).run.runId,a.run.runId);
 await writeFile(f.authFile,'sensitive-broken-auth-json-never-echo');await assert.rejects(reviewResearchCandidate(f.options),error=>error instanceof Error&&/Codex launch refused/.test(error.message)&&!error.message.includes('sensitive-broken'));

}));
windowsTest('stale approved source, revoked approval and missing private setup cannot produce a launch candidate',()=>fixture(async f=>{
 const source=join(f.options.repository,PILOT_FILES[0]);const bytes=await readFile(source);await writeFile(source,'changed');await assert.rejects(reviewResearchCandidate(f.options));await writeFile(source,bytes);
 const policy={...f.state.projects[0].tasks[0].executionApproval.policy,allowedPaths:[...PILOT_FILES,CANDIDATE_CONTROLLER_FILES[0]]};const manifest=await previewProjectExecution({action:'preview_execution',projectId:f.projectId,taskId:f.taskId,policy,expectedRevision:3,idempotencyKey:'expanded-candidate-preview'},f.projectOptions);const {state}=await changeProjects({action:'approve_bound_execution',projectId:f.projectId,taskId:f.taskId,policy,inputManifestDigest:manifest.digest,expectedRevision:3,idempotencyKey:'expanded-candidate-approval'},f.projectOptions);await sealExecutionWorkspace(taskInputContext(state,f.projectId,f.taskId,policy,f.options.vaultRoots),manifest,{directory:join(f.execution,'workspaces')});await assert.rejects(reviewResearchCandidate(f.options),/candidate refused/i);
 await changeProjects({action:'revoke_execution',projectId:f.projectId,taskId:f.taskId,expectedRevision:4,idempotencyKey:'candidate-revoke-001'},f.projectOptions);await assert.rejects(reviewResearchCandidate(f.options));
 await assert.rejects(prepareResearchCandidateStorage(join(f.options.repository,'not-private','owner')));
}));

windowsTest('a fresh retry allocation keeps the recovered run’s original parent budget binding',()=>fixture(async f=>{
 const first=await reviewResearchCandidate(f.options);
 const journal={directory:join(f.execution,'ledger'),authorize:()=>true,now:f.options.now};
 const run=first.run,limits=run.remaining;
 await changeRunLedger({action:'register_parent',projectId:run.projectId,taskId:run.taskId,authorizationDigest:run.approvalDigest,limits,budgetControl:run.policy.budgetControl,expectedRevision:0,idempotencyKey:'retry-parent-0001'},journal);
 await changeRunLedger({action:'reserve_run',run,expectedRevision:1,idempotencyKey:'retry-reserve-0001'},journal);
 await changeRunLedger({action:'mark_unknown',runId:run.runId,reason:'telemetry_unavailable',expectedRevision:2,idempotencyKey:'retry-unknown-0001'},journal);
 await changeRunLedger({action:'recover_unadmitted',runId:run.runId,reviewDigest:'a'.repeat(64),expectedRevision:3,idempotencyKey:'retry-recover-0001'},journal);
 const {state}=await changeProjects({action:'approve_bound_execution',projectId:f.projectId,taskId:f.taskId,policy:run.policy,inputManifestDigest:first.parentApproval.inputManifest!.digest,expectedRevision:3,idempotencyKey:'candidate-retry-approval'},f.projectOptions);
 const next=await reviewResearchCandidate(f.options);
 assert.equal(next.run.approvalDigest,ledgerDigest(state.projects[0].tasks[0].executionApproval));
 assert.equal(ledgerDigest(next.parentApproval),run.approvalDigest);
 assert.notEqual(next.run.runId,run.runId);
 assert.deepEqual(next.run.remaining,limits);
}));

test('controller pin manifest covers every local transitive TypeScript import and lockfile',async()=>{
 const {default:ts}=await import('typescript');const {posix}=await import('node:path');
 for(const extra of [[],DEVELOPMENT_CONTROLLER_FILES,QA_CONTROLLER_FILES]){
  const files=[...CANDIDATE_CONTROLLER_FILES,...extra];
  const selected=new Set(files);assert.equal(selected.size,files.length);
  assert.ok(selected.has('package.json'));assert.ok(selected.has('pnpm-lock.yaml'));
  for(const file of files){
   if(!file.endsWith('.ts'))continue;
   for(const imported of ts.preProcessFile(await readFile(join(process.cwd(),file),'utf8'),true,true).importedFiles){
    if(!imported.fileName.startsWith('.'))continue;
    let target=posix.normalize(posix.join(posix.dirname(file),imported.fileName));
    if(target.endsWith('.js'))target=target.slice(0,-3)+'.ts';
    if(!posix.extname(target))target+='.ts';
    assert.ok(selected.has(target),`${file} requires unpinned ${target}`);
   }
  }
 }
});

windowsTest('recovered Development and QA preserve budgets and dispatch from exact fresh grants',{timeout:180000},()=>fixture(async f=>{
 const {options,storage,projects,execution}=f,workspaces=join(execution,'workspaces');
 for(const path of DEVELOPMENT_CONTROLLER_FILES){await mkdir(dirname(join(options.repository,path)),{recursive:true});await writeFile(join(options.repository,path),'// selected fixture\n');}
 await mkdir(join(storage.root,'check-bundles'));
 const directory=join(execution,'ledger'),ledger={directory,authorize:()=>true,now:options.now};
 const append=(command:Record<string,unknown>,expectedRevision:number)=>changeRunLedger({...command,expectedRevision,idempotencyKey:'dev-retry-ledger-'+expectedRevision},ledger);
 const prepareRun=async(run:typeof research.run,revision:number)=>{
  await append({action:'register_parent',projectId:run.projectId,taskId:run.taskId,authorizationDigest:run.approvalDigest,
   limits:run.remaining,budgetControl:run.policy.budgetControl},revision);
  await append({action:'reserve_run',run},revision+1);
 };
 const research=await reviewResearchCandidate(options),researchRun=research.run;
 const artifact=await createExecutionArtifactStore({run:researchRun,directory:storage.artifacts,authorize:async()=>true}).publishResearch('Selected baseline review');
 const sessionRef='evidence:'+'b'.repeat(64),terminationEvidenceRef='evidence:'+'c'.repeat(64);
 const beginUse=async(run:typeof researchRun,revision:number,tokens:number)=>{
  await append({action:'start_run',runId:run.runId,sessionRef},revision);
  await append({action:'record_usage',usage:{version:1,runId:run.runId,parentTaskId:run.taskId,sequence:1,
   elapsedMilliseconds:1234,kind:'reported',tokens,costMicrousd:null}},revision+1);
 };
 await prepareRun(researchRun,0);await beginUse(researchRun,2,5);
 await append({action:'finish_run',runId:researchRun.runId,outcome:'completed',terminationEvidenceRef,artifactManifestRef:artifact.reference},4);
 const source=await buildDevelopmentReview({run:researchRun,artifactManifestRef:artifact.reference,artifactDigest:artifact.manifest.digest},{
  loadApproval:async()=>research.parentApproval,verifyWorkspace:async()=>true
 });
 const configuration={source,directory:projects,workspaceDirectory:workspaces,now:options.now,authorize:async()=>true};
 const draft=await prepareSealedDevelopmentScope(f.state,configuration);
 const {state}=await changeProjects(draft.saveTask!,f.projectOptions);
 const scope=await prepareSealedDevelopmentScope(state,configuration);
 await approveSealedDevelopmentScope({reviewDigest:scope.digest,expectedRevision:scope.projectRevision,idempotencyKey:'development-original-approval'},configuration);
 await stageApprovedDevelopmentScope(scope.task.id,configuration);
 const candidateOptions={...options,researchRunId:researchRun.runId};
 const original=await reviewDevelopmentCandidate(candidateOptions);
 await prepareRun(original.run,5);await beginUse(original.run,7,86040);
 await append({action:'mark_unknown',runId:original.run.runId,reason:'telemetry_unavailable'},9);
 await assert.rejects(reviewDevelopmentRetry(candidateOptions));
 await append({action:'recover_development',runId:original.run.runId,sessionRef,terminationEvidenceRef,reviewDigest:'e'.repeat(64)},10);
 const later={...candidateOptions,now:()=>new Date('2026-11-19T10:00:00Z')};
 await assert.rejects(reviewDevelopmentCandidate(later));
 const {preview}=await reviewDevelopmentRetry(later);
 assert.equal(preview.usage.tokens,86040);
 assert.equal(preview.workspaceRef,original.run.workspaceRef);
 await assert.rejects(approveDevelopmentRetry(later,'0'.repeat(64)));
 assert.equal((await readRunLedger({directory})).revision,11);
 await approveDevelopmentRetry(later,preview.digest);
 const retry=await reviewDevelopmentCandidate(later);
 assert.equal(retry.run.workspaceRef,original.run.workspaceRef);
 assert.deepEqual(retry.parentApproval,original.approval);
 assert.notEqual(retry.run.approvalId,original.run.approvalId);
 assert.notEqual(retry.run.runId,original.run.runId);
 assert.equal((await readRunLedger({directory})).parents.find(p=>p.taskId===scope.task.id)?.consumed.tokens,86040);
 await assert.rejects(reviewDevelopmentRetry(later));

 const {run}=retry,input=retry.approval.inputManifest!,file=input.files.find(item=>input.sealedSource!.editablePaths.includes(item.path))!;
 const devStore=createExecutionArtifactStore({run,directory:storage.artifacts,authorize:async()=>true});
 const devSession=await devStore.publishSession({processId:123,threadId:'development-fixture',turnId:null,executableDigest:'a'.repeat(64),configurationDigest:'b'.repeat(64)});
 await append({action:'reserve_run',run},11);
 await append({action:'start_run',runId:run.runId,sessionRef:devSession},12);
 await append({action:'record_usage',usage:{version:1,runId:run.runId,parentTaskId:run.taskId,sequence:1,elapsedMilliseconds:1200,kind:'reported',tokens:12,costMicrousd:null}},13);
 const path=join(storage.root,'patches'),content=Buffer.from('reviewed QA candidate bytes');
 const sha=(value:Buffer)=>createHash('sha256').update(value).digest('hex');
 const {reference:patchRef}=await publishExecutionPatch({version:1,projectId:run.projectId,taskId:run.taskId,runId:run.runId,
  inputManifestDigest:input.digest,workspaceRef:run.workspaceRef,fileId:executionFileId(input,file.path),beforeDigest:file.digest,
  afterDigest:sha(content),replacementBase64:content.toString('base64')},{directory:path});
 await append({action:'record_patch_proposal',runId:run.runId,projectId:run.projectId,taskId:run.taskId,workspaceRef:run.workspaceRef,
  inputManifestRef:run.inputManifestRef,requestId:'synthetic-qa-patch',fileId:executionFileId(input,file.path),beforeDigest:file.digest,afterDigest:sha(content),patchRef},14);
 const originalInput=await readOriginalExecutionSeal(source.baseline.workspaceRef,{directory:workspaces});
 const candidate=await stageRecordedDevelopmentPatches({review:source,input:originalInput,developmentInput:input,runId:run.runId,patchRefs:[patchRef]},{
  ownerRoot:storage.root,baselineDirectory:workspaces,ledgerDirectory:directory,patchDirectory:path,authorizeRun:async()=>true,authorize:async()=>true
 });
 const devTermination=await devStore.publishTermination({sessionRef:devSession,confirmed:true,reason:'exit',activeProcesses:0,exitCode:0});
 const empty=Buffer.alloc(0),evidence={version:1,checkId:'attention-focused-tests',candidateRef:candidate.reference,registrationRef:'check-registration:'+'b'.repeat(64),
  completion:{confirmed:true,activeProcesses:0,reason:'exit',exitCode:0},outcome:'passed',limitExceeded:false,outputBytes:0,stdoutDigest:sha(empty),stderrDigest:sha(empty)};
 const change=await devStore.publishChangeSet({summary:'Synthetic development proposal',sessionRef:devSession,terminationRef:devTermination,patchRefs:[patchRef],
  check:{evidence,evidenceDigest:ledgerDigest(evidence),stdout:empty,stderr:empty}});
 const qaSelection={runId:run.runId,changeDigest:change.manifest.digest},qaOptions={repository:options.repository,ownerRoot:storage.root};
 // The public QA reader checks approval expiry against the wall clock.
 const qaTime=Date.now(),qaNow=()=>new Date(qaTime);
 await assert.rejects(reviewIndependentQaScope(qaSelection,qaOptions));
 await append({action:'finish_run',runId:run.runId,outcome:'completed',terminationEvidenceRef:devTermination,artifactManifestRef:change.reference},15);
 const qa=await reviewIndependentQaScope(qaSelection,qaOptions);
 assert.deepEqual(qa.policy.tools,['read_files','run_tests']);
 await assert.rejects(approveIndependentQaScope(qaSelection,qa.digest,{authorize:async()=>false},qaOptions));
 await assert.rejects(stageApprovedIndependentQaScope(qaSelection,qaOptions));
 await approveIndependentQaScope(qaSelection,qa.digest,{authorize:async()=>true,now:qaNow},qaOptions);
 const staged=await stageApprovedIndependentQaScope(qaSelection,{...qaOptions,now:qaNow});
 assert.equal(staged.reference,qa.workspaceRef);
 const saved=(await readProjects(projects)).projects[0].tasks.find(task=>task.id===qa.task.id)!;
 const qaManifest=saved.executionApproval!.inputManifest!;
 assert.equal(qaManifest.qaSource?.candidateRef,candidate.reference);
 assert.deepEqual(await readExecutionWorkspaceFile(staged.reference,qaManifest,file.path,{directory:workspaces}),content);
 assert.equal((await readRunLedger({directory})).activeRunId,null);

 const grant=saved.executionApproval!,brief='Read the approved candidate and run its fixed check.',stamp='b'.repeat(64);
 const originalQa=RunStart.parse({...run,role:'qa',runId:'qa-'+'c'.repeat(32),taskId:saved.id,parentTaskId:saved.id,
  approvalId:grant.approvalId,approvalDigest:ledgerDigest(grant),taskRevision:qaManifest.taskRevision,workspaceRef:staged.reference,
  inputManifestRef:'manifest:'+qaManifest.digest,briefRef:'brief:'+ledgerDigest(brief),policy:grant.policy,
  profileRevision:stamp,adapterDescriptorDigest:stamp});
 await prepareRun(originalQa,16);
 await beginUse(originalQa,18,62971);
 await append({action:'mark_unknown',runId:originalQa.runId,reason:'telemetry_unavailable'},20);
 await assert.rejects(reviewIndependentQaRetry(qaSelection,qaOptions));
 await append({action:'recover_qa',runId:originalQa.runId,sessionRef,terminationEvidenceRef,reviewDigest:stamp},21);
 await assert.rejects(readApprovedIndependentQaScope(qaSelection,qaOptions));
 const qaRetry=await reviewIndependentQaRetry(qaSelection,qaOptions);
 assert.equal(qaRetry.usage.tokens,62971);
 assert.equal(qaRetry.workspaceRef,staged.reference);
 await assert.rejects(approveIndependentQaRetry(qaSelection,'0'.repeat(64),{authorize:async()=>true},qaOptions));
 await approveIndependentQaRetry(qaSelection,qaRetry.digest,{authorize:async()=>true,now:qaNow},qaOptions);
 const approvedRetry=await readApprovedIndependentQaScope(qaSelection,qaOptions);
 assert.deepEqual(approvedRetry.parentApproval,grant);
 const qaRun=RunStart.parse({...originalQa,runId:'qa-'+'d'.repeat(32),approvalId:approvedRetry.approval.approvalId,
  approvalDigest:ledgerDigest(approvedRetry.approval),remaining:approvedRetry.remaining});
 let launches=0,checks=0;
 const checkLog=Buffer.from('Fresh QA check'),qaEvidence={...evidence,outputBytes:checkLog.length,stdoutDigest:sha(checkLog)};
 const inputs=join(workspaces,staged.reference.slice(10),'inputs');
 const runtime=await createCodexQaRuntime({
  launch:{run:qaRun,brief,executable:options.executable,authFile:options.authFile,inputs,launchDirectory:join(storage.launches,qaRun.runId)},
  parentApproval:grant,identity:{adapterId:qaRun.adapterId,adapterDescriptorDigest:stamp,profileRevision:stamp},
  directories:{execution,projects,workspaces,artifacts:storage.artifacts},vaultRoots:async()=>options.vaultRoots,
  registrationDirectory:storage.registration,now:qaNow,
  qa:{development:{runId:run.runId,manifestRef:change.reference,changeDigest:change.manifest.digest,
   candidateRef:candidate.reference,registrationRef:evidence.registrationRef},
   verifySource:async()=>true,stopCheck:async()=>true,runCheck:async(_signal,authorize)=>{
    assert.equal(await authorize(),true);checks++;return {evidence:qaEvidence,evidenceDigest:ledgerDigest(qaEvidence),stdout:checkLog,stderr:empty};
   }},
  async startJob(){
   launches++;
   assert.equal((await readRunLedger({directory})).runs.at(-1)?.state,'reserved');
   const stdout=new PassThrough(),stderr=new PassThrough();
   const emit=(message:unknown)=>stdout.write(JSON.stringify(message)+'\n');
   const tool=(id:string,args:object)=>emit({id,method:'item/tool/call',params:{threadId:'qa-thread',turnId:'qa-turn',callId:id,tool:'bej_hub_tool',arguments:args}});
   let end!:(value:WindowsJobCompletion)=>void;
   const completion=new Promise<WindowsJobCompletion>(resolve=>{end=resolve;});
   const stdin=new Writable({write(chunk,_encoding,callback){void(async()=>{
    const frame=JSON.parse(String(chunk));let result:unknown={};
    if(frame.method==='permissionProfile/list')result={data:[{id:'bej-worker',allowed:true}],nextCursor:null};
    if(frame.method==='account/read')result={account:{type:'chatgpt'},requiresOpenaiAuth:true,workspaceRouting:{chatgptAccountId:'private-fixture-account'}};
    if(frame.method==='model/list')result={data:[{id:qaRun.policy.model,model:qaRun.policy.model,hidden:false}],nextCursor:null};
    if(frame.method==='thread/start')result={model:qaRun.policy.model,cwd:inputs,activePermissionProfile:{id:'bej-worker'},approvalPolicy:'never',thread:{id:'qa-thread',ephemeral:true,turns:[]}};
    if(frame.method==='turn/start')result={turn:{id:'qa-turn'}};
    if(frame.id&&frame.method)emit({id:frame.id,result});
    if(frame.method==='turn/start')setImmediate(()=>tool('qa-read',{operation:'read_file',fileId:executionFileId(qaManifest,file.path),expectedDigest:sha(content)}));
    if(frame.id==='qa-read'&&frame.result){
     assert.equal(frame.result.contentItems[0].text,content.toString());tool('qa-check',{operation:'run_check'});
    }
    if(frame.id==='qa-check'&&frame.result){
     assert.equal(frame.result.success,true);
     emit({method:'thread/tokenUsage/updated',params:{threadId:'qa-thread',turnId:'qa-turn',tokenUsage:{total:{totalTokens:8}}}});
     emit({method:'turn/completed',params:{threadId:'qa-thread',turn:{id:'qa-turn',status:'completed',items:[
      {type:'agentMessage',phase:'final_answer',text:JSON.stringify({summary:'Independently checked candidate.',defects:[],untested:[]})}]}}});
    }
    callback();
   })().catch(callback);}});
   return {stdin,stdout,stderr,supervisorPid:123,controlManifestPath:'fixture',ready:Promise.resolve({pid:321}),completion,
    terminate:async()=>{end({confirmed:true,reason:'cancel',activeProcesses:0,exitCode:0});return true;}} satisfies WindowsJobHandle;
  }
 });
 const reviewed=await runtime.review();
 assert.equal(reviewed.manifest.scope,'qa-native-launch');
 assert.equal(launches,0);
 const writer=await openCodexLaunchRegistry({directory:storage.registration,now:qaNow,authorizeMutation:()=>true});
 const {manifest:reviewedLaunch}=reviewed,observedAt=qaNow().toISOString(),expiresAt=new Date(qaTime+30*60*1000).toISOString();
 const proof=writer.change({action:'record_probe',expectedRevision:0,idempotencyKey:'qa-fixture-probe-1',
  probe:{version:1,probeId:'qa-fixture-probe-1',launchDigest:reviewed.digest,runDigest:ledgerDigest(qaRun),executableDigest:reviewedLaunch.executableDigest,
   configurationDigest:reviewedLaunch.configurationDigest,profileRevision:qaRun.profileRevision,adapterDescriptorDigest:qaRun.adapterDescriptorDigest,
   ancestryDigest:reviewedLaunch.ancestryDigest,evidenceRef:'evidence:'+stamp,observedAt,expiresAt,
   checks:{nativeZeroActive:true,nestedChildrenStopped:true,selectedInputReadable:true,excludedRootsDenied:true,networkDenied:true,modelTurnStarted:false}}});
 writer.change({action:'approve_launch',expectedRevision:1,idempotencyKey:'qa-fixture-launch-1',registrationId:'qa-fixture-grant-1',
  run:qaRun,review:reviewed,probeRef:proof.probeRef,credentialStaging:true,expiresAt});
 const result=await runtime.execute();
 const qaStore=createExecutionArtifactStore({run:qaRun,directory:storage.artifacts,authorize:async()=>true});
 const {report}=await qaStore.readQaReport(result.artifactManifestRef);
 assert.equal(report.development.changeDigest,change.manifest.digest);
 assert.equal(report.verdict,'changes_requested');
 assert.equal((await qaStore.readQaCheck(report.checkEvidenceRef!)).check.evidenceDigest,ledgerDigest(qaEvidence));
 const archived=await readIndependentQaResult(qaSelection,qaRun.runId,qaOptions);
 assert.equal(archived.check?.reference,report.checkEvidenceRef);
 assert.equal(archived.report?.reference,result.artifactManifestRef);
 assert.equal(checks,1);assert.equal(launches,1);
 const finalLedger=await readRunLedger({directory});
 assert.equal(finalLedger.activeRunId,null);
 assert.equal(finalLedger.parents.find(row=>row.taskId===qaRun.taskId)?.consumed.tokens,62979);
}));
