import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,link,open} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {changeProjects,readProjects,previewProjectExecution} from '../src/hogwarts/projects.ts';
import {taskInputContext} from '../src/hogwarts/execution-binding.ts';
import {sealExecutionWorkspace} from '../src/hogwarts/execution-workspaces.ts';
import {createExecutionReadBroker,executionFileId} from '../src/hogwarts/execution-read-broker.ts';

const session='synthetic-session-secret-not-for-logs-001';
async function fixture(run:(f:any)=>Promise<void>){
 const base=await mkdtemp(join(tmpdir(),'hw-read-broker-'));try{
 const repository=join(base,'repo'),vault=join(base,'vault'),directory=join(base,'projects'),workspaces=join(base,'snapshots');await mkdir(join(repository,'src'),{recursive:true});await mkdir(vault);await writeFile(join(repository,'src/a.ts'),'approved only');await writeFile(join(repository,'src/other.ts'),'other approved input');
 let clock=new Date('2026-11-16T18:00:00Z');const options={directory,now:()=>clock,vaultRoots:async()=>[vault]};
 let {state}=await changeProjects({action:'create_project',name:'Read broker',repository,expectedRevision:0,idempotencyKey:'read-project-key'},options);const projectId=state.projects[0].id;
 ({state}=await changeProjects({action:'create_task',projectId,title:'Scoped reading',brief:'Project files only',acceptance:'No disclosure outside scope',expectedRevision:1,idempotencyKey:'read-task-key'},options));const taskId=state.projects[0].tasks[0].id;
 const policy={model:'configured-model',allowedPaths:['src/a.ts','src/other.ts'],tools:['read_files'],maxMinutes:1,tokenBudget:100,maxCostUsd:0};
 const manifest=await previewProjectExecution({action:'preview_execution',projectId,taskId,policy,expectedRevision:2,idempotencyKey:'read-preview-key'},options);
 ({state}=await changeProjects({action:'approve_bound_execution',projectId,taskId,policy,inputManifestDigest:manifest.digest,expectedRevision:2,idempotencyKey:'read-approval-key'},options));
 const receipt=await sealExecutionWorkspace(taskInputContext(state,projectId,taskId,state.projects[0].tasks[0].executionApproval!.policy,[vault]),manifest,{directory:workspaces});
 const grant={version:1,sessionId:'controller-session-001',runId:'controller-run-001',projectId,taskId,role:'development',state:'running',approvalId:'read-approval-key',grantRef:'capability:'+'a'.repeat(64),policyRevision:1,workspaceRef:receipt.reference,inputManifestDigest:manifest.digest,issuedAt:clock.toISOString(),expiresAt:'2026-11-16T18:05:00Z'};
 let current:any=grant,stateReads=0,authReads=0;
 const brokerDeps={authorizationDirectory:directory,workspaceDirectory:workspaces,resolveSession:async(token:string)=>{authReads++;return token===session?structuredClone(current):null;},loadProjects:async()=>{stateReads++;return readProjects(directory);},vaultRoots:async()=>[vault],now:()=>clock};
 const broker=createExecutionReadBroker(brokerDeps);
 const request={version:1,projectId,taskId,runId:grant.runId,requestId:'controller-read-001',grantRef:grant.grantRef,policyRevision:1,operation:'read_file',fileId:executionFileId(manifest,'src/a.ts'),expectedDigest:manifest.files.find((f:any)=>f.path==='src/a.ts')!.digest};
 await run({base,repository,vault,directory,workspaces,options,manifest,receipt,grant,broker,brokerDeps,request,projectId,taskId,state,get stateReads(){return stateReads;},get authReads(){return authReads;},setGrant:(v:any)=>current=v,setClock:(v:Date)=>clock=v});
 }finally{await rm(base,{recursive:true,force:true});}
}

