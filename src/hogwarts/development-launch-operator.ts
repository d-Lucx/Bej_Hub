import {join} from 'node:path';
import {LaunchRegistryCommand,openCodexLaunchRegistry} from './codex-launch-registry.ts';
import {createCodexDevelopmentRuntime} from './codex-research-runtime.ts';
import {reviewDevelopmentCandidate,type DevelopmentCandidate} from './development-candidate.ts';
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
const bundles=attentionCheckBundles;
const refused=()=>Error('Development launch requires the exact current candidate, a fresh containment probe and owner consent.');

async function idleCandidate(options:Options){
 const candidate=await reviewDevelopmentCandidate(options);
 if(candidate.workerBusy||candidate.review.manifest.executableDigest!==focusedCheckLauncherDigest)throw refused();
 return candidate;
}

/** Hash the schema-parsed command in the same field order the registry uses for authorization. */
export function buildScopedLaunchApproval(candidate:Pick<DevelopmentCandidate,'digest'|'run'|'review'|'approval'|'launch'>,state:RegistryState,time:number){
 const {run,review}=candidate,m=review.manifest;
 const role=run.role;
 if(role!=='development'&&role!=='qa')throw refused();
 if(state.approvals.some(item=>item.run.runId===run.runId))throw Error('This run already has a launch registration.');
 const match=state.probes.filter(({probe:p,recordedAt})=>p.launchDigest===review.digest&&p.runDigest===m.runDigest&&
  p.executableDigest===m.executableDigest&&p.configurationDigest===m.configurationDigest&&p.profileRevision===run.profileRevision&&
  p.adapterDescriptorDigest===run.adapterDescriptorDigest&&p.ancestryDigest===m.ancestryDigest&&
  Date.parse(recordedAt)<=time&&Date.parse(p.expiresAt)>time).at(-1);
 if(!match)throw Error('Run the freshly approved no-model probe before reviewing launch.');
 const expiresAt=new Date(Math.min(Date.parse(candidate.approval.expiresAt),Date.parse(match.probe.expiresAt))).toISOString();
 const command=LaunchRegistryCommand.parse({action:'approve_launch',expectedRevision:state.revision,idempotencyKey:role+'-approve-'+candidate.digest.slice(0,32),
  registrationId:role+'-launch-'+candidate.digest.slice(0,32),run,review,probeRef:match.reference,credentialStaging:true,expiresAt});
 if(command.action!=='approve_launch')throw refused();
 const body={candidateDigest:candidate.digest,commandDigest:ledgerDigest(command),registrationId:command.registrationId,
  runId:run.runId,model:m.model,files:run.policy.allowedPaths,inputManifestRef:m.inputManifestRef,
  launchDigest:review.digest,probeRef:match.reference,expiresAt,credentialSource:candidate.launch.authFile,
  credentialTarget:join(m.launchDirectory,'home','auth.json'),...bundles};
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
 control:{signal:AbortSignal;approveCheck:(draft:DevelopmentCheckReview,signal:AbortSignal)=>Promise<string|null>}){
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
  development:{review:candidate.source,originalInput,ownerRoot:candidate.ownerRoot,...bundles,approveCheck:control.approveCheck}
 });
 const fresh=await idleCandidate(options);
 if(fresh.digest!==candidate.digest||!registry.authorize(run,candidate.review.digest))throw refused();
 return runtime.execute({signal:control.signal,pickup:'manual'});
}
