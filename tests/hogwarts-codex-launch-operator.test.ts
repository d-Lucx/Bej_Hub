import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,mkdir,rm,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {protectWindowsLaunchDirectory} from '../src/hogwarts/windows-launch-privacy.ts';
import {createOwnerBootstrap,consumeOwnerBootstrap} from '../src/hogwarts/local-owner.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {initializeCodexLaunchRegistry,openCodexLaunchRegistry} from '../src/hogwarts/codex-launch-registry.ts';
import {createCodexLaunchOperator,privateLaunchOwnerAccess} from '../src/hogwarts/codex-launch-operator.ts';
import {createResearchLaunchController} from '../src/hogwarts/research-launch-controller.ts';
import {createResearchLaunchHandlers} from '../src/hogwarts/research-launch-handler.ts';

const windowsTest=process.platform==='win32'?test:test.skip;
let suite:string;
if(process.platform==='win32')before(async()=>{suite=await mkdtemp(join(await realpath(tmpdir()),'hw-operator-suite-'));await protectWindowsLaunchDirectory(suite);});
after(async()=>{if(suite)await rm(suite,{recursive:true,force:true});});
async function fixture(fn:(f:any)=>Promise<void>){const base=await mkdtemp(join(suite,'case-'));try{
 const hash='a'.repeat(64),run=RunStart.parse({version:1,runId:'operator-run-001',requestId:'operator-request-001',agentId:'operator-agent-001',role:'research',projectId:'1'.repeat(24),taskId:'2'.repeat(24),parentTaskId:'2'.repeat(24),profileRevision:hash,adapterId:'operator-adapter-001',adapterDescriptorDigest:hash,approvalId:'operator-owner-001',approvalDigest:hash,taskRevision:hash,workspaceRef:'workspace:'+hash,inputManifestRef:'manifest:'+hash,briefRef:'brief:'+hash,policyRevision:1,policy:{model:'pinned-model',allowedPaths:['a.ts'],tools:['read_files'],maxMinutes:6,tokenBudget:100,maxCostUsd:0,budgetControl:{mode:'observational',hardStop:false}},remaining:{milliseconds:360000,tokens:100,costMicrousd:0},delegationDepth:0,maxOutputBytes:2097152});
 const manifest={version:1 as const,scope:'research-native-launch' as const,runDigest:ledgerDigest(run),briefDigest:hash,model:run.policy.model,profileRevision:hash,executable:join(base,'synthetic.exe'),executableDigest:hash,executableIdentity:'synthetic-file',authentication:{mode:'existing-chatgpt-login' as const,accountRef:'account:'+hash,sourceDigest:hash,sourceIdentity:'synthetic-auth-metadata'},inputs:join(base,'inputs'),workspaceRef:run.workspaceRef,inputManifestRef:run.inputManifestRef,launchDirectory:join(base,'launch'),ancestryDigest:hash,privateRoots:[],configurationDigest:hash,args:['app-server','--stdio','--strict-config'],timeoutMilliseconds:360000,liveDispatchAllowed:false as const};
 let review={manifest,digest:ledgerDigest(manifest)},clock=new Date('2026-11-17T01:00:00Z'),reviewHook=async()=>{};
 const directory=join(base,'registry'),owner=join(base,'owner');await initializeCodexLaunchRegistry(directory);await mkdir(owner);
 const store=await openCodexLaunchRegistry({directory,now:()=>clock,authorizeMutation:()=>true});
 store.change({action:'record_probe',expectedRevision:0,idempotencyKey:'operator-probe-cmd',probe:{version:1,probeId:'operator-probe-001',launchDigest:review.digest,runDigest:ledgerDigest(run),executableDigest:hash,configurationDigest:hash,profileRevision:hash,adapterDescriptorDigest:hash,ancestryDigest:hash,evidenceRef:'evidence:'+hash,observedAt:clock.toISOString(),expiresAt:'2026-11-17T01:30:00Z',checks:{nativeZeroActive:true,nestedChildrenStopped:true,selectedInputReadable:true,excludedRootsDenied:true,networkDenied:true,modelTurnStarted:false}}});
 const session=async()=>{const code=await createOwnerBootstrap(owner,clock.getTime());return (await consumeOwnerBootstrap(code,owner,clock.getTime()))!;};
 const token=await session(),request=(value=token,origin='http://localhost:3000')=>new Request('http://localhost:3000/operator',{headers:{host:'localhost:3000',origin,cookie:'bej_hogwarts='+value}});
 const operator=createCodexLaunchOperator({run,registryDirectory:directory,review:async()=>{await reviewHook();return structuredClone(review);},ownerDirectory:owner,now:()=>clock});
 await fn({operator,run,store,request,token,session,owner,clock,now:()=>clock,directory,getReview:()=>structuredClone(review),setClock:(s:string)=>clock=new Date(s),setReviewHook:(hook:()=>Promise<void>)=>reviewHook=hook,stale:()=>review={...review,digest:'b'.repeat(64)}});
}finally{await rm(base,{recursive:true,force:true});}}
const consent=(p:any)=>({previewId:p.previewId,commandDigest:p.commandDigest,credentialStaging:true as const});

