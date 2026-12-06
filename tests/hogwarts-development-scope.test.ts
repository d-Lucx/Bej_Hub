import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {test} from 'node:test';
import {prepareSealedDevelopmentScope,approveSealedDevelopmentScope,stageApprovedDevelopmentScope} from '../src/hogwarts/development-scope.ts';
import {buildDevelopmentReview} from '../src/hogwarts/development-review.ts';
import {prepareExecutionInputs} from '../src/hogwarts/execution-inputs.ts';
import {readExecutionWorkspaceFile,sealExecutionWorkspace} from '../src/hogwarts/execution-workspaces.ts';
import {createExecutionReadBroker,executionFileId} from '../src/hogwarts/execution-read-broker.ts';
import {changeProjects,readProjects,withProjectWriteLock} from '../src/hogwarts/projects.ts';
import {PILOT_FILES,pilotTask} from '../src/hogwarts/pilot-review.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import type {ExecutionApproval,ExecutionPolicy} from '../src/hogwarts/execution-policy.ts';
import type {RunStartRecord} from '../src/hogwarts/runtime-protocol.ts';

test('sealed Development review, approval and broker use original bytes after checkout changes',async t=>{
 const parent=resolve(tmpdir()),root=await mkdtemp(join(parent,'bej-dev-scope-'));
 assert.equal(dirname(resolve(root)),parent);
 t.after(()=>rm(root,{recursive:true,force:true}));
 const directory=join(root,'projects'),workspaceDirectory=join(root,'workspaces'),repository=join(root,'repo'),vault=join(root,'vault');
 await mkdir(vault);
 for(const path of PILOT_FILES){
  const file=join(repository,path);await mkdir(dirname(file),{recursive:true});await writeFile(file,'sealed '+path);
 }
 const {state}=await changeProjects({action:'create_project',name:'Fixture',repository,idempotencyKey:'fixture-project-001',expectedRevision:0},{directory});
 const projectId=state.projects[0].id,taskId=pilotTask(projectId).id;
 const policy:ExecutionPolicy={model:'fixture',allowedPaths:[...PILOT_FILES],tools:['read_files'],maxMinutes:1,tokenBudget:100,maxCostUsd:0};
 const context={projectId,taskId,taskRevision:'1'.repeat(64),repository,vaultRoots:[vault],policy};
 const original=await prepareExecutionInputs(context);
 const baseline=await sealExecutionWorkspace(context,original,{directory:workspaceDirectory});
 const approval={version:2,state:'approved',approvalId:'fixture-research-001',inputManifest:original} as ExecutionApproval;
 const research={projectId,taskId,role:'research',runId:'fixture-research-001',workspaceRef:baseline.reference,
  inputManifestRef:'manifest:'+original.digest,taskRevision:original.taskRevision,approvalId:approval.approvalId,approvalDigest:ledgerDigest(approval)} as RunStartRecord;
 const source=await buildDevelopmentReview({run:research,artifactManifestRef:'manifest:'+'2'.repeat(64),artifactDigest:'3'.repeat(64)},
  {loadApproval:async()=>approval,verifyWorkspace:(ref,m)=>verifySnapshot(ref,m)});
 async function verifySnapshot(ref:string,manifest:typeof original){
  assert.equal((await readExecutionWorkspaceFile(ref,manifest,PILOT_FILES[0],{directory:workspaceDirectory})).toString(),'sealed '+PILOT_FILES[0]);
  return true as const;
 }
 const config={source,workspaceDirectory,directory};
 const editable=PILOT_FILES[0],checkout=join(repository,editable);
 await writeFile(checkout,'deployed checkout change');
 const draft=await prepareSealedDevelopmentScope(state,config);
 assert.equal(draft.task.saved,false);
 assert.equal(draft.policy.model,'gpt-6.2-sol');
 assert.equal(draft.files.filter(file=>file.access==='proposed-edit').length,4);
 const {state:saved}=await changeProjects(draft.saveTask!,{directory});
 const preview=await prepareSealedDevelopmentScope(saved,config);
 assert.equal(preview.task.saved,true);
 assert.equal(preview.inputManifestDigest,draft.inputManifestDigest);
 const now=()=>new Date('2026-11-19T10:00:00Z');
 await assert.rejects(stageApprovedDevelopmentScope(preview.task.id,{...config,now,authorize:async()=>true}));
 await assert.rejects(changeProjects({action:'approve_bound_execution',projectId,taskId:preview.task.id,policy:preview.policy,
  inputManifestDigest:preview.inputManifestDigest,sealedReviewDigest:source.digest,expectedRevision:preview.projectRevision,
  idempotencyKey:'fixture-public-approval'},{directory,vaultRoots:async()=>{throw Error('must not fall back to checkout');}}),/preview/i);
 await assert.rejects(approveSealedDevelopmentScope({reviewDigest:preview.digest,expectedRevision:preview.projectRevision,idempotencyKey:'fixture-denied-001'},
  {...config,now,authorize:async()=>false}));
 const decision={reviewDigest:preview.digest,expectedRevision:preview.projectRevision,idempotencyKey:'fixture-development-approval'};
 const result=await approveSealedDevelopmentScope(decision,
  {...config,now,authorize:async()=>true});
 assert.equal((await approveSealedDevelopmentScope(decision,{...config,now,authorize:async()=>true})).replayed,true);
 const task=result.state.projects[0].tasks[0],grant=task.executionApproval!,manifest=grant.inputManifest!;
 assert.equal(manifest.digest,preview.inputManifestDigest);
 assert.equal(manifest.sealedSource?.inputManifestDigest,original.digest);
 const workspace=await stageApprovedDevelopmentScope(task.id,{...config,now,authorize:async()=>true});
 assert.equal(workspace.reference,preview.workspaceRef);
 assert.equal((await readExecutionWorkspaceFile(workspace.reference,manifest,editable,{directory:workspaceDirectory})).toString(),'sealed '+editable);
 const grantRef='capability:'+'4'.repeat(64),runId='fixture-development-run';
 const req={version:1,runId,projectId,taskId:task.id,requestId:'fixture-development-read',grantRef,policyRevision:1,operation:'read_file',
  fileId:executionFileId(manifest,editable),expectedDigest:original.files.find(file=>file.path===editable)!.digest};
 const brokerOptions={authorizationDirectory:directory,workspaceDirectory,now,loadProjects:()=>readProjects(directory),
  vaultRoots:async()=>{throw Error('checkout verifier must not be called');},
  resolveSession:async()=>({version:1,sessionId:'fixture-development-session',runId,projectId,taskId:task.id,role:'development',
   state:'running',approvalId:grant.approvalId,grantRef,policyRevision:1,workspaceRef:workspace.reference,inputManifestDigest:manifest.digest,
   issuedAt:now().toISOString(),expiresAt:'2026-11-19T10:05:00Z'})};
 const broker=createExecutionReadBroker(brokerOptions);
 let release!:()=>void,entered!:()=>void;
 const acquired=new Promise<void>(resolve=>{entered=resolve;});
 const held=withProjectWriteLock(directory,async()=>{
  entered();await new Promise<void>(resolve=>{release=resolve;});
 });
 await acquired;
 const timer=setTimeout(release,75);
 let reply;
 try{reply=await broker.readFile(req,'d'.repeat(32));}
 finally{clearTimeout(timer);release();await held;}
 assert.equal(reply.outcome,'succeeded',reply.outcome==='denied'?`Read broker denial: ${reply.code}`:undefined);
 if(reply.outcome==='succeeded')assert.equal(reply.content.toString(),'sealed '+editable);
 const readOnly='app/hogwarts/project-board.tsx';
 const readOnlyRequest={...req,fileId:executionFileId(manifest,readOnly),expectedDigest:manifest.files.find(file=>file.path===readOnly)!.digest};
 assert.equal((await broker.readFile(readOnlyRequest,'d'.repeat(32))).outcome,'succeeded');
 let proposals=0;
 const proposalBroker=createExecutionReadBroker({...brokerOptions,proposal:{
  prepare:async()=>{proposals++;},commit:async()=>{throw Error('must not commit');}
 }});
 assert.equal((await proposalBroker.readFile(readOnlyRequest,'d'.repeat(32))).outcome,'denied');
 assert.equal(proposals,0);
 await writeFile(join(workspaceDirectory,baseline.reference.slice(10),'inputs',editable),'tampered source');
 assert.equal((await broker.readFile(req,'d'.repeat(32))).outcome,'denied');
 await assert.rejects(prepareSealedDevelopmentScope(saved,config));
 await writeFile(join(workspaceDirectory,baseline.reference.slice(10),'inputs',editable),'sealed '+editable);
 await changeProjects({action:'revoke_execution',projectId,taskId:task.id,expectedRevision:result.state.revision,idempotencyKey:'fixture-revoked-001'},{directory,now});
 assert.equal((await broker.readFile(req,'d'.repeat(32))).outcome,'denied');
 await assert.rejects(stageApprovedDevelopmentScope(task.id,{...config,now,authorize:async()=>true}));
});
