import {createHash} from 'node:crypto';
import {lstat,readFile,stat} from 'node:fs/promises';
import {resolve,isAbsolute} from 'node:path';
import type {ProjectState,ProjectTask} from './project-contracts.ts';
import {canonicalExecutionPolicy,type ExecutionPolicy,type ExecutionApproval} from './execution-policy.ts';
import {taskWorkState} from './task-work.ts';
import {prepareExecutionInputs,type ExecutionInputContext,type ExecutionInputManifest} from './execution-inputs.ts';
import {verifyReboundExecutionWorkspace} from './execution-workspaces.ts';
import {configuredLiveVaultRoot,DEFAULT_LIVE_VAULT_ROOT} from './live-vault-config.ts';
import {isRestrictedVaultSegment} from '../lib/hogwarts/vault-reconcile.ts';
export const bindingDigest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function policyBinding(policy:ExecutionPolicy){return bindingDigest(canonicalExecutionPolicy(policy));}
export function taskBinding(projectId:string,task:ProjectTask){return bindingDigest({projectId,id:task.id,title:task.title,brief:task.brief,acceptance:task.acceptance,development:task.development,reviews:task.reviews,coordination:task.coordination??null,workState:taskWorkState(task),source:task.source??null});}
export async function configuredExecutionVaultRoots():Promise<string[]>{
 try{
  const root=resolve(process.env.BEJ_SECRETARY_ROOT||resolve(process.cwd(),'..','Bej-Secretary'));
  const file=resolve(root,'.bej-local','config.json');
  if((await stat(file)).size>65536)throw Error();
  const config=JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));
  if(typeof config.vaultPath!=='string'||!isAbsolute(config.vaultPath))throw Error();
  const paths:string[]=[config.vaultPath];
  const add=(path:string)=>{if(!paths.some(item=>resolve(item).toLowerCase()===resolve(path).toLowerCase()))paths.push(path);};
  const live=configuredLiveVaultRoot();
  if(live)add(live);
  if(process.platform==='win32'&&process.env.NODE_ENV!=='test'&&process.env.NODE_TEST_CONTEXT===undefined&&!process.env.CI){
   // Protected even when its Hub filesystem adapter is disabled or Secretary uses another vault.
   try{await lstat(DEFAULT_LIVE_VAULT_ROOT);add(DEFAULT_LIVE_VAULT_ROOT);}
   catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  }
  return paths;
 }
 catch{throw Error('Verify the configured Secretary vault before preparing execution inputs.');}
}
export function taskInputContext(state:ProjectState,projectId:string,taskId:string,policy:ExecutionPolicy,vaultRoots:string[]):ExecutionInputContext{
 const project=state.projects.find(p=>p.id===projectId),task=project?.tasks.find(t=>t.id===taskId);
 if(!project||!task||taskWorkState(task)!=='open'||task.dependencyBlockers?.length)throw Error('Refresh this open brief and resolve its prerequisites before preparing inputs.');
 if(task.source)throw Error('Imported source briefs need explicit selected-context provenance before execution approval.');
 return {projectId,taskId,taskRevision:taskBinding(projectId,task),policy,repository:project.repository,vaultRoots};
}
export async function prepareTaskExecution(state:ProjectState,projectId:string,taskId:string,policy:ExecutionPolicy,vaultRoots:string[]){return prepareExecutionInputs(taskInputContext(state,projectId,taskId,policy,vaultRoots));}
export function checkStoredBinding(state:ProjectState,projectId:string,taskId:string,policy:ExecutionPolicy,expectedDigest:string,manifest:ExecutionInputManifest){
 const project=state.projects.find(p=>p.id===projectId),task=project?.tasks.find(t=>t.id===taskId);const {digest,...body}=manifest;
 if(!task||manifest.projectId!==projectId||manifest.taskId!==taskId||manifest.taskRevision!==taskBinding(projectId,task)||manifest.policyDigest!==policyBinding(policy)||digest!==expectedDigest||bindingDigest(body)!==digest)throw Error('The approved input preview does not match this task and policy.');
}
export async function verifyTaskExecution(state:ProjectState,projectId:string,taskId:string,approval:ExecutionApproval,vaultRoots:string[]){
 if(approval.version!==2||!approval.inputManifest)throw Error('Approve a current input preview before execution.');
 checkStoredBinding(state,projectId,taskId,approval.policy,approval.inputManifest.digest,approval.inputManifest);
 const current=await prepareTaskExecution(state,projectId,taskId,approval.policy,vaultRoots);
 if(current.digest!==approval.inputManifest.digest)throw Error('Approved execution inputs changed; review a new preview.');
}
/** Controller-selected Development source. Both the original and derived seals must stay intact. */
export async function verifySealedTaskExecution(state:ProjectState,projectId:string,taskId:string,approval:ExecutionApproval,workspaceRef:string,directory?:string){
 const manifest=approval.inputManifest;
 const tools=['read_files','edit_files','run_tests'] as const;
 if(approval.version!==2||!manifest?.sealedSource||!tools.every(tool=>approval.policy.tools.includes(tool))||
  manifest.files.length!==approval.policy.allowedPaths.length||!manifest.files.every(file=>approval.policy.allowedPaths.includes(file.path)&&!file.path.split('/').some(isRestrictedVaultSegment))||
  !manifest.sealedSource.editablePaths.every(path=>approval.policy.allowedPaths.includes(path)))throw Error('Exact sealed Development approval is required.');
 checkStoredBinding(state,projectId,taskId,approval.policy,manifest.digest,manifest);
 await verifyReboundExecutionWorkspace(workspaceRef,manifest,{directory});
}