windowsTest('next-attempt review preserves the old grant and requires fresh proof for the new run',()=>fixture(async f=>{
 const previous=await f.operator.preview(f.request());
 await f.operator.approve(f.request(),consent(previous));
 const run=RunStart.parse({...f.run,runId:'research-'+'9'.repeat(32),approvalId:'owner-retry-allocation'});
 const manifest={...f.getReview().manifest,runDigest:ledgerDigest(run)};
 const review={manifest,digest:ledgerDigest(manifest)};
 const controller=createResearchLaunchController({registryDirectory:f.directory,ownerDirectory:f.owner,now:f.now,candidate:async()=>({
  run,review,digest:review.digest,workerBusy:false,registrationDirectory:f.directory,launch:{authFile:join(f.owner,'auth.json')}
 } as any)});
 const next={projectId:run.projectId,attempt:'next' as const};
 const stale=await controller.preview(f.request(),{projectId:run.projectId});
 assert.equal(stale.status,'preview');if(stale.status!=='preview')throw Error();
 assert.equal(stale.canStart,false);
 assert.equal(stale.startBlockReason,'profile_changed');
 await assert.rejects(controller.preview(f.request(),next));
 f.setClock('2026-11-17T01:30:00Z');
 await assert.rejects(controller.preview(f.request(),next));
 const old=await controller.preview(f.request(),{projectId:run.projectId});
 assert.equal(old.status,'preview');if(old.status!=='preview')throw Error();
 assert.equal(old.runId,f.run.runId);
 const proof=f.store.read().probes[0].probe;
 f.store.change({action:'record_probe',expectedRevision:2,idempotencyKey:'retry-probe-command',probe:{...proof,probeId:'retry-probe-001',launchDigest:review.digest,runDigest:manifest.runDigest,observedAt:'2026-11-17T01:30:00Z',expiresAt:'2026-11-17T02:00:00Z'}});
 const retry=await controller.preview(f.request(),next);
 assert.equal(retry.status,'preview');if(retry.status!=='preview')throw Error();
 assert.equal(retry.action,'approve_launch');
 assert.equal(retry.runId,run.runId);
 assert.equal(f.store.read().approvals.length,1);
}));

windowsTest('explicit dispatch requires the exact live registration and admits one in-flight request',()=>fixture(async f=>{
 const p=await f.operator.preview(f.request());
 const {registration}=await f.operator.approve(f.request(),consent(p));
 const selection={projectId:f.run.projectId,runId:f.run.runId,registrationId:registration.registrationId};
 let release!:()=>void,notifyStarted!:()=>void,notifyFailed!:(error:unknown)=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 const entered=new Promise<void>((resolve,reject)=>{notifyStarted=resolve;notifyFailed=reject;});
 let stale=true,calls=0;
 const service=createResearchLaunchController({
  registryDirectory:f.directory,ownerDirectory:f.owner,now:f.now,
  candidate:async()=>({run:f.run,review:{...f.getReview(),...(stale?{digest:'f'.repeat(64)}:{})},workerBusy:false,registrationDirectory:f.directory} as any),
  execute:async()=>{calls++;notifyStarted();await gate;}
 });
 const owner=async()=>true;
 await assert.rejects(service.start(f.request(),{...selection,registrationId:'d'.repeat(48)},owner));
 await assert.rejects(service.start(f.request(),selection,owner));
 stale=false;
 await assert.rejects(service.start(f.request(),selection,async()=>false));
 assert.equal(calls,0);
 const active=service.start(f.request(),selection,owner);
 void active.catch(notifyFailed);
 try{
  await entered;
  await assert.rejects(service.start(f.request(),selection,owner));
 }finally{release();}
 assert.deepEqual(await active,{status:'completed',...selection});
 const revoke=await f.operator.preview(f.request());
 await f.operator.revoke(f.request(),{previewId:revoke.previewId,commandDigest:revoke.commandDigest});
 await assert.rejects(service.start(f.request(),selection,owner));
 assert.equal(calls,1);
}));

