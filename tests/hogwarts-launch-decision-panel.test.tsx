import {test} from 'node:test';
import assert from 'node:assert/strict';
import {approveAndRunResearch,loadLaunchDecision,startResearch,submitLaunchDecision} from '../app/hogwarts/launch-decision-panel.tsx';

test('browser binds decisions to the reviewed project, exact action and explicit consent',async()=>{
 const original=globalThis.fetch;
 const projectId='1'.repeat(24),runId='research-'+'2'.repeat(32);
 const previewId='3'.repeat(48),commandDigest='4'.repeat(64);
 const expiresAt=new Date(Date.now()+60000).toISOString();
 const registration={projectId,runId,expiresAt,revokedAt:null};
 const preview={status:'preview',projectId,runId,previewId,commandDigest,expiresAt,grantExpiresAt:expiresAt,action:'approve_launch',review:{credentialSource:'C:/private/auth.json',credentialTarget:'C:/private/launch/auth.json',model:'fixture',files:['a.ts'],policy:{maxMinutes:30,tokenBudget:100000,maxCostUsd:0},launchDigest:'5'.repeat(64),inputManifestRef:'manifest:'+'6'.repeat(64),executable:'C:/codex.exe',executableDigest:'7'.repeat(64),configurationDigest:'8'.repeat(64)},effects:{credentialsCopied:false,modelStarted:false}};
 let posts=0;
 try{
  globalThis.fetch=async()=>Response.json({...preview,projectId:'0'.repeat(24)});
  const signal=new AbortController().signal;
  await assert.rejects(loadLaunchDecision(projectId,signal),/selected project/);
  globalThis.fetch=async()=>Response.json(preview);
  const review=await loadLaunchDecision(projectId,signal);
  assert.equal(review.status,'preview');if(review.status!=='preview')throw Error();
  globalThis.fetch=async(url,init)=>{
   posts++;
   assert.equal(url,'/api/hogwarts/research-launch');
   assert.equal(init?.credentials,'same-origin');
   const body=JSON.parse(String(init?.body));
   assert.deepEqual(body,posts===1?{action:'approve_launch',previewId,commandDigest,credentialStaging:true}:{action:'revoke_launch',previewId,commandDigest});
   return Response.json({status:posts===1?'registered':'revoked',registration:{...registration,revokedAt:posts===1?null:expiresAt}});
  };
  await assert.rejects(submitLaunchDecision(review,false,signal),/consent/);
  await assert.rejects(submitLaunchDecision({...review,expiresAt:'2000-01-01T00:00:00Z'},true,signal),/expired/);
  assert.equal(posts,0);
  assert.equal((await submitLaunchDecision(review,true,signal)).status,'registered');
  assert.equal((await submitLaunchDecision({...review,action:'revoke_launch'},false,signal)).status,'revoked');
  await assert.rejects(startResearch(review,signal),/current launch approval/);
  const registrationId='9'.repeat(48);
  globalThis.fetch=async(url,init)=>{
   assert.equal(url,'/api/hogwarts/research-launch');
   assert.deepEqual(JSON.parse(String(init?.body)),{action:'start_research',projectId,runId,registrationId});
   return Response.json({status:'completed',projectId,runId,registrationId});
  };
  await startResearch({...review,action:'revoke_launch',canStart:true,registration:{...registration,registrationId,approvedAt:expiresAt}},signal);
  const runCommandDigest='a'.repeat(64);
  globalThis.fetch=async(_url,init)=>{
   assert.equal(init?.credentials,'same-origin');
   assert.deepEqual(JSON.parse(String(init?.body)),{action:'approve_and_run',previewId,commandDigest:runCommandDigest,credentialStaging:true});
   return Response.json({status:'completed',projectId,runId});
  };
  await assert.rejects(approveAndRunResearch({...review,runCommandDigest},false,signal),/approve credential/);
  await approveAndRunResearch({...review,runCommandDigest},true,signal);
 }finally{globalThis.fetch=original;}
});
