import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {test,type TestContext} from 'node:test';
import {createAdmittedDevelopmentCheck} from '../src/hogwarts/development-worker-check.ts';
import type {runRegisteredAttentionCheck} from '../src/hogwarts/development-check-runner.ts';
import {prepareDevelopmentCheck} from '../src/hogwarts/development-checks.ts';
import {changeRunLedger} from '../src/hogwarts/run-ledger.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';

const hash='1'.repeat(64),projectId='2'.repeat(24),taskId='3'.repeat(24);
const sessionRef='evidence:'+hash,patchRef='patch:'+hash,candidateRef='change-workspace:'+hash;
const run=RunStart.parse({
 version:1,runId:'development-run-01',requestId:'development-request-01',agentId:'development-agent-01',projectId,taskId,parentTaskId:taskId,
 role:'development',profileRevision:hash,adapterId:'development-adapter',adapterDescriptorDigest:hash,approvalId:'development-approval',
 approvalDigest:hash,taskRevision:hash,workspaceRef:'workspace:'+hash,inputManifestRef:'manifest:'+hash,briefRef:'brief:'+hash,policyRevision:1,
 policy:{model:'fixture',allowedPaths:['src/edit.ts'],tools:['read_files','edit_files','run_tests'],maxMinutes:2,tokenBudget:10,maxCostUsd:0},
 remaining:{milliseconds:120000,tokens:10,costMicrousd:0}
});

async function fixture(t:TestContext){
 const root=await mkdtemp(join(tmpdir(),'bej-worker-check-'));
 assert.equal(dirname(resolve(root)),resolve(tmpdir()));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const directory=join(root,'ledger');
 const write=(command:unknown)=>changeRunLedger(command,{directory,authorize:()=>true});
 await write({action:'register_parent',projectId,taskId,authorizationDigest:hash,limits:run.remaining,expectedRevision:0,idempotencyKey:'fixture-parent-01'});
 await write({action:'reserve_run',run,expectedRevision:1,idempotencyKey:'fixture-reserve-01'});
 await write({action:'start_run',runId:run.runId,sessionRef,expectedRevision:2,idempotencyKey:'fixture-start-01'});
 const review=await prepareDevelopmentCheck({checkId:'attention-focused-tests',candidateRef,reviewDigest:hash},{
  verifyInputs:async()=>({nodeDigest:hash,dependencyRef:'check-dependencies:'+hash,supportRef:'check-support:'+hash,
   files:['package.json','pnpm-lock.yaml'].map(path=>({path,digest:hash}))})
 });
 const registrationRef='check-registration:'+review.digest;
 const receipt={reference:candidateRef,filesDirectory:join(root,'candidate'),revision:{
  version:1 as const,id:'8c84302b-8b7e-43b6-91b3-5fdc1a186895',projectId,workspaceRef:run.workspaceRef,inputManifestRef:run.inputManifestRef,
  reviewDigest:hash,files:[{path:'src/edit.ts',bytes:1,beforeDigest:hash,digest:hash}],patchSource:{
  runId:run.runId,runDigest:ledgerDigest(run),patches:[{requestId:'fixture-patch-01',patchRef}]
 }}};
 let started=0,staged=0,approved=false,active=true;
 const options={
  run,sessionRef,fence:1,ledgerDirectory:directory,signal:new AbortController().signal,
  authorizeRun:async()=>active,authorizeRegistration:async()=>approved,
 };
 function result(confirmed:boolean):Awaited<ReturnType<typeof runRegisteredAttentionCheck>>{
  const evidence={
   version:1 as const,checkId:review.checkId,candidateRef,registrationRef,
   outcome:confirmed?'passed' as const:'unconfirmed' as const,limitExceeded:false,outputBytes:0,stdoutDigest:hash,stderrDigest:hash,
   completion:confirmed?{confirmed,activeProcesses:0 as const,reason:'exit',exitCode:0}:{confirmed,reason:'supervisor-lost-or-unconfirmed'}
  };
  return {publishable:confirmed,evidence,evidenceDigest:ledgerDigest(evidence),
   ...(confirmed?{}:{recoveryManifestPath:'private-manifest.json'})};
 }
 const ports={
  stage:async()=>{staged++;return receipt;},review:async()=>review,
  execute:async(_input:unknown,controls:{signal:AbortSignal;authorizeCheck:(value:typeof review)=>Promise<boolean>})=>{
   if(!await controls.authorizeCheck(review))throw Error('missing registration approval');
   started++;
   return result(true);
  }
 };
 return {options,ports,review,registrationRef,result,counts:()=>({started,staged}),
  approve:()=>{approved=true;},revoke:()=>{active=false;}};
}