windowsTest('HTTP decisions bind the actual private operator and recover withdrawal without candidate access',()=>fixture(async f=>{
 const candidate=async()=>({run:f.run,review:f.getReview(),digest:'a'.repeat(64),workerBusy:false,registrationDirectory:f.directory,launch:{authFile:join(f.owner,'synthetic-source','auth.json')}} as any);
 const service=createResearchLaunchController({candidate,registryDirectory:f.directory,ownerDirectory:f.owner,now:f.now});
 const api=createResearchLaunchHandlers({controller:service,authorize:r=>privateLaunchOwnerAccess(r,{directory:f.owner,now:f.now})});
 const req=(method='GET',body?:unknown)=>new Request('http://localhost:3000/api/hogwarts/research-launch'+(method==='GET'?'?projectId='+f.run.projectId:''),{method,headers:{host:'localhost:3000',origin:'http://localhost:3000',cookie:'bej_hogwarts='+f.token,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const review=await api.GET(req());assert.equal(review.status,200);const p=await review.json();assert.equal(p.action,'approve_launch');assert.equal(p.review.credentialSource,join(f.owner,'synthetic-source','auth.json'));assert.doesNotMatch(JSON.stringify(p),/account:|sourceIdentity|synthetic-auth-metadata/);assert.equal(f.store.read().revision,1);
 const approve=()=>api.POST(req('POST',{action:'approve_launch',...consent(p)}));const registered=await approve();assert.equal(registered.status,200);assert.equal((await registered.json()).effects.modelStarted,false);assert.equal(f.store.read().revision,2);assert.equal((await (await approve()).json()).replayed,true);
 const recovered=createResearchLaunchHandlers({authorize:r=>privateLaunchOwnerAccess(r,{directory:f.owner,now:f.now}),controller:createResearchLaunchController({candidate:async()=>{throw Error('Removed source, executable and auth configuration');},registryDirectory:f.directory,ownerDirectory:f.owner,now:f.now})});
 const withdrawal=await recovered.GET(req());assert.equal(withdrawal.status,200);const revoke=await withdrawal.json();assert.equal(revoke.action,'revoke_launch');assert.equal(revoke.review.credentialSource,null);
 assert.equal((await recovered.POST(req('POST',{action:'revoke_launch',previewId:revoke.previewId,commandDigest:revoke.commandDigest}))).status,200);assert.ok(f.store.read().approvals[0].revokedAt);
 const retry=await (await approve()).json();assert.equal(retry.registration.revokedAt,f.store.read().approvals[0].revokedAt);assert.equal(retry.status,'revoked');
 assert.equal((await (await recovered.GET(req())).json()).status,'revoked');
}));

windowsTest('launch decision cache refuses changed/expired previews and handles a concurrent registration',()=>fixture(async f=>{
 let digest='a'.repeat(64);const controller=createResearchLaunchController({candidate:async()=>({run:f.run,review:f.getReview(),digest,workerBusy:false,registrationDirectory:f.directory,launch:{authFile:join(f.owner,'auth.json')}} as any),registryDirectory:f.directory,ownerDirectory:f.owner,now:f.now});
 const p=await controller.preview(f.request(),{projectId:f.run.projectId});assert.equal(p.status,'preview');if(p.status!=='preview')throw Error();digest='b'.repeat(64);
 await assert.rejects(controller.approve(f.request(),consent(p)),/refused/i);assert.equal(f.store.read().revision,1);
 digest='a'.repeat(64);f.setClock('2026-11-17T01:01:00Z');await assert.rejects(controller.approve(f.request(),consent(p)));assert.equal(f.store.read().revision,1);
 f.setClock('2026-11-17T01:00:00Z');const concurrent=createResearchLaunchController({candidate:async()=>{
  const other=await f.operator.preview(f.request());await f.operator.approve(f.request(),consent(other));
  return {run:f.run,review:f.getReview(),digest,workerBusy:false,registrationDirectory:f.directory,launch:{authFile:join(f.owner,'auth.json')}} as any;
 },registryDirectory:f.directory,ownerDirectory:f.owner,now:f.now});
 const withdrawal=await concurrent.preview(f.request(),{projectId:f.run.projectId});assert.equal(withdrawal.status,'preview');if(withdrawal.status!=='preview')throw Error();
 assert.equal(withdrawal.action,'revoke_launch');assert.equal(withdrawal.review.credentialSource,null);assert.equal(withdrawal.grantExpiresAt,f.store.read().approvals[0].expiresAt);assert.equal(withdrawal.registration?.registrationId,f.store.read().approvals[0].registrationId);
}));


windowsTest('owner previews exact commands, approves once and cannot revive a revoked grant by retry',()=>fixture(async f=>{
 assert.equal(await privateLaunchOwnerAccess(f.request(),{directory:f.owner,now:()=>new Date('2026-11-17T01:00:00Z')}),true);
 const p=await f.operator.preview(f.request());assert.equal(p.action,'approve_launch');assert.equal(p.command.run.runId,f.run.runId);assert.equal(p.command.expiresAt,'2026-11-17T01:30:00.000Z');assert.equal(JSON.stringify(p).includes(f.token),false);
 p.command.run.runId='attacker-run-001';const result=await f.operator.approve(f.request(),consent(p));assert.equal(result.replayed,false);assert.equal(result.registration.run.runId,f.run.runId);assert.equal(f.store.authorize(f.run,result.registration.review.digest),true);
 assert.equal((await f.operator.approve(f.request(),consent(p))).replayed,true);
 f.setReviewHook(async()=>{throw Error('Runtime already executing; source review unavailable');});
 const rev=await f.operator.preview(f.request());assert.equal(rev.action,'revoke_launch');await f.operator.revoke(f.request(),{previewId:rev.previewId,commandDigest:rev.commandDigest});
 const replay=await f.operator.approve(f.request(),consent(p));assert.equal(replay.replayed,true);assert.ok(replay.registration.revokedAt);assert.equal(f.store.authorize(f.run,replay.registration.review.digest),false);
}));

windowsTest('no cookie, CSRF, another session, changed digest and absent staging consent cannot grant',()=>fixture(async f=>{
 assert.equal(await privateLaunchOwnerAccess(f.request(''),{directory:f.owner}),false);
 await assert.rejects(f.operator.preview(f.request('')),/refused/i);const p=await f.operator.preview(f.request());
 for(const [request,input] of [[f.request(f.token,'http://evil.test'),consent(p)],[f.request(await f.session()),consent(p)],[f.request(),{...consent(p),commandDigest:'f'.repeat(64)}],[f.request(),{previewId:p.previewId,commandDigest:p.commandDigest}],[f.request(),{...consent(p),run:f.run}]])await assert.rejects(f.operator.approve(request,input),/refused/i);
 await promisify(execFile)(join(process.env.SystemRoot??'C:\\Windows','System32','icacls.exe'),[f.owner,'/grant','*S-1-1-0:(OI)(CI)M'],{windowsHide:true});
 assert.equal(await privateLaunchOwnerAccess(f.request(),{directory:f.owner,now:()=>new Date('2026-11-17T01:00:00Z')}),false);
 await assert.rejects(f.operator.preview(f.request()),/refused/i);await assert.rejects(f.operator.approve(f.request(),consent(p)),/refused/i);
 assert.equal(f.store.read().revision,1);
}));

windowsTest('stale review and expired preview fail closed',()=>fixture(async f=>{
 const p=await f.operator.preview(f.request());f.setClock('2026-11-17T01:01:00Z');await assert.rejects(f.operator.approve(f.request(),consent(p)),/refused/i);
 f.setClock('2026-11-17T01:00:00Z');const current=await f.operator.preview(f.request());f.stale();await assert.rejects(f.operator.approve(f.request(),consent(current)),/refused/i);assert.equal(f.store.read().revision,1);
}));

windowsTest('journal revision changes and expired probes require a new review',()=>fixture(async f=>{
 const p=await f.operator.preview(f.request()),probe=f.store.read().probes[0].probe;
 f.store.change({action:'record_probe',expectedRevision:1,idempotencyKey:'second-probe-command',probe:{...probe,probeId:'second-probe-001',configurationDigest:'b'.repeat(64)}});
 await assert.rejects(f.operator.approve(f.request(),consent(p)),/refused/i);assert.equal(f.store.read().approvals.length,0);
 const current=await f.operator.preview(f.request());assert.equal(current.command.probeRef,f.store.read().probes[0].reference);
 f.setClock('2026-11-17T01:30:00Z');await assert.rejects(f.operator.preview(f.request()),/refused/i);
}));

windowsTest('current hashed owner session is rechecked after asynchronous review before mutation',()=>fixture(async f=>{
 const p=await f.operator.preview(f.request());f.setReviewHook(async()=>{await unlink(join(f.owner,'session-'+createHash('sha256').update(f.token).digest('hex')+'.json'));});
 await assert.rejects(f.operator.approve(f.request(),consent(p)),/refused/i);assert.equal(f.store.read().revision,1);
}));
