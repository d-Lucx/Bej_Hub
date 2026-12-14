import {join} from 'node:path';
import {LaunchRegistryCommand,openCodexLaunchRegistry} from './codex-launch-registry.ts';
import {createCodexDevelopmentRuntime} from './codex-research-runtime.ts';
import {approveDevelopmentRetry,probeApprovedDevelopmentCandidate,reviewDevelopmentCandidate,reviewDevelopmentRetry,type DevelopmentCandidate} from './development-candidate.ts';
import {inspectCodexLaunchIdentity} from './codex-launch.ts';
import {candidateControllerPins} from './research-candidate.ts';
import {verifyVaultMemoryCheckBundles} from './development-check-bundles.ts';
import {selectedDevelopmentCheck} from './development-review.ts';
import {focusedCheckLauncherDigest,type DevelopmentCheckReview} from './development-checks.ts';
import {configuredExecutionVaultRoots} from './execution-binding.ts';
import {readOriginalExecutionSeal} from './execution-workspaces.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';

type Options=Parameters<typeof reviewDevelopmentCandidate>[0];
type RegistryState=ReturnType<Awaited<ReturnType<typeof openCodexLaunchRegistry>>['read']>;
export const attentionCheckBundles={
 supportRef:'check-support:bb3ee29ad7b2a9bd5e178121504ab2ae20cc19a1888e0d71a592f0ffce6eda20',
 dependencyRef:'check-dependencies:e1de098fde35a2753c85284900e907da59c5b9874209d87ca1688bf6222aba75'
};
const bundlesFor=(candidate:Pick<DevelopmentCandidate,'checkBinding'>)=>candidate.checkBinding
 ? {supportRef:candidate.checkBinding.supportRef,dependencyRef:candidate.checkBinding.dependencyRef}:attentionCheckBundles;
const refused=()=>Error('Development launch requires the exact current candidate, a fresh containment probe and owner consent.');

async function idleCandidate(options:Options){
 const candidate=await reviewDevelopmentCandidate(options);
 if(candidate.workerBusy||candidate.review.manifest.executableDigest!==focusedCheckLauncherDigest)throw refused();
 return candidate;
}

type ScopedCandidate=Pick<DevelopmentCandidate,'digest'|'run'|'review'|'approval'|'launch'|'checkBinding'|'registrationDirectory'>;
type RunApprovedOptions={withProbe:boolean;checkId:string;}
function matchingScopedProbe(candidate:Pick<ScopedCandidate,'run'|'review'>,state:RegistryState,time:number){
 const {run,review}=candidate,m=review.manifest;
 return state.probes.filter(({probe:p,recordedAt})=>p.launchDigest===review.digest&&p.runDigest===m.runDigest&&
  p.executableDigest===m.executableDigest&&p.configurationDigest===m.configurationDigest&&p.profileRevision===run.profileRevision&&
  p.adapterDescriptorDigest===run.adapterDescriptorDigest&&p.ancestryDigest===m.ancestryDigest&&
  Date.parse(recordedAt)<=time&&Date.parse(p.expiresAt)>time).at(-1);
}

export function reviewApprovedScopedRun(candidate:ScopedCandidate,options:RunApprovedOptions){
 const body={version:1,action:'run-approved',candidateDigest:candidate.digest,runId:candidate.run.runId,
  projectId:candidate.run.projectId,taskId:candidate.run.taskId,scopeExpiresAt:candidate.approval.expiresAt,
  policy:candidate.run.policy,inputManifestRef:candidate.run.inputManifestRef,launchDigest:candidate.review.digest,
  executableDigest:candidate.review.manifest.executableDigest,checkId:options.checkId,...bundlesFor(candidate),
  withProbe:options.withProbe,allowProbeIfMissing:true,credentialStaging:true,cleanupStagedLogin:true};
 return {...body,digest:ledgerDigest(body)};
}

/** Keep exact proof registration and the worker lease as the execution authorities. */
export async function executeApprovedScopedRun<T>(options:RunApprovedOptions&{
 reviewedDigest:string;signal:AbortSignal;candidate:()=>Promise<ScopedCandidate>;
 probe:(digest:string)=>Promise<unknown>;start:(selection:{candidateDigest:string;registrationId:string})=>Promise<T>;
}){
 options.signal.throwIfAborted();
 const candidate=await options.candidate();
 const requireReview=(current:ScopedCandidate)=>{
  if(reviewApprovedScopedRun(current,options).digest!==options.reviewedDigest)throw refused();
  options.signal.throwIfAborted();
 };
 requireReview(candidate);
 const registry=await openCodexLaunchRegistry({directory:candidate.registrationDirectory});
 if(registry.read().approvals.some(grant=>grant.run.runId===candidate.run.runId))throw refused();
 if(options.withProbe||!matchingScopedProbe(candidate,registry.read(),Date.now()))await options.probe(candidate.digest);
 const fresh=await options.candidate();requireReview(fresh);
 const {command,preview}=buildScopedLaunchApproval(fresh,registry.read(),Date.now());
 const writer=await openCodexLaunchRegistry({directory:fresh.registrationDirectory,
  authorizeMutation:input=>!options.signal.aborted&&input.action==='approve_launch'&&ledgerDigest(input)===preview.commandDigest});
 requireReview(await options.candidate());
 if(writer.change(command).replayed)throw refused();
 options.signal.throwIfAborted();
 return options.start({candidateDigest:fresh.digest,registrationId:command.registrationId});
}

