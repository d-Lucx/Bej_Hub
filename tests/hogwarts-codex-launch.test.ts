import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,mkdir,writeFile,readFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {protectWindowsLaunchDirectory} from '../src/hogwarts/windows-launch-privacy.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import {reviewCodexLaunch,prepareCodexLaunch} from '../src/hogwarts/codex-launch.ts';
import {symlink,link} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const windowsTest=process.platform==='win32'?test:test.skip;

const run=()=>RunStart.parse({version:1,runId:'launch-run-0001',requestId:'launch-request-001',agentId:'launch-agent-001',role:'research',projectId:'1'.repeat(24),taskId:'2'.repeat(24),parentTaskId:'2'.repeat(24),profileRevision:'3'.repeat(64),adapterId:'launch-adapter-001',adapterDescriptorDigest:'4'.repeat(64),approvalId:'launch-approval-001',approvalDigest:'5'.repeat(64),taskRevision:'6'.repeat(64),workspaceRef:'workspace:'+'7'.repeat(64),inputManifestRef:'manifest:'+'8'.repeat(64),briefRef:'brief:'+'9'.repeat(64),policyRevision:1,policy:{model:'codex-test',allowedPaths:['a.ts'],tools:['read_files'],maxMinutes:6,tokenBudget:100,maxCostUsd:0,budgetControl:{mode:'observational',hardStop:false}},remaining:{milliseconds:360000,tokens:100,costMicrousd:0},delegationDepth:0,maxOutputBytes:2097152});
const secret='synthetic-secret-never-echo-'+ 'x'.repeat(40);
const noNativeStart=async()=>{assert.fail('Fixture must never start a native job');};
let fixtureRoot:string;
if(process.platform==='win32')before(async()=>{fixtureRoot=await mkdtemp(join(await realpath(tmpdir()),'hw-launch-suite-'));await protectWindowsLaunchDirectory(fixtureRoot);});
after(async()=>{if(fixtureRoot)await rm(fixtureRoot,{recursive:true,force:true});});
async function fixture(fn:(options:Parameters<typeof reviewCodexLaunch>[0],base:string)=>Promise<void>){
 const base=await mkdtemp(join(fixtureRoot,'case-'));
 try{
  const executable=join(base,'codex.exe'),authFile=join(base,'source','auth.json'),inputs=join(base,'inputs'),launchDirectory=join(base,'private-launch');
  await protectWindowsLaunchDirectory(base);
  await mkdir(inputs);
  await mkdir(join(base,'source'));
  await writeFile(executable,'synthetic binary');
  await writeFile(authFile,JSON.stringify({auth_mode:'chatgpt',OPENAI_API_KEY:null,tokens:{access_token:secret,refresh_token:secret,id_token:secret,account_id:'synthetic-account'},last_refresh:'2026-11-17T00:00:00Z'}));
  await fn({run:run(),brief:'Inspect approved files only.',executable,authFile,inputs,launchDirectory,privateRoots:[]},base);
 }finally{await rm(base,{recursive:true,force:true});}
}

windowsTest('launch review is deterministic, redacted, and binds immutable run/brief/config/account',()=>fixture(async options=>{
 const a=await reviewCodexLaunch(options),b=await reviewCodexLaunch(options);assert.deepEqual(a,b);assert.equal(a.manifest.authentication.mode,'existing-chatgpt-login');assert.equal(a.manifest.liveDispatchAllowed,false);assert.equal(JSON.stringify(a).includes(secret),false);
 assert.notEqual((await reviewCodexLaunch({...options,brief:'changed'})).digest,a.digest);const changed=run();changed.approvalDigest='f'.repeat(64);assert.notEqual((await reviewCodexLaunch({...options,run:changed})).digest,a.digest);
}));

windowsTest('missing approval and revoked authority create no launch directory',()=>fixture(async options=>{
 const reviewed=await reviewCodexLaunch(options);
 await assert.rejects(prepareCodexLaunch(options,{reviewedDigest:'0'.repeat(64),authorize:async()=>true,startJob:noNativeStart}),/refused/i);
 await assert.rejects(prepareCodexLaunch(options,{reviewedDigest:reviewed.digest,authorize:async()=>false,startJob:noNativeStart}),/refused/i);
 await assert.rejects(readdir(options.launchDirectory),/ENOENT/);
}));

