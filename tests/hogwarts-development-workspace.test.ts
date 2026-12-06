import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {prepareExecutionInputs,type ExecutionInputContext} from '../src/hogwarts/execution-inputs.ts';
import {sealExecutionWorkspace,verifyExecutionWorkspace} from '../src/hogwarts/execution-workspaces.ts';
import {protectWindowsLaunchDirectory} from '../src/hogwarts/windows-launch-privacy.ts';
import {readDevelopmentWorkspaceByReference,stageDevelopmentWorkspace,verifyDevelopmentWorkspace} from '../src/hogwarts/development-workspace.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import type {DevelopmentReview} from '../src/hogwarts/development-review.ts';
import {stageRecordedDevelopmentPatches} from '../src/hogwarts/development-patch-workspace.ts';
import {changeRunLedger} from '../src/hogwarts/run-ledger.ts';
import {publishExecutionPatch} from '../src/hogwarts/execution-patches.ts';
import {executionFileId} from '../src/hogwarts/execution-read-broker.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import {createDevelopmentCheckInputVerifier,publishDevelopmentCheckBundle,stageDevelopmentCheckRoot} from '../src/hogwarts/development-check-bundles.ts';
import {runRegisteredAttentionCheck} from '../src/hogwarts/development-check-runner.ts';
import {createDevelopmentWorkerCheck} from '../src/hogwarts/development-worker-check.ts';
import {prepareDevelopmentCheck} from '../src/hogwarts/development-checks.ts';
import {persistDevelopmentCheckRegistration,readDevelopmentCheckRegistration} from '../src/hogwarts/development-check-registration.ts';

const windowsTest=process.platform==='win32'?test:test.skip;

const sha=(content:Buffer|string)=>createHash('sha256').update(content).digest('hex');

windowsTest('saved check registrations survive reopen and fail closed on changed inputs or receipts',()=>fixture(async f=>{
 const digest='1'.repeat(64);
 const selection={checkId:'attention-focused-tests',candidateRef:'change-workspace:'+digest,reviewDigest:digest};
 const verifyInputs=async()=>({nodeDigest:digest,dependencyRef:'check-dependencies:'+digest,supportRef:'check-support:'+digest,
  files:['package.json','pnpm-lock.yaml'].map(path=>({path,digest}))});
 const opts={ownerRoot:f.options.ownerRoot,verifyInputs,authorize:async()=>true};
 const draft=await prepareDevelopmentCheck(selection,opts);
 await assert.rejects(persistDevelopmentCheckRegistration(selection,draft.digest,{...opts,authorize:async()=>false}));
 const saved=await persistDevelopmentCheckRegistration(selection,draft.digest,opts);
 assert.deepEqual(await readDevelopmentCheckRegistration(selection,saved.reference,opts),saved);
 assert.deepEqual(await persistDevelopmentCheckRegistration(selection,draft.digest,opts),saved);
 await assert.rejects(readDevelopmentCheckRegistration(selection,saved.reference,{...opts,verifyInputs:async()=>({...await verifyInputs(),nodeDigest:'2'.repeat(64)})}));
 await writeFile(join(opts.ownerRoot,'check-registrations',draft.digest+'.json'),'{}');
 await assert.rejects(readDevelopmentCheckRegistration(selection,saved.reference,opts));
 await assert.rejects(persistDevelopmentCheckRegistration(selection,draft.digest,opts));
}));
async function fixture(check:(fixture:Awaited<ReturnType<typeof setup>>)=>Promise<void>){
 const root=await mkdtemp(join(await realpath(tmpdir()),'bej-development-workspace-'));
 try{await protectWindowsLaunchDirectory(root);await check(await setup(root));}
 finally{await rm(root,{recursive:true,force:true});}
}
async function setup(root:string){
 const repository=join(root,'repo'),vault=join(root,'vault'),baselineDirectory=join(root,'sealed');
 await mkdir(join(repository,'src'),{recursive:true});await mkdir(vault);
 await writeFile(join(repository,'src','edit.ts'),'original editable bytes');
 await writeFile(join(repository,'src','view.ts'),'original read-only bytes');
 await writeFile(join(repository,'.env'),'unselected fixture');
 await writeFile(join(vault,'note.md'),'unselected personal fixture');
 const context:ExecutionInputContext={
  repository,vaultRoots:[vault],projectId:'1'.repeat(24),taskId:'2'.repeat(24),taskRevision:'3'.repeat(64),
  policy:{model:'fixture',allowedPaths:['src/edit.ts','src/view.ts'],tools:['read_files'],maxMinutes:1,tokenBudget:1,maxCostUsd:0}
 };
 const input=await prepareExecutionInputs(context);
 const sealed=await sealExecutionWorkspace(context,input,{directory:baselineDirectory});
 const body={
  version:1,kind:'development_input_review',projectId:context.projectId,
  baseline:{kind:'sealed_reproduction',workspaceRef:sealed.reference,inputManifestRef:'manifest:'+input.digest,
   files:input.files.map(({path,bytes,digest})=>({path,bytes,digest,access:path.endsWith('edit.ts')?'proposed-edit':'read'}))},
  readyToRun:false
 };
 const review={...body,digest:ledgerDigest(body)} as DevelopmentReview;
 return {repository,baselineDirectory,review,input,context,options:{ownerRoot:root,baselineDirectory}};
}

