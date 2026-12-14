import {join} from 'node:path';
import {hostedOffice} from './connection.ts';
import {createDevelopmentCheckInputVerifier} from './development-check-bundles.ts';
import {persistDevelopmentCheckRegistration,readDevelopmentCheckRegistration} from './development-check-registration.ts';
import {runRegisteredAttentionCheck} from './development-check-runner.ts';
import {prepareDevelopmentCheck,type DevelopmentCheckReview,type FocusedDevelopmentCheckId} from './development-checks.ts';
import {selectedDevelopmentCheck} from './development-review.ts';
import {stageRecordedDevelopmentPatches} from './development-patch-workspace.ts';
import {executeApprovedTask,executionDirectory,type ExecutionAccounting} from './execution-lease.ts';
import {readRunLedger} from './run-ledger.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {RunStart,type RunStartRecord} from './runtime-protocol.ts';

type Candidate=Awaited<ReturnType<typeof stageRecordedDevelopmentPatches>>;
type Outcome=Awaited<ReturnType<typeof runRegisteredAttentionCheck>>;
type Registration={candidate:Candidate;review:DevelopmentCheckReview;registrationRef:string};
type Options={
 run:RunStartRecord;sessionRef:string;fence:number;ledgerDirectory?:string;signal:AbortSignal;
 checkId?:FocusedDevelopmentCheckId;
 authorizeRun:(run:RunStartRecord)=>Promise<boolean>;
 authorizeRegistration:(review:DevelopmentCheckReview)=>Promise<boolean>;
};
type Ports={
 stage:(refs:readonly string[],authorizeRun:Options['authorizeRun'])=>Promise<Candidate>;
 review:(candidate:Candidate)=>Promise<DevelopmentCheckReview>;
 verifyRegistration?:(registration:Registration,authorize:Options['authorizeRegistration'])=>Promise<void>;
 persistRegistration?:(registration:Registration,authorize:Options['authorizeRegistration'])=>Promise<string>;
 execute:(registration:Registration,controls:{
  signal:AbortSignal;authorizeCheck:Options['authorizeRegistration'];
 })=>Promise<Outcome>;
};
const refused=()=>Error('Development check requires the active worker, exact candidate and current registration.');
function requireDevelopment(run:RunStartRecord){
 const tools=['read_files','edit_files','run_tests'] as const;
 if(hostedOffice()||run.role!=='development'||!tools.every(tool=>run.policy.tools.includes(tool)))throw refused();
}