test('a controller-bound session receives only the requested approved snapshot file',()=>fixture(async f=>{
 const result=await f.broker.readFile(f.request,session);assert.equal(result.outcome,'succeeded');assert.equal(result.content.toString(),'approved only');assert.equal(result.digest,f.request.expectedDigest);assert.equal(result.requestId,f.request.requestId);
 assert.doesNotMatch(result.content.toString(),/other approved input/);assert(f.authReads>=2);assert(f.stateReads>=2);
 for(const role of ['research','qa']){f.setGrant({...f.grant,role});assert.equal((await f.broker.readFile({...f.request,requestId:'role-read-'+role},session)).outcome,'succeeded');}
}));

test('unknown, cross-run, stopped or forged sessions are denied before project/file reads',()=>fixture(async f=>{
 assert.equal((await f.broker.readFile(f.request,'unknown-session-token-with-enough-characters')).outcome,'denied');assert.equal(f.stateReads,0);
 for(const change of [{runId:'another-run-001'},{projectId:'0'.repeat(24)},{taskId:'0'.repeat(24)},{state:'stopped'},{role:'headmaster'}]){
  f.setGrant({...f.grant,...change});assert.equal((await f.broker.readFile(f.request,session)).outcome,'denied');
 }
 assert.equal(f.stateReads,0);
}));

test('worker-supplied paths, roles, roots and write/check operations cannot widen read scope',()=>fixture(async f=>{
 for(const change of [{path:'../private.md'},{role:'development'},{repository:f.base},{workspaceRef:f.receipt.reference},{operation:'apply_patch',patchRef:'patch:'+'0'.repeat(64)},{operation:'run_check',checkId:'arbitrary-check'}])assert.equal((await f.broker.readFile({...f.request,...change},session)).outcome,'denied');
 assert.equal(f.stateReads,0);
 const {fileId:_fileId,expectedDigest:_expectedDigest,...base}=f.request;
 assert.equal((await f.broker.readFile({...base,operation:'run_check',checkId:'registered-check-001'},session)).outcome,'denied');assert.equal(f.stateReads,0);
}));

test('wrong grant, revision, file and expected digest cannot read unrelated input',()=>fixture(async f=>{
 for(const change of [{grantRef:'capability:'+'0'.repeat(64)},{policyRevision:2},{fileId:'0'.repeat(64)},{expectedDigest:'0'.repeat(64)}])assert.equal((await f.broker.readFile({...f.request,...change},session)).outcome,'denied');
 assert.equal(executionFileId(f.manifest,'src/a.ts')===executionFileId(f.manifest,'src/other.ts'),false);
}));

test('expired grants, revoked approval and repeated reads are revalidated without cached content',()=>fixture(async f=>{
 assert.equal((await f.broker.readFile(f.request,session)).outcome,'succeeded');
 f.setClock(new Date('2026-11-16T18:05:00Z'));assert.equal((await f.broker.readFile(f.request,session)).outcome,'denied');f.setClock(new Date('2026-11-16T18:00:00Z'));
 await changeProjects({action:'revoke_execution',projectId:f.projectId,taskId:f.taskId,expectedRevision:3,idempotencyKey:'read-revoke-key'},f.options);
 const refused=await f.broker.readFile(f.request,session);assert.equal(refused.outcome,'denied');assert.equal('content' in refused,false);
 assert.doesNotMatch(JSON.stringify(refused),/synthetic-session|approved only|hw-read-broker/);
}));

test('changed source or corrupt/linked snapshot never releases bytes',()=>fixture(async f=>{
 await writeFile(join(f.repository,'src/a.ts'),'changed');assert.equal((await f.broker.readFile(f.request,session)).outcome,'denied');await writeFile(join(f.repository,'src/a.ts'),'approved only');
 const file=join(f.workspaces,f.receipt.reference.split(':')[1],'inputs/src/a.ts');await writeFile(file,'corrupt');assert.equal((await f.broker.readFile(f.request,session)).outcome,'denied');await writeFile(file,'approved only');
 await link(file,join(f.base,'linked-snapshot.ts'));assert.equal((await f.broker.readFile(f.request,session)).outcome,'denied');
}));