windowsTest('development workspace applies a bound copy and preserves the original source and sealed baseline',()=>fixture(async f=>{
 const replacement=Buffer.from('candidate edit');
 const options={...f.options,authorize:async(binding:{reviewDigest:string})=>binding.reviewDigest===f.review.digest};
 await writeFile(join(f.repository,'src','edit.ts'),'newer source outside the sealed baseline');
 const staged=await stageDevelopmentWorkspace({review:f.review,input:f.input,replacements:[{
  path:'src/edit.ts',beforeDigest:sha('original editable bytes'),content:replacement
 }]},options);
 assert.equal(await readFile(join(staged.filesDirectory,'src','edit.ts'),'utf8'),'candidate edit');
 assert.equal(await readFile(join(staged.filesDirectory,'src','view.ts'),'utf8'),'original read-only bytes');
 assert.deepEqual(await readdir(staged.filesDirectory),['src']);
 assert.equal(await readFile(join(f.repository,'src','edit.ts'),'utf8'),'newer source outside the sealed baseline');
 assert.equal(await verifyExecutionWorkspace(f.review.baseline.workspaceRef,f.input,{directory:f.baselineDirectory}),true);
 assert.equal((await verifyDevelopmentWorkspace(staged,options)).reference,staged.reference);
 assert.deepEqual(await readDevelopmentWorkspaceByReference(staged.reference,options),staged);
 await assert.rejects(readDevelopmentWorkspaceByReference('change-workspace:'+'0'.repeat(64),options),/workspace refused/i);
 await assert.rejects(readDevelopmentWorkspaceByReference(staged.reference,{...options,authorize:async()=>false}),/workspace refused/i);
 await writeFile(join(staged.filesDirectory,'src','view.ts'),'tampered');
 await assert.rejects(verifyDevelopmentWorkspace(staged,options),/workspace refused/i);
 await assert.rejects(readDevelopmentWorkspaceByReference(staged.reference,options),/workspace refused/i);
}));

windowsTest('unapproved, stale, out-of-scope and read-only edits cannot create a candidate',()=>fixture(async f=>{
 const content=Buffer.from('fixture edit'),authorized={...f.options,authorize:async()=>true};
 const empty={review:f.review,input:f.input,replacements:[]};
 await assert.rejects(stageDevelopmentWorkspace(empty,{...authorized,authorize:async()=>false}));
 for(const [path,beforeDigest] of [['../escape',sha('x')],['src/view.ts',sha('original read-only bytes')],['src/edit.ts',sha('stale')]]){
  await assert.rejects(stageDevelopmentWorkspace({...empty,replacements:[{path,beforeDigest,content}]},authorized),/workspace refused/i);
 }
 await assert.rejects(stageDevelopmentWorkspace({...empty,review:{...f.review,digest:'0'.repeat(64)}},authorized));
 assert.deepEqual(await readdir(join(f.options.ownerRoot,'change-workspaces')).catch(()=>[]),[]);
}));