/** One check handoff owned by the admitted worker, using its ledger fence and abort signal. */
export function createAdmittedDevelopmentCheck(options:Options,ports:Ports){
 const run=RunStart.parse(structuredClone(options.run)),runDigest=ledgerDigest(run);
 const {sessionRef,fence,ledgerDirectory}=options;
 const stop=new AbortController(),signal=AbortSignal.any([options.signal,stop.signal]);
 requireDevelopment(run);
 let selection:{refs:string[];candidate:Candidate;review?:DevelopmentCheckReview}|undefined;
 let attempted=false,confirmed=true;
 let pending:Promise<unknown>|undefined,recovery:string|undefined;

 async function active(candidate=run){
  signal.throwIfAborted();
  if(ledgerDigest(candidate)!==runDigest||await options.authorizeRun(structuredClone(run))!==true)throw refused();
  const ledger=await readRunLedger({directory:ledgerDirectory});
  const record=ledger.runs.find(item=>item.start.runId===run.runId);
  if(ledger.activeRunId!==run.runId||record?.state!=='running'||record.fence!==fence||
   record.sessionRef!==sessionRef||ledgerDigest(record.start)!==runDigest)throw refused();
  signal.throwIfAborted();
 }
 const authorizeRun:Options['authorizeRun']=async candidate=>{
  try{await active(candidate);return true;}catch{return false;}
 };
 function registrationAuthority(review:DevelopmentCheckReview):Options['authorizeRegistration']{
  return async proposed=>{
   if(ledgerDigest(proposed)!==ledgerDigest(review))return false;
   await active();
   if(await options.authorizeRegistration(structuredClone(proposed))!==true)return false;
   await active();
   return true;
  };
 }

 return {
  async prepare(patchRefs:readonly string[]){
   if(pending||attempted)throw refused();
   const refs=[...patchRefs];
   if(!refs.length||refs.length>64||new Set(refs).size!==refs.length||refs.some(ref=>!/^patch:[a-f0-9]{64}$/.test(ref)))throw refused();
   const operation=(async()=>{
    await active();
    if(!selection){
     const candidate=await ports.stage(refs,authorizeRun);
     const source=candidate.revision.patchSource;
     if(source?.runId!==run.runId||source.runDigest!==runDigest||ledgerDigest(source.patches.map(p=>p.patchRef))!==ledgerDigest(refs))throw refused();
     selection={refs,candidate:structuredClone(candidate)};
    }
    if(ledgerDigest(selection.refs)!==ledgerDigest(refs))throw refused();
    const {candidate}=selection;
    if(selection.review)return structuredClone(selection.review);
    const review=await ports.review(structuredClone(candidate));
    if(review.checkId!==(options.checkId??'attention-focused-tests')||review.candidateRef!==candidate.reference||
     review.reviewDigest!==candidate.revision.reviewDigest)throw refused();
    await active();
    selection.review=structuredClone(review);
    return structuredClone(review);
   })();
   pending=operation;
   try{return await operation;}finally{pending=undefined;}
  },
  async register(reviewDigest:string){
   if(pending||attempted||!selection?.review||selection.review.digest!==reviewDigest||!ports.persistRegistration)throw refused();
   const registration={candidate:selection.candidate,review:selection.review,registrationRef:'check-registration:'+reviewDigest};
   const authorize=registrationAuthority(registration.review);
   const operation=(async()=>{
    if(!await authorize(registration.review))throw refused();
    const reference=await ports.persistRegistration!(structuredClone(registration),authorize);
    if(reference!==registration.registrationRef||!await authorize(registration.review))throw refused();
    return reference;
   })();
   pending=operation;
   try{return await operation;}finally{pending=undefined;}
  },
  async execute(registrationRef:string){
   if(pending||attempted||!selection?.review||registrationRef!=='check-registration:'+selection.review.digest)throw refused();
   const registration={candidate:selection.candidate,review:selection.review,registrationRef};
   const authorizeCheck=registrationAuthority(registration.review);
   const operation=(async()=>{
    if(!await authorizeCheck(registration.review))throw refused();
    await ports.verifyRegistration?.(structuredClone(registration),authorizeCheck);
    signal.throwIfAborted();
    attempted=true;
    confirmed=false;
    const result=await ports.execute(structuredClone(registration),{signal,authorizeCheck});
    confirmed=result.evidence.completion.confirmed&&result.evidence.completion.activeProcesses===0;
    recovery=result.recoveryManifestPath;
    if(!confirmed||!result.publishable||result.evidence.candidateRef!==registration.candidate.reference||
     result.evidence.checkId!==registration.review.checkId||result.evidence.registrationRef!==registrationRef||
     ledgerDigest(result.evidence)!==result.evidenceDigest||!await authorizeCheck(registration.review))throw refused();
    return result;
   })();
   pending=operation;
   try{return await operation;}finally{pending=undefined;}
  },
  async terminate(){
   stop.abort();
   await pending?.catch(()=>{});
   return confirmed;
  },
  recoveryManifestPath:()=>recovery
 };
}

type PatchRequest=Parameters<typeof stageRecordedDevelopmentPatches>[0];
type PatchOptions=Parameters<typeof stageRecordedDevelopmentPatches>[1];

