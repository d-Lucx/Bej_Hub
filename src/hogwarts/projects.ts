import { createHash, randomBytes } from 'node:crypto';
import { mkdir, open, readdir, readFile, rename, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { ProjectCommand, ProjectError, ImportedTaskMetadata,selectImportedTask, applyProjectCommand, emptyProjects, type ProjectState, type ProjectResult, type ProjectMutation } from './project-contracts.ts';
import { fetchSecretarySnapshot } from './secretary-client.ts';
import type { SecretarySnapshot } from './contracts.ts';
import {ExecutionPreviewCommand} from './project-contracts.ts';
import {ExecutionInputManifestSchema,reviewedExecutionSource,type ExecutionInputManifest} from './execution-input-contracts.ts';
import {prepareTaskExecution,checkStoredBinding,configuredExecutionVaultRoots} from './execution-binding.ts';
export { ProjectError } from './project-contracts.ts';
export const projectDirectory=()=>join(process.cwd(),'data','hogwarts-projects');
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const Commit=z.object({version:z.literal(1),sequence:z.number().int().positive(),recordedAt:z.iso.datetime(),command:ProjectCommand,importedTask:ImportedTaskMetadata.optional(),executionInputs:ExecutionInputManifestSchema.optional()}).strict();
type Entry=z.infer<typeof Commit>;

async function load(directory:string,onApplied?:(state:ProjectState,entry:Entry)=>void){
 let names:string[];
 // Older Operator builds kept a separate Discord outbox beside the project journal.
 try{names=(await readdir(directory)).filter(n=>n.endsWith('.json')&&n!=='discord-outbox.json').sort();}
 catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return {state:emptyProjects(),entries:[] as Entry[]};throw new ProjectError('Project storage is unavailable.',503);}
 let state=emptyProjects();const entries:Entry[]=[];const keys=new Set<string>();
 try{
  for(const [index,name] of names.entries()){
   if(name!==`${String(index+1).padStart(12,'0')}.json`||(await stat(join(directory,name))).size>65536)throw new Error();
   const entry=Commit.parse(JSON.parse(await readFile(join(directory,name),'utf8')));
   if(entry.sequence!==index+1||keys.has(entry.command.idempotencyKey))throw new Error();
   if(entry.command.action==='approve_bound_execution'){
    if(!entry.executionInputs)throw Error();
    checkStoredBinding(state,entry.command.projectId,entry.command.taskId,entry.command.policy,entry.command.inputManifestDigest,entry.executionInputs);
   }
   state=applyProjectCommand(state,entry.command,digest(entry.command.idempotencyKey).slice(0,24),entry.recordedAt,entry.importedTask,entry.executionInputs,digest(entry.command.idempotencyKey).slice(-24));
   onApplied?.(state,entry);
   keys.add(entry.command.idempotencyKey);entries.push(entry);
  }
 }catch{throw new ProjectError('Project storage needs recovery; no changes were saved.',503);}
 return {state,entries};
}
export async function readProjects(directory=projectDirectory()):Promise<ProjectState>{return (await load(directory)).state;}
/** Reconstruct the original allocation from the validated journal, independently of the current grant. */
export async function readHistoricalProjectApproval(directory:string,projectId:string,taskId:string,approvalId:string){
 let approval:ProjectState['projects'][number]['tasks'][number]['executionApproval'];
 await load(directory,(state,{command})=>{
  if(command.action==='approve_bound_execution'&&command.projectId===projectId&&command.taskId===taskId&&command.idempotencyKey===approvalId){
   approval=state.projects.find(project=>project.id===projectId)?.tasks.find(task=>task.id===taskId)?.executionApproval;
  }
 });
 return approval;
}
export class ProjectBusyError extends ProjectError {constructor(){super('Project storage is busy or locked. Refresh after the current save finishes.',503);}}
/** Shared by project mutations and final adapter admission. Never hold for the whole run. */
export async function withProjectWriteLock<T>(directory:string,operation:(waited:boolean)=>Promise<T>,waitMs=0):Promise<T>{
 await mkdir(directory,{recursive:true,mode:0o700});const path=join(directory,'write.lock');let lock:Awaited<ReturnType<typeof open>>;
 const deadline=performance.now()+waitMs;
 let waited=false;
 for(;;){
  try{lock=await open(path,'wx',0o600);break;}
  catch(error){
   if((error as NodeJS.ErrnoException).code!=='EEXIST')throw new ProjectError('Project storage is unavailable.',503);
   const remaining=deadline-performance.now();
   if(remaining<=0)throw new ProjectBusyError();
   waited=true;
   await delay(Math.min(25,remaining));
  }
 }
 try{return await operation(waited);}finally{await lock.close();await unlink(path);}
}
export async function previewProjectExecution(input:unknown,options:{directory?:string;vaultRoots?:()=>Promise<string[]>}={}){
 const parsed=ExecutionPreviewCommand.safeParse(input);if(!parsed.success)throw new ProjectError('Invalid execution preview request.',400);
 return withProjectWriteLock(options.directory??projectDirectory(),async()=>{
  const {state}=await load(options.directory??projectDirectory()),command=parsed.data;
  if(state.revision!==command.expectedRevision)throw new ProjectError('The project board changed. Refresh before preparing inputs.');
  try{return await prepareTaskExecution(state,command.projectId,command.taskId,command.policy,await (options.vaultRoots??configuredExecutionVaultRoots)());}
  catch{throw new ProjectError('Input preview refused. Check the project files, configured vault and permitted task context.',409);}
 });
}
type BoundApproval=Extract<ProjectMutation,{action:'approve_bound_execution'}>;
export async function changeProjects(input:unknown,options:{directory?:string;now?:()=>Date;authorize?:()=>Promise<boolean>;loadSnapshot?:(date:string)=>Promise<SecretarySnapshot>;vaultRoots?:()=>Promise<string[]>;
 /** Private controller only. JSON requests cannot supply a sealed-source resolver. */
 resolveSealedInputs?:(state:ProjectState,command:BoundApproval)=>Promise<ExecutionInputManifest>;
}={}):Promise<ProjectResult>{
 const parsed=ProjectCommand.safeParse(input);if(!parsed.success)throw new ProjectError('Invalid project request. Check the required fields and limits.',400);
 const command=parsed.data;const directory=options.directory??projectDirectory();
 return withProjectWriteLock(directory,async()=>{
 let temp:string|undefined;
 try{
  if(options.authorize&&!await options.authorize())throw new ProjectError('Connect your local owner session.',401);
  const {state,entries}=await load(directory);
  const prior=entries.find(e=>e.command.idempotencyKey===command.idempotencyKey);
  if(prior){if(JSON.stringify(prior.command)!==JSON.stringify(command))throw new ProjectError('This request key was used for a different change.');return {state,replayed:true};}
  if(command.expectedRevision!==state.revision)throw new ProjectError('The project board changed. Refresh before saving.');
  if(command.action==='import_task'&&!state.projects.some(p=>p.id===command.projectId))throw new ProjectError('This project is no longer available.',404);
  const importedTask=command.action==='import_task'?selectImportedTask(command.sourceRef,await (options.loadSnapshot??fetchSecretarySnapshot)(command.sourceRef.date)):undefined;
  const recordedAt=(options.now?.()??new Date()).toISOString();
  let executionInputs;
  if(command.action==='approve_bound_execution'){
   try{
    executionInputs=command.sealedReviewDigest?await options.resolveSealedInputs?.(state,command):
     await prepareTaskExecution(state,command.projectId,command.taskId,command.policy,await (options.vaultRoots??configuredExecutionVaultRoots)());
    if(!executionInputs||reviewedExecutionSource(executionInputs)!==command.sealedReviewDigest)throw Error();
    checkStoredBinding(state,command.projectId,command.taskId,command.policy,command.inputManifestDigest,executionInputs);
   }
   catch{throw new ProjectError('The input preview changed or is unavailable. Review a fresh preview before approval.');}
  }
  const next=applyProjectCommand(state,command,digest(command.idempotencyKey).slice(0,24),recordedAt,importedTask,executionInputs,digest(command.idempotencyKey).slice(-24));
  const entry=Commit.parse({version:1,sequence:next.revision,recordedAt,command,...(importedTask?{importedTask}:{}),...(executionInputs?{executionInputs}:{})});
  const content=JSON.stringify(entry);if(Buffer.byteLength(content)>65536)throw new ProjectError('Project request is too large.',413);
  if(options.authorize&&!await options.authorize())throw new ProjectError('Connect your local owner session.',401);
  temp=join(directory,`pending-${randomBytes(12).toString('hex')}.tmp`);
  const file=await open(temp,'wx',0o600);
  try{await file.writeFile(content);await file.sync();}finally{await file.close();}
  await rename(temp,join(directory,`${String(next.revision).padStart(12,'0')}.json`));
  return {state:next,replayed:false};
 }catch(error){if(error instanceof ProjectError)throw error;throw new ProjectError('Project storage is unavailable. Retry the same request after reconnecting.',503);}
 finally{if(temp)await unlink(temp).catch(()=>{});}
 });
}
