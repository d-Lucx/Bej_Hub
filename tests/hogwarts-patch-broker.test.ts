import {createExecutionPatchPreparer} from '../src/hogwarts/execution-patch-broker.ts';
import {changeRunLedger,readRunLedger} from '../src/hogwarts/run-ledger.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {readExecutionPatch} from '../src/hogwarts/execution-patches.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,link,open,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {changeProjects,readProjects,previewProjectExecution} from '../src/hogwarts/projects.ts';
import {taskInputContext} from '../src/hogwarts/execution-binding.ts';
import {sealExecutionWorkspace} from '../src/hogwarts/execution-workspaces.ts';
import {createExecutionReadBroker,executionFileId} from '../src/hogwarts/execution-read-broker.ts';

const session='synthetic-session-secret-not-for-logs-001';
async function fixture(runFixture:(f:any)=>Promise<void>,runChange:Record<string,unknown>={}){
 const base=await mkdtemp(join(tmpdir(),'hw-read-broker-'));try{
 const repository=join(base,'repo'),vault=join(base,'vault'),directory=join(base,'projects'),workspaces=join(base,'snapshots');await mkdir(join(repository,'src'),{recursive:true});await mkdir(vault);await writeFile(join(repository,'src/a.ts'),'approved only');await writeFile(join(repository,'src/other.ts'),'other approved input');
 let clock=new Date('2026-11-16T18:00:00Z');const options={directory,now:()=>clock,vaultRoots:async()=>[vault]};
 let {state}=await changeProjects({action:'create_project',name:'Read broker',repository,expectedRevision:0,idempotencyKey:'read-project-key'},options);const projectId=state.projects[0].id;
 ({state}=await changeProjects({action:'create_task',projectId,title:'Scoped reading',brief:'Project files only',acceptance:'No disclosure outside scope',expectedRevision:1,idempotencyKey:'read-task-key'},options));const taskId=state.projects[0].tasks[0].id;
 const policy={model:'configured-model',allowedPaths:['src/a.ts','src/other.ts'],tools:['read_files','edit_files'],maxMinutes:1,tokenBudget:100,maxCostUsd:0};
 const manifest=await previewProjectExecution({action:'preview_execution',projectId,taskId,policy,expectedRevision:2,idempotencyKey:'read-preview-key'},options);
 ({state}=await changeProjects({action:'approve_bound_execution',projectId,taskId,policy,inputManifestDigest:manifest.digest,expectedRevision:2,idempotencyKey:'read-approval-key'},options));
 const receipt=await sealExecutionWorkspace(taskInputContext(state,projectId,taskId,state.projects[0].tasks[0].executionApproval!.policy,[vault]),manifest,{directory:workspaces});
 const grant={version:1,sessionId:'controller-session-001',runId:'controller-run-001',projectId,taskId,role:'development',state:'running',approvalId:'read-approval-key',grantRef:'capability:'+'a'.repeat(64),policyRevision:1,workspaceRef:receipt.reference,inputManifestDigest:manifest.digest,issuedAt:clock.toISOString(),expiresAt:'2026-11-16T18:05:00Z'};
 let current:any=grant,stateReads=0,authReads=0;
 const brokerDeps={authorizationDirectory:directory,workspaceDirectory:workspaces,resolveSession:async(token:string)=>{authReads++;return token===session?structuredClone(current):null;},loadProjects:async()=>{stateReads++;return readProjects(directory);},vaultRoots:async()=>[vault],now:()=>clock};
 const ledger=join(base,'ledger'),ledgerOptions={directory:ledger,authorize:()=>true,now:()=>clock};
 const run={version:1,runId:grant.runId,projectId,taskId,parentTaskId:taskId,requestId:'patch-run-request',agentId:'patch-agent-0001',role:'development',profileRevision:'3'.repeat(64),adapterId:'patch-adapter-001',adapterDescriptorDigest:'4'.repeat(64),approvalId:grant.approvalId,approvalDigest:ledgerDigest(state.projects[0].tasks[0].executionApproval),taskRevision:'6'.repeat(64),workspaceRef:grant.workspaceRef,inputManifestRef:'manifest:'+manifest.digest,briefRef:'brief:'+'9'.repeat(64),policyRevision:1,policy,remaining:{milliseconds:60000,tokens:100,costMicrousd:0},delegationDepth:0,maxOutputBytes:2097152};
 await changeRunLedger({action:'register_parent',projectId,taskId,authorizationDigest:'a'.repeat(64),limits:run.remaining,expectedRevision:0,idempotencyKey:'patch-parent-00001'},ledgerOptions);
 Object.assign(run,runChange);
 await changeRunLedger({action:'reserve_run',run,expectedRevision:1,idempotencyKey:'patch-reserve-0001'},ledgerOptions);
 await changeRunLedger({action:'start_run',runId:grant.runId,sessionRef:'evidence:'+'b'.repeat(64),expectedRevision:2,idempotencyKey:'patch-start-00001'},ledgerOptions);
 const broker=createExecutionReadBroker(brokerDeps);
 const request={version:1,projectId,taskId,runId:grant.runId,requestId:'controller-read-001',grantRef:grant.grantRef,policyRevision:1,operation:'read_file',fileId:executionFileId(manifest,'src/a.ts'),expectedDigest:manifest.files.find((f:any)=>f.path==='src/a.ts')!.digest};
 await runFixture({base,repository,vault,directory,workspaces,options,manifest,receipt,grant,broker,brokerDeps,request,projectId,taskId,state,ledger,ledgerOptions,run,get stateReads(){return stateReads;},get authReads(){return authReads;},setGrant:(v:any)=>current=v,setClock:(v:Date)=>clock=v});
 }finally{await rm(base,{recursive:true,force:true});}
}