/** Hash the schema-parsed command in the same field order the registry uses for authorization. */
export function buildScopedLaunchApproval(candidate:Pick<DevelopmentCandidate,'digest'|'run'|'review'|'approval'|'launch'|'checkBinding'>,state:RegistryState,time:number){
 const {run,review}=candidate,m=review.manifest;
 const role=run.role;
 if(role!=='development'&&role!=='qa')throw refused();
 if(state.approvals.some(item=>item.run.runId===run.runId))throw Error('This run already has a launch registration.');
 const match=matchingScopedProbe(candidate,state,time);
 if(!match)throw Error('Run the freshly approved no-model probe before reviewing launch.');
 const expiresAt=new Date(Math.min(Date.parse(candidate.approval.expiresAt),Date.parse(match.probe.expiresAt))).toISOString();
 const command=LaunchRegistryCommand.parse({action:'approve_launch',expectedRevision:state.revision,idempotencyKey:role+'-approve-'+candidate.digest.slice(0,32),
  registrationId:role+'-launch-'+candidate.digest.slice(0,32),run,review,probeRef:match.reference,credentialStaging:true,expiresAt});
 if(command.action!=='approve_launch')throw refused();
 const body={candidateDigest:candidate.digest,commandDigest:ledgerDigest(command),registrationId:command.registrationId,
  runId:run.runId,model:m.model,files:run.policy.allowedPaths,inputManifestRef:m.inputManifestRef,
  launchDigest:review.digest,probeRef:match.reference,expiresAt,credentialSource:candidate.launch.authFile,
  credentialTarget:join(m.launchDirectory,'home','auth.json'),...bundlesFor(candidate)};
 return {command,preview:{...body,digest:ledgerDigest(body)}};
}

/** The private Windows owner terminal supplies consent by confirming the exact reviewed digest. */
export async function reviewDevelopmentLaunch(options:Options){
 const candidate=await idleCandidate(options);
 const registry=await openCodexLaunchRegistry({directory:candidate.registrationDirectory,now:options.now});
 return {candidate,...buildScopedLaunchApproval(candidate,registry.read(),(options.now?.()??new Date()).getTime())};
}

export async function approveDevelopmentLaunch(options:Options,reviewedDigest:string){
 const {candidate,command,preview}=await reviewDevelopmentLaunch(options);
 if(preview.digest!==reviewedDigest)throw refused();
 const registry=await openCodexLaunchRegistry({directory:candidate.registrationDirectory,now:options.now,
  authorizeMutation:input=>input.action==='approve_launch'&&ledgerDigest(input)===preview.commandDigest});
 registry.change(command);
 return {candidateDigest:candidate.digest,registrationId:command.registrationId,expiresAt:command.expiresAt,credentialsCopied:false,modelStarted:false};
}

export async function startDevelopmentLaunch(options:Options,selection:{candidateDigest:string;registrationId:string},
 control:{signal:AbortSignal;cleanupStagedLogin?:boolean;approveCheck:(draft:DevelopmentCheckReview,signal:AbortSignal)=>Promise<string|null>}){
 control.signal.throwIfAborted();
 const candidate=await idleCandidate(options);
 if(candidate.digest!==selection.candidateDigest)throw refused();
 const registry=await openCodexLaunchRegistry({directory:candidate.registrationDirectory,now:options.now});
 const registration=registry.read().approvals.find(item=>item.registrationId===selection.registrationId&&
  item.review.digest===candidate.review.digest&&ledgerDigest(item.run)===ledgerDigest(candidate.run));
 if(!registration||!registry.authorize(candidate.run,candidate.review.digest))throw refused();
 const originalInput=await readOriginalExecutionSeal(candidate.source.baseline.workspaceRef,{directory:candidate.directories.workspaces});
 const {run}=candidate;
 const runtime=await createCodexDevelopmentRuntime({
  launch:candidate.launch,parentApproval:candidate.parentApproval,
  identity:{adapterId:run.adapterId,adapterDescriptorDigest:run.adapterDescriptorDigest,profileRevision:run.profileRevision},
  directories:candidate.directories,registrationDirectory:candidate.registrationDirectory,protectedRoots:candidate.protectedRoots,
  vaultRoots:options.vaultRoots?async()=>options.vaultRoots!:configuredExecutionVaultRoots,now:options.now,
  development:{review:candidate.source,originalInput,ownerRoot:candidate.ownerRoot,...bundlesFor(candidate),approveCheck:control.approveCheck}
 });
 const fresh=await idleCandidate(options);
 if(fresh.digest!==candidate.digest||!registry.authorize(run,candidate.review.digest))throw refused();
 return runtime.execute({signal:control.signal,pickup:'manual',cleanupStagedLogin:control.cleanupStagedLogin});
}

