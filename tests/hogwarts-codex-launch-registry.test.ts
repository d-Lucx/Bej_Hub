import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,mkdir,writeFile,rm,readFile,link} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {protectWindowsLaunchDirectory} from '../src/hogwarts/windows-launch-privacy.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import {reviewCodexLaunch} from '../src/hogwarts/codex-launch.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {initializeCodexLaunchRegistry,openCodexLaunchRegistry} from '../src/hogwarts/codex-launch-registry.ts';

const windowsTest=process.platform==='win32'?test:test.skip;
let suite:string;
if(process.platform==='win32')before(async()=>{suite=await mkdtemp(join(await realpath(tmpdir()),'hw-registry-suite-'));await protectWindowsLaunchDirectory(suite);});
after(async()=>{if(suite)await rm(suite,{recursive:true,force:true});});
async function fixture(fn:(f:any)=>Promise<void>){const base=await mkdtemp(join(suite,'case-'));try{
 const source=join(base,'source'),inputs=join(base,'inputs');await mkdir(source);await mkdir(inputs);const executable=join(base,'codex.exe'),authFile=join(source,'auth.json');await writeFile(executable,'fixture binary');await writeFile(authFile,JSON.stringify({auth_mode:'chatgpt',tokens:{access_token:'synthetic-access-'.repeat(3),refresh_token:'synthetic-refresh-'.repeat(3),id_token:'synthetic-id-'.repeat(3),account_id:'test-account'}}));
 const hash='a'.repeat(64),brief='Research approved files',run=RunStart.parse({version:1,runId:'registry-run-001',requestId:'registry-request-001',agentId:'registry-agent-001',role:'research',projectId:'1'.repeat(24),taskId:'2'.repeat(24),parentTaskId:'2'.repeat(24),profileRevision:hash,adapterId:'registry-adapter-001',adapterDescriptorDigest:hash,approvalId:'registry-owner-001',approvalDigest:hash,taskRevision:hash,workspaceRef:'workspace:'+hash,inputManifestRef:'manifest:'+hash,briefRef:'brief:'+ledgerDigest(brief),policyRevision:1,policy:{model:'pinned-model',allowedPaths:['a.ts'],tools:['read_files'],maxMinutes:6,tokenBudget:100,maxCostUsd:0,budgetControl:{mode:'observational',hardStop:false}},remaining:{milliseconds:360000,tokens:100,costMicrousd:0},delegationDepth:0,maxOutputBytes:2097152});
 const review=await reviewCodexLaunch({run,brief,executable,authFile,inputs,launchDirectory:join(base,'launch'),privateRoots:[]});let clock=new Date('2026-11-17T01:00:00Z');const directory=join(base,'registry');await initializeCodexLaunchRegistry(directory);
 const options={directory,now:()=>clock,authorizeMutation:()=>true},store=await openCodexLaunchRegistry(options);
 const probe={version:1,probeId:'registry-probe-001',launchDigest:review.digest,runDigest:ledgerDigest(run),executableDigest:review.manifest.executableDigest,configurationDigest:review.manifest.configurationDigest,profileRevision:run.profileRevision,adapterDescriptorDigest:run.adapterDescriptorDigest,ancestryDigest:review.manifest.ancestryDigest,evidenceRef:'evidence:'+hash,observedAt:clock.toISOString(),expiresAt:'2026-11-17T01:30:00Z',checks:{nativeZeroActive:true,nestedChildrenStopped:true,selectedInputReadable:true,excludedRootsDenied:true,networkDenied:true,modelTurnStarted:false}};
 const probeCommand={action:'record_probe',expectedRevision:0,idempotencyKey:'registry-probe-cmd',probe};
 const recorded=()=>store.change(probeCommand);
 const approval=(probeRef:string)=>({action:'approve_launch',expectedRevision:1,idempotencyKey:'registry-approve-cmd',registrationId:'registry-grant-001',run,review,probeRef,credentialStaging:true,expiresAt:'2026-11-17T01:20:00Z'});
 await fn({base,directory,run,review,store,options,probe,probeCommand,recorded,approval,setClock:(time:string)=>clock=new Date(time)});
}finally{await rm(base,{recursive:true,force:true});}}