windowsTest('only an exact journaled patch reaches a private development candidate',()=>fixture(async f=>{
 const context={...f.context,taskId:'4'.repeat(24),taskRevision:'5'.repeat(64),policy:{
  ...f.context.policy,tools:['read_files','edit_files','run_tests'] as const
 }};
 const developmentInput=await prepareExecutionInputs({...context,policy:{...context.policy,tools:[...context.policy.tools]}});
 const sealed=await sealExecutionWorkspace({...context,policy:{...context.policy,tools:[...context.policy.tools]}},developmentInput,{directory:f.baselineDirectory});
 const run=RunStart.parse({version:1,runId:'development-fixture-01',requestId:'development-request-01',agentId:'development-agent-01',
  projectId:context.projectId,taskId:context.taskId,parentTaskId:context.taskId,role:'development',
  profileRevision:'6'.repeat(64),adapterId:'development-adapter',adapterDescriptorDigest:'7'.repeat(64),
  approvalId:'development-approval',approvalDigest:'8'.repeat(64),taskRevision:context.taskRevision,
  workspaceRef:sealed.reference,inputManifestRef:'manifest:'+developmentInput.digest,briefRef:'brief:'+'9'.repeat(64),policyRevision:1,
  policy:context.policy,remaining:{milliseconds:60000,tokens:1,costMicrousd:0},delegationDepth:0,maxOutputBytes:2097152});
 const ledgerDirectory=join(f.options.ownerRoot,'ledger'),patchDirectory=join(f.options.ownerRoot,'patches');
 const write=(command:unknown)=>changeRunLedger(command,{directory:ledgerDirectory,authorize:()=>true});
 await write({action:'register_parent',projectId:run.projectId,taskId:run.taskId,authorizationDigest:run.approvalDigest,limits:run.remaining,expectedRevision:0,idempotencyKey:'development-parent-01'});
 await write({action:'reserve_run',run,expectedRevision:1,idempotencyKey:'development-reserve-01'});
 await write({action:'start_run',runId:run.runId,sessionRef:'evidence:'+'1'.repeat(64),expectedRevision:2,idempotencyKey:'development-start-01'});
 const input=developmentInput.files.find(entry=>entry.path==='src/edit.ts')!;
 const fileId=executionFileId(developmentInput,input.path),content=Buffer.from('journaled candidate');
 const expected={runId:run.runId,projectId:run.projectId,taskId:run.taskId,workspaceRef:run.workspaceRef,fileId,beforeDigest:input.digest,afterDigest:sha(content)};
 const {reference:patchRef}=await publishExecutionPatch({version:1,...expected,inputManifestDigest:developmentInput.digest,replacementBase64:content.toString('base64')},{directory:patchDirectory});
 const request={review:f.review,input:f.input,developmentInput,runId:run.runId,patchRefs:[patchRef]};
 const options={...f.options,patchDirectory,ledgerDirectory,authorizeRun:async()=>true,authorize:async()=>true};
 await assert.rejects(stageRecordedDevelopmentPatches(request,options),/patch workspace refused/i);
 await write({action:'record_patch_proposal',...expected,patchRef,inputManifestRef:run.inputManifestRef,requestId:'development-patch-01',expectedRevision:3,idempotencyKey:'development-proposal-01'});
 await assert.rejects(stageRecordedDevelopmentPatches({...request,patchRefs:[patchRef,patchRef]},options));
 await assert.rejects(stageRecordedDevelopmentPatches(request,{...options,authorizeRun:async()=>false}));
 await assert.rejects(stageRecordedDevelopmentPatches(request,{...options,authorize:async()=>false}));
 const staged=await stageRecordedDevelopmentPatches(request,options);
 assert.deepEqual(staged.revision.patchSource?.patches,[{requestId:'development-patch-01',patchRef}]);
 assert.equal(staged.revision.patchSource?.runDigest,ledgerDigest(run));
 assert.equal(await readFile(join(staged.filesDirectory,'src','edit.ts'),'utf8'),'journaled candidate');
 assert.equal(await readFile(join(f.repository,'src','edit.ts'),'utf8'),'original editable bytes');
 const source=join(f.options.ownerRoot,'check-inputs');
 await mkdir(join(source,'runtime'),{recursive:true});
 await mkdir(join(source,'node_modules','zod'),{recursive:true});
 const checkInputs={'package.json':'{}','pnpm-lock.yaml':'fixture lock','runtime/node.exe':'fixture Node','node_modules/zod/index.js':'export {};'};
 for(const [path,bytes] of Object.entries(checkInputs))await writeFile(join(source,path),bytes);
 const files=(paths:(keyof typeof checkInputs)[])=>paths.map(path=>({path,bytes:Buffer.byteLength(checkInputs[path]),digest:sha(checkInputs[path])}));
 const bundleOptions={ownerRoot:f.options.ownerRoot,authorize:async()=>true};
 const support=await publishDevelopmentCheckBundle(source,{kind:'check-support',files:files(['package.json','pnpm-lock.yaml'])},bundleOptions);
 const dependencies=await publishDevelopmentCheckBundle(source,{kind:'check-dependencies',files:files(['runtime/node.exe','node_modules/zod/index.js'])},bundleOptions);
 const check=createDevelopmentWorkerCheck({
  run,sessionRef:'evidence:'+'1'.repeat(64),fence:1,ledgerDirectory,signal:new AbortController().signal,
  source:{review:f.review,input:f.input,developmentInput},scope:{...f.options,patchDirectory,authorize:async()=>true},
  supportRef:support.reference,dependencyRef:dependencies.reference,launcher:process.execPath,
  authorizeRun:async()=>true,authorizeRegistration:async()=>true
 });
 const review=await check.prepare([patchRef]);
 assert.equal(review.inputs.nodeDigest,sha(checkInputs['runtime/node.exe']));
 assert.deepEqual(await check.prepare([patchRef]),review);
 await assert.rejects(check.execute('check-registration:'+review.digest),/receipt/i);
 assert.equal(await check.terminate(),true);
 await write({action:'mark_unknown',runId:run.runId,reason:'termination_unconfirmed',expectedRevision:4,idempotencyKey:'development-stop-01'});
 await assert.rejects(stageRecordedDevelopmentPatches(request,options));
}));

