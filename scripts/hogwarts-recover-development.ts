import {lstat,open,readdir,unlink} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {openCodexLaunchRegistry} from '../src/hogwarts/codex-launch-registry.ts';
import {hostedOffice} from '../src/hogwarts/connection.ts';
import {createExecutionArtifactStore} from '../src/hogwarts/execution-artifact-store.ts';
import {executionDirectory} from '../src/hogwarts/execution-lease.ts';
import {assertExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {ownerDirectory} from '../src/hogwarts/local-owner.ts';
import {projectDirectory,withProjectWriteLock} from '../src/hogwarts/projects.ts';
import {changeRunLedger,readRunLedger} from '../src/hogwarts/run-ledger.ts';
import {ledgerDigest,recoverableAdmittedRun,RunLedgerCommand} from '../src/hogwarts/run-ledger-contracts.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy} from '../src/hogwarts/windows-launch-privacy.ts';

const [mode,runId,terminationEvidenceRef,reviewedDigest,...extra]=process.argv.slice(2);
if(process.platform!=='win32'||hostedOffice()||!/^(development|qa)-[a-f0-9]{32}$/.test(runId??'')||
 !/^evidence:[a-f0-9]{64}$/.test(terminationEvidenceRef??'')||extra.length||
 (mode==='preview'?reviewedDigest!==undefined:mode!=='apply'||!/^[a-f0-9]{64}$/.test(reviewedDigest??''))){
 throw Error('Use preview or apply with the admitted Development or QA run ID and termination reference. Apply also needs the approved review digest.');
}
const role=runId.startsWith('qa-')?'qa':'development';
const action=role==='qa'?'recover_qa':'recover_development';

const execution=executionDirectory(),directory=join(execution,'ledger'),lock=join(execution,'worker.lock');
const owner=ownerDirectory(),root=dirname(owner),launches=join(root,'launches'),launch=join(launches,runId),control=join(launch,'control');
const artifacts=join(root,'artifacts');

async function review(){
 assertExecutionMigration(execution);
 const state=await readRunLedger({directory}),run=recoverableAdmittedRun(state,runId,role);
 const sessionRef=run.sessionRef!;
 await assertWindowsLaunchParent(owner);
 await assertWindowsLaunchPrivacy([root,owner,launches,launch,control,artifacts]);
 await assertWindowsLaunchPrivacy((await readdir(artifacts)).map(name=>join(artifacts,name)));
 if((await readdir(control)).length)throw Error('Native recovery evidence remains in the launch control directory.');

 const registry=await openCodexLaunchRegistry({directory:join(root,'registry')});
 const registryState=registry.read();
 const runDigest=ledgerDigest(run.start);
 const registration=registryState.approvals.find(grant=>ledgerDigest(grant.run)===runDigest);
 if(!registration||registration.review.manifest.launchDirectory!==launch)throw Error('The original exact launch registration is unavailable.');

 let reading=true;
 const store=createExecutionArtifactStore({run:run.start,directory:artifacts,authorize:async()=>reading});
 try{
  const {termination,session}=await store.readTermination(terminationEvidenceRef,sessionRef);
  if(role==='development'&&await store.hasPublishedChangeSet())throw Error('A Development change set was already published.');
  const patchRefs=(state.patchProposals??[]).filter(patch=>patch.runId===runId).map(patch=>patch.patchRef);
  const manifest=registration.review.manifest;
  if(session.executableDigest!==manifest.executableDigest||session.configurationDigest!==manifest.configurationDigest){
   throw Error('The native session does not match the original launch.');
  }
  const body={version:1,action,runId,runDigest,ledgerRevision:state.revision,
   fence:run.fence,sessionRef,terminationEvidenceRef,termination,unknownReason:run.unknownReason,
   usage:run.usage,observedUsage:run.observedUsage,registrationId:registration.registrationId,
   launchDigest:registration.review.digest,grantExpiresAt:registration.expiresAt,grantRevokedAt:registration.revokedAt,
   ...(role==='development'?{registryRevision:registryState.revision,patchRefs}:{}),
   effects:{releaseSlot:true,settleRecordedUsage:true,retainAllocationHistory:true,retainPrivateLaunchDirectory:true}};
  return {body,digest:ledgerDigest(body),grantActive:registration.revokedAt===null&&Date.now()<Date.parse(registration.expiresAt),
   reservationDigest:ledgerDigest(run)};
 }finally{reading=false;}
}

if(mode==='preview'){
 try{await lstat(lock);throw Error('A worker lock exists.');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const {body,digest,grantActive}=await review();
 console.log(JSON.stringify({...body,digest,grantActive},null,2));
}else{
 const lease=await open(lock,'wx',0o600);
 try{
  await withProjectWriteLock(projectDirectory(),async()=>{
   const verified=await review();
   if(verified.digest!==reviewedDigest)throw Error('Recovery review changed. Generate a fresh preview.');
   if(verified.grantActive)throw Error('The original launch grant must expire or be withdrawn before recovery.');
   const {body}=verified;
   const command=RunLedgerCommand.parse({action:body.action,runId,sessionRef:body.sessionRef,terminationEvidenceRef,reviewDigest:verified.digest,
    expectedRevision:body.ledgerRevision,idempotencyKey:ledgerDigest([role==='qa'?'recover-qa':'recover-development',verified.digest])});
   const result=await changeRunLedger(command,{directory,authorize:(next,state)=>
    ledgerDigest(next)===ledgerDigest(command)&&state.revision===body.ledgerRevision&&
    ledgerDigest(recoverableAdmittedRun(state,runId,role))===verified.reservationDigest});
   console.log(JSON.stringify({runId,state:'recovered',ledgerRevision:result.state.revision,reviewDigest:verified.digest}));
  });
 }finally{
  const identity=await lease.stat({bigint:true}).finally(()=>lease.close());
  const current=await lstat(lock,{bigint:true});
  if(current.isFile()&&!current.isSymbolicLink()&&identity.ino===current.ino&&identity.dev===current.dev)await unlink(lock);
  else throw Error('The recovery worker lock changed identity.');
 }
}