const developmentCheckId=(candidate:DevelopmentCandidate)=>candidate.checkBinding?.checkId??'attention-focused-tests';
async function reviewDevelopmentApprovedRetry(options:Options,withProbe:boolean){
 const {context,preview:retry}=await reviewDevelopmentRetry(options);
 const {storage,manifest,source,repository}=context;
 const checkId=selectedDevelopmentCheck(source),{supportRef,dependencyRef}=options;
 if(checkId==='hogwarts-vault-memory'){
  if(!supportRef||!dependencyRef)throw refused();
  await verifyVaultMemoryCheckBundles(supportRef,dependencyRef,manifest.files.map(file=>file.path),{ownerRoot:storage.root});
 }else if(supportRef||dependencyRef)throw refused();
 const identity=await inspectCodexLaunchIdentity(options.executable,options.authFile);
 if(identity.executableDigest!==focusedCheckLauncherDigest)throw refused();
 const controllerDigest=(await candidateControllerPins(repository,'development')).digest;
 const registry=await openCodexLaunchRegistry({directory:storage.registration});
 const body={version:1,action:'run-approved',retry,checkId,
  ...(supportRef&&dependencyRef?{supportRef,dependencyRef}:attentionCheckBundles),controllerDigest,
  executableDigest:identity.executableDigest,launchIdentityDigest:ledgerDigest(identity),registryRevision:registry.read().revision,
  withProbe,windowsLoopbackComparison:options.windowsLoopbackComparison===true,
  allowProbeIfMissing:true,credentialStaging:true,cleanupStagedLogin:true};
 return {...body,digest:ledgerDigest(body)};
}

async function developmentApprovedDecision(options:Options,withProbe:boolean){
 const candidate=await idleCandidate(options).catch(()=>null);
 if(!candidate)return {retry:await reviewDevelopmentApprovedRetry(options,withProbe)} as const;
 return {launch:reviewApprovedScopedRun(candidate,{withProbe,checkId:developmentCheckId(candidate)})} as const;
}

export async function reviewDevelopmentApprovedRun(options:Options,withProbe:boolean){
 const decision=await developmentApprovedDecision(options,withProbe);
 return decision.retry??decision.launch;
}

export async function runApprovedDevelopment(options:Options,selection:{reviewedDigest:string;withProbe:boolean;signal:AbortSignal}){
 const decision=await developmentApprovedDecision(options,selection.withProbe);
 const reviewed=decision.retry??decision.launch;
 if(reviewed.digest!==selection.reviewedDigest)throw refused();
 selection.signal.throwIfAborted();
 const checkId=reviewed.checkId;
 let reviewedDigest=selection.reviewedDigest;
 if(decision.retry){
  const before=decision.retry;
  const fresh=await reviewDevelopmentApprovedRetry(options,selection.withProbe);
  if(fresh.digest!==before.digest)throw refused();
  const allocated=await approveDevelopmentRetry(options,before.retry.digest,()=>!selection.signal.aborted);
  const candidate=await idleCandidate(options),m=candidate.review.manifest;
  const registry=await openCodexLaunchRegistry({directory:candidate.registrationDirectory});
  if(candidate.approval.approvalId!==allocated.approvalId||candidate.run.projectId!==before.retry.projectId||
   candidate.run.taskId!==before.retry.taskId||candidate.run.workspaceRef!==before.retry.workspaceRef||
   candidate.run.inputManifestRef!=='manifest:'+before.retry.manifestDigest||ledgerDigest(candidate.run.policy)!==ledgerDigest(before.retry.policy)||
   candidate.controllerDigest!==before.controllerDigest||m.executableDigest!==before.executableDigest||
   ledgerDigest({executableDigest:m.executableDigest,executableIdentity:m.executableIdentity,authentication:m.authentication})!==before.launchIdentityDigest||
   registry.read().revision!==before.registryRevision||developmentCheckId(candidate)!==checkId)throw refused();
  reviewedDigest=reviewApprovedScopedRun(candidate,{withProbe:selection.withProbe,checkId}).digest;
 }
 return executeApprovedScopedRun({...selection,reviewedDigest,checkId,candidate:()=>idleCandidate(options),
  probe:digest=>probeApprovedDevelopmentCandidate(options,digest),
  start:binding=>startDevelopmentLaunch(options,binding,{signal:selection.signal,cleanupStagedLogin:true,
   approveCheck:async(draft,signal)=>{signal.throwIfAborted();return draft.checkId===checkId?draft.digest:null;}})
 });
}
