import {readExecutionPatch} from './execution-patches.ts';
import {executionFileId} from './execution-read-broker.ts';
import {verifyExecutionWorkspace} from './execution-workspaces.ts';
import {stageDevelopmentWorkspace,type DevelopmentPatchSource} from './development-workspace.ts';
import type {DevelopmentReview} from './development-review.ts';
import type {ExecutionInputManifest} from './execution-input-contracts.ts';
import {hostedOffice} from './connection.ts';
import {readRunLedger} from './run-ledger.ts';
import {ledgerDigest,type LedgerState} from './run-ledger-contracts.ts';
import type {RunStartRecord} from './runtime-protocol.ts';

type WorkspaceOptions=Parameters<typeof stageDevelopmentWorkspace>[1];
type Options=Omit<WorkspaceOptions,'authorize'>&{
 ledgerDirectory?:string;
 patchDirectory?:string;
 /** Revalidate the live owner policy and grant before reading private patch content. */
 authorizeRun:(run:RunStartRecord)=>Promise<boolean>;
 /** Authorize the exact resulting candidate in addition to the live run grant. */
 authorize:(context:{run:RunStartRecord;binding:Parameters<WorkspaceOptions['authorize']>[0]})=>Promise<boolean>;
};
const refused=()=>Error('Development patch workspace refused. Verify the active run, exact patch receipts and current authority.');

function selections(ledger:LedgerState,runId:string,refs:readonly string[]){
 const run=ledger.runs.find(record=>record.start.runId===runId);
 if(ledger.activeRunId!==runId||run?.state!=='running'||run.start.role!=='development'
  ||!run.start.policy.tools.includes('read_files')||!run.start.policy.tools.includes('edit_files'))throw refused();
 const receipts=refs.map(ref=>{
  const matches=(ledger.patchProposals??[]).filter(receipt=>receipt.runId===runId&&receipt.patchRef===ref);
  if(matches.length!==1)throw refused();
  const [record]=matches;
  if(record.projectId!==run.start.projectId||record.taskId!==run.start.taskId
   ||record.workspaceRef!==run.start.workspaceRef||record.inputManifestRef!==run.start.inputManifestRef)throw refused();
  return record;
 });
 if(new Set(receipts.map(r=>r.fileId)).size!==receipts.length)throw refused();
 return {run:run.start,receipts};
}

/** Resolve only committed replacements, then stage a verified candidate for an active development run. */
export async function stageRecordedDevelopmentPatches(request:{
 review:DevelopmentReview;input:ExecutionInputManifest;developmentInput:ExecutionInputManifest;
 runId:string;patchRefs:readonly string[];
},options:Options){
 try{
  if(hostedOffice())throw refused();
  const {review,input,developmentInput,runId,patchRefs}=structuredClone(request);
  if(!patchRefs.length||patchRefs.length>64||new Set(patchRefs).size!==patchRefs.length
   ||patchRefs.some(ref=>!/^patch:[a-f0-9]{64}$/.test(ref)))throw refused();
  const readLedger=()=>readRunLedger({directory:options.ledgerDirectory});
  const selected=selections(await readLedger(),runId,patchRefs);
  const {run,receipts}=selected;
  if(run.projectId!==review.projectId||developmentInput.projectId!==run.projectId||developmentInput.taskId!==run.taskId
   ||developmentInput.taskRevision!==run.taskRevision||'manifest:'+developmentInput.digest!==run.inputManifestRef
   ||input.files.length!==developmentInput.files.length||run.policy.allowedPaths.length!==developmentInput.files.length)throw refused();
  if(await options.authorizeRun(structuredClone(run))!==true)throw refused();
  const baseline=new Map(input.files.map(entry=>[entry.path,entry]));
  for(const entry of developmentInput.files){
   const original=baseline.get(entry.path);
   if(!original||original.digest!==entry.digest||original.bytes!==entry.bytes||!run.policy.allowedPaths.includes(entry.path))throw refused();
  }
  await verifyExecutionWorkspace(run.workspaceRef,developmentInput,{directory:options.baselineDirectory});
  const files=new Map(developmentInput.files.map(entry=>[executionFileId(developmentInput,entry.path),entry]));
  const replacements=[];
  for(const record of receipts){
   const original=files.get(record.fileId);
   if(!original||original.digest!==record.beforeDigest
    ||!review.baseline.files.some(entry=>entry.path===original.path&&entry.access==='proposed-edit'))throw refused();
   const patch=await readExecutionPatch(record.patchRef,{directory:options.patchDirectory});
   if(patch.runId!==record.runId||patch.projectId!==record.projectId||patch.taskId!==record.taskId
    ||patch.workspaceRef!==record.workspaceRef||'manifest:'+patch.inputManifestDigest!==record.inputManifestRef
    ||patch.fileId!==record.fileId||patch.beforeDigest!==record.beforeDigest||patch.afterDigest!==record.afterDigest)throw refused();
   replacements.push({path:original.path,beforeDigest:patch.beforeDigest,content:Buffer.from(patch.replacementBase64,'base64')});
  }
  const patchSource:DevelopmentPatchSource={runId,runDigest:ledgerDigest(run),patches:receipts.map(({requestId,patchRef})=>({requestId,patchRef}))};
  const selectedDigest=ledgerDigest(selected),sourceDigest=ledgerDigest(patchSource);
  return await stageDevelopmentWorkspace({review,input,replacements,patchSource},{
   ownerRoot:options.ownerRoot,baselineDirectory:options.baselineDirectory,
   authorize:async binding=>{
    if(ledgerDigest(binding.patchSource)!==sourceDigest||await options.authorizeRun(structuredClone(run))!==true
     ||await options.authorize({run:structuredClone(run),binding})!==true)return false;
    // Usage may append unrelated revisions. Only changes to the selected run/receipts affect this binding.
    return ledgerDigest(selections(await readLedger(),runId,patchRefs))===selectedDigest;
   }
  });
 }catch{throw refused();}
}
