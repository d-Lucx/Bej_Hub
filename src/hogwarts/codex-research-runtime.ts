import {randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {liveCodexEnabled} from './connection.ts';
import {isAbsolute,join,resolve} from 'node:path';
import {RunStart,type RunStartRecord} from './runtime-protocol.ts';
import {budgetLimitEnabled,approvalReadiness,type ExecutionApproval} from './execution-policy.ts';
import {readProjects} from './projects.ts';
import {verifySealedTaskExecution,verifyTaskExecution} from './execution-binding.ts';
import {verifyExecutionWorkspace} from './execution-workspaces.ts';
import {createExecutionReadBroker,type ReadSessionGrant} from './execution-read-broker.ts';
import {createExecutionArtifactStore} from './execution-artifact-store.ts';
import {changeRunLedger,readRunLedger} from './run-ledger.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {executeApprovedTask,type ExecutionAccounting} from './execution-lease.ts';
import {reviewCodexLaunch,prepareCodexLaunch,type CodexLaunchOptions} from './codex-launch.ts';
import {createCodexResearchAdapter} from './codex-research-adapter.ts';
import {createCodexDevelopmentAdapter} from './codex-development-adapter.ts';
import {createCodexQaAdapter} from './codex-qa-adapter.ts';
import {createExecutionPatchPreparer} from './execution-patch-broker.ts';
import {createDevelopmentWorkerCheck,executeDevelopmentWorker} from './development-worker-check.ts';
import type {DevelopmentReview} from './development-review.ts';
import type {DevelopmentCheckReview} from './development-checks.ts';
import type {ExecutionInputManifest} from './execution-input-contracts.ts';
import type {WindowsJobOptions,WindowsJobHandle} from './windows-job.ts';
import {assertExecutionMigration} from './execution-migration.ts';
import {openCodexLaunchRegistry} from './codex-launch-registry.ts';
import {hostedOffice} from './connection.ts';
import {ProjectError} from './project-contracts.ts';
import {extractRunLesson,lessonForRunnerFault,requireReviewedRunVaultMemory,reviewRunVaultMemory,saveRunVaultLesson,type RunVaultFixture} from './vault-run-memory.ts';
import type {RunLessonCode,RunVaultAuditRecord} from './vault-run-contracts.ts';

type RuntimeOptions={
 launch:Omit<CodexLaunchOptions,'privateRoots'>;parentApproval:ExecutionApproval;
 identity:{adapterId:string;adapterDescriptorDigest:string;profileRevision:string};
 directories:{execution:string;projects:string;workspaces:string;artifacts:string};
 vaultRoots:()=>Promise<string[]>;
 /** Trusted synchronous owner-registration authority: authenticate this exact run/launch digest,
  * descriptor/profile and current native/MXC probe evidence. Never a request/model boolean. */
 authorizeRegistration?:(run:RunStartRecord,launchDigest:string)=>boolean;
 /** Persistent production authority; mutually exclusive with the private callback seam. */
 registrationDirectory?:string;
 /** Controller-owned exclusions for the owner session and probe evidence; never model/request paths. */
 protectedRoots?:string[];
 /** Controller-only native seam for isolated tests; production uses startWindowsJob. */
 startJob?:(options:WindowsJobOptions)=>Promise<WindowsJobHandle>;
 /** Disposable fixture scope. Production resolves the local vault and persisted roster. */
 vaultFixture?:RunVaultFixture;
 now?:()=>Date;monotonicNow?:()=>number;
};
type CheckFactory=Parameters<typeof executeDevelopmentWorker<{artifactManifestRef:string}>>[0]['createCheck'];
type DevelopmentRuntimeOptions={
 review:DevelopmentReview;originalInput:ExecutionInputManifest;ownerRoot:string;supportRef:string;dependencyRef:string;
 approveCheck:(draft:DevelopmentCheckReview,signal:AbortSignal)=>Promise<string|null>;
 /** Private fixture seam. The operator supplies only the reviewed check configuration. */
 createCheck?:CheckFactory;
};
type QaAdapterOptions=Parameters<typeof createCodexQaAdapter>[0];
type QaRuntimeOptions={development:QaAdapterOptions['development'];
 verifySource:()=>Promise<boolean>;
 runCheck:(signal:AbortSignal,authorize:()=>Promise<boolean>)=>ReturnType<QaAdapterOptions['runCheck']>;
 stopCheck:()=>Promise<boolean>};
const refused=()=>Error('Codex runtime refused: current bound scope, registration approval or native evidence is unavailable.');
const samePath=(a:string,b:string)=>resolve(a).toLowerCase()===resolve(b).toLowerCase();
/** Assemble private dependencies only. No service, scheduler, HTTP dispatch or ambient registry is enabled.
 * Only execute may stage credentials/start a process, after exact registration and durable reservation. */
export function createCodexResearchRuntime(options:RuntimeOptions){return createCodexScopedRuntime(options);}
export function createCodexDevelopmentRuntime({development,...options}:RuntimeOptions&{development:DevelopmentRuntimeOptions}){
 const {approveCheck,createCheck,...source}=development;
 return createCodexScopedRuntime(options,{...structuredClone(source),approveCheck,createCheck});
}
export function createCodexQaRuntime({qa,...options}:RuntimeOptions&{qa:QaRuntimeOptions}){
 return createCodexScopedRuntime(options,undefined,{...qa,development:structuredClone(qa.development)});
}
async function createCodexScopedRuntime(options:RuntimeOptions,development?:DevelopmentRuntimeOptions,qa?:QaRuntimeOptions){
 const {authorizeRegistration:callbackAuthority,startJob,vaultRoots:loadVaultRoots,now:timeSource,monotonicNow,registrationDirectory}=options;
 if((typeof callbackAuthority==='function')===!!registrationDirectory)throw refused();
 if(options.vaultFixture&&!startJob)throw refused();
 const registry=registrationDirectory?await openCodexLaunchRegistry({directory:registrationDirectory,now:timeSource}):undefined;
 const authorizeRegistration=registry?registry.authorize:callbackAuthority!;
 const launch=structuredClone(options.launch),run=RunStart.parse(launch.run),parent=structuredClone(options.parentApproval),dirs=structuredClone(options.directories),identity=structuredClone(options.identity);
 launch.run=run;
 if(hostedOffice()||run.role!==(qa?'qa':development?'development':'research')||run.parentTaskId!==run.taskId||run.briefRef!=='brief:'+ledgerDigest(launch.brief)||identity.adapterId!==run.adapterId||identity.adapterDescriptorDigest!==run.adapterDescriptorDigest||identity.profileRevision!==run.profileRevision)throw refused();
 if(Object.values(dirs).some(path=>!isAbsolute(path)||resolve(path)!==path)||!samePath(launch.inputs,join(dirs.workspaces,run.workspaceRef.slice(10),'inputs')))throw refused();
 if(parent.version!==2||parent.state!=='approved'||parent.projectId!==run.projectId||parent.taskId!==run.taskId)throw refused();
 const now=()=>timeSource?.()??new Date();let phase:'idle'|'reserving'|'preparing'|'running'|'closed'='idle',used=false,digest='',nativeExited=false,grantDeadline=0;
 let credential=randomBytes(32).toString('hex'),grant:ReadSessionGrant|undefined,nativeSessionRef:string|undefined;
 let readAdapter:ReturnType<typeof createCodexResearchAdapter>|undefined,developmentAdapter:ReturnType<typeof createCodexDevelopmentAdapter>|undefined;
 const adapter=()=>developmentAdapter??readAdapter;
 let check:ReturnType<CheckFactory>|undefined,approvedCheckDigest:string|undefined;
 let cleanupStagedLogin:(()=>Promise<void>)|undefined,autoCleanup=false;
 const vaultRoots=await loadVaultRoots();if(!Array.isArray(vaultRoots)||vaultRoots.length===0)throw refused();
 const privateRoots=[...new Set([join(dirs.execution,'ledger'),dirs.projects,dirs.artifacts,...(registrationDirectory?[registrationDirectory]:[]),...(options.protectedRoots??[]),...vaultRoots])];
 const launchOptions:CodexLaunchOptions={...launch,privateRoots};
 const memoryExpected=launch.vaultMemory,fixture=options.vaultFixture;
 let lessonCandidate:RunLessonCode|undefined,memoryDenied=false;
 const reviewedMemory=async()=>{
  try{
   const current=await reviewRunVaultMemory(run,launch.brief,await loadVaultRoots(),fixture);
   requireReviewedRunVaultMemory(current?.review,memoryExpected);
   return current?.prompt??'';
  }catch(error){
   if(error instanceof ProjectError&&error.status===403){
    memoryDenied=true;
    console.warn('Codex vault access denied by the run scope.');
   }
   throw error;
  }
 };
 const registered=()=>{
  try{return phase!=='closed'&&!!digest&&authorizeRegistration(structuredClone(run),digest)===true;}catch{return false;}
 };
 const loadTask=async()=>{
  const state=await readProjects(dirs.projects),task=state.projects.find(p=>p.id===run.projectId)?.tasks.find(t=>t.id===run.taskId);
  if(!task)throw refused();return {...task,projectId:run.projectId};
 };
 const verifyQaInputs=async(manifest:ExecutionInputManifest)=>{
  const source=manifest.qaSource;
  if(!qa||!source||source.developmentRunId!==qa.development.runId||source.changeDigest!==qa.development.changeDigest||
   source.candidateRef!==qa.development.candidateRef||'manifest:'+manifest.digest!==run.inputManifestRef||
   await qa.verifySource()!==true)return false;
  return verifyExecutionWorkspace(run.workspaceRef,manifest,{directory:dirs.workspaces});
 };
 const verifyScope=async()=>{
  assertExecutionMigration(dirs.execution);if(hostedOffice())throw refused();const roots=await loadVaultRoots();if(JSON.stringify(roots)!==JSON.stringify(vaultRoots))throw refused();
  const state=await readProjects(dirs.projects),task=state.projects.find(p=>p.id===run.projectId)?.tasks.find(t=>t.id===run.taskId),approval=task?.executionApproval;
  if(!task||!approval||!approvalReadiness(task,now()).ready||ledgerDigest(approval)!==run.approvalDigest||approval.approvalId!==run.approvalId||approval.version!==2||!approval.inputManifest||approval.inputManifest.taskRevision!==run.taskRevision||'manifest:'+approval.inputManifest.digest!==run.inputManifestRef||ledgerDigest(approval.policy)!==ledgerDigest(run.policy))throw refused();
  if(qa){if(!await verifyQaInputs(approval.inputManifest))throw refused();}
  else if(development){
   const {sealedSource}=approval.inputManifest,{review,originalInput}=development;
   if(!sealedSource||sealedSource.workspaceRef!==review.baseline.workspaceRef||sealedSource.reviewDigest!==review.digest||
    originalInput.digest!==sealedSource.inputManifestDigest||review.baseline.inputManifestRef!=='manifest:'+originalInput.digest)throw refused();
   await verifySealedTaskExecution(state,run.projectId,run.taskId,approval,run.workspaceRef,dirs.workspaces);
  }else{
   await verifyTaskExecution(state,run.projectId,run.taskId,approval,vaultRoots);
   await verifyExecutionWorkspace(run.workspaceRef,approval.inputManifest,{directory:dirs.workspaces});
  }
  return approval;
 };
 const activeRun=async(states:readonly string[])=>{
  assertExecutionMigration(dirs.execution);const state=await readRunLedger({directory:join(dirs.execution,'ledger')}),record=state.runs.find(r=>r.start.runId===run.runId);
  if(!record||state.activeRunId!==run.runId||!states.includes(record.state)||ledgerDigest(record.start)!==ledgerDigest(run))throw refused();
  if(record.state==='running'&&(!nativeSessionRef||record.sessionRef!==nativeSessionRef))throw refused();return record;
 };
 const authorize=async()=>{
  try{if(!registered()||!['reserving','preparing','running'].includes(phase))return false;await verifyScope();await activeRun(['reserved','running']);return registered();}catch{return false;}
 };
 const ledgerDirectory=join(dirs.execution,'ledger');
 const recordMemory=async()=>{
  if(!memoryExpected)return;
  assertExecutionMigration(dirs.execution);
  const ledger=await readRunLedger({directory:ledgerDirectory});
  const settled=ledger.runs.find(entry=>entry.start.runId===run.runId&&ledgerDigest(entry.start)===ledgerDigest(run));
  if(!settled||settled.vaultMemory||settled.failureKind==='declined_by_owner'||settled.failureKind==='incomplete_run')return;
  let result:RunVaultAuditRecord;
  if(memoryDenied)result={outcome:'policy_denied'};
  else{
   if(settled.state!=='completed'&&settled.state!=='failed')return;
   const evidenceRef=settled.failureEvidenceRef??settled.terminationEvidenceRef;
   if(!evidenceRef)return;
   const allowed=async()=>{
    if(!registered()||phase!=='running')return false;
    try{await verifyScope();return registered();}catch{return false;}
   };
   try{
    result=await saveRunVaultLesson({run,vaultRoots:await loadVaultRoots(),expected:memoryExpected,
     lesson:settled.failureKind?lessonForRunnerFault(settled.failureKind):lessonCandidate,evidenceRef,authorize:allowed,fixture});
   }catch(error){
    const denied=error instanceof ProjectError&&(error.status===403||error.status===401);
    result={outcome:denied?'policy_denied':'unavailable'};
   }
  }
  const current=await readRunLedger({directory:ledgerDirectory});
  await changeRunLedger({action:'record_vault_memory',runId:run.runId,result,expectedRevision:current.revision,
   idempotencyKey:'vault-memory-'+ledgerDigest(run).slice(0,32)}, {directory:ledgerDirectory,now,
   authorize:(_command,state)=>state.runs.some(entry=>entry.fence===settled.fence&&
    ledgerDigest(entry.start)===ledgerDigest(run)&&entry.state===settled.state)});
 };
 const store=createExecutionArtifactStore({run,directory:dirs.artifacts,authorize,authorizeSettlement:async()=>{
  try{if(phase!=='running')return false;await activeRun(['running']);return true;}catch{return false;}
 }});
 const brokerDependencies={authorizationDirectory:dirs.projects,workspaceDirectory:dirs.workspaces,vaultRoots:loadVaultRoots,loadProjects:()=>readProjects(dirs.projects),now,
  async resolveSession(value:string){
   if(phase!=='running'||nativeExited||!grant||!credential||typeof value!=='string'||value.length!==credential.length||!timingSafeEqual(Buffer.from(value),Buffer.from(credential))||!registered())return null;
   try{await activeRun(['running']);const issued=now().getTime();if(issued>=Date.parse(grant.expiresAt)){const expires=Math.min(issued+600000,grantDeadline);if(expires<=issued)return null;grant={...grant,issuedAt:new Date(issued).toISOString(),expiresAt:new Date(expires).toISOString()};}return structuredClone(grant);}catch{return null;}
  }
 };
 const broker=createExecutionReadBroker({...brokerDependencies,verifyQaInputs:(_grant,input)=>verifyQaInputs(input)});
 const patchDirectory=development&&join(development.ownerRoot,'patches');
 const accounting:ExecutionAccounting={run:structuredClone(run),parentApproval:structuredClone(parent),
  authorize:(candidate,approval,allocation)=>registered()&&ledgerDigest(candidate)===ledgerDigest(run)&&ledgerDigest(approval)===run.approvalDigest&&ledgerDigest(allocation)===ledgerDigest(parent),
  async prepareStart(signal,timing){
   signal.throwIfAborted();phase='preparing';if(!await authorize())throw refused();
   await reviewedMemory();signal.throwIfAborted();
   const prepared=await prepareCodexLaunch(launchOptions,{reviewedDigest:digest,authorize,cleanupStagedLogin:autoCleanup,startJob:async config=>{
    if(!startJob){const {startWindowsJob}=await import('./windows-job.ts');const job=await startWindowsJob(config);void job.completion.then(()=>{nativeExited=true;},()=>{nativeExited=true;});return job;}
    const job=await startJob(config);void job.completion.then(()=>{nativeExited=true;},()=>{nativeExited=true;});return job;
   }});
   cleanupStagedLogin=prepared.cleanup;
   signal.throwIfAborted();if(!await authorize())throw refused();
   const common:Parameters<typeof createCodexResearchAdapter>[0]={run,parentApproval:parent,settleIncompleteRun:autoCleanup,context:{cwd:launch.inputs,model:run.policy.model,accountRef:prepared.review.manifest.authentication.accountRef,executableDigest:prepared.review.manifest.executableDigest,configurationDigest:prepared.configurationDigest,brief:launch.brief},authorize,authorizeRun:accounting.authorize,jobFactory:prepared.jobFactory,broker,credential,grantRef:'capability:'+ledgerDigest([run.runId,credential]),monotonicNow,
    ...(memoryExpected?{vaultPrompt:reviewedMemory,observeLessonCandidate:(content:string)=>{lessonCandidate=extractRunLesson(content);}}:{}),
    store:{...store,async publishSession(facts){nativeSessionRef=await store.publishSession(facts);return nativeSessionRef;}}
   };
   const approval=await verifyScope();
   if(development){
    developmentAdapter=createCodexDevelopmentAdapter({...common,store:{...store,publishSession:common.store.publishSession},
     input:approval.inputManifest!,review:development.review,
     patchBroker:createExecutionPatchPreparer({...brokerDependencies,ledgerDirectory:join(dirs.execution,'ledger'),patchDirectory:patchDirectory!}),
     async registrationFor(draft,checkSignal){
      if(!check||!await authorize())throw refused();
      const consent=await development.approveCheck(structuredClone(draft),checkSignal);
      checkSignal.throwIfAborted();
      if(!await authorize())throw refused();
      if(consent===null)return null;
      if(consent!==draft.digest)throw refused();
      approvedCheckDigest=consent;
      return check.register(consent);
     }
    });
   }else if(qa){
    readAdapter=createCodexQaAdapter({...common,development:qa.development,runCheck:signal=>qa.runCheck(signal,authorize),
     store:{...store,publishSession:common.store.publishSession}});
   }else readAdapter=createCodexResearchAdapter(common);
   const confirmed=await adapter()!.accounting.prepareStart!(signal,timing);signal.throwIfAborted();
   const issued=now().getTime();grantDeadline=Math.min(budgetLimitEnabled(run.policy.budgetControl,'time')?issued+run.remaining.milliseconds:Infinity,Date.parse(approval.expiresAt));const expires=Math.min(issued+600000,grantDeadline);
   if(!Number.isFinite(issued)||expires<=issued||!nativeSessionRef)throw refused();
   grant={version:1,sessionId:randomUUID(),runId:run.runId,projectId:run.projectId,taskId:run.taskId,role:run.role,state:'running',approvalId:run.approvalId,grantRef:'capability:'+ledgerDigest([run.runId,credential]),policyRevision:run.policyRevision,workspaceRef:run.workspaceRef,inputManifestDigest:run.inputManifestRef.slice(9),issuedAt:new Date(issued).toISOString(),expiresAt:new Date(expires).toISOString()};return confirmed;
  },
  admitted(){const current=adapter();if(!current||!grant||!registered()||nativeExited)throw refused();current.accounting.admitted!();phase='running';},
  async sample(candidate){const current=adapter();if(!current)throw refused();return current.accounting.sample(candidate);},
  onBudgetReaction(reaction){adapter()?.accounting.onBudgetReaction?.(reaction);},
  async collect(candidate){const current=adapter();if(!current)throw refused();return current.accounting.collect(candidate);},
  failureDiagnostic(){return adapter()?.accounting.failureDiagnostic?.();},
  async collectFault(candidate,kind){const current=adapter();if(!current?.accounting.collectFault)throw refused();return current.accounting.collectFault(candidate,kind);},
  ...(memoryExpected?{afterSettlement:recordMemory}:{}),
 };
 return {
  async review(){if(used||phase!=='idle')throw refused();await verifyScope();await reviewedMemory();const review=await reviewCodexLaunch(launchOptions);return structuredClone(review);},
  async execute(executeOptions:{signal?:AbortSignal;pickup?:'automatic'|'manual';cleanupStagedLogin?:boolean}={}){
   if(!startJob&&!liveCodexEnabled())throw Error('Live Codex is disabled. Enable it only for the local Windows Hub.');
   if(used||phase!=='idle')throw Error('Codex runtime can execute only once.');used=true;
   autoCleanup=executeOptions.cleanupStagedLogin===true;
   try{
    executeOptions.signal?.throwIfAborted();const approval=await verifyScope();await reviewedMemory();const review=await reviewCodexLaunch(launchOptions);digest=review.digest;if(!registered())throw refused();phase='reserving';
    const lease={directory:dirs.execution,authorizationDirectory:dirs.projects,loadTask,verifyInputs:async()=>{if(!registered())throw refused();await verifyScope();},accounting,now,monotonicNow,signal:executeOptions.signal,pickup:executeOptions.pickup,
     capabilities:{available:true,restrictedFiles:true,networkDenied:true,budgetEnforced:false,budgetObserved:true,processTreeTermination:true},
     terminate:async (fault?:Parameters<ReturnType<typeof createCodexResearchAdapter>['terminate']>[0])=>{
      grant=undefined;
      if(!qa)return adapter()?.terminate(fault)??true;
      const results=await Promise.allSettled([Promise.resolve().then(()=>adapter()?.terminate(fault)??true),Promise.resolve().then(qa.stopCheck)]);
      return results.every(result=>result.status==='fulfilled'&&result.value===true);
     }
    };
    if(development)return await executeDevelopmentWorker({...lease,
     createCheck(admission){
      check=development.createCheck?.(admission)??createDevelopmentWorkerCheck({...admission,
       source:{review:development.review,input:development.originalInput,developmentInput:approval.inputManifest!},
       scope:{ownerRoot:development.ownerRoot,baselineDirectory:dirs.workspaces,patchDirectory:patchDirectory!,authorize:authorize},
       supportRef:development.supportRef,dependencyRef:development.dependencyRef,launcher:launch.executable,
       authorizeRun:authorize,authorizeRegistration:async draft=>approvedCheckDigest===draft.digest&&await authorize()
      });
      return check;
     },
     run:async(policy,signal,workerCheck)=>{if(!developmentAdapter||phase!=='running')throw refused();return developmentAdapter.run(policy,signal,workerCheck);}
    });
    return await executeApprovedTask({...lease,
     run:async(policy,signal)=>{
      if(!readAdapter||phase!=='running')throw refused();
      const outcome=await readAdapter.run(policy,signal);
      return qa?{...outcome,terminated:outcome.terminated&&await qa.stopCheck()}:outcome;
     }
    });
   }finally{
    phase='closed';grant=undefined;credential='';approvedCheckDigest=undefined;
    if(autoCleanup&&cleanupStagedLogin){
     try{
      const ledger=await readRunLedger({directory:ledgerDirectory});
      if(ledger.activeRunId===run.runId)console.warn('Staged login retained pending worker recovery.');
      else await cleanupStagedLogin();
     }catch{console.warn('Staged login retained because safe cleanup could not be verified.');}
    }
   }
  }
 };
}
