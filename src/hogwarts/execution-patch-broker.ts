import {z} from 'zod';
import {createHash} from 'node:crypto';
import {createExecutionReadBroker,type ExecutionReadBrokerDependencies} from './execution-read-broker.ts';
import {publishExecutionPatch} from './execution-patches.ts';
import {changeRunLedger,readRunLedger} from './run-ledger.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
const hash=z.string().regex(/^[a-f0-9]{64}$/),key=z.string().regex(/^[A-Za-z0-9_-]{12,128}$/),id=z.string().regex(/^[a-f0-9]{24}$/);
const maxPatchBytes=2097152;
export const ExactTextEdits=z.array(z.object({find:z.string().min(1).max(8192),replace:z.string().max(16384)}).strict()).min(1).max(12);
const Request=z.object({version:z.literal(1),projectId:id,taskId:id,runId:key,requestId:key,grantRef:z.string().regex(/^capability:[a-f0-9]{64}$/),policyRevision:z.number().int().positive(),operation:z.literal('prepare_patch'),fileId:hash,expectedDigest:hash,replacementBase64:z.string().max(2796204).optional(),edits:ExactTextEdits.optional()}).strict().refine(r=>(r.replacementBase64===undefined)!==(r.edits===undefined));
type Dependencies=Omit<ExecutionReadBrokerDependencies,'proposal'>&{/** Private fixture/controller paths, never worker input. */patchDirectory?:string;ledgerDirectory?:string};
type Reply={outcome:'proposed';requestId:string;patchRef:string;beforeDigest:string;afterDigest:string}|{outcome:'denied';requestId?:string;code:'scope_denied'|'stale_digest'|'expired_grant'|'unavailable'|'edit_conflict'};

function applyTextEdits(content:Buffer,edits:z.infer<typeof ExactTextEdits>){
 const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
 let text=decoder.decode(content);
 for(const {find,replace} of edits){
  const index=text.indexOf(find);
  if(index<0||text.indexOf(find,index+1)!==-1)throw Error('Each edit must identify one exact span.');
  text=text.slice(0,index)+replace+text.slice(index+find.length);
 }
 const updated=Buffer.from(text);
 if(decoder.decode(updated)!==text)throw Error('Development edits must be valid UTF-8 text.');
 return updated;
}
/** Disconnected controller core. This proposes immutable bytes; it never activates apply_patch. */
export function createExecutionPatchPreparer(deps:Dependencies){
 return {async preparePatch(input:unknown,credential:unknown):Promise<Reply>{
  const parsed=Request.safeParse(input);if(!parsed.success)return {outcome:'denied',code:'scope_denied'};
  const request=parsed.data,encoded=request.replacementBase64;
  const replacement=encoded===undefined?undefined:Buffer.from(encoded,'base64');
  if(replacement&&(replacement.length>maxPatchBytes||replacement.toString('base64')!==encoded))return {outcome:'denied',requestId:request.requestId,code:'scope_denied'};
  let proposal:{patchRef:string;afterDigest:string}|undefined,editConflict=false;
  const broker=createExecutionReadBroker({...deps,proposal:{
   async prepare(grant,baseline){
    let content:Buffer;
    try{content=replacement??applyTextEdits(baseline,request.edits!);
     if(content.length>maxPatchBytes)throw Error('Proposed file exceeds the size limit.');
    }catch(error){editConflict=true;throw error;}
    const afterDigest=createHash('sha256').update(content).digest('hex');
    const artifact=await publishExecutionPatch({version:1,projectId:grant.projectId,taskId:grant.taskId,runId:grant.runId,inputManifestDigest:grant.inputManifestDigest,workspaceRef:grant.workspaceRef,fileId:request.fileId,beforeDigest:request.expectedDigest,afterDigest,replacementBase64:content.toString('base64')},{directory:deps.patchDirectory});
    proposal={patchRef:artifact.reference,afterDigest};
   },
   async commit(grant,approval){
    if(!proposal)throw Error();
    const ledger=await readRunLedger({directory:deps.ledgerDirectory});
    const previous=ledger.patchProposals?.find(p=>p.runId===request.runId&&p.requestId===request.requestId);
    const command={action:'record_patch_proposal',runId:grant.runId,projectId:grant.projectId,taskId:grant.taskId,workspaceRef:grant.workspaceRef,inputManifestRef:'manifest:'+grant.inputManifestDigest,requestId:request.requestId,fileId:request.fileId,beforeDigest:request.expectedDigest,...proposal,expectedRevision:previous?.commandRevision??ledger.revision,idempotencyKey:ledgerDigest(['patch-proposal',grant.runId,request.requestId])};
    // changeRunLedger performs all work synchronously inside this call's transaction. No
    // external I/O/await is allowed in its trusted authorization callback.
    await changeRunLedger(command,{directory:deps.ledgerDirectory,now:deps.now,authorize:(_command,state)=>{
     const run=state.runs.find(r=>r.start.runId===grant.runId),time=(deps.now?.()??new Date()).getTime();
     return !!run&&state.activeRunId===grant.runId&&run.state==='running'&&run.start.projectId===grant.projectId&&run.start.taskId===grant.taskId&&run.start.role===grant.role&&run.start.policyRevision===grant.policyRevision&&run.start.approvalId===grant.approvalId&&run.start.approvalDigest===ledgerDigest(approval)&&JSON.stringify(run.start.policy)===JSON.stringify(approval.policy)&&run.start.workspaceRef===grant.workspaceRef&&run.start.inputManifestRef==='manifest:'+grant.inputManifestDigest&&time>=Date.parse(grant.issuedAt)&&time<Date.parse(grant.expiresAt)&&time<Date.parse(approval.expiresAt);
    }});
   },
  }});
  const {replacementBase64:_replacement,edits:_edits,operation:_operation,...read}=request;
  const result=await broker.readFile({...read,operation:'read_file'},credential);
  if(result.outcome==='denied')return editConflict?{...result,code:'edit_conflict'}:result;
  if(!proposal)return {outcome:'denied',requestId:request.requestId,code:'unavailable'};
  return {outcome:'proposed',requestId:request.requestId,beforeDigest:request.expectedDigest,...proposal};
 }};
}
