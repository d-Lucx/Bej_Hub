import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {changeProjects,readProjects,previewProjectExecution} from '../src/hogwarts/projects.ts';
import {executionReadiness} from '../src/hogwarts/execution-policy.ts';
import {createProjectHandlers} from '../src/hogwarts/project-handler.ts';
import {verifyTaskExecution} from '../src/hogwarts/execution-binding.ts';
const policy={model:'owner-model',allowedPaths:['src/a.ts'],tools:['read_files'] as const,maxMinutes:1,tokenBudget:100,maxCostUsd:0};
const at=new Date('2026-11-16T18:00:00Z');
async function fixture(run:(f:any)=>Promise<void>){
 const base=await mkdtemp(join(tmpdir(),'hw-bound-'));try{
 const repository=join(base,'repo'),vault=join(base,'vault'),directory=join(base,'journal');await mkdir(join(repository,'src'),{recursive:true});await mkdir(vault);await writeFile(join(repository,'src/a.ts'),'safe project code');
 const options={directory,now:()=>at,vaultRoots:async()=>[vault]};
 let {state}=await changeProjects({action:'create_project',name:'Bound project',repository,expectedRevision:0,idempotencyKey:'bound-project-key'},options);const projectId=state.projects[0].id;
 ({state}=await changeProjects({action:'create_task',projectId,title:'Bound task',brief:'Project context only',acceptance:'Verify scope',expectedRevision:1,idempotencyKey:'bound-task-key'},options));
 const taskId=state.projects[0].tasks[0].id,preview={action:'preview_execution',projectId,taskId,policy,expectedRevision:2,idempotencyKey:'bound-preview-key'};
 await run({base,repository,vault,directory,options,projectId,taskId,preview});
 }finally{await rm(base,{recursive:true,force:true});}
}
test('owner-reviewed inputs persist atomically with the approval and exact retry does not reread files',()=>fixture(async f=>{
 const manifest=await previewProjectExecution(f.preview,f.options);assert.equal((await readProjects(f.directory)).revision,2);
 const command={...f.preview,action:'approve_bound_execution',inputManifestDigest:manifest.digest,idempotencyKey:'bound-approval-key'};
 const {state}=await changeProjects(command,f.options);const grant=state.projects[0].tasks[0].executionApproval!;
 assert.equal(grant.version,2);assert.deepEqual(grant.inputManifest,manifest);assert.deepEqual(await readProjects(f.directory),state);
 await rm(join(f.repository,'src/a.ts'));assert.equal((await changeProjects(command,{...f.options,vaultRoots:async()=>{throw Error('must not reread');}})).replayed,true);
 assert.equal((await readdir(f.directory)).filter((n:string)=>n.endsWith('.json')).length,3);
}));
test('changed file, policy, task revision and client supplied authority cannot approve an older preview',()=>fixture(async f=>{
 const manifest=await previewProjectExecution(f.preview,f.options),command={...f.preview,action:'approve_bound_execution',inputManifestDigest:manifest.digest,idempotencyKey:'bound-approval-key'};
 await writeFile(join(f.repository,'src/a.ts'),'changed');await assert.rejects(changeProjects(command,f.options),/preview|changed|scope/i);
 await writeFile(join(f.repository,'src/a.ts'),'safe project code');await assert.rejects(changeProjects({...command,policy:{...policy,tokenBudget:101}},f.options));
 await assert.rejects(changeProjects({...command,inputManifest:manifest},f.options));await assert.rejects(changeProjects({...command,vaultRoots:[f.vault]},f.options));
 assert.equal((await readProjects(f.directory)).revision,2);
 await changeProjects({action:'record_development',projectId:f.projectId,taskId:f.taskId,session:'new-session',evidence:'actual local synthetic check',expectedRevision:2,idempotencyKey:'bound-development-key'},f.options);
 await assert.rejects(changeProjects({...command,expectedRevision:3},f.options));
}));
test('historical policy approvals replay but do not qualify for content-bound execution',()=>fixture(async f=>{
 const {state}=await changeProjects({...f.preview,action:'approve_execution',idempotencyKey:'legacy-approval-key'},f.options);const task=state.projects[0].tasks[0];
 assert.equal(task.executionApproval!.version,1);assert.match(executionReadiness(task,{available:true,restrictedFiles:true,networkDenied:true,budgetEnforced:true,processTreeTermination:true},at).reasons.join(' '),/input|bound|preview/i);
 assert.deepEqual(await readProjects(f.directory),state);
}));
test('persisted bound grants revalidate current files and vault boundaries; corrupt journal metadata fails closed',()=>fixture(async f=>{
 const manifest=await previewProjectExecution(f.preview,f.options);
 const {state}=await changeProjects({...f.preview,action:'approve_bound_execution',inputManifestDigest:manifest.digest,idempotencyKey:'bound-approval-key'},f.options),grant=state.projects[0].tasks[0].executionApproval!;
 await verifyTaskExecution(state,f.projectId,f.taskId,grant,[f.vault]);
 const otherVault=join(f.base,'other-vault');await mkdir(otherVault);await assert.rejects(verifyTaskExecution(state,f.projectId,f.taskId,grant,[otherVault]));
 await writeFile(join(f.repository,'src/a.ts'),'changed after approval');await assert.rejects(verifyTaskExecution(state,f.projectId,f.taskId,grant,[f.vault]));
 const file=join(f.directory,'000000000003.json'),entry=JSON.parse(await readFile(file,'utf8'));entry.executionInputs.files[0].digest='0'.repeat(64);await writeFile(file,JSON.stringify(entry));await assert.rejects(readProjects(f.directory),/recovery/i);
}));
test('preview API authorizes before file access and rejects client root/manifest fields',async()=>{
 let calls=0;const request=(body:any)=>new Request('http://127.0.0.1:3000/api/hogwarts/projects',{method:'POST',headers:{host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000','content-type':'application/json','idempotency-key':'preview-request-key'},body:JSON.stringify(body)});
 const body={action:'preview_execution',projectId:'1'.repeat(24),taskId:'2'.repeat(24),policy,expectedRevision:2};
 const deps={localMode:()=>true,preview:async()=>{calls++;return {digest:'3'.repeat(64)} as any;}};
 assert.equal((await createProjectHandlers({...deps,authorize:async()=>false}).POST(request(body))).status,401);assert.equal(calls,0);
 const handlers=createProjectHandlers({...deps,authorize:async()=>true});assert.equal((await handlers.POST(request({...body,repository:'C:/private'}))).status,400);assert.equal(calls,0);
 const response=await handlers.POST(request(body));assert.equal(response.status,200);assert.match(response.headers.get('cache-control')!,/no-store/);assert.equal(calls,1);
});
test('observational mode and hard-stop choice require fresh exact previews',()=>fixture(async f=>{
 const strict=await previewProjectExecution(f.preview,f.options),observational={...policy,budgetControl:{mode:'observational',hardStop:false}};
 await assert.rejects(changeProjects({...f.preview,action:'approve_bound_execution',policy:observational,inputManifestDigest:strict.digest,idempotencyKey:'observed-binding-001'},f.options),/preview|policy|changed|scope/i);
 const observed=await previewProjectExecution({...f.preview,policy:observational},f.options);assert.notEqual(observed.digest,strict.digest);
 await assert.rejects(changeProjects({...f.preview,action:'approve_bound_execution',policy:{...observational,budgetControl:{mode:'observational',hardStop:true}},inputManifestDigest:observed.digest,idempotencyKey:'observed-binding-002'},f.options),/preview|policy|changed|scope/i);
 const {state}=await changeProjects({...f.preview,action:'approve_bound_execution',policy:observational,inputManifestDigest:observed.digest,idempotencyKey:'observed-binding-003'},f.options);
 const grant=state.projects[0].tasks[0].executionApproval!;await verifyTaskExecution(state,f.projectId,f.taskId,grant,[f.vault]);
 await assert.rejects(verifyTaskExecution(state,f.projectId,f.taskId,{...grant,policy:{...grant.policy,budgetControl:{mode:'observational',hardStop:true}}},[f.vault]),/policy|preview|changed/i);
}));
