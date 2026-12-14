import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildDevelopmentReview} from '../src/hogwarts/development-review.ts';
import {PILOT_FILES,pilotTask} from '../src/hogwarts/pilot-review.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import type {ExecutionApproval} from '../src/hogwarts/execution-policy.ts';
import type {RunStartRecord} from '../src/hogwarts/runtime-protocol.ts';

const id='1'.repeat(24),hash='2'.repeat(64);
const taskId=pilotTask(id).id;
function fixture(){
 const manifest={projectId:id,taskId,taskRevision:hash,digest:hash,
  files:PILOT_FILES.map(path=>({path,bytes:100,digest:hash}))};
 const approval={version:2,state:'approved',approvalId:'historical-approval',projectId:id,taskId,inputManifest:manifest} as unknown as ExecutionApproval;
 const run={role:'research',projectId:id,taskId,runId:'research-'+'3'.repeat(32),approvalId:approval.approvalId,approvalDigest:ledgerDigest(approval),
  workspaceRef:'workspace:'+hash,taskRevision:hash,inputManifestRef:'manifest:'+hash,policy:{model:'fixture'}} as RunStartRecord;
 const source={run,artifactManifestRef:'manifest:'+'4'.repeat(64),artifactDigest:hash};
 return {source,approval};
}
test('development review binds the research artifact and sealed inputs with an explicit edit and check proposal',async()=>{
 const {source,approval}=fixture();
 let checked=0;
 const deps={loadApproval:async()=>approval,verifyWorkspace:async(reference:string)=>{
  assert.equal(reference,source.run.workspaceRef);checked++;return true as const;
 }};
 const review=await buildDevelopmentReview(source,deps);
 assert.equal(checked,1);
 assert.equal(review.baseline.workspaceRef,source.run.workspaceRef);
 assert.equal(review.upstream.artifactManifestRef,source.artifactManifestRef);
 assert.equal(review.baseline.files.find(file=>file.path==='app/hogwarts/project-board.tsx')?.access,'read');
 assert.equal(review.baseline.files.filter(file=>file.access==='proposed-edit').length,4);
 assert.ok(review.checks.every(check=>check.status==='unregistered'));
 assert.equal(review.readyToRun,false);
 assert.equal((await buildDevelopmentReview(source,deps)).digest,review.digest);
 assert.notEqual((await buildDevelopmentReview({...source,artifactDigest:'5'.repeat(64)},deps)).digest,review.digest);
});
test('changed historical scope, other tasks and missing sealed workspaces cannot yield a development review',async()=>{
 const {source,approval}=fixture();
 let checked=0;
 const verifyWorkspace=async()=>{checked++;throw Error('private path');};
 await assert.rejects(buildDevelopmentReview(source,{loadApproval:async()=>({...approval,approvalId:'different'}),verifyWorkspace}),/scope/i);
 await assert.rejects(buildDevelopmentReview({...source,run:{...source.run,taskId:'7'.repeat(24)}},{loadApproval:async()=>approval,verifyWorkspace}),/scope/i);
 assert.equal(checked,0);
 await assert.rejects(buildDevelopmentReview(source,{loadApproval:async()=>approval,verifyWorkspace}));
 assert.equal(checked,1);
});

test('receipt 561 permits only its exact Research handoff, sealed files and focused check',async()=>{
 const {lessonDevelopmentSource:fixed,selectedDevelopmentCheck}=await import('../src/hogwarts/development-review.ts');
 const paths=['src/hogwarts/vault-memory-broker.ts','src/hogwarts/vault-run-memory.ts','tests/hogwarts-vault-memory.test.ts'];
 const {source,approval:original}=fixture();
 const {projectId,taskId,runId,workspaceRef,inputManifestRef,artifactManifestRef,artifactDigest}=fixed;
 const approval={...original,projectId,taskId,inputManifest:{...original.inputManifest!,projectId,taskId,
  digest:inputManifestRef.slice(9),files:paths.map(path=>({path,bytes:100,digest:hash,identity:hash}))}};
 const run={...source.run,projectId,taskId,runId,workspaceRef,inputManifestRef,approvalDigest:ledgerDigest(approval)};
 const selected={run,artifactManifestRef,artifactDigest};
 const receipt={sourceEventRevision:561,digest:fixed.receiptDigest,
  message:{runId,projectId,taskId,artifactManifestRef}} as Awaited<ReturnType<typeof import('../src/hogwarts/development-inbox.ts').readDevelopmentInbox>>[number];
 const deps={loadApproval:async()=>approval,verifyWorkspace:async()=>true as const,readInbox:async()=>[receipt]};
 const review=await buildDevelopmentReview(selected,deps);
 assert.deepEqual(review.sourceReceipt,{revision:561,digest:fixed.receiptDigest});
 assert.equal(selectedDevelopmentCheck(review),'hogwarts-vault-memory');
 assert.deepEqual(review.checks.map(check=>check.id),['hogwarts-vault-memory']);
 assert.deepEqual(review.baseline.files.map(({path,access})=>[path,access]),
  paths.map(path=>[path,path.startsWith('tests/')?'proposed-edit':'read']));
 await assert.rejects(buildDevelopmentReview(selected,{...deps,readInbox:async()=>[]}));
 await assert.rejects(buildDevelopmentReview(selected,{...deps,readInbox:async()=>[{...receipt,digest:hash}]}));
 await assert.rejects(buildDevelopmentReview({...selected,artifactDigest:hash},deps));
 const substituted={...approval,inputManifest:{...approval.inputManifest,files:[
  ...approval.inputManifest.files.slice(1),{path:'src/hogwarts/codex-research-runtime.ts',bytes:100,digest:hash,identity:hash},
 ]}};
 await assert.rejects(buildDevelopmentReview({...selected,run:{...run,approvalDigest:ledgerDigest(substituted)}},
  {...deps,loadApproval:async()=>substituted}));
});