test('session revocation while the actual snapshot handle is read prevents content release',async context=>fixture(async f=>{
 const file=join(f.workspaces,f.receipt.reference.split(':')[1],'inputs/src/a.ts'),probe=await open(file,'r');const prototype=Object.getPrototypeOf(probe),inode=(await probe.stat()).ino;await probe.close();const original=prototype.read;let revoked=false;
 context.mock.method(prototype,'read',async function(this:{stat:()=>Promise<{ino:number}>},...args:unknown[]){const result=await Reflect.apply(original,this,args) as {bytesRead:number};if(!revoked&&result.bytesRead>0&&(await this.stat()).ino===inode){revoked=true;f.setGrant(null);}return result;});
 try{const result=await f.broker.readFile(f.request,session);assert.equal(revoked,true);assert.equal(result.outcome,'denied');assert.equal('content' in result,false);}finally{context.mock.restoreAll();}
}));

test('expiry and changed controller authority at the final lookup deny content release',()=>fixture(async f=>{
 for(const mode of ['expiry','changed']){
  let lookups=0;f.setClock(new Date('2026-11-16T18:00:00Z'));
  const broker=createExecutionReadBroker({...f.brokerDeps,resolveSession:async()=>{lookups++;if(lookups===2){if(mode==='expiry')f.setClock(new Date('2026-11-16T18:05:00Z'));else return {...f.grant,policyRevision:2};}return f.grant;}});
  const result=await broker.readFile(f.request,session);assert.equal(result.outcome,'denied');assert.equal('content' in result,false);
 }
}));

test('a later path replacement cannot substitute bytes after the verified snapshot handle read',()=>fixture(async f=>{
 let lookups=0;const file=join(f.workspaces,f.receipt.reference.split(':')[1],'inputs/src/a.ts');
 const broker=createExecutionReadBroker({...f.brokerDeps,resolveSession:async()=>{if(++lookups===2)await writeFile(file,'unapproved replacement');return f.grant;}});
 const result=await broker.readFile(f.request,session);assert.equal(result.outcome,'succeeded');if(result.outcome==='succeeded')assert.equal(result.content.toString(),'approved only');
 assert.equal((await broker.readFile(f.request,session)).outcome,'denied');
}));

test('unavailable controller authority is sanitized and malformed lifetimes cannot authorize a read',()=>fixture(async f=>{
 const unavailable=createExecutionReadBroker({...f.brokerDeps,resolveSession:async()=>{throw Error('PRIVATE '+f.base+' '+session);}});
 const result=await unavailable.readFile(f.request,session);assert.deepEqual(result,{outcome:'denied',requestId:f.request.requestId,code:'unavailable'});assert.equal(f.stateReads,0);
 for(const change of [{issuedAt:'2026-11-16T18:01:00Z'},{expiresAt:'2026-11-16T18:11:00Z'},{expiresAt:'2026-11-17T18:01:00Z'}]){f.setGrant({...f.grant,...change});assert.equal((await f.broker.readFile(f.request,session)).outcome,'denied');}
 assert.equal(f.stateReads,0);
}));

test('a mismatched project identity inside controller approval state cannot authorize the session',()=>fixture(async f=>{
 const state=structuredClone(f.state);state.projects[0].tasks[0].executionApproval.projectId='0'.repeat(24);
 const broker=createExecutionReadBroker({...f.brokerDeps,loadProjects:async()=>state});
 assert.equal((await broker.readFile(f.request,session)).outcome,'denied');
}));

test('hosted mode refuses the local read broker before authority lookup',()=>fixture(async f=>{
 const prior=process.env.BEJ_HOGWARTS_REMOTE;process.env.BEJ_HOGWARTS_REMOTE='true';
 try{assert.equal((await f.broker.readFile(f.request,session)).outcome,'denied');assert.equal(f.authReads,0);assert.equal(f.stateReads,0);}finally{if(prior===undefined)delete process.env.BEJ_HOGWARTS_REMOTE;else process.env.BEJ_HOGWARTS_REMOTE=prior;}
}));
