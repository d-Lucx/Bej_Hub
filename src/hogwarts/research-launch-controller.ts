import {randomBytes} from 'node:crypto';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {dirname,join} from 'node:path';
import {homedir} from 'node:os';
import {createCodexLaunchOperator,privateLaunchOwnerIdentity} from './codex-launch-operator.ts';
import {openCodexLaunchRegistry} from './codex-launch-registry.ts';
import {ownerDirectory} from './local-owner.ts';
import {recordReviewedResearchProbe,reviewResearchCandidate,type ResearchCandidate} from './research-candidate.ts';
import {createCodexResearchRuntime} from './codex-research-runtime.ts';
import {configuredExecutionVaultRoots} from './execution-binding.ts';
import {readRunLedger} from './run-ledger.ts';

const refused=()=>Error('Research launch decision unavailable. Refresh the exact local owner review.');
type Operator=ReturnType<typeof createCodexLaunchOperator>;
type Registration=Awaited<ReturnType<Operator['approve']>>['registration'];
export type ResearchStartSelection={projectId:string;runId:string;registrationId:string};
const receipt=(r:Registration)=>({registrationId:r.registrationId,runId:r.run.runId,projectId:r.run.projectId,approvedAt:r.approvedAt,expiresAt:r.expiresAt,revokedAt:r.revokedAt});
const effects=()=>({credentialsCopied:false as const,modelStarted:false as const});
/** Retention policy only; caller must authenticate the exact operator preview before insertion. */
export function retainLaunchPreview<T>(previews:Map<string,T>,key:string,value:T,withdrawal:boolean){
 if(previews.size>=64){if(!withdrawal)throw refused();previews.delete(previews.keys().next().value!);}previews.set(key,value);
}

async function executeResearch(candidate:ResearchCandidate,signal:AbortSignal,confirmOwner:()=>Promise<boolean>,cleanupStagedLogin=false){
 const runtime=await createCodexResearchRuntime({
  launch:candidate.launch,parentApproval:candidate.parentApproval,identity:candidate.identity,
  directories:candidate.directories,registrationDirectory:candidate.registrationDirectory,
  protectedRoots:candidate.protectedRoots,vaultRoots:configuredExecutionVaultRoots
 });
 if(!await confirmOwner())throw refused();
 signal.throwIfAborted();
 await runtime.execute({signal,pickup:'manual',cleanupStagedLogin});
}

/** Controller-only dependencies. HTTP callers select an existing project/run, never a path or policy.
 * Retain each operator with its session-bound preview across requests; restart discards only previews.
 * Registry-backed withdrawal needs no source/candidate/configuration access, including after restart. */
