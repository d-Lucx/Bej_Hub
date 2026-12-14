import {reviewRunVaultMemory} from './vault-run-memory.ts';
import {lstat,readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {reviewCodexLaunch} from './codex-launch.ts';
import {runCodexLaunchProbe} from './codex-launch-producer.ts';
import {openCodexLaunchRegistry} from './codex-launch-registry.ts';
import {createCodexQaRuntime} from './codex-research-runtime.ts';
import {attentionCheckBundles,buildScopedLaunchApproval,executeApprovedScopedRun,reviewApprovedScopedRun} from './development-launch-operator.ts';
import {focusedCheckLauncherDigest} from './development-checks.ts';
import {runRegisteredAttentionCheck} from './development-check-runner.ts';
import {configuredExecutionVaultRoots} from './execution-binding.ts';
import {executionFileId} from './execution-read-broker.ts';
import {readApprovedIndependentQaScope} from './independent-qa-scope.ts';
import {ownerDirectory} from './local-owner.ts';
import {candidateControllerPins} from './research-candidate.ts';
import {readRunLedger} from './run-ledger.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {RunStart} from './runtime-protocol.ts';

type Selection=Parameters<typeof readApprovedIndependentQaScope>[0];
type Options={executable:string;authFile:string};
const refused=()=>Error('QA launch requires the approved seal, pinned executable, exact probe and current launch registration.');

async function candidate(selection:Selection,options:Options,verifyProbeLock?:()=>Promise<void>){
 const {preview,context,approval,parentApproval,remaining,manifest}=await readApprovedIndependentQaScope(selection,{verifyProbeLock});
 const {ownerRoot,projects,workspaces}=context,execution=dirname(workspaces),repository=dirname(dirname(execution));
 const directories={execution,projects,workspaces,artifacts:join(ownerRoot,'artifacts')};
 const ledgerDirectory=join(execution,'ledger'),ledger=await readRunLedger({directory:ledgerDirectory});
 if(ledger.revision!==preview.ledgerRevision||ledger.activeRunId!==null)throw refused();
 const prior=ledger.runs.find(row=>row.start.runId===selection.runId)!;
 const [controller,vaultRoots]=await Promise.all([candidateControllerPins(repository,'qa'),configuredExecutionVaultRoots()]);
 const profileRevision=ledgerDigest({role:'qa',controller:controller.digest,manifest:manifest.digest});
 const adapterDescriptorDigest=ledgerDigest({engine:'codex',profileRevision,tools:approval.policy.tools});
 const brief=[preview.task.acceptance,'The Development check is prior evidence. Run the fixed check in this session. Return only JSON with summary, defects and untested.',
  ...manifest.files.map(file=>file.path+' fileId='+executionFileId(manifest,file.path)+' SHA-256='+file.digest)].join('\n');
 const key=ledgerDigest({profileRevision,approval:ledgerDigest(approval),brief});
 const {policy}=approval,run=RunStart.parse({version:1,runId:'qa-'+key.slice(0,32),requestId:'qa-request-'+key.slice(0,24),
  agentId:'cedric-independent-qa',role:'qa',projectId:preview.projectId,taskId:preview.task.id,parentTaskId:preview.task.id,
  profileRevision,adapterId:'codex-local-qa',adapterDescriptorDigest,approvalId:approval.approvalId,approvalDigest:ledgerDigest(approval),
  taskRevision:manifest.taskRevision,workspaceRef:preview.workspaceRef,inputManifestRef:'manifest:'+manifest.digest,
  briefRef:'brief:'+ledgerDigest(brief),policyRevision:1,policy,
  remaining});
 const registrationDirectory=join(ownerRoot,'registry'),probeDirectory=join(ownerRoot,'probes');
 const protectedRoots=[ownerDirectory(),...['probes','patches','change-workspaces','check-bundles'].map(name=>join(ownerRoot,name))];
 const memory=await reviewRunVaultMemory(run,brief,vaultRoots);
 const launch={run,brief,...options,inputs:join(workspaces,run.workspaceRef.slice(10),'inputs'),
  launchDirectory:join(ownerRoot,'launches',run.runId),
  privateRoots:[ledgerDirectory,projects,directories.artifacts,registrationDirectory,...protectedRoots,...vaultRoots],...(memory?{vaultMemory:memory.review}:{})};
 const review=await reviewCodexLaunch(launch);
 if(review.manifest.executableDigest!==focusedCheckLauncherDigest)throw refused();
 const digest=ledgerDigest({review:review.digest,scope:manifest.digest,development:preview.development,controller:controller.digest});
 return {digest,run,review,launch,approval,parentApproval,protectedRoots,registrationDirectory,probeDirectory,
  directories,context,manifest,prior,ledgerDirectory,development:preview.development};
}

export async function previewQaProbe(selection:Selection,options:Options){
 const c=await candidate(selection,options),{manifest}=c.review;
 return {candidateDigest:c.digest,runId:c.run.runId,launchDigest:c.review.digest,model:manifest.model,
  executable:manifest.executable,executableDigest:manifest.executableDigest,scopeExpiry:c.approval.expiresAt,
  canaryRoots:[join(manifest.launchDirectory,'home'),join(manifest.launchDirectory,'control'),...manifest.privateRoots]};
}

export async function probeIndependentQa(selection:Selection,options:Options,reviewedDigest:string){
 const c=await candidate(selection,options);
 if(c.digest!==reviewedDigest)throw refused();
 let consent=true;
 const verifyProbeLock=async()=>{
  const path=join(c.directories.execution,'worker.lock');
  try{
   const info=await lstat(path);
   if(!info.isFile()||info.isSymbolicLink()||info.nlink!==1||info.size>1024)throw refused();
   const lock=JSON.parse(await readFile(path,'utf8'));
   if(lock.version!==1||lock.scope!=='no-model-current-profile-probe'||lock.pid!==process.pid)throw refused();
  }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 };
 try{
  const produced=await runCodexLaunchProbe({run:c.run,review:c.review,inputManifest:c.manifest,
   workspaceDirectory:c.directories.workspaces,executionDirectory:c.directories.execution,probeDirectory:c.probeDirectory,
   authorizeProbe:()=>consent,verifyReview:async()=>{
    const fresh=await candidate(selection,options,verifyProbeLock);
    if(fresh.digest!==reviewedDigest)throw refused();
    return fresh.review;
   }});
  const registry=await openCodexLaunchRegistry({directory:c.registrationDirectory});
  const saved=await produced.register(c.registrationDirectory,{expectedRevision:registry.read().revision,
   idempotencyKey:'qa-probe-'+ledgerDigest(produced.probe).slice(0,32)});
  return {candidateDigest:c.digest,probeRef:saved.probeRef,expiresAt:produced.probe.expiresAt,credentialsCopied:false,modelStarted:false};
 }finally{consent=false;}
}

async function launchReview(selection:Selection,options:Options){
 const c=await candidate(selection,options);
 const registry=await openCodexLaunchRegistry({directory:c.registrationDirectory});
 return {c,...buildScopedLaunchApproval(c,registry.read(),Date.now())};
}
export async function reviewIndependentQaLaunch(selection:Selection,options:Options){
 return (await launchReview(selection,options)).preview;
}
export async function approveIndependentQaLaunch(selection:Selection,options:Options,reviewedDigest:string){
 const {c,command,preview}=await launchReview(selection,options);
 if(preview.digest!==reviewedDigest)throw refused();
 const registry=await openCodexLaunchRegistry({directory:c.registrationDirectory,
  authorizeMutation:next=>next.action==='approve_launch'&&ledgerDigest(next)===preview.commandDigest});
 registry.change(command);
 return {candidateDigest:c.digest,registrationId:command.registrationId,expiresAt:command.expiresAt,credentialsCopied:false,modelStarted:false};
}

export async function reviewIndependentQaApprovedRun(selection:Selection,options:Options,withProbe:boolean){
 const current=await candidate(selection,options);
 return reviewApprovedScopedRun({...current,checkBinding:undefined},{withProbe,checkId:current.development.check.checkId});
}

export async function runApprovedIndependentQa(selection:Selection,options:Options,decision:{reviewedDigest:string;withProbe:boolean;signal:AbortSignal}){
 const inspect=async()=>({...await candidate(selection,options),checkBinding:undefined});
 const checkId=(await inspect()).development.check.checkId;
 return executeApprovedScopedRun({...decision,checkId,candidate:inspect,
  probe:digest=>probeIndependentQa(selection,options,digest),
  start:binding=>startIndependentQa(selection,options,{...binding,signal:decision.signal,cleanupStagedLogin:true})});
}

export async function startIndependentQa(selection:Selection,options:Options,selected:{candidateDigest:string;registrationId:string;signal:AbortSignal;cleanupStagedLogin?:boolean}){
 const c=await candidate(selection,options);
 const {run,development,context}=c;
 const registry=await openCodexLaunchRegistry({directory:c.registrationDirectory});
 if(c.digest!==selected.candidateDigest||!registry.read().approvals.some(row=>row.registrationId===selected.registrationId&&
  row.run.runId===run.runId&&row.review.digest===c.review.digest)||!registry.authorize(run,c.review.digest))throw refused();
 const source={runId:development.runId,manifestRef:development.artifactManifestRef,changeDigest:development.changeDigest,
  candidateRef:development.candidateRef,registrationRef:development.check.registrationRef};
 const priorDigest=ledgerDigest(c.prior),bindingDigest=ledgerDigest(context.candidate.revision);
 const checkController=new AbortController();
 let pending:ReturnType<typeof runRegisteredAttentionCheck>|undefined,confirmed=true;
 const runtime=await createCodexQaRuntime({launch:c.launch,parentApproval:c.parentApproval,
  identity:{adapterId:run.adapterId,adapterDescriptorDigest:run.adapterDescriptorDigest,profileRevision:run.profileRevision},
  directories:c.directories,vaultRoots:configuredExecutionVaultRoots,registrationDirectory:c.registrationDirectory,protectedRoots:c.protectedRoots,
  qa:{development:source,async verifySource(){
   const state=await readRunLedger({directory:c.ledgerDirectory});
   const prior=state.runs.find(row=>row.start.runId===source.runId);
   return ledgerDigest(prior)===priorDigest&&!state.runs.some(row=>row.fence>c.prior.fence&&row.start.role==='development'&&
    row.start.projectId===c.prior.start.projectId&&row.start.taskId===c.prior.start.taskId);
  },async runCheck(signal,authorize){
   if(pending||!await authorize())throw refused();
   confirmed=false;
   pending=runRegisteredAttentionCheck({candidate:context.candidate,...attentionCheckBundles,candidateRef:source.candidateRef,
    reviewDigest:context.candidate.revision.reviewDigest,registrationRef:source.registrationRef},{
    ownerRoot:context.ownerRoot,baselineDirectory:context.workspaces,launcher:options.executable,
    signal:AbortSignal.any([signal,checkController.signal]),
    authorize:async binding=>ledgerDigest({...binding,id:context.candidate.revision.id})===bindingDigest&&await authorize(),
    authorizeCheck:async draft=>draft.candidateRef===source.candidateRef&&'check-registration:'+draft.digest===source.registrationRef&&await authorize(),
    authorizeExecution:draft=>draft.candidateRef===source.candidateRef&&'check-registration:'+draft.digest===source.registrationRef
   });
   const result=await pending;
   confirmed=result.evidence.completion.confirmed&&result.evidence.completion.activeProcesses===0;
   if(!confirmed||!result.publishable||!result.stdout||!result.stderr)throw refused();
   return {...result,stdout:result.stdout,stderr:result.stderr};
  },async stopCheck(){
   checkController.abort();
   await pending?.catch(()=>{});
   return confirmed;
  }}
 });
 if((await candidate(selection,options)).digest!==c.digest)throw refused();
 return runtime.execute({signal:selected.signal,pickup:'manual',cleanupStagedLogin:selected.cleanupStagedLogin});
}
