import {createHash} from 'node:crypto';
import {z} from 'zod';
import {ToolRequest} from './runtime-protocol.ts';
import {type ExecutionApproval,approvalReadiness} from './execution-policy.ts';
import {verifyTaskExecution,verifySealedTaskExecution,configuredExecutionVaultRoots} from './execution-binding.ts';
import {readExecutionWorkspaceFile} from './execution-workspaces.ts';
import {readProjects,projectDirectory,withProjectWriteLock} from './projects.ts';
import type {ProjectState} from './project-contracts.ts';
import type {ExecutionInputManifest} from './execution-input-contracts.ts';
import {hostedOffice} from './connection.ts';

const key=z.string().regex(/^[A-Za-z0-9_-]{12,128}$/),entity=z.string().regex(/^[a-f0-9]{24}$/),hash=z.string().regex(/^[a-f0-9]{64}$/);
const ControllerReadGrant=z.object({version:z.literal(1),sessionId:key,runId:key,projectId:entity,taskId:entity,role:z.enum(['research','development','qa']),state:z.enum(['running','stopped']),approvalId:key,grantRef:z.string().regex(/^capability:[a-f0-9]{64}$/),policyRevision:z.number().int().positive(),workspaceRef:z.string().regex(/^workspace:[a-f0-9]{64}$/),inputManifestDigest:hash,issuedAt:z.iso.datetime(),expiresAt:z.iso.datetime()}).strict();
export type ReadSessionGrant=z.infer<typeof ControllerReadGrant>;
type Code='scope_denied'|'expired_grant'|'stale_digest'|'unavailable';
class Refused extends Error {constructor(public code:Code){super(code);}}
type Reply={outcome:'succeeded';requestId:string;fileId:string;digest:string;content:Buffer}|{outcome:'denied';requestId?:string;code:Code};

/** Opaque identity is tied to this manifest; knowing the hash is not authorization. */
export function executionFileId(manifest:ExecutionInputManifest,path:string){return createHash('sha256').update(JSON.stringify([manifest.digest,path])).digest('hex');}

