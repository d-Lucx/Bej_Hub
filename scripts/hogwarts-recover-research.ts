import {execFile} from 'node:child_process';
import {lstat,open,readdir,unlink} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {promisify} from 'node:util';
import {hostedOffice} from '../src/hogwarts/connection.ts';
import {createExecutionArtifactStore} from '../src/hogwarts/execution-artifact-store.ts';
import {executionDirectory} from '../src/hogwarts/execution-lease.ts';
import {assertExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {ownerDirectory} from '../src/hogwarts/local-owner.ts';
import {projectDirectory,withProjectWriteLock} from '../src/hogwarts/projects.ts';
import {changeRunLedger,readRunLedger} from '../src/hogwarts/run-ledger.ts';
import {ledgerDigest,recoverableAdmittedRun,recoverableResearchRun,RunLedgerCommand} from '../src/hogwarts/run-ledger-contracts.ts';
import {openCodexLaunchRegistry} from '../src/hogwarts/codex-launch-registry.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy} from '../src/hogwarts/windows-launch-privacy.ts';

const [mode,runId,arg3,arg4,...extra]=process.argv.slice(2);
const hasTermination=/^evidence:[a-f0-9]{64}$/.test(arg3??'');
const terminationEvidenceRef=hasTermination?arg3:undefined;
const reviewedDigest=hasTermination?arg4:arg3;
const unexpected=hasTermination?extra.length>0:arg4!==undefined||extra.length>0;
if(process.platform!=='win32'||hostedOffice()||!/^research-[a-f0-9]{32}$/.test(runId??'')
 ||unexpected||(mode==='preview'?reviewedDigest!==undefined:mode!=='apply'||!/^[a-f0-9]{64}$/.test(reviewedDigest??''))){
 throw Error('Use preview <research-run-id> [<termination-receipt>] or apply <research-run-id> [<termination-receipt>] <approved-review-digest> on the local laptop.');
}
const execution=executionDirectory(),directory=join(execution,'ledger');
const lock=join(execution,'worker.lock'),owner=ownerDirectory(),root=dirname(owner);
const artifacts=join(root,'artifacts');

async function verifyNoAppServer(){
 const systemRoot=process.env.SystemRoot??'C:\\Windows';
 if(!/^[A-Za-z]:\\Windows$/i.test(systemRoot))throw Error('Unexpected Windows system root.');
 const command="$ErrorActionPreference='Stop'; @(Get-CimInstance Win32_Process -Filter \"Name='codex.exe'\" | Where-Object { !$_.CommandLine -or $_.CommandLine -match '\\bapp-server\\s+--stdio\\s+--strict-config(?:\\s|$)' }).Count";
 const {stdout}=await promisify(execFile)(join(systemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
  ['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:10000,maxBuffer:1024});
 if(stdout.trim()!=='0')throw Error('An app-server process is present or its identity cannot be confirmed.');
}

async function preview(){
 assertExecutionMigration(execution);
 const state=await readRunLedger({directory});
 const run=terminationEvidenceRef?recoverableAdmittedRun(state,runId,'research'):recoverableResearchRun(state,runId);
 await assertWindowsLaunchParent(owner);
 await assertWindowsLaunchPrivacy([root,owner,join(root,'launches'),join(root,'launches',runId)]);
 const store=await openCodexLaunchRegistry({directory:join(root,'registry')});
 const registration=store.read().approvals.find(grant=>ledgerDigest(grant.run)===ledgerDigest(run.start));
 if(!registration)throw Error('The original launch grant is missing.');
 if(!terminationEvidenceRef&&mode==='apply'&&store.authorize(run.start,registration.review.digest))throw Error('The original launch grant must be withdrawn or expired before recovery.');
 await verifyNoAppServer();
 if(terminationEvidenceRef){
  const sessionRef=run.sessionRef!;
  await assertWindowsLaunchPrivacy([artifacts]);
  await assertWindowsLaunchPrivacy((await readdir(artifacts)).map(name=>join(artifacts,name)));
  let reading=true;
  const artifactStore=createExecutionArtifactStore({run:run.start,directory:artifacts,authorize:async()=>reading});
  try{
   const {termination,session}=await artifactStore.readTermination(terminationEvidenceRef,sessionRef);
   const manifest=registration.review.manifest;
   if(session.executableDigest!==manifest.executableDigest||session.configurationDigest!==manifest.configurationDigest){
    throw Error('The native session does not match the original launch.');
   }
   const body={version:1,action:'recover_research' as const,runId,ledgerRevision:state.revision,fence:run.fence,
    runDigest:ledgerDigest(run.start),sessionRef,terminationEvidenceRef,termination,
    registrationId:registration.registrationId,launchDigest:registration.review.digest,
    grantExpiresAt:registration.expiresAt,revokedAt:registration.revokedAt,
    ...(run.observedUsage?.tokens.reported==null?{retainedUsage:{elapsedMilliseconds:run.usage?.elapsedMilliseconds??null,
     reportedTokens:null,estimatedTokens:run.observedUsage?.tokens.estimated??null,
     reportedCostMicrousd:run.observedUsage?.costMicrousd.reported??null,estimatedCostMicrousd:run.observedUsage?.costMicrousd.estimated??null}}:{}),
    reason:run.unknownReason,effects:{releaseSlot:true,retainOriginalAllocation:true,retainPrivateLaunchDirectory:true}};
   return {body,digest:ledgerDigest(body)};
  }finally{reading=false;}
 }
 const body={version:1,action:'recover_unadmitted' as const,runId,ledgerRevision:state.revision,fence:run.fence,
  runDigest:ledgerDigest(run.start),registrationId:registration.registrationId,launchDigest:registration.review.digest,
  grantExpiresAt:registration.expiresAt,revokedAt:registration.revokedAt,
  reason:run.unknownReason,effects:{releaseSlot:true,retainOriginalAllocation:true,retainPrivateLaunchDirectory:true}};
 return {body,digest:ledgerDigest(body)};
}

if(mode==='preview'){
 try{await lstat(lock);throw Error('A worker lock exists.');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const reviewed=await preview();
 console.log(JSON.stringify({...reviewed.body,digest:reviewed.digest},null,2));
}else{
 const lease=await open(lock,'wx',0o600);
 try{
  await withProjectWriteLock(projectDirectory(),async()=>{
   const review=await preview();
   if(review.digest!==reviewedDigest)throw Error('Recovery review changed. Generate a fresh preview.');
   const b=review.body;
   const command=b.action==='recover_research'
    ?RunLedgerCommand.parse({action:'recover_research',runId,reviewDigest:review.digest,sessionRef:b.sessionRef,terminationEvidenceRef:b.terminationEvidenceRef,expectedRevision:b.ledgerRevision,idempotencyKey:ledgerDigest(['recover-research',review.digest])})
    :RunLedgerCommand.parse({action:'recover_unadmitted',runId,reviewDigest:review.digest,expectedRevision:b.ledgerRevision,idempotencyKey:ledgerDigest(['recover-unadmitted',review.digest])});
   const result=await changeRunLedger(command,{directory,authorize:(next,state)=>
    ledgerDigest(next)===ledgerDigest(command)&&state.revision===b.ledgerRevision
    &&ledgerDigest((b.action==='recover_research'?recoverableAdmittedRun(state,runId,'research'):recoverableResearchRun(state,runId)).start)===b.runDigest});
   console.log(JSON.stringify({runId,state:'recovered',ledgerRevision:result.state.revision,reviewDigest:review.digest}));
  });
 }finally{await lease.close();await unlink(lock);}
}