test('an admitted worker keeps the reviewed candidate and executes the exact registration once',async t=>{
 const f=await fixture(t);
 const check=createAdmittedDevelopmentCheck(f.options,f.ports);
 await assert.rejects(check.execute(f.registrationRef));
 const review=await check.prepare([patchRef]);
 await assert.rejects(check.register(review.digest));
 assert.deepEqual(await check.prepare([patchRef]),review);
 await assert.rejects(check.prepare(['patch:'+'a'.repeat(64)]));
 await assert.rejects(check.execute('check-registration:'+hash));
 await assert.rejects(check.execute(f.registrationRef));
 f.approve();
 await assert.rejects(check.register('a'.repeat(64)));
 const [a,b]=await Promise.allSettled([check.execute(f.registrationRef),check.execute(f.registrationRef)]);
 assert.equal(a.status,'fulfilled');
 assert.equal(b.status,'rejected');
 assert.deepEqual(f.counts(),{started:1,staged:1});
 assert.equal(await check.terminate(),true);
});

test('check registration uses only the exact owner-approved review and staged candidate',async t=>{
 const f=await fixture(t);
 let registrations=0;
 const check=createAdmittedDevelopmentCheck(f.options,{...f.ports,async persistRegistration(registration,authorize){
  assert.equal(registration.candidate.reference,f.review.candidateRef);
  assert.equal(registration.review.digest,f.review.digest);
  assert.equal(await authorize(registration.review),true);
  registrations++;
  return registration.registrationRef;
 }});
 const review=await check.prepare([patchRef]);
 await assert.rejects(check.register(review.digest));
 assert.equal(registrations,0);
 f.approve();
 assert.equal(await check.register(review.digest),f.registrationRef);
 assert.equal(registrations,1);
});

test('a stale session or revoked run cannot stage or release check output',async t=>{
 const f=await fixture(t);
 const stale=createAdmittedDevelopmentCheck({...f.options,sessionRef:'evidence:'+'a'.repeat(64)},f.ports);
 await assert.rejects(stale.prepare([patchRef]));
 f.approve();
 const check=createAdmittedDevelopmentCheck(f.options,{
  ...f.ports,execute:async(input,controls)=>{
   const result=await f.ports.execute(input,controls);
   f.revoke();
   return result;
  }
 });
 await check.prepare([patchRef]);
 await assert.rejects(check.execute(f.registrationRef));
 assert.equal(await check.terminate(),true);
});

test('cancellation awaits the check and preserves an unconfirmed termination',async t=>{
 const f=await fixture(t);
 f.approve();
 let entered!:()=>void;
 const started=new Promise<void>(resolve=>{entered=resolve;});
 const check=createAdmittedDevelopmentCheck(f.options,{
  ...f.ports,execute:async(_input,{signal})=>{
   entered();
   await new Promise<void>(resolve=>signal.addEventListener('abort',()=>resolve(),{once:true}));
   return f.result(false);
  }
 });
 await check.prepare([patchRef]);
 const attempt=check.execute(f.registrationRef);
 void attempt.catch(()=>{});
 await started;
 assert.equal(await check.terminate(),false);
 await assert.rejects(attempt);
 assert.equal(check.recoveryManifestPath(),'private-manifest.json');
});
