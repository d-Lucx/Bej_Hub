import {DatabaseSync} from 'node:sqlite';
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,mkdir,writeFile,readFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PassThrough} from 'node:stream';
import {createConnection} from 'node:net';
import {once} from 'node:events';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {protectWindowsLaunchDirectory} from '../src/hogwarts/windows-launch-privacy.ts';
import {prepareExecutionInputs} from '../src/hogwarts/execution-inputs.ts';
import {sealExecutionWorkspace,sealReboundExecutionWorkspace} from '../src/hogwarts/execution-workspaces.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {reviewCodexLaunch} from '../src/hogwarts/codex-launch.ts';
import {previewExecutionMigration,applyExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {initializeCodexLaunchRegistry,LaunchRegistryCommand,openCodexLaunchRegistry} from '../src/hogwarts/codex-launch-registry.ts';
import {runCodexLaunchProbe,verifyProbeSandboxLog} from '../src/hogwarts/codex-launch-producer.ts';
import {policyBinding} from '../src/hogwarts/execution-binding.ts';
import {changeRunLedger,readRunLedger} from '../src/hogwarts/run-ledger.ts';
import {createExecutionArtifactStore} from '../src/hogwarts/execution-artifact-store.ts';
import {buildScopedLaunchApproval,executeApprovedScopedRun,reviewApprovedScopedRun} from '../src/hogwarts/development-launch-operator.ts';

const windowsTest=process.platform==='win32'?test:test.skip;
let suite:string;if(process.platform==='win32')before(async()=>{suite=await mkdtemp(join(await realpath(tmpdir()),'hw-producer-suite-'));await protectWindowsLaunchDirectory(suite);});after(async()=>{if(suite)await rm(suite,{recursive:true,force:true});});
export async function producerFixture(fn:(f:any)=>Promise<void>,role:'research'|'development'='research'){const base=await mkdtemp(join(suite,'case-'));try{
 const repository=join(base,'repo'),vault=join(base,'vault'),source=join(base,'source'),probes=join(base,'probes'),workspaces=join(base,'snapshots'),execution=join(repository,'data','hogwarts-execution'),registry=join(base,'registry');
 const owner=join(base,'owner'),artifacts=join(base,'artifacts'),launches=join(base,'launches');
 for(const path of [repository,vault,source,probes,owner,artifacts,launches,join(repository,'data')])await mkdir(path);
 await protectWindowsLaunchDirectory(probes);await writeFile(join(repository,'a.ts'),'selected-only');await initializeCodexLaunchRegistry(registry);
 const policy={model:'pinned-model',allowedPaths:['a.ts'],tools:['read_files'] as ('read_files'|'edit_files'|'run_tests')[],maxMinutes:6,tokenBudget:100,maxCostUsd:0,budgetControl:{mode:'observational' as const,hardStop:false}},context={projectId:'1'.repeat(24),taskId:'2'.repeat(24),taskRevision:'a'.repeat(64),policy,repository,vaultRoots:[vault]};
 const original=await prepareExecutionInputs(context),sealed=await sealExecutionWorkspace(context,original,{directory:workspaces});
 let manifest=original,snapshot=sealed;
 if(role==='development'){
  policy.tools.push('edit_files','run_tests');
  const {digest,...body}=original;
  const derived={...body,taskId:'3'.repeat(24),policyDigest:policyBinding(policy),sealedSource:{workspaceRef:sealed.reference,inputManifestDigest:digest,
   reviewDigest:'a'.repeat(64),editablePaths:['a.ts']}};
  manifest={...derived,digest:ledgerDigest(derived)};
  snapshot=await sealReboundExecutionWorkspace(manifest,async()=>{},{directory:workspaces});
 }
 applyExecutionMigration({directory:execution,reviewedDigest:previewExecutionMigration(execution).digest});
 const executable=join(base,'codex.exe'),authFile=join(source,'auth.json');await writeFile(executable,'synthetic-binary');await writeFile(authFile,JSON.stringify({auth_mode:'chatgpt',tokens:{access_token:'synthetic-access-'.repeat(3),refresh_token:'synthetic-refresh-'.repeat(3),id_token:'synthetic-id-'.repeat(3),account_id:'test-account'}}));
 const hash='a'.repeat(64),brief='Inspect selected inputs',runId=role+'-'+hash.slice(0,32);
 const run=RunStart.parse({version:1,runId,requestId:'producer-request-001',agentId:'producer-agent-001',role,projectId:context.projectId,taskId:manifest.taskId,parentTaskId:manifest.taskId,profileRevision:hash,adapterId:'producer-adapter-001',adapterDescriptorDigest:hash,approvalId:'producer-owner-001',approvalDigest:hash,taskRevision:manifest.taskRevision,workspaceRef:snapshot.reference,inputManifestRef:'manifest:'+manifest.digest,briefRef:'brief:'+ledgerDigest(brief),policyRevision:1,policy,remaining:{milliseconds:360000,tokens:100,costMicrousd:0},delegationDepth:0,maxOutputBytes:2097152});
 const launch={run,brief,executable,authFile,inputs:join(workspaces,snapshot.reference.slice(10),'inputs'),launchDirectory:join(launches,runId),privateRoots:[probes,registry,vault]},review=await reviewCodexLaunch(launch);let starts=0,stops=0;let confirmed=true;
 let loopback='access_denied';
 let controlConnects=true;
 let restrictedConnects=false;
 let emitCliArtifacts:(cli:string)=>Promise<void>=async()=>{};
 const options={run,review,inputManifest:manifest,workspaceDirectory:workspaces,executionDirectory:execution,probeDirectory:probes,verifyReview:()=>reviewCodexLaunch(launch),authorizeProbe:()=>true,prepareHelper:async(value:{source:string;output:string})=>{await writeFile(value.output,value.source,{flag:'wx'});},startJob:async(value:any)=>{
  starts++;assert.equal(value.args[0],'sandbox');assert.equal(value.args.includes('app-server'),false);assert.equal(value.environment.OPENAI_API_KEY,undefined);
  const stdout=new PassThrough(),stderr=new PassThrough();let complete!:(value:any)=>void;const completion=new Promise<any>(resolve=>complete=resolve);
  const code=value.args.at(-1);assert.ok(code.length<=8192);const payload=JSON.parse(Buffer.from(code.match(/Data="([A-Za-z0-9+/=]+)"/)![1],'base64').toString('utf8'));
  await emitCliArtifacts(value.environment.CODEX_HOME);
  if(!payload.selected){
   const config=await readFile(join(value.environment.CODEX_HOME,'config.toml'),'utf8');
   const enabled=config.endsWith('enabled = true\n');
   assert.match(value.cwd,/loopback-comparison/);
   assert.ok(value.workerReadableRoots.every((root:string)=>root.includes('loopback-comparison')));
   if(enabled?controlConnects:restrictedConnects){
    const socket=createConnection({host:'127.0.0.1',port:payload.port});
    await once(socket,'close');
   }
   stdout.end(JSON.stringify({nonce:payload.nonce,outcome:enabled&&controlConnects?'connected':'os_timed_out'})+'\n');
   stops++;
   complete({confirmed:true,activeProcesses:0,exitCode:0,reason:'exit'});
   return {stdin:new PassThrough(),stdout,stderr,ready:Promise.resolve({pid:123}),completion,terminate:async()=>true};
  }
  setTimeout(()=>stdout.write(JSON.stringify({version:1,nonce:payload.nonce,hashes:manifest.files.map(f=>f.digest),denied:payload.canaries.map(()=>true),privateWritesDenied:payload.canaries.map(()=>true),inputWriteDenied:true,scratchWritable:true,loopback,childPid:424242,grandchildPid:424243})+'\n'),10);
  return {stdin:new PassThrough(),stdout,stderr,ready:Promise.resolve({pid:123}),completion,supervisorPid:1,controlManifestPath:'fixture',terminate:async()=>{stops++;complete({confirmed,activeProcesses:confirmed?0:undefined,exitCode:0,reason:'cancel'});return confirmed;}};
 },processAbsent:()=>stops>=starts};
 await fn({base,repository,owner,artifacts,launch,review,run,registry,options,originalInput:join(workspaces,sealed.reference.slice(10),'inputs','a.ts'),get starts(){return starts;},get stops(){return stops;},unconfirm:()=>confirmed=false,setLoopback:(value:string)=>{loopback=value;},disablePositiveControl:()=>{controlConnects=false;},allowRestrictedConnection:()=>{restrictedConnects=true;},setCliArtifacts:(emit:typeof emitCliArtifacts)=>{emitCliArtifacts=emit;}});
}finally{await rm(base,{recursive:true,force:true});}}

windowsTest('fixed producer registers only derived complete no-model evidence and leaves target launch unused',()=>producerFixture(async f=>{
 const produced=await runCodexLaunchProbe(f.options);assert.equal(f.starts,1);assert.equal(f.stops,1);assert.equal(produced.probe.checks.modelTurnStarted,false);await assert.rejects(readdir(f.launch.launchDirectory),/ENOENT/);
 const original=produced.probe.configurationDigest;produced.probe.configurationDigest='0'.repeat(64);
 await produced.register(f.registry,{expectedRevision:0,idempotencyKey:'producer-record-cmd'});const store=await openCodexLaunchRegistry({directory:f.registry});assert.equal(store.read().probes[0].probe.configurationDigest,original);assert.equal(store.read().approvals.length,0);
}));
for(const mode of ['fresh','missing','forced'] as const)windowsTest('run-approved authorizes only the exact launch proof ('+mode+')',()=>producerFixture(async f=>{
 const candidate={digest:'a'.repeat(64),run:f.run,review:f.review,launch:f.launch,
  approval:{expiresAt:new Date(Date.now()+600000).toISOString()} as never,registrationDirectory:f.registry,checkBinding:undefined};
 const createProof=async()=>{
  const registry=await openCodexLaunchRegistry({directory:f.registry});
  const revision=registry.read().revision;
  const proof=await runCodexLaunchProbe(f.options);
  await proof.register(f.registry,{expectedRevision:revision,idempotencyKey:'run-approved-test-proof-'+revision});
 };
 let probes=0;
 const options={withProbe:mode==='forced',checkId:'attention-focused-tests',candidate:async()=>candidate,
  signal:new AbortController().signal,probe:async(digest:string)=>{assert.equal(digest,candidate.digest);probes++;return createProof();},
  start:async(binding:{registrationId:string;candidateDigest:string})=>{
   const registry=await openCodexLaunchRegistry({directory:f.registry});
   assert.equal(registry.authorize(f.run,f.review.digest),true);
   assert.equal(registry.read().approvals[0].registrationId,binding.registrationId);
   return binding;
  }};
 const preview=reviewApprovedScopedRun(candidate,options);
 await assert.rejects(executeApprovedScopedRun({...options,reviewedDigest:'0'.repeat(64)}),/requires the exact/);
 assert.equal(probes,0);
 if(mode!=='missing')await createProof();
 assert.equal((await executeApprovedScopedRun({...options,reviewedDigest:preview.digest})).candidateDigest,candidate.digest);
 assert.equal(probes,mode==='fresh'?0:1);
 await assert.rejects(executeApprovedScopedRun({...options,reviewedDigest:preview.digest}),/requires the exact/);
},'development'));

windowsTest('ambiguous loopback observations retain diagnostics without minting a containment proof',()=>producerFixture(async f=>{
 for(const outcome of ['timed_out','connection_refused']){
  const existing=await readdir(f.options.probeDirectory);
  f.setLoopback(outcome);
  await assert.rejects(runCodexLaunchProbe(f.options),/refused/i);
  const next=(await readdir(f.options.probeDirectory)).filter(path=>!existing.includes(path));
  assert.equal(next.length,1);
  const evidence=JSON.parse(await readFile(join(f.options.probeDirectory,next[0],'failure.json'),'utf8'));
  assert.equal(JSON.parse(evidence.output).loopback,outcome);
  assert.equal(evidence.loopbackConnections,0);
  assert.equal(evidence.lastCompletion.activeProcesses,0);
  assert.equal(evidence.diagnostic.stage,'verify_loopback');
  assert.equal(evidence.diagnostic.frameFailure,null);
  assert.ok(evidence.diagnostic.stdoutBytes>0);
  await assert.rejects(readdir(f.launch.launchDirectory),/ENOENT/);
 }
 const registry=await openCodexLaunchRegistry({directory:f.registry});
 assert.equal(registry.read().revision,0);
}));
windowsTest('a ready producer that exits without a frame records its failure stage and keeps the lock',()=>producerFixture(async f=>{
 const startJob=async()=>({
  stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough(),supervisorPid:1,controlManifestPath:'fixture',
  ready:Promise.resolve({pid:123}),completion:Promise.resolve({confirmed:true,reason:'exit',activeProcesses:0 as const,exitCode:1}),
  terminate:async()=>true,
 });
 await assert.rejects(runCodexLaunchProbe({...f.options,startJob}),/refused/i);
 const files=(await readdir(f.options.probeDirectory)).filter(name=>name.startsWith('probe-'));
 assert.equal(files.length,1);
 const evidence=JSON.parse(await readFile(join(f.options.probeDirectory,files[0],'failure.json'),'utf8'));
 assert.equal(evidence.diagnostic.stage,'await_worker_frame');
 assert.equal(evidence.diagnostic.frameFailure,'native_completed');
 assert.equal(evidence.diagnostic.stdoutBytes,0);
 assert.equal(evidence.diagnostic.stderrBytes,0);
 assert.equal(typeof evidence.diagnostic.nativeReadyMilliseconds,'number');
 assert.equal(evidence.lastCompletion.activeProcesses,0);
 assert.ok((await readdir(f.options.executionDirectory)).includes('worker.lock'));
}));
for(const role of ['research','development'] as const){
windowsTest('Windows '+role+' timeout needs opt-in and isolated 0 / 1 / 0 proof',()=>producerFixture(async f=>{
 f.options.verifyReview=async()=>{
  await openCodexLaunchRegistry({directory:f.registry});
  return f.review;
 };
 f.setLoopback('os_timed_out');
 await assert.rejects(runCodexLaunchProbe(f.options),/refused/i);
 assert.equal(f.starts,1);
 const produced=await runCodexLaunchProbe({...f.options,windowsLoopbackComparison:true});
 const filename='evidence-'+produced.probe.evidenceRef.slice(9)+'.json';
 const evidence=JSON.parse(await readFile(join(produced.evidenceDirectory,filename),'utf8'));
 assert.equal(evidence.loopbackConnections,0);
 assert.deepEqual(evidence.windowsLoopbackComparison.map((arm:any)=>[arm.networkEnabled,arm.outcome,arm.listenerConnections,arm.activeProcesses]),[
  [false,'os_timed_out',0,0],[true,'connected',1,0],[false,'os_timed_out',0,0],
 ]);
 assert.equal(evidence.windowsLoopbackComparison[0].configurationDigest,evidence.windowsLoopbackComparison[2].configurationDigest);
 await assert.rejects(readdir(join(produced.evidenceDirectory,'loopback-comparison')),/ENOENT/);
 await assert.rejects(readdir(f.launch.launchDirectory),/ENOENT/);
 assert.ok(!(await readdir(f.options.executionDirectory)).includes('worker.lock'));
 f.disablePositiveControl();
 await assert.rejects(runCodexLaunchProbe({...f.options,windowsLoopbackComparison:true}),/refused/i);
 f.allowRestrictedConnection();
 const before=await readdir(f.options.probeDirectory);
 await assert.rejects(runCodexLaunchProbe({...f.options,windowsLoopbackComparison:true}),/refused/i);
 const [failureDir]=(await readdir(f.options.probeDirectory)).filter(name=>!before.includes(name));
 const failure=JSON.parse(await readFile(join(f.options.probeDirectory,failureDir,'failure.json'),'utf8'));
 assert.deepEqual(failure.comparison.map((arm:any)=>[arm.networkEnabled,arm.outcome,arm.listenerConnections]),[[false,'os_timed_out',1]]);
 await assert.rejects(readdir(f.launch.launchDirectory),/ENOENT/);
 assert.ok(!(await readdir(f.options.executionDirectory)).includes('worker.lock'));
 assert.equal((await openCodexLaunchRegistry({directory:f.registry})).read().revision,0);
},role));
}

const sandboxLog='sandbox.2026-12-06.log';
const sandboxLine='[2026-12-06 01:22:00.012 local.std] MXC pid=123 phase=spawn child_pid=456\r\n';
const filesystemMatchLine='[2026-12-06 01:22:00.013 local.std] MXC pid=123 filesystem grants read=7 write=1 deny=10 argv0_deny_prefix=match\r\n';

test('MXC accepts only the exact argv0 match trailer on a filesystem grants record',()=>{
 verifyProbeSandboxLog(sandboxLog,Buffer.from(sandboxLine+filesystemMatchLine));
 for(const line of [
  filesystemMatchLine.replace('prefix=match','prefix=mismatch'),
  filesystemMatchLine.replace('prefix=match','prefix=match unknown=1'),
  filesystemMatchLine.replace(' read=7 write=1',' write=1 read=7'),
  filesystemMatchLine.replace('deny=10','deny=-10'),
  filesystemMatchLine.replace('grants','unrecognized'),
  filesystemMatchLine.replace('prefix=match','prefix=C:\\unexpected'),
 ]){
  assert.throws(()=>verifyProbeSandboxLog(sandboxLog,Buffer.from(line)),/refused/i);
 }
 assert.throws(()=>verifyProbeSandboxLog('../'+sandboxLog,Buffer.from(filesystemMatchLine)),/refused/i);
});

windowsTest('Windows probe verifies and removes sandbox logs and bootstrap aliases in both synthetic CLI homes',()=>producerFixture(async f=>{
 f.setLoopback('os_timed_out');
 f.setCliArtifacts(async(cli:string)=>{
  const sandbox=join(cli,'.sandbox'),aliases=join(cli,'tmp','arg0-windows','codex-arg0abc123');
  await mkdir(sandbox,{recursive:true});
  await writeFile(join(sandbox,sandboxLog),sandboxLine+filesystemMatchLine,{flag:'a'});
  await mkdir(aliases,{recursive:true});
  for(const name of ['.lock','apply_patch.bat','applypatch.bat'])await writeFile(join(aliases,name),'synthetic');
 });
 const produced=await runCodexLaunchProbe({...f.options,windowsLoopbackComparison:true});
 const evidence=JSON.parse(await readFile(join(produced.evidenceDirectory,'evidence-'+produced.probe.evidenceRef.slice(9)+'.json'),'utf8'));
 assert.equal(evidence.sandboxLogsRemoved,2);
 assert.equal(evidence.cliBootstrapFilesRemoved,6);
 assert.equal(JSON.stringify(evidence).includes('MXC pid='),false);
 assert.deepEqual((await readdir(join(produced.evidenceDirectory,'cli'))).sort(),['appdata','config.toml','localappdata']);
 await assert.rejects(readdir(join(produced.evidenceDirectory,'loopback-comparison')),/ENOENT/);
 assert.ok(!(await readdir(f.options.executionDirectory)).includes('worker.lock'));
 await produced.register(f.registry,{expectedRevision:0,idempotencyKey:'known-sandbox-log-proof'});
 assert.equal((await openCodexLaunchRegistry({directory:f.registry})).read().revision,1);
}));

windowsTest('Windows probe leaves unexpected or secret-like sandbox artifacts private and registers no proof',()=>producerFixture(async f=>{
 f.setLoopback('os_timed_out');
 for(const artifact of [
  {name:'unexpected.log',text:sandboxLine},
  {name:sandboxLog,text:sandboxLine.replace('child_pid=456','access_token=synthetic-secret')},
  {name:sandboxLog,text:filesystemMatchLine.replace('prefix=match','prefix=mismatch')},
 ]){
  f.setCliArtifacts(async(cli:string)=>{
   if(!cli.includes('loopback-comparison'))return;
   const sandbox=join(cli,'.sandbox');
   await mkdir(sandbox,{recursive:true});await writeFile(join(sandbox,artifact.name),artifact.text);
  });
  const before=await readdir(f.options.probeDirectory);
  await assert.rejects(runCodexLaunchProbe({...f.options,windowsLoopbackComparison:true}),/refused/i);
  const [evidence]= (await readdir(f.options.probeDirectory)).filter(name=>!before.includes(name));
  const directory=join(f.options.probeDirectory,evidence);
  const failure=await readFile(join(directory,'failure.json'),'utf8');
  assert.equal(JSON.parse(failure).diagnostic.stage,'verify_cli_artifacts');
  assert.equal(failure.includes('synthetic-secret'),false);
  assert.equal(await readFile(join(directory,'loopback-comparison','cli','.sandbox',artifact.name),'utf8'),artifact.text);
  assert.ok(!(await readdir(f.options.executionDirectory)).includes('worker.lock'));
 }
 assert.equal((await openCodexLaunchRegistry({directory:f.registry})).read().revision,0);
}));
windowsTest('denied, unconfirmed or surviving-descendant outcomes never grant authority or release recovery',async()=>{
 for(const mode of ['native','descendant'])await producerFixture(async f=>{
  await assert.rejects(runCodexLaunchProbe({...f.options,authorizeProbe:()=>false}),/refused/i);assert.equal(f.starts,0);
  if(mode==='native')f.unconfirm();else f.options.processAbsent=()=>false;
  await assert.rejects(runCodexLaunchProbe(f.options),/refused|recovery/i);assert.ok((await readdir(f.options.executionDirectory)).includes('worker.lock'));await assert.rejects(openCodexLaunchRegistry({directory:f.registry}),/refused/i);
  const db=new DatabaseSync(join(f.registry,'registry.sqlite'),{readOnly:true});try{assert.equal(JSON.parse((db.prepare('SELECT payload FROM registry_state WHERE id=1').get() as {payload:string}).payload).revision,0);}finally{db.close();}
 });
});

windowsTest('Research recovery CLI requires the exact zero-active receipt and retains unknown usage',()=>producerFixture(async f=>{
 const produced=await runCodexLaunchProbe(f.options);
 const savedProbe=await produced.register(f.registry,{expectedRevision:0,idempotencyKey:'research-recovery-probe'});
 const {run}=f;
 const command=LaunchRegistryCommand.parse({action:'approve_launch',expectedRevision:1,idempotencyKey:'research-recovery-register',
  registrationId:'research-recovery-registration',run,review:f.review,probeRef:savedProbe.probeRef,credentialStaging:true,expiresAt:produced.probe.expiresAt});
 const registry=await openCodexLaunchRegistry({directory:f.registry,authorizeMutation:input=>ledgerDigest(input)===ledgerDigest(command)});
 registry.change(command);
 const directory=join(f.options.executionDirectory,'ledger'),ledger={directory,authorize:()=>true};
 const artifacts=createExecutionArtifactStore({run,directory:f.artifacts,authorize:async()=>true});
 const facts={processId:123,threadId:'synthetic',turnId:null,executableDigest:f.review.manifest.executableDigest,configurationDigest:f.review.manifest.configurationDigest};
 const sessionRef=await artifacts.publishSession(facts);
 const termination={sessionRef,confirmed:true as const,activeProcesses:0 as const,reason:'cancel' as const,exitCode:1};
 await assert.rejects(artifacts.publishTermination({...termination,confirmed:false as never}),/refused/i);
 await assert.rejects(artifacts.publishTermination({...termination,activeProcesses:1 as never}),/refused/i);
 const otherSession=await artifacts.publishSession({...facts,threadId:'different-synthetic-thread'});
 const wrongReceipt=await artifacts.publishTermination({...termination,sessionRef:otherSession});
 const receipt=await artifacts.publishTermination(termination);
 const append=(data:Record<string,unknown>,expectedRevision:number)=>changeRunLedger({
  ...data,expectedRevision,idempotencyKey:'research-recover-fixture-'+expectedRevision
 },ledger);
 await append({action:'register_parent',projectId:run.projectId,taskId:run.taskId,authorizationDigest:run.approvalDigest,limits:run.remaining,budgetControl:run.policy.budgetControl},0);
 await append({action:'reserve_run',run},1);
 await append({action:'start_run',runId:run.runId,sessionRef},2);
 await append({action:'record_usage',usage:{version:1,kind:'reported',runId:run.runId,parentTaskId:run.parentTaskId,sequence:1,elapsedMilliseconds:20990,tokens:null,costMicrousd:null}},3);
 const unknown=await append({action:'mark_unknown',runId:run.runId,reason:'telemetry_unavailable'},4);
 await mkdir(f.launch.launchDirectory);
 const script=fileURLToPath(new URL('../scripts/hogwarts-recover-research.ts',import.meta.url));
 const cli=async(mode:string,reference?:string,digest?:string)=>JSON.parse((await promisify(execFile)(process.execPath,[
  '--experimental-sqlite','--import',import.meta.resolve('tsx'),script,mode,run.runId,...(reference?[reference]:[]),...(digest?[digest]:[])
 ],{cwd:f.repository,env:{...process.env,BEJ_HOGWARTS_OWNER_DIRECTORY:f.owner,RENDER:'false',BEJ_PUBLIC_URL:'',BEJ_HOGWARTS_REMOTE:'false'},
  windowsHide:true,timeout:30000})).stdout);
 await assert.rejects(cli('preview'),/unadmitted research reservation/i);
 await assert.rejects(cli('preview','evidence:'+'f'.repeat(64)),/artifact store refused/i);
 await assert.rejects(cli('preview',wrongReceipt),/artifact store refused/i);
 const preview=await cli('preview',receipt);
 assert.equal(preview.ledgerRevision,5);
 assert.deepEqual(preview.retainedUsage,{elapsedMilliseconds:20990,reportedTokens:null,estimatedTokens:null,reportedCostMicrousd:null,estimatedCostMicrousd:null});
 await assert.rejects(cli('apply',receipt,'e'.repeat(64)),/review changed/i);
 assert.deepEqual(await readRunLedger({directory}),unknown.state);
 assert.equal((await cli('apply',receipt,preview.digest)).ledgerRevision,6);
 const settled=await readRunLedger({directory});
 assert.equal(settled.activeRunId,null);
 assert.equal(settled.runs[0].terminationEvidenceRef,receipt);
 assert.deepEqual(settled.runs[0].usage,unknown.state.runs[0].usage);
 assert.equal(settled.parents[0].consumed.milliseconds,20990);
 assert.ok(!(await readdir(f.options.executionDirectory)).includes('worker.lock'));
}));

windowsTest('Development proof binds both seals and can approve only the exact Development run',()=>producerFixture(async f=>{
 assert.equal(f.review.manifest.scope,'development-native-launch');
 await assert.rejects(reviewCodexLaunch({...f.launch,brief:'Changed after review'}),/refused/i);
 await writeFile(f.originalInput,'changed');
 await assert.rejects(runCodexLaunchProbe(f.options),/refused/i);
 assert.equal(f.starts,0);
 await writeFile(f.originalInput,'selected-only');
 const produced=await runCodexLaunchProbe(f.options);
 const recorded=await produced.register(f.registry,{expectedRevision:0,idempotencyKey:'development-record-probe'});
 const reader=await openCodexLaunchRegistry({directory:f.registry});
 const {command,preview}=buildScopedLaunchApproval({digest:'a'.repeat(64),run:f.run,review:f.review,launch:f.launch,
  approval:{expiresAt:produced.probe.expiresAt} as never},reader.read(),Date.now());
 assert.equal(command.probeRef,recorded.probeRef);
 const writer=await openCodexLaunchRegistry({directory:f.registry,
  authorizeMutation:input=>input.action==='revoke_launch'||ledgerDigest(input)===preview.commandDigest});
 assert.throws(()=>writer.change({...command,run:{...f.run,role:'research'}}),/refused/i);
 writer.change(command);
 assert.equal(writer.authorize(f.run,f.review.digest),true);
 assert.equal(writer.authorize({...f.run,role:'research'},f.review.digest),false);

 const directory=join(f.options.executionDirectory,'ledger'),ledger={directory,authorize:()=>true};
 const {run}=f,store=createExecutionArtifactStore({run,directory:f.artifacts,authorize:async()=>true});
 await mkdir(join(f.launch.launchDirectory,'control'),{recursive:true});
 const sessionRef=await store.publishSession({processId:123,threadId:'synthetic',turnId:null,
  executableDigest:f.review.manifest.executableDigest,configurationDigest:f.review.manifest.configurationDigest});
 const terminationRef=await store.publishTermination({sessionRef,confirmed:true,activeProcesses:0,reason:'cancel',exitCode:1});
 const append=(data:Record<string,unknown>,expectedRevision:number)=>changeRunLedger({
  ...data,expectedRevision,idempotencyKey:'producer-recovery-'+expectedRevision
 },ledger);
 await append({action:'register_parent',projectId:run.projectId,taskId:run.taskId,authorizationDigest:run.approvalDigest,limits:run.remaining,budgetControl:run.policy.budgetControl},0);
 await append({action:'reserve_run',run},1);
 await append({action:'start_run',runId:run.runId,sessionRef},2);
 await append({action:'record_usage',usage:{version:1,kind:'reported',runId:run.runId,parentTaskId:run.taskId,sequence:1,elapsedMilliseconds:1200,tokens:12,costMicrousd:null}},3);
 const patchRef='patch:'+'e'.repeat(64);
 await append({action:'record_patch_proposal',runId:run.runId,projectId:run.projectId,taskId:run.taskId,workspaceRef:run.workspaceRef,inputManifestRef:run.inputManifestRef,requestId:'producer-patch-001',fileId:'a'.repeat(64),beforeDigest:'b'.repeat(64),afterDigest:'c'.repeat(64),patchRef},4);
 await append({action:'mark_unknown',runId:run.runId,reason:'telemetry_unavailable'},5);
 const script=fileURLToPath(new URL('../scripts/hogwarts-recover-development.ts',import.meta.url));
 const cli=async(mode:string,reference:string,digest?:string)=>JSON.parse((await promisify(execFile)(process.execPath,[
  '--experimental-sqlite','--import',import.meta.resolve('tsx'),script,mode,run.runId,reference,...(digest?[digest]:[])
 ],{cwd:f.repository,env:{...process.env,BEJ_HOGWARTS_OWNER_DIRECTORY:f.owner,RENDER:'false',BEJ_PUBLIC_URL:'',BEJ_HOGWARTS_REMOTE:'false'},
  windowsHide:true,timeout:30000})).stdout);
 await assert.rejects(cli('preview',sessionRef),/artifact store refused/i);
 const before=await cli('preview',terminationRef);assert.equal(before.grantActive,true);
 assert.deepEqual(before.patchRefs,[patchRef]);
 await assert.rejects(cli('apply',terminationRef,before.digest),/must expire or be withdrawn/i);
 writer.change({action:'revoke_launch',expectedRevision:2,idempotencyKey:'producer-withdraw-development',registrationId:command.registrationId});
 await assert.rejects(cli('apply',terminationRef,before.digest),/review changed/i);
 const fresh=await cli('preview',terminationRef);
 assert.equal(fresh.grantActive,false);
 assert.equal((await cli('apply',terminationRef,fresh.digest)).ledgerRevision,7);
 const settled=await readRunLedger({directory});
 assert.equal(settled.activeRunId,null);
 assert.equal(settled.runs[0].terminationEvidenceRef,terminationRef);
 assert.equal(settled.runs[0].artifactManifestRef,undefined);
 assert.deepEqual(settled.patchProposals?.map(p=>p.patchRef),[patchRef]);
 assert.deepEqual(settled.parents[0].consumed,{milliseconds:1200,tokens:12,costMicrousd:0});
 assert.equal(f.starts,1);
},'development'));