export function createResearchLaunchController(options:{
 candidate:()=>Promise<ResearchCandidate>;registryDirectory:string;ownerDirectory:string;now?:()=>Date;
 execute?:typeof executeResearch;executionDirectory?:string;probe?:typeof recordReviewedResearchProbe;
}){
 const now=options.now??(()=>new Date());
 type PendingProbe={identity:string;digest:string;registryRevision:number;candidate:ResearchCandidate};
 const previews=new Map<string,{operator:Operator;expires:number;pendingProbe?:PendingProbe;approveAndRun?:{digest:string;approvalDigest:string}}>();
 let starting=false;
 const prune=()=>{const time=now().getTime();if(!Number.isFinite(time))throw refused();for(const [id,p] of previews)if(p.expires<=time)previews.delete(id);};
 const details=(candidate:ResearchCandidate)=>{
  const {run,review,launch}=candidate,m=review.manifest;
  return {launchDigest:review.digest,model:m.model,files:[...run.policy.allowedPaths],policy:structuredClone(run.policy),inputManifestRef:m.inputManifestRef,executable:m.executable,executableDigest:m.executableDigest,configurationDigest:m.configurationDigest,credentialSource:launch.authFile,credentialTarget:join(m.launchDirectory,'home','auth.json'),...(m.vaultMemory?{vaultMemory:m.vaultMemory}:{})};
 };
 return {
  async preview(request:Request,selection:{projectId:string;runId?:string;attempt?:'next'}){
   prune();
   const registry=await openCodexLaunchRegistry({directory:options.registryDirectory,now}),state=registry.read();
   if(selection.runId&&selection.attempt)throw refused();
   const projectGrants=state.approvals.filter(r=>r.run.projectId===selection.projectId);
   const requested=selection.attempt==='next'?await options.candidate():undefined;
   if(requested&&(requested.workerBusy||requested.run.projectId!==selection.projectId||requested.registrationDirectory!==options.registryDirectory))throw refused();
   if(requested&&projectGrants.some(r=>r.run.runId!==requested.run.runId&&registry.authorize(r.run,r.review.digest)))throw refused();
   const exactRun=selection.runId??requested?.run.runId;
   const existing=exactRun?projectGrants.find(r=>r.run.runId===exactRun):projectGrants.at(-1);
   if(selection.runId&&!existing)throw refused();
   if(existing?.revokedAt)return {status:'revoked' as const,registration:receipt(existing),effects:effects()};
   if(!existing&&previews.size>=64)throw refused();
   const candidate=existing?undefined:requested??await options.candidate();
   if(candidate&&(candidate.workerBusy||candidate.run.projectId!==selection.projectId||candidate.registrationDirectory!==options.registryDirectory))throw refused();
   const run=existing?.run??candidate!.run;
   const operator=createCodexLaunchOperator({run,registryDirectory:options.registryDirectory,ownerDirectory:options.ownerDirectory,now,review:async()=>{
    if(existing)return existing.review;
    const fresh=await options.candidate();if(fresh.workerBusy||fresh.digest!==candidate!.digest)throw refused();return fresh.review;
   }});
   const time=now().getTime();
   if(candidate&&!state.probes.some(({probe:p})=>p.launchDigest===candidate.review.digest&&p.runDigest===ledgerDigest(run)&&Date.parse(p.observedAt)<=time&&Date.parse(p.expiresAt)>time)){
    const identity=await privateLaunchOwnerIdentity(request,options.ownerDirectory,now,false);
    const clock=now().getTime(),expires=Math.min(clock+60000,Date.parse(candidate.parentApproval.expiresAt));
    if(!(expires>clock))throw refused();
    const previewId=randomBytes(24).toString('hex');
    const digest=ledgerDigest({action:'approve_and_run',previewId,candidateDigest:candidate.digest,registryRevision:state.revision,credentials:true,probe:true,cleanup:true});
    const pendingProbe={identity,digest,candidate,registryRevision:state.revision};
    prune();retainLaunchPreview(previews,previewId,{operator,expires,pendingProbe},false);
    return {status:'preview' as const,projectId:run.projectId,taskId:run.taskId,runId:run.runId,action:'approve_launch' as const,previewId,commandDigest:digest,runCommandDigest:digest,expiresAt:new Date(expires).toISOString(),grantExpiresAt:candidate.parentApproval.expiresAt,review:details(candidate),probeIncluded:true as const,effects:effects(),registration:undefined,canStart:false,runState:null,startBlockReason:null};
   }
   const p=await operator.preview(request),m=p.review.manifest;
   const ledger=p.registration&&options.executionDirectory
    ?await readRunLedger({directory:join(options.executionDirectory,'ledger')}).catch(()=>null)
    :undefined;
   const saved=ledger?.runs.find(entry=>entry.start.runId===run.runId);
   const hasAuthority=!!p.registration&&registry.authorize(run,p.review.digest);
   const available=hasAuthority&&!starting&&ledger!==null&&!saved&&!ledger?.activeRunId;
   const current=available?(requested??await options.candidate().catch(()=>null)):null;
   const canStart=!!current&&!current.workerBusy&&current.registrationDirectory===options.registryDirectory
    &&current.run.runId===run.runId&&current.review.digest===p.review.digest&&registry.authorize(run,p.review.digest);
   const startBlockReason=available&&!canStart?'profile_changed':!hasAuthority&&!saved?'grant_inactive':null;
   const approveAndRun=p.action==='approve_launch'?{digest:ledgerDigest({action:'approve_and_run',approvalDigest:p.commandDigest,candidateDigest:candidate!.digest,cleanup:true}),approvalDigest:p.commandDigest}:undefined;
   prune();retainLaunchPreview(previews,p.previewId,{operator,expires:Date.parse(p.expiresAt),approveAndRun},p.action==='revoke_launch');
   return {status:'preview' as const,projectId:run.projectId,taskId:run.taskId,runId:run.runId,action:p.action,previewId:p.previewId,commandDigest:p.commandDigest,expiresAt:p.expiresAt,
    runCommandDigest:approveAndRun?.digest,grantExpiresAt:p.command.action==='approve_launch'?p.command.expiresAt:p.registration!.expiresAt,
    probeIncluded:false as const,review:{launchDigest:p.review.digest,model:m.model,files:[...run.policy.allowedPaths],policy:structuredClone(run.policy),inputManifestRef:m.inputManifestRef,executable:m.executable,executableDigest:m.executableDigest,configurationDigest:m.configurationDigest,credentialSource:p.action==='approve_launch'?candidate!.launch.authFile:null,credentialTarget:join(m.launchDirectory,'home','auth.json'),
     ...(m.vaultMemory?{vaultMemory:m.vaultMemory}:{})},
    ...(p.registration?{registration:receipt(p.registration),canStart,startBlockReason,runState:saved?.state??null}:{}),effects:effects()};
  },
  async approve(request:Request,input:{previewId:string;commandDigest:string;credentialStaging:true}){
   prune();const p=previews.get(input.previewId);if(!p)throw refused();const result=await p.operator.approve(request,input);
   return {status:result.registration.revokedAt?'revoked' as const:'registered' as const,replayed:result.replayed,revision:result.revision,registration:receipt(result.registration),effects:effects()};
  },
  async approveAndRun(request:Request,input:{previewId:string;commandDigest:string;credentialStaging:true},confirmOwner:()=>Promise<boolean>){
   if(starting)throw refused();
   starting=true;
   try{
    prune();const p=previews.get(input.previewId);if(!p||!await confirmOwner())throw refused();
    request.signal.throwIfAborted();
    let registration:Registration;
    if(p.pendingProbe){
     const pending=p.pendingProbe;
     const ownerMatches=async()=>!request.signal.aborted&&await confirmOwner()&&await privateLaunchOwnerIdentity(request,options.ownerDirectory,now,true)===pending.identity;
     if(input.commandDigest!==pending.digest||!await ownerMatches())throw refused();
     const fresh=await options.candidate();
     if(fresh.digest!==pending.candidate.digest||fresh.workerBusy)throw refused();
     const registry=await openCodexLaunchRegistry({directory:options.registryDirectory,now});
     const state=registry.read();
     if(state.revision!==pending.registryRevision||state.approvals.some(r=>r.run.runId===fresh.run.runId))throw refused();
     previews.delete(input.previewId);
     await (options.probe??recordReviewedResearchProbe)(fresh,options.candidate,()=>!request.signal.aborted,ownerMatches);
     if(!await ownerMatches())throw refused();
     const current=await p.operator.preview(request);
     if(current.action!=='approve_launch')throw refused();
     const decision=await p.operator.approve(request,{previewId:current.previewId,commandDigest:current.commandDigest,credentialStaging:true});
     if(decision.replayed)throw refused();
     registration=decision.registration;
    }else{
     if(!p.approveAndRun||p.approveAndRun.digest!==input.commandDigest)throw refused();
     const decision=await p.operator.approve(request,{...input,commandDigest:p.approveAndRun.approvalDigest});
     if(decision.replayed)throw refused();
     registration=decision.registration;
    }
    const candidate=await options.candidate();
    if(candidate.workerBusy||!await confirmOwner())throw refused();
    request.signal.throwIfAborted();
    const registry=await openCodexLaunchRegistry({directory:options.registryDirectory,now});
    if(candidate.run.runId!==registration.run.runId||!registry.authorize(candidate.run,candidate.review.digest))throw refused();
    await (options.execute??executeResearch)(candidate,request.signal,confirmOwner,true);
    return {status:'completed' as const,...receipt(registration)};
   }finally{starting=false;}
  },
  async revoke(request:Request,input:{previewId:string;commandDigest:string}){
   prune();const p=previews.get(input.previewId);if(!p)throw refused();const result=await p.operator.revoke(request,input);
   return {status:'revoked' as const,replayed:result.replayed,revision:result.revision,registration:receipt(result.registration),effects:effects()};
  },
  async start(request:Request,selection:ResearchStartSelection,confirmOwner:()=>Promise<boolean>){
   if(starting)throw refused();
   starting=true;
   try{
    request.signal.throwIfAborted();
    const registry=await openCodexLaunchRegistry({directory:options.registryDirectory,now});
    const grant=registry.read().approvals.find(item=>item.registrationId===selection.registrationId
     &&item.run.projectId===selection.projectId&&item.run.runId===selection.runId);
    if(!grant||!registry.authorize(grant.run,grant.review.digest))throw refused();
    const candidate=await options.candidate();
    if(candidate.workerBusy||candidate.registrationDirectory!==options.registryDirectory
     ||candidate.run.runId!==grant.run.runId||!registry.authorize(candidate.run,candidate.review.digest))throw refused();
    if(!await confirmOwner())throw refused();
    request.signal.throwIfAborted();
    await (options.execute??executeResearch)(candidate,request.signal,confirmOwner);
    return {status:'completed' as const,...selection};
   }finally{starting=false;}
  }
 };
}

/** Missing configuration blocks new grants, but never prevents withdrawal of a persisted grant. */
export function localResearchLaunchController(){
 const owner=ownerDirectory();
 return createResearchLaunchController({ownerDirectory:owner,registryDirectory:join(dirname(owner),'registry'),executionDirectory:join(process.cwd(),'data','hogwarts-execution'),candidate:async()=>{
  const executable=process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE;if(!executable)throw refused();
  return reviewResearchCandidate({executable,authFile:join(process.env.CODEX_HOME||join(homedir(),'.codex'),'auth.json'),ownerDirectory:owner});
 }});
}