/** Read-only core. The future controller supplies authenticated process/session/run authority out of band. */
export type ExecutionReadBrokerDependencies={
 resolveSession:(credential:string)=>Promise<unknown>;
 loadProjects?:()=>Promise<ProjectState>;vaultRoots?:()=>Promise<string[]>;now?:()=>Date;
 /** Private controller configuration/test seams, never worker request fields. */
 authorizationDirectory?:string;workspaceDirectory?:string;
 /** Private verifier for candidate-derived QA grants. */
 verifyQaInputs?:(grant:ReadSessionGrant,manifest:ExecutionInputManifest)=>Promise<boolean>;
 /** Controller-only proposal lifecycle; callbacks execute under the existing project lock.
  * prepare may publish private evidence; commit runs only after final authority validation. */
 proposal?:{prepare:(grant:ReadSessionGrant,content:Buffer,approval:ExecutionApproval)=>Promise<void>;commit:(grant:ReadSessionGrant,approval:ExecutionApproval)=>Promise<void>};
};
export function createExecutionReadBroker(deps:ExecutionReadBrokerDependencies){
 const now=()=>deps.now?.()??new Date();
 const resolveGrant=async(credential:string)=>{
  const parsed=ControllerReadGrant.safeParse(await deps.resolveSession(credential));
  if(!parsed.success||parsed.data.state!=='running')throw new Refused('scope_denied');
  if(deps.proposal&&parsed.data.role!=='development')throw new Refused('scope_denied');
  const grant=parsed.data,time=now().getTime(),start=Date.parse(grant.issuedAt),end=Date.parse(grant.expiresAt);
  if(!Number.isFinite(time)||time<start||time>=end||end<=start||end-start>600000)throw new Refused('expired_grant');
  return grant;
 };
 const authority=async(grant:ReadSessionGrant)=>{
  const state=structuredClone(await (deps.loadProjects??readProjects)());
  const task=state.projects.find(project=>project.id===grant.projectId)?.tasks.find(task=>task.id===grant.taskId),approval=task?.executionApproval;
  if(!task||!approval||approval.version!==2||!approval.inputManifest||approval.projectId!==grant.projectId||approval.taskId!==grant.taskId||approval.approvalId!==grant.approvalId||approval.inputManifest.digest!==grant.inputManifestDigest||!approval.policy.tools.includes('read_files'))throw new Refused('scope_denied');
  if(deps.proposal&&!approval.policy.tools.includes('edit_files'))throw new Refused('scope_denied');
  if(!approvalReadiness(task,now()).ready||Date.parse(grant.issuedAt)<Date.parse(approval.approvedAt)||Date.parse(grant.expiresAt)>Date.parse(approval.expiresAt))throw new Refused('expired_grant');
  if(approval.inputManifest.qaSource){
   if(grant.role!=='qa'||deps.proposal||!deps.verifyQaInputs||await deps.verifyQaInputs(grant,approval.inputManifest)!==true)throw new Refused('scope_denied');
  }else if(approval.inputManifest.sealedSource){
   if(grant.role!=='development')throw new Refused('scope_denied');
   await verifySealedTaskExecution(state,grant.projectId,grant.taskId,approval,grant.workspaceRef,deps.workspaceDirectory);
  }else await verifyTaskExecution(state,grant.projectId,grant.taskId,approval,await (deps.vaultRoots??configuredExecutionVaultRoots)());
  return {state,approval};
 };
 return {
  async readFile(input:unknown,credential:unknown):Promise<Reply>{
   let requestId:string|undefined;
   try{
    if(hostedOffice())throw new Refused('scope_denied');
    const parsed=ToolRequest.safeParse(input);
    if(!parsed.success||parsed.data.operation!=='read_file')throw new Refused('scope_denied');
    const request=parsed.data;requestId=request.requestId;
    if(typeof credential!=='string'||!/^[A-Za-z0-9_-]{32,128}$/.test(credential))throw new Refused('scope_denied');
    const grant=await resolveGrant(credential),grantStamp=JSON.stringify(grant);
    if(request.runId!==grant.runId||request.projectId!==grant.projectId||request.taskId!==grant.taskId||request.grantRef!==grant.grantRef||request.policyRevision!==grant.policyRevision)throw new Refused('scope_denied');
    return await withProjectWriteLock(deps.authorizationDirectory??projectDirectory(),async waited=>{
     if(waited&&JSON.stringify(await resolveGrant(credential))!==grantStamp)throw new Refused('scope_denied');
     const initial=await authority(grant),approvalStamp=JSON.stringify(initial.approval),manifest=initial.approval.inputManifest!;
     const file=manifest.files.find(file=>executionFileId(manifest,file.path)===request.fileId);
     if(!file)throw new Refused('scope_denied');
     if(deps.proposal&&manifest.sealedSource&&!manifest.sealedSource.editablePaths.includes(file.path))throw new Refused('scope_denied');
     if(request.expectedDigest!==file.digest)throw new Refused('stale_digest');
     const content=await readExecutionWorkspaceFile(grant.workspaceRef,manifest,file.path,{directory:deps.workspaceDirectory});
     if(deps.proposal)await deps.proposal.prepare(structuredClone(grant),Buffer.from(content),structuredClone(initial.approval));
     // Revalidate on every read/retry. No cached bytes may survive changed authority or scope.
     const final=await authority(grant),fresh=await resolveGrant(credential);
     if(JSON.stringify(final.approval)!==approvalStamp||JSON.stringify(fresh)!==grantStamp)throw new Refused('scope_denied');
     if(!approvalReadiness(final.state.projects.find(p=>p.id===grant.projectId)!.tasks.find(t=>t.id===grant.taskId)!,now()).ready)throw new Refused('expired_grant');
     if(deps.proposal)await deps.proposal.commit(structuredClone(fresh),structuredClone(final.approval));
     return {outcome:'succeeded' as const,requestId:request.requestId,fileId:request.fileId,digest:file.digest,content};
    },2000);
   }catch(error){return {outcome:'denied',...(requestId?{requestId}:{}),code:error instanceof Refused?error.code:'unavailable'};}
  },
 };
}