const proposal=(f:any)=>({...f.request,operation:'prepare_patch',replacementBase64:Buffer.from('proposed replacement').toString('base64')});
const preparer=(f:any,deps={})=>createExecutionPatchPreparer({...f.brokerDeps,patchDirectory:join(f.base,'patches'),ledgerDirectory:f.ledger,...deps});
test('authenticated development creates private proposal and one durable receipt, never edits source or baseline',()=>fixture(async f=>{
 const request=proposal(f),broker=preparer(f),result=await broker.preparePatch(request,session);assert.equal(result.outcome,'proposed');
 assert.equal(await readFile(join(f.repository,'src/a.ts'),'utf8'),'approved only');assert.equal(await readFile(join(f.workspaces,f.receipt.reference.split(':')[1],'inputs/src/a.ts'),'utf8'),'approved only');
 const patch=await readExecutionPatch(result.patchRef,{directory:join(f.base,'patches')});assert.equal(patch.beforeDigest,f.request.expectedDigest);assert.equal(patch.replacementBase64,request.replacementBase64);
 const state=await readRunLedger({directory:f.ledger});assert.equal(state.patchProposals!.length,1);assert.equal(state.revision,4);assert.equal(state.runs[0].state,'running');assert.equal(state.parents[0].consumed.tokens,0);
 assert.deepEqual(await broker.preparePatch(request,session),result);assert.equal((await readRunLedger({directory:f.ledger})).revision,4);
 assert.equal((await broker.preparePatch({...request,replacementBase64:Buffer.from('conflict').toString('base64')},session)).outcome,'denied');assert.equal((await readRunLedger({directory:f.ledger})).revision,4);
 await writeFile(join(f.base,'patches',result.patchRef.slice(6)+'.json'),'corrupt private proposal');assert.equal((await broker.preparePatch(request,session)).outcome,'denied');assert.equal((await readRunLedger({directory:f.ledger})).revision,4);
}));
test('strict proposal request, stale bytes, grant and role denial never mint receipts',()=>fixture(async f=>{
 const broker=preparer(f),request=proposal(f);
 for(const change of [{path:'../private'},{workspaceRef:f.receipt.reference},{role:'development'},{expectedDigest:'0'.repeat(64)},{fileId:'0'.repeat(64)},{grantRef:'capability:'+'0'.repeat(64)},{operation:'apply_patch'},{replacementBase64:'cA'},{replacementBase64:Buffer.alloc(2097153).toString('base64')}])assert.equal((await broker.preparePatch({...request,...change},session)).outcome,'denied');
 for(const role of ['research','qa']){f.setGrant({...f.grant,role});assert.equal((await broker.preparePatch(request,session)).outcome,'denied');}
 f.setGrant(null);assert.equal((await broker.preparePatch(request,session)).outcome,'denied');assert.equal((await readRunLedger({directory:f.ledger})).revision,3);
}));
test('text edits require exactly one match, retain sealed bytes and survive a ledger update before final authorization',()=>fixture(async f=>{
 const request={...f.request,operation:'prepare_patch'};
 const invalid=await preparer(f).preparePatch({...request,edits:[{find:'absent',replace:'refused'}]},session);
 assert.deepEqual(invalid,{outcome:'denied',requestId:request.requestId,code:'edit_conflict'});
 const ambiguous=await preparer(f).preparePatch({...request,edits:[{find:'approved',replace:'approved approved'},{find:'approved',replace:'refused'}]},session);
 assert.deepEqual(ambiguous,invalid);
 let reads=0;
 const broker=preparer(f,{loadProjects:async()=>{
  if(++reads===2)await changeRunLedger({action:'record_usage',usage:{version:1,runId:f.run.runId,parentTaskId:f.taskId,
   sequence:1,elapsedMilliseconds:1,kind:'measured',tokens:1,costMicrousd:0},expectedRevision:3,idempotencyKey:'patch-sampled-during-stage'},f.ledgerOptions);
  return f.state;
 }});
 const result=await broker.preparePatch({...request,edits:[{find:'approved',replace:'proposed'},{find:' only',replace:''}]},session);
 assert.equal(result.outcome,'proposed');
 if(result.outcome!=='proposed')throw Error('A proposal was required.');
 const patch=await readExecutionPatch(result.patchRef,{directory:join(f.base,'patches')});
 assert.equal(Buffer.from(patch.replacementBase64,'base64').toString(),'proposed');
 assert.equal(await readFile(join(f.repository,'src/a.ts'),'utf8'),'approved only');
 assert.equal((await readRunLedger({directory:f.ledger})).patchProposals?.[0]?.commandRevision,4);
}));
test('missing owner read/edit tools, revocation and policy changes deny proposal authority',()=>fixture(async f=>{
 for(const tools of [['read_files'],['edit_files']]){const state=structuredClone(f.state);state.projects[0].tasks[0].executionApproval.policy.tools=tools;assert.equal((await preparer(f,{loadProjects:async()=>state}).preparePatch(proposal(f),session)).outcome,'denied');}
 await changeProjects({action:'revoke_execution',projectId:f.projectId,taskId:f.taskId,expectedRevision:3,idempotencyKey:'patch-revoke-key'},f.options);assert.equal((await preparer(f).preparePatch(proposal(f),session)).outcome,'denied');
}));
test('revocation during private publication retains orphan evidence but returns no reference or receipt',()=>fixture(async f=>{
 let lookup=0;const broker=preparer(f,{resolveSession:async()=>++lookup===1?f.grant:null});
 const result=await broker.preparePatch(proposal(f),session);assert.equal(result.outcome,'denied');assert.equal('patchRef' in result,false);
 assert.equal((await readRunLedger({directory:f.ledger})).revision,3);assert((await readdir(join(f.base,'patches'))).some((v:string)=>v.endsWith('.json')));
}));
test('wrong active ledger workspace/input/run or unknown state rejects a prepared object',()=>fixture(async f=>{
 await changeRunLedger({action:'mark_unknown',runId:f.grant.runId,reason:'supervision_lost',expectedRevision:3,idempotencyKey:'patch-unknown-001'},f.ledgerOptions);
 const result=await preparer(f).preparePatch(proposal(f),session);assert.equal(result.outcome,'denied');assert.equal('patchRef' in result,false);assert.equal((await readRunLedger({directory:f.ledger})).revision,4);
}));