windowsTest('preparation copies only auth and generated config; launch is one-use and sanitized',()=>fixture(async options=>{
 const reviewed=await reviewCodexLaunch(options),original=await readFile(options.authFile);let calls=0;let launch:unknown;
 const prepared=await prepareCodexLaunch(options,{reviewedDigest:reviewed.digest,authorize:async()=>true,startJob:async value=>{calls++;launch=value;return {synthetic:true} as never;}});
 assert.equal(calls,0);assert.deepEqual((await readdir(prepared.home)).sort(),['appdata','auth.json','config.toml','localappdata']);assert.deepEqual(await readFile(options.authFile),original);
 prepared.review.manifest.args.splice(0,3,'exec','unapproved model prompt');prepared.review.digest='0'.repeat(64);
 await prepared.jobFactory();assert.equal(calls,1);await assert.rejects(prepared.jobFactory(),/refused/i);
 const value=launch as {environment:Record<string,string>;args:string[];workerReadableRoots:string[]};assert.deepEqual(value.args,['app-server','--stdio','--strict-config']);assert.equal(value.environment.CODEX_HOME,prepared.home);assert.equal(value.environment.OPENAI_API_KEY,undefined);assert.equal(value.environment.DISCORD_TOKEN,undefined);assert.equal(value.workerReadableRoots.includes(prepared.home),false);assert.equal(JSON.stringify(prepared.review).includes(secret),false);
 await assert.rejects(prepareCodexLaunch(options,{reviewedDigest:reviewed.digest,authorize:async()=>true,startJob:noNativeStart}),/refused/i);
}));

for(const exitCode of [0,1])windowsTest('approved run removes only its staged login after native exit '+exitCode,()=>fixture(async options=>{
 const reviewed=await reviewCodexLaunch(options);
 const source=await readFile(options.authFile);
 const prepared=await prepareCodexLaunch(options,{reviewedDigest:reviewed.digest,authorize:async()=>true,cleanupStagedLogin:true,
  startJob:async()=>({completion:Promise.resolve({confirmed:true,activeProcesses:0,reason:'exit',exitCode})}) as never});
 await prepared.jobFactory();
 await prepared.cleanup();
 await assert.rejects(readFile(join(prepared.home,'auth.json')),/ENOENT/);
 assert.deepEqual(await readFile(options.authFile),source);
 assert.ok((await readdir(prepared.home)).includes('config.toml'));
}));

windowsTest('approved run retains staged login if native termination is uncertain',()=>fixture(async options=>{
 const review=await reviewCodexLaunch(options);
 const prepared=await prepareCodexLaunch(options,{reviewedDigest:review.digest,authorize:async()=>true,cleanupStagedLogin:true,
  startJob:async()=>({completion:Promise.resolve({confirmed:false,activeProcesses:1,reason:'cancel'})}) as never});
 await prepared.jobFactory();
 await assert.rejects(prepared.cleanup(),/refused/);
 assert.ok((await readdir(prepared.home)).includes('auth.json'));
}));

windowsTest('changed credentials and executable refuse before staging',()=>fixture(async options=>{
 const review=await reviewCodexLaunch(options);await writeFile(options.executable,'changed');await assert.rejects(prepareCodexLaunch(options,{reviewedDigest:review.digest,authorize:async()=>true,startJob:noNativeStart}),/refused/i);await assert.rejects(readdir(options.launchDirectory),/ENOENT/);
 await writeFile(options.executable,'synthetic binary');await writeFile(options.authFile,JSON.stringify({auth_mode:'apikey',OPENAI_API_KEY:secret}));await assert.rejects(reviewCodexLaunch(options),e=>e instanceof Error&&/refused/i.test(e.message)&&!e.message.includes(secret));
}));

windowsTest('changed staged configuration cannot spawn',()=>fixture(async options=>{
 const review=await reviewCodexLaunch(options);let allowed=true,calls=0;const prepared=await prepareCodexLaunch(options,{reviewedDigest:review.digest,authorize:async()=>allowed,startJob:async()=>{calls++;return {} as never;}});
 await writeFile(join(prepared.home,'config.toml'),'ambient');await assert.rejects(prepared.jobFactory(),/refused/i);assert.equal(calls,0);
}));

windowsTest('revoked authority before native startup never calls the process factory',()=>fixture(async options=>{
 const reviewed=await reviewCodexLaunch(options);let allowed=true,calls=0;
 const prepared=await prepareCodexLaunch(options,{reviewedDigest:reviewed.digest,authorize:async()=>allowed,startJob:async()=>{calls++;return {} as never;}});
 allowed=false;await assert.rejects(prepared.jobFactory(),/refused/i);assert.equal(calls,0);
}));

windowsTest('changed staged credential content blocks startup',()=>fixture(async options=>{
 const reviewed=await reviewCodexLaunch(options);let calls=0;const prepared=await prepareCodexLaunch(options,{reviewedDigest:reviewed.digest,authorize:async()=>true,startJob:async()=>{calls++;return {} as never;}});
 await writeFile(join(prepared.home,'auth.json'),'replacement credential');await assert.rejects(prepared.jobFactory(),/refused/i);assert.equal(calls,0);
}));