/** Assemble the existing private patch, check registration and native runner ports. */
export function createDevelopmentWorkerCheck(options:Options&{
 source:Omit<PatchRequest,'runId'|'patchRefs'>;scope:Omit<PatchOptions,'authorizeRun'|'ledgerDirectory'>;
 supportRef:string;dependencyRef:string;launcher:string;
}){
 const {scope,ledgerDirectory,supportRef,dependencyRef,launcher}=options;
 const run=RunStart.parse(structuredClone(options.run)),source=structuredClone(options.source),runDigest=ledgerDigest(run);
 const {ownerRoot,baselineDirectory}=scope;
 const workspaceOptions={
  ownerRoot,baselineDirectory,authorize:async (binding:Parameters<PatchOptions['authorize']>[0]['binding'])=>
   binding.patchSource?.runDigest===runDigest&&await scope.authorize({run:structuredClone(run),binding})===true
 };
 const checkId=selectedDevelopmentCheck(source.review);
 const selection=(candidate:Candidate)=>({
  checkId,candidateRef:candidate.reference,reviewDigest:candidate.revision.reviewDigest
 });
 const bundleInput=(candidate:Candidate)=>({candidate,supportRef,dependencyRef});
 const verifyInputs=(candidate:Candidate)=>createDevelopmentCheckInputVerifier(bundleInput(candidate),workspaceOptions);
 return createAdmittedDevelopmentCheck({...options,run,checkId},{
  stage:(patchRefs,authorizeRun)=>stageRecordedDevelopmentPatches({...source,runId:run.runId,patchRefs},{
   ...scope,ledgerDirectory,authorizeRun
  }),
  review:candidate=>prepareDevelopmentCheck(selection(candidate),{verifyInputs:verifyInputs(candidate)}),
  async verifyRegistration({candidate,registrationRef},authorize){
   await readDevelopmentCheckRegistration(selection(candidate),registrationRef,{ownerRoot,verifyInputs:verifyInputs(candidate),authorize});
  },
  async persistRegistration({candidate,review},authorize){
   const saved=await persistDevelopmentCheckRegistration(selection(candidate),review.digest,{ownerRoot,verifyInputs:verifyInputs(candidate),authorize});
   return saved.reference;
  },
  execute:({candidate,review,registrationRef},{signal,authorizeCheck})=>runRegisteredAttentionCheck({
   ...bundleInput(candidate),checkId,candidateRef:review.candidateRef,reviewDigest:review.reviewDigest,registrationRef
  },{
   ...workspaceOptions,signal,authorizeCheck,launcher,
   authorizeExecution:current=>!signal.aborted&&ledgerDigest(current)===ledgerDigest(review)
  })
 });
}

type LeaseOptions<T>=Parameters<typeof executeApprovedTask<T>>[0];
type WorkerCheck=ReturnType<typeof createDevelopmentWorkerCheck>;

/** Route a Development adapter through the single-worker lease and supervise its check with it. */
export async function executeDevelopmentWorker<T>(options:Omit<LeaseOptions<T>,'run'|'accounting'>&{
 accounting:ExecutionAccounting;
 createCheck:(admission:Pick<Options,'run'|'sessionRef'|'fence'|'ledgerDirectory'|'signal'>)=>WorkerCheck;
 run:(...args:[...Parameters<LeaseOptions<T>['run']>,WorkerCheck])=>ReturnType<LeaseOptions<T>['run']>;
}){
 const {accounting,run,terminate,createCheck,...lease}=options;
 const start=RunStart.parse(structuredClone(accounting.run));
 requireDevelopment(start);
 const ledgerDirectory=join(lease.directory??executionDirectory(),'ledger');
 let check:WorkerCheck|undefined,closingCheck:Promise<boolean>|undefined;
 const stopCheck=()=>check?(closingCheck??=check.terminate()):Promise.resolve(true);
 return executeApprovedTask({...lease,accounting,async run(policy,signal){
  const ledger=await readRunLedger({directory:ledgerDirectory});
  const record=ledger.runs.find(item=>item.start.runId===ledger.activeRunId);
  if(record?.state!=='running'||!record.sessionRef||ledgerDigest(record.start)!==ledgerDigest(start))throw refused();
  signal.throwIfAborted();
  check=createCheck({run:start,sessionRef:record.sessionRef,fence:record.fence,ledgerDirectory,signal});
  const result=await run(policy,signal,check);
  return {...result,terminated:result.terminated&&await stopCheck()};
 },async terminate(fault){
  const results=await Promise.allSettled([Promise.resolve().then(()=>terminate(fault)),Promise.resolve().then(stopCheck)]);
  return results.every(result=>result.status==='fulfilled'&&result.value===true);
 }});
}