test('individually valid but mismatched RunStart role, tools, input, workspace and approval cannot receive proposals',async()=>{
 for(const change of [{role:'research'},{role:'qa'},{workspaceRef:'workspace:'+'0'.repeat(64)},{inputManifestRef:'manifest:'+'0'.repeat(64)},{approvalDigest:'0'.repeat(64)},{policyRevision:2},{policy:{model:'configured-model',allowedPaths:['src/a.ts','src/other.ts'],tools:['read_files'],maxMinutes:1,tokenBudget:100,maxCostUsd:0}}])await fixture(async f=>{
  const result=await preparer(f).preparePatch(proposal(f),session);assert.equal(result.outcome,'denied');assert.equal('patchRef' in result,false);assert.equal((await readRunLedger({directory:f.ledger})).revision,3);
 },change);
});
test('changed approval at final validation and session revocation during actual staging sync deny without receipt',async context=>fixture(async f=>{
 const probe=await open(join(f.repository,'src/a.ts'),'r'),prototype=Object.getPrototypeOf(probe);await probe.close();const original=prototype.sync;let revoked=false;
 context.mock.method(prototype,'sync',async function(this:unknown,...args:unknown[]){const result=await Reflect.apply(original,this,args);revoked=true;f.setGrant(null);return result;});
 try{const result=await preparer(f).preparePatch(proposal(f),session);assert.equal(revoked,true);assert.equal(result.outcome,'denied');assert.equal('patchRef' in result,false);assert.equal((await readRunLedger({directory:f.ledger})).revision,3);}finally{context.mock.restoreAll();}
 f.setGrant(f.grant);let reads=0;
 const broker=preparer(f,{loadProjects:async()=>{const state=structuredClone(f.state);if(++reads>1)state.projects[0].tasks[0].executionApproval.state='revoked';return state;}});
 assert.equal((await broker.preparePatch({...proposal(f),requestId:'changed-approval-request'},session)).outcome,'denied');assert.equal((await readRunLedger({directory:f.ledger})).revision,3);
}));
test('proposal final grant identity and expiry changes deny after private preparation',()=>fixture(async f=>{
 for(const change of [{sessionId:'changed-session-001'},{role:'qa'},{grantRef:'capability:'+'0'.repeat(64)},{policyRevision:2},{expiresAt:'2026-11-16T18:04:00Z'}]){
  let calls=0;const broker=preparer(f,{resolveSession:async()=>++calls===1?f.grant:{...f.grant,...change}});const result=await broker.preparePatch(proposal(f),session);assert.equal(result.outcome,'denied');assert.equal('patchRef' in result,false);
 }
 assert.equal((await readRunLedger({directory:f.ledger})).revision,3);
}));

test('proposal preparation denies actual expiry and hosted mode without a durable receipt',()=>fixture(async f=>{
 let calls=0;const expired=preparer(f,{resolveSession:async()=>{if(++calls===2)f.setClock(new Date(f.grant.expiresAt));return f.grant;}});
 const result=await expired.preparePatch(proposal(f),session);assert.equal(result.outcome,'denied');assert.equal(result.code,'expired_grant');assert.equal('patchRef' in result,false);assert.equal((await readRunLedger({directory:f.ledger})).revision,3);
 const prior=process.env.BEJ_HOGWARTS_REMOTE;process.env.BEJ_HOGWARTS_REMOTE='true';let resolved=false;
 try{assert.equal((await preparer(f,{resolveSession:async()=>{resolved=true;return f.grant;}}).preparePatch(proposal(f),session)).outcome,'denied');assert.equal(resolved,false);}finally{if(prior===undefined)delete process.env.BEJ_HOGWARTS_REMOTE;else process.env.BEJ_HOGWARTS_REMOTE=prior;}
}));
