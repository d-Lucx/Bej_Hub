import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ExecutionPolicyInput, approvalReadiness, executionReadiness } from '../src/hogwarts/execution-policy.ts';
import { applyProjectCommand,emptyProjects,ProjectCommand } from '../src/hogwarts/project-contracts.ts';
import { changeProjects,readProjects } from '../src/hogwarts/projects.ts';
const policy={model:'owner-selected-model',allowedPaths:['src/example.ts','tests/example.test.ts'],tools:['read_files','edit_files','run_tests'],maxMinutes:30,tokenBudget:12000,maxCostUsd:0};
const capabilities={available:true,restrictedFiles:true,networkDenied:true,budgetEnforced:true,processTreeTermination:true};
const now='2026-11-16T18:00:00Z';const pid='111111111111111111111111';const tid='222222222222222222222222';
function board(){let s=applyProjectCommand(emptyProjects(),ProjectCommand.parse({action:'create_project',name:'Hub',repository:'C:\\Projects\\Hub',expectedRevision:0,idempotencyKey:'create-project-key'}),pid,now);return applyProjectCommand(s,ProjectCommand.parse({action:'create_task',projectId:pid,title:'Bounded task',brief:'Change only assigned project files',acceptance:'Checks pass',expectedRevision:1,idempotencyKey:'create-task-key'}),tid,now);}
const approve=(revision=2)=>ProjectCommand.parse({action:'approve_execution',projectId:pid,taskId:tid,policy,expectedRevision:revision,idempotencyKey:`approve-policy-${revision}`});

test('execution scope rejects traversal, absolute paths, globs, private files and excessive limits',()=>{
 for(const path of ['../private.md','C:/private.md','/etc/file','src/**','src/','src/../secret','.env','.env.local','config/secrets.json','.git/config','src/file:stream','src/CON.ts','src/file.','src\\file.ts'])assert.equal(ExecutionPolicyInput.safeParse({...policy,allowedPaths:[path]}).success,false,path);
 assert.equal(ExecutionPolicyInput.safeParse({...policy,allowedPaths:['src/a.ts','SRC/A.ts']}).success,false);
 assert.equal(ExecutionPolicyInput.safeParse({...policy,maxMinutes:31}).success,false);
 assert.equal(ExecutionPolicyInput.safeParse({...policy,tokenBudget:0}).success,false);
 assert.equal(ExecutionPolicyInput.safeParse({...policy,maxCostUsd:101}).success,false);
 assert.equal(ExecutionPolicyInput.safeParse({...policy,maxCostUsd:-1}).success,false);
 assert.equal(ExecutionPolicyInput.safeParse({...policy,tools:['edit_files']}).success,false);
 assert.equal(ExecutionPolicyInput.safeParse({...policy,network:true}).success,false);
 assert.equal(ExecutionPolicyInput.safeParse(policy).success,true);
});
test('owner approval expires, revokes and is invalidated by a development revision',()=>{
 let s=board();assert.match(executionReadiness(s.projects[0].tasks[0],capabilities,new Date(now)).reasons.join(' '),/approval/i);
 s=applyProjectCommand(s,approve(),tid,now);let task=s.projects[0].tasks[0];
 assert.equal(approvalReadiness(task,new Date(now)).ready,true);
 assert.equal(executionReadiness(task,capabilities,new Date(now)).ready,false);
 assert.equal(executionReadiness(task,undefined,new Date(now)).ready,false);
 assert.equal(executionReadiness(task,{...capabilities,budgetEnforced:false},new Date(now)).ready,false);
 assert.equal(executionReadiness(task,capabilities,new Date('2026-11-17T18:00:00Z')).ready,false);
 s=applyProjectCommand(s,ProjectCommand.parse({action:'revoke_execution',projectId:pid,taskId:tid,expectedRevision:3,idempotencyKey:'revoke-policy-key'}),tid,now);
 assert.equal(s.projects[0].tasks[0].executionApproval?.state,'revoked');
 s=applyProjectCommand(s,approve(4),tid,now);
 s=applyProjectCommand(s,ProjectCommand.parse({action:'record_development',projectId:pid,taskId:tid,session:'dev-1',evidence:'local checks',expectedRevision:5,idempotencyKey:'dev-revision-key'}),tid,now);
 assert.equal(executionReadiness(s.projects[0].tasks[0],capabilities,new Date(now)).ready,false);
});
test('execution approvals persist in the task journal and cannot target another project',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'hw-policy-'));try{
  let {state}=await changeProjects({action:'create_project',name:'Hub',repository:'',expectedRevision:0,idempotencyKey:'project-policy-key'},{directory});const projectId=state.projects[0].id;
  ({state}=await changeProjects({action:'create_task',projectId,title:'Task',brief:'Scope',acceptance:'Checks',expectedRevision:1,idempotencyKey:'task-policy-key'},{directory}));const taskId=state.projects[0].tasks[0].id;
  const command={action:'approve_execution',projectId,taskId,policy,expectedRevision:2,idempotencyKey:'approve-policy-key'};
  ({state}=await changeProjects(command,{directory,now:()=>new Date(now)}));
  assert.deepEqual(await readProjects(directory),state);assert.equal((await changeProjects(command,{directory})).replayed,true);
  await assert.rejects(changeProjects({...command,projectId:pid,idempotencyKey:'wrong-project-key',expectedRevision:3},{directory}),/project/);
 }finally{await rm(directory,{recursive:true,force:true});}
});