windowsTest('stale credential review and authority lost during preparation retain recovery without exposing tokens',()=>fixture(async options=>{
 const reviewed=await reviewCodexLaunch(options),bytes=await readFile(options.authFile);await writeFile(options.authFile,Buffer.concat([bytes,Buffer.from('\n')]));
 await assert.rejects(prepareCodexLaunch(options,{reviewedDigest:reviewed.digest,authorize:async()=>true,startJob:noNativeStart}),/refused/i);
 await assert.rejects(readdir(options.launchDirectory),/ENOENT/);
 const fresh=await reviewCodexLaunch(options);
 let checks=0;
 await assert.rejects(prepareCodexLaunch(options,{reviewedDigest:fresh.digest,authorize:async()=>++checks<3,startJob:noNativeStart}),e=>e instanceof Error&&/refused/i.test(e.message)&&!e.message.includes(secret));
 assert.equal(checks,3);
 assert.ok((await readdir(options.launchDirectory)).includes('home'));assert.deepEqual(await readFile(options.authFile),Buffer.concat([bytes,Buffer.from('\n')]));
}));

windowsTest('linked credentials, linked ancestors and unexpected staged content refuse launch',()=>fixture(async(options,base)=>{
 const alias=join(base,'linked-auth.json');await link(options.authFile,alias);await assert.rejects(reviewCodexLaunch({...options,authFile:alias}),/refused/i);await rm(alias);
 const linked=join(base,'linked-inputs');await symlink(options.inputs,linked,'junction');await assert.rejects(reviewCodexLaunch({...options,inputs:linked}),/refused/i);
 const reviewed=await reviewCodexLaunch(options);let calls=0;const prepared=await prepareCodexLaunch(options,{reviewedDigest:reviewed.digest,authorize:async()=>true,startJob:async()=>{calls++;return {} as never;}});await writeFile(join(prepared.home,'AGENTS.md'),'unexpected ambient context');await assert.rejects(prepared.jobFactory(),/refused/i);assert.equal(calls,0);
}));



windowsTest('broadened NTFS read permissions fail the final privacy check before native launch',()=>fixture(async options=>{
 const review=await reviewCodexLaunch(options);let calls=0;const prepared=await prepareCodexLaunch(options,{reviewedDigest:review.digest,authorize:async()=>true,startJob:async()=>{calls++;return {} as never;}});
 await promisify(execFile)(join(process.env.SystemRoot??'C:\\Windows','System32','icacls.exe'),[prepared.home,'/grant','*S-1-1-0:(OI)(CI)R'],{windowsHide:true});
 await assert.rejects(prepared.jobFactory(),/refused/i);assert.equal(calls,0);
}));

windowsTest('unsafe grandparent ancestry is refused even when the immediate staging parent is private',()=>fixture(async(options,base)=>{
 const parent=join(base,'protected-parent');await mkdir(parent);await protectWindowsLaunchDirectory(parent);
 await promisify(execFile)(join(process.env.SystemRoot??'C:\\Windows','System32','icacls.exe'),[base,'/grant','*S-1-1-0:(OI)(CI)M'],{windowsHide:true});
 const nested={...options,launchDirectory:join(parent,'launch')};await assert.rejects(reviewCodexLaunch(nested),/refused/i);
 await assert.rejects(readdir(nested.launchDirectory),/ENOENT/);
}));

windowsTest('current CLI OAuth provenance is bound and preserved while unsupported metadata is refused',()=>fixture(async options=>{
 const legacy=await reviewCodexLaunch(options),auth=JSON.parse(await readFile(options.authFile,'utf8'));
 auth.tokens.oauth_provenance={issuer:'https://auth.openai.com',client_id:'synthetic-official-client'};auth.tokens.login_owner_id='synthetic-login-owner';await writeFile(options.authFile,JSON.stringify(auth));
 const current=await reviewCodexLaunch(options);assert.notEqual(current.digest,legacy.digest);assert.equal(JSON.stringify(current).includes('synthetic-login-owner'),false);assert.equal(JSON.stringify(current).includes('synthetic-official-client'),false);
 const prepared=await prepareCodexLaunch(options,{reviewedDigest:current.digest,authorize:async()=>true,startJob:async()=>{throw Error('No native start expected.');}});assert.deepEqual(JSON.parse(await readFile(join(prepared.home,'auth.json'),'utf8')),auth);
 for(const tokens of [{...auth.tokens,oauth_provenance:{issuer:'https://unapproved.invalid',client_id:'synthetic-client'}},{...auth.tokens,oauth_provenance:{...auth.tokens.oauth_provenance,unexpected:'synthetic-private-value'}},{...auth.tokens,login_owner_id:42}]){await writeFile(options.authFile,JSON.stringify({...auth,tokens}));await assert.rejects(reviewCodexLaunch(options),error=>error instanceof Error&&/refused/i.test(error.message)&&!error.message.includes('synthetic-private-value'));}
}));
