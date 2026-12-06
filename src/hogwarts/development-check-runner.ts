import {createHash} from 'node:crypto';
import {mkdtemp} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {stageDevelopmentCheckRoot} from './development-check-bundles.ts';
import type {DevelopmentCheckReview} from './development-checks.ts';
import {observeCheckJob,prepareReadOnlyCheckSandbox,startReadOnlyCheckSandbox} from './development-check-sandbox.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {protectWindowsLaunchDirectory} from './windows-launch-privacy.ts';

type StageRequest=Parameters<typeof stageDevelopmentCheckRoot>[0];
type StageOptions=Parameters<typeof stageDevelopmentCheckRoot>[1];
type Request=Omit<StageRequest,'selection'>&{candidateRef:string;reviewDigest:string};
type Options=StageOptions&{
 launcher:string;
 /** The admitted worker owns this signal and aborts it on revocation or cancellation. */
 signal:AbortSignal;
 /** Trusted controller authorization to execute, separate from registration approval. */
 authorizeExecution:(review:DevelopmentCheckReview)=>boolean;
};

const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');

/** Controller entry point for the focused check. The caller owns the worker lease and publication.
 * An unconfirmed result requires the caller to retain the lease for recovery. */
export async function runRegisteredAttentionCheck(request:Request,options:Options){
 options.signal.throwIfAborted();
 const {candidateRef,reviewDigest,...inputs}=structuredClone(request);
 const staged=await stageDevelopmentCheckRoot({
  ...inputs,selection:{checkId:'attention-focused-tests',candidateRef,reviewDigest}
 },options);
 const authorize=()=>options.authorizeExecution(structuredClone(staged.review))===true;
 if(!authorize())throw Error('Current authority to execute the focused attention check is required.');

 const root=await mkdtemp(join(dirname(staged.root),'check-control-'));
 await protectWindowsLaunchDirectory(root);
 const paths={inputs:staged.root,home:join(root,'home'),scratch:join(root,'scratch'),control:join(root,'control')};
 await prepareReadOnlyCheckSandbox(paths);
 const registrationCurrent=await options.authorizeCheck(structuredClone(staged.review));
 options.signal.throwIfAborted();
 if(registrationCurrent!==true||!authorize())throw Error('The focused attention check authority changed before launch.');

 const job=await startReadOnlyCheckSandbox(paths,{
  launcher:options.launcher,node:join(staged.root,'runtime','node.exe'),
  args:staged.review.command.args,timeoutMs:staged.review.boundary.timeoutMs
 });
 const {stdout,stderr,...observed}=await observeCheckJob(job,staged.review.boundary.maxOutputBytes,options.signal);
 let publishable=false;
 if(observed.completion.confirmed&&observed.completion.activeProcesses===0&&!options.signal.aborted){
  try {
   publishable=await options.authorizeCheck(structuredClone(staged.review))===true&&authorize()&&!options.signal.aborted;
  } catch {
   // Keep termination evidence even when current authority cannot be read.
  }
 }
 const evidence={
  version:1 as const,checkId:staged.review.checkId,candidateRef,registrationRef:staged.registrationRef,
  ...observed,stdoutDigest:sha(stdout),stderrDigest:sha(stderr)
 };
 return {
  evidence,evidenceDigest:ledgerDigest(evidence),publishable,
  ...(publishable?{stdout,stderr}:{}),
  ...(observed.outcome==='unconfirmed'?{recoveryManifestPath:job.controlManifestPath}:{})
 };
}