windowsTest('persistent exact launch approval survives reopen, rejects other scope and revokes immediately',()=>fixture(async f=>{
 assert.equal(f.store.authorize(f.run,f.review.digest),false);const p=f.recorded();assert.equal(p.state.revision,1);const cmd=f.approval(p.probeRef);f.store.change(cmd);const reader=await openCodexLaunchRegistry({directory:f.directory,now:f.options.now});
 assert.equal(reader.authorize(f.run,f.review.digest),true);assert.equal(reader.authorize({...f.run,profileRevision:'f'.repeat(64)},f.review.digest),false);assert.equal(reader.authorize(f.run,'0'.repeat(64)),false);
 f.store.change({action:'revoke_launch',registrationId:'registry-grant-001',expectedRevision:2,idempotencyKey:'registry-revoke-cmd'});assert.equal(reader.authorize(f.run,f.review.digest),false);
}));

windowsTest('journal replay is exact and cannot revive revoked, expired or differently bound grants',()=>fixture(async f=>{
 const p=f.recorded(),cmd=f.approval(p.probeRef);f.store.change(cmd);assert.equal(f.store.change(cmd).replayed,true);assert.throws(()=>f.store.change({...cmd,expiresAt:'2026-11-17T01:25:00Z'}),/refused/i);
 f.setClock('2026-11-17T01:20:00Z');assert.equal(f.store.authorize(f.run,f.review.digest),false);
 f.setClock('2026-11-17T01:00:00Z');f.store.change({action:'revoke_launch',registrationId:'registry-grant-001',expectedRevision:2,idempotencyKey:'registry-revoke-cmd'});assert.equal(f.store.change(cmd).replayed,true);assert.equal(f.store.authorize(f.run,f.review.digest),false);
}));

windowsTest('untrusted mutations and invalid probe/approval bindings create no authority',()=>fixture(async f=>{
 const reader=await openCodexLaunchRegistry({directory:f.directory,now:f.options.now});assert.throws(()=>reader.change(f.probeCommand),/refused/i);
 let checks=0;const revoked=await openCodexLaunchRegistry({...f.options,authorizeMutation:()=>++checks===1});assert.throws(()=>revoked.change(f.probeCommand),/refused/i);assert.equal(f.store.read().revision,0);
 for(const probe of [{...f.probe,checks:{...f.probe.checks,networkDenied:false}},{...f.probe,observedAt:'2026-11-17T01:01:00Z'},{...f.probe,expiresAt:'2026-11-17T02:00:01Z'}])assert.throws(()=>f.store.change({...f.probeCommand,probe}),/refused/i);
 const p=f.recorded();for(const cmd of [{...f.approval(p.probeRef),credentialStaging:false},{...f.approval(p.probeRef),review:{...f.review,digest:'0'.repeat(64)}},{...f.approval(p.probeRef),run:{...f.run,adapterId:'other-adapter-001'}}])assert.throws(()=>f.store.change(cmd),/refused/i);
 assert.equal(f.store.read().revision,1);
}));

windowsTest('transaction interruption, missing receipt or linked registry fails closed without reset',()=>fixture(async f=>{
 const p=f.recorded();let db=new DatabaseSync(join(f.directory,'registry.sqlite'));db.exec("CREATE TRIGGER stop_change BEFORE UPDATE ON registry_state BEGIN SELECT RAISE(ABORT,'synthetic interruption'); END");db.close();assert.throws(()=>f.store.change(f.approval(p.probeRef)),/refused/i);assert.equal(f.store.read().revision,1);
 db=new DatabaseSync(join(f.directory,'registry.sqlite'));db.exec('DROP TRIGGER stop_change');db.close();f.store.change(f.approval(p.probeRef));db=new DatabaseSync(join(f.directory,'registry.sqlite'));db.exec('DELETE FROM registry_commands WHERE revision=1');db.close();assert.equal(f.store.authorize(f.run,f.review.digest),false);assert.throws(()=>f.store.read(),/refused/i);
 await link(join(f.directory,'registry.sqlite'),join(f.base,'linked.sqlite'));await assert.rejects(openCodexLaunchRegistry(f.options),/refused/i);await assert.rejects(initializeCodexLaunchRegistry(f.directory),/refused/i);
}));