windowsTest('fixed checks resolve a candidate and both exact private bundles, refusing altered or overlapping inputs',()=>fixture(async f=>{
 const authority=async()=>true;
 const candidate=await stageDevelopmentWorkspace({review:f.review,input:f.input,replacements:[]},{...f.options,authorize:authority});
 const source=join(f.options.ownerRoot,'incoming');
 await mkdir(join(source,'runtime'),{recursive:true});
 await mkdir(join(source,'node_modules','zod'),{recursive:true});
 await mkdir(join(source,'src'),{recursive:true});
 const content:Record<string,string>={'package.json':'{}','pnpm-lock.yaml':'fixture lock','runtime/node.exe':'fixture Node',
  'node_modules/zod/index.js':'export {};','src/edit.ts':'overlapping fixture'};
 for(const [path,bytes] of Object.entries(content))await writeFile(join(source,path),bytes);
 await writeFile(join(source,'.env'),'unselected fixture');
 const inventory=(paths:string[])=>paths.map(path=>({path,bytes:Buffer.byteLength(content[path]),digest:sha(content[path])}));
 const support={kind:'check-support',files:inventory(['package.json','pnpm-lock.yaml'])} as const;
 const deps={kind:'check-dependencies',files:inventory(['runtime/node.exe','node_modules/zod/index.js'])} as const;
 const ownerRoot=f.options.ownerRoot;
 const approved={ownerRoot,authorize:authority};
 await assert.rejects(publishDevelopmentCheckBundle(source,support,{ownerRoot,authorize:async()=>false}));
 const saved=await publishDevelopmentCheckBundle(source,support,approved);
 const tools=await publishDevelopmentCheckBundle(source,deps,approved);
 const selection={checkId:'attention-focused-tests',candidateRef:candidate.reference,reviewDigest:f.review.digest};
 const verifier=()=>createDevelopmentCheckInputVerifier({candidate,supportRef:saved.reference,dependencyRef:tools.reference},{...f.options,authorize:authority});
 const result=await prepareDevelopmentCheck(selection,{verifyInputs:verifier()});
 assert.equal(result.inputs.nodeDigest,sha('fixture Node'));
 assert.equal(result.runnable,false);
 assert.deepEqual((await readdir(saved.filesDirectory)).sort(),['package.json','pnpm-lock.yaml']);
 await assert.rejects(publishDevelopmentCheckBundle(source,{...support,files:[...support.files,
  {path:'.env',bytes:Buffer.byteLength('unselected fixture'),digest:sha('unselected fixture')}
 ]},approved));
 await assert.rejects(prepareDevelopmentCheck({...selection,candidateRef:'change-workspace:'+'0'.repeat(64)},{verifyInputs:verifier()}));
 const overlapping=await publishDevelopmentCheckBundle(source,{...support,files:inventory(['package.json','pnpm-lock.yaml','src/edit.ts'])},approved);
 await assert.rejects(prepareDevelopmentCheck(selection,{verifyInputs:createDevelopmentCheckInputVerifier(
  {candidate,supportRef:overlapping.reference,dependencyRef:tools.reference},{...f.options,authorize:authority}
 )}));
 const registrationRef='check-registration:'+result.digest;
 const request={selection,registrationRef,candidate,supportRef:saved.reference,dependencyRef:tools.reference};
 const stageOptions={...f.options,authorize:authority,authorizeCheck:authority};
 await assert.rejects(stageDevelopmentCheckRoot(request,stageOptions));
 const approvedResult=await persistDevelopmentCheckRegistration(selection,result.digest,{...approved,verifyInputs:verifier()});
 assert.equal(approvedResult.reference,registrationRef);
 await assert.rejects(stageDevelopmentCheckRoot(request,{...stageOptions,authorizeCheck:async()=>false}));
 assert.equal((await readdir(ownerRoot)).some(name=>name.startsWith('check-root-')),false);
 const staged=await stageDevelopmentCheckRoot(request,stageOptions);
 assert.equal(staged.registrationRef,registrationRef);
 assert.deepEqual(staged.review,result);
 assert.equal(staged.runnable,false);
 assert.deepEqual((await readdir(staged.root)).sort(),['node_modules','package.json','pnpm-lock.yaml','runtime','src']);
 assert.deepEqual(staged.files.map(file=>file.path).sort(),[
  'node_modules/zod/index.js','package.json','pnpm-lock.yaml','runtime/node.exe','src/edit.ts','src/view.ts'
 ]);
 for(const file of staged.files)assert.equal(sha(await readFile(join(staged.root,file.path))),file.digest);
 await writeFile(join(staged.root,'src','edit.ts'),'changed staging copy');
 assert.equal(await readFile(join(candidate.filesDirectory,'src','edit.ts'),'utf8'),'original editable bytes');
 await assert.rejects(stageDevelopmentCheckRoot(request,{...stageOptions,authorizeCheck:async()=>{
  const roots=(await readdir(ownerRoot)).filter(name=>name.startsWith('check-root-'));
  return roots.length===1;
 }}));
 const {selection:checked,...registered}=request;
 await assert.rejects(runRegisteredAttentionCheck({...registered,candidateRef:checked.candidateRef,reviewDigest:checked.reviewDigest},{
  ...stageOptions,launcher:process.execPath,signal:new AbortController().signal,authorizeExecution:()=>false
 }),/Current authority to execute/);
 assert.equal((await readdir(ownerRoot)).some(name=>name.startsWith('check-control-')),false);
 await writeFile(join(tools.filesDirectory,'runtime','node.exe'),'altered Node');
 await assert.rejects(prepareDevelopmentCheck(selection,{verifyInputs:verifier()}));
 await assert.rejects(stageDevelopmentCheckRoot(request,stageOptions));
}));
