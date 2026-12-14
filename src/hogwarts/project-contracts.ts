import { z } from 'zod';
import { ExecutionPolicyInput, type ExecutionApproval } from './execution-policy.ts';
import {ExecutionInputManifestSchema,reviewedExecutionSource,type ExecutionInputManifest} from './execution-input-contracts.ts';
import { isoDay,type SecretarySnapshot } from './contracts.ts';
import { taskWorkActions, taskWorkState, taskWorkStates, type TaskWorkState, type TaskWorkRecord } from './task-work.ts';
import { TaskCoordination, dependencyBlockers, refreshDependencyBlockers, validateTaskCoordination, invalidateCoordinationApprovals } from './project-coordination.ts';
import { TaskTriagePatch, applyTaskTriagePatch, type TaskMacro, type TaskTriage } from '../lib/hogwarts/task-triage.ts';

const text=(max:number)=>z.string().trim().min(1).max(max);
const id=z.string().regex(/^[a-f0-9]{24}$/);
const base={expectedRevision:z.number().int().min(0),idempotencyKey:z.string().regex(/^[\w-]{12,128}$/)};
const referenceText=z.string().min(1).max(4000);
const taskIds=z.array(id).max(128).refine(ids=>new Set(ids).size===ids.length,'Choose each brief only once.');
const selectedTaskIds=taskIds.refine(ids=>ids.length>0,'Choose at least one brief.');
export const SecretaryTaskReference=z.object({secretaryInstanceId:referenceText,snapshotVersion:referenceText,date:isoDay,taskId:referenceText,sourceIdentity:referenceText}).strict();
export const ImportedTaskMetadata=z.object({title:referenceText,minutes:z.number().int().min(5).max(480).nullable(),category:z.enum(['work','personal']),planId:referenceText}).strict();
export const ExecutionPreviewCommand=z.object({...base,action:z.literal('preview_execution'),projectId:id,taskId:id,policy:ExecutionPolicyInput}).strict();
export type ImportedTask=z.infer<typeof ImportedTaskMetadata>;
export const ProjectCommand=z.discriminatedUnion('action',[
 z.object({...base,action:z.literal('create_project'),name:text(80),repository:z.string().trim().max(512),goal:text(2000).optional(),firstTask:text(160).optional()}).strict(),
 z.object({...base,action:z.literal('create_task'),projectId:id,title:text(160),assignee:TaskCoordination.shape.assignee.unwrap().optional(),brief:text(4000),acceptance:text(2000)}).strict(),
 z.object({...base,action:z.literal('import_task'),projectId:id,sourceRef:SecretaryTaskReference,brief:text(4000),acceptance:text(2000)}).strict(),
 z.object({...base,action:z.literal('record_development'),projectId:id,taskId:id,session:text(200),evidence:text(4000)}).strict(),
 z.object({...base,action:z.literal('record_review'),projectId:id,taskId:id,session:text(200),findings:text(4000),outcome:z.enum(['passed','changes_requested'])}).strict(),
 z.object({...base,action:z.literal('approve_execution'),projectId:id,taskId:id,policy:ExecutionPolicyInput}).strict(),
 z.object({...base,action:z.literal('approve_bound_execution'),projectId:id,taskId:id,policy:ExecutionPolicyInput,inputManifestDigest:z.string().regex(/^[a-f0-9]{64}$/),sealedReviewDigest:z.string().regex(/^[a-f0-9]{64}$/).optional()}).strict(),
 z.object({...base,action:z.literal('revoke_execution'),projectId:id,taskId:id}).strict(),
 z.object({...base,action:z.literal('set_task_work'),projectId:id,taskId:id,workState:z.enum(taskWorkStates),note:text(2000)}).strict(),
 z.object({...base,action:z.literal('set_task_coordination'),projectId:id,taskId:id,coordination:TaskCoordination}).strict(),
 z.object({...base,action:z.literal('add_task_comment'),projectId:id,taskId:id,text:text(2000)}).strict(),
 z.object({...base,action:z.literal('update_task_triage'),projectId:id,taskIds:selectedTaskIds,patch:TaskTriagePatch}).strict(),
 z.object({...base,action:z.literal('reorder_tasks'),projectId:id,taskIds}).strict(),
 z.object({...base,action:z.literal('save_task_macro'),projectId:id,name:text(80),patch:TaskTriagePatch}).strict(),
 z.object({...base,action:z.literal('delete_task_macro'),projectId:id,macroId:id}).strict(),
 z.object({...base,action:z.literal('run_task_macro'),projectId:id,macroId:id,taskIds:selectedTaskIds}).strict(),
 z.object({...base,action:z.literal('set_agent_availability'),available:z.boolean()}).strict(),
 z.object({...base,action:z.literal('handoff_task'),projectId:id,taskId:id,fromAgentId:TaskCoordination.shape.assignee.unwrap(),toAgentId:TaskCoordination.shape.assignee.unwrap()}).strict(),
]);
export type ProjectMutation=z.infer<typeof ProjectCommand>;
export type ProjectPayload=ProjectMutation extends infer C?C extends ProjectMutation?Omit<C,'idempotencyKey'|'expectedRevision'>:never:never;
export type DevelopmentRecord={revision:number;session:string;evidence:string;recordedAt:string};
export type ReviewRecord={revision:number;session:string;findings:string;outcome:'passed'|'changes_requested';recordedAt:string};
export type ProjectTask={id:string;title:string;brief:string;acceptance:string;createdAt?:string;status:'planned'|'awaiting_qa'|'changes_requested'|'verified';development:DevelopmentRecord[];reviews:ReviewRecord[];workState?:TaskWorkState;workHistory?:TaskWorkRecord[];coordination?:TaskCoordination;dependencyBlockers?:string[];executionApproval?:ExecutionApproval;triage?:TaskTriage;source?:(z.infer<typeof SecretaryTaskReference>&Omit<ImportedTask,'title'>&{importedAt:string})};
export type ProjectWorkspace={id:string;name:string;repository:string;goal?:string;memoryScope:string;tasks:ProjectTask[];taskOrder?:string[];taskMacros?:TaskMacro[]};
export type ProjectState={version:1;revision:number;projects:ProjectWorkspace[];agentsAvailable?:boolean};
export type ProjectResult={state:ProjectState;replayed:boolean};
export const emptyProjects=():ProjectState=>({version:1,revision:0,projects:[]});

export class ProjectError extends Error {constructor(message:string,public status=409){super(message);}}

function selectedProjectTasks(project:ProjectWorkspace, ids:readonly string[]){
 const byId=new Map(project.tasks.map(task=>[task.id,task]));
 return ids.map(id=>{
  const task=byId.get(id);
  if(!task)throw new ProjectError('Every selected brief must belong to the selected project.',404);
  return task;
 });
}

function updateTaskTriage(project:ProjectWorkspace, ids:readonly string[], patch:TaskTriagePatch){
 for(const task of selectedProjectTasks(project,ids)){
  const next=applyTaskTriagePatch(task.triage,patch);
  if(!next)throw new ProjectError('A brief supports up to 16 tags.');
  task.triage=next;
 }
}

const ProjectIdentities=z.object({projects:z.array(z.object({id,tasks:z.array(z.object({id}))}))});

export function assertProjectIdentities(value:unknown):void {
 const parsed=ProjectIdentities.safeParse(value);
 if(!parsed.success)throw new ProjectError('Project records contain invalid IDs. Refresh project records.',503);
 const projects=parsed.data.projects;
 if(new Set(projects.map(project=>project.id)).size!==projects.length){
  throw new ProjectError('Project records contain a duplicate project ID. Refresh project records.',503);
 }
 for(const project of projects){
  if(new Set(project.tasks.map(task=>task.id)).size!==project.tasks.length){
   throw new ProjectError('A project contains a duplicate brief ID. Refresh project records.',503);
  }
 }
}

export function selectImportedTask(reference:z.infer<typeof SecretaryTaskReference>,snapshot:SecretarySnapshot):ImportedTask{
 if(!snapshot.vaultMatchesConfiguredOffice)throw new ProjectError('Reconcile Secretary’s vault before importing a project brief.');
 if(snapshot.date!==reference.date||snapshot.secretaryInstanceId!==reference.secretaryInstanceId||snapshot.snapshotVersion!==reference.snapshotVersion)throw new ProjectError('The saved plan changed. Refresh before importing.');
 const task=snapshot.plan?.tasks.find(t=>t.id===reference.taskId&&t.sourceIdentity===reference.sourceIdentity);
 if(!task||!snapshot.plan)throw new ProjectError('This task is no longer in the selected plan.',404);
 return ImportedTaskMetadata.parse({title:task.title,minutes:task.minutes,category:task.category,planId:snapshot.plan.id});
}

/** Pure record transition shared with the synthetic preview. It never runs tools or grants access. */
export function applyProjectCommand(previous:ProjectState,command:ProjectMutation,entityId:string,recordedAt:string,importedTask?:ImportedTask,executionInputs?:ExecutionInputManifest,firstTaskId?:string):ProjectState {
 if(command.expectedRevision!==previous.revision)throw new ProjectError('The project board changed. Refresh before saving.');
 if(command.action!=='import_task'&&importedTask!==undefined)throw new ProjectError('Unexpected imported task metadata.');
 if(command.action!=='approve_bound_execution'&&executionInputs!==undefined)throw new ProjectError('Unexpected execution input metadata.');
 if(command.action==='approve_bound_execution'&&(!executionInputs||!ExecutionInputManifestSchema.safeParse(executionInputs).success||executionInputs.digest!==command.inputManifestDigest||executionInputs.projectId!==command.projectId||executionInputs.taskId!==command.taskId||reviewedExecutionSource(executionInputs)!==command.sealedReviewDigest))throw new ProjectError('A matching owner-reviewed input preview is required.');
 const state=structuredClone(previous);
 if(command.action==='set_agent_availability'){
  state.agentsAvailable=command.available;
 }else if(command.action==='create_project'){
  if(state.projects.some(project=>project.id===entityId))throw new ProjectError('A project with that project ID already exists.');
  if(state.projects.length>=32)throw new ProjectError('The local board supports up to 32 projects.');
  if(state.projects.some(p=>p.name.toLowerCase()===command.name.toLowerCase()))throw new ProjectError('A project with that name already exists.');
  const tasks:ProjectTask[]=[];
  if(command.firstTask && (!id.safeParse(firstTaskId).success || firstTaskId===entityId))throw new ProjectError('A distinct first task ID is required.');
  if(command.firstTask && firstTaskId)tasks.push({
   id:firstTaskId,createdAt:recordedAt,title:command.firstTask,brief:command.firstTask,acceptance:command.goal ?? 'Report the outcome for owner review.',
   status:'planned',development:[],reviews:[],
  });
  state.projects.push({id:entityId,name:command.name,repository:command.repository,...(command.goal ? {goal:command.goal}:{}),memoryScope:`projects/${entityId}`,tasks});
 }else{
  const project=state.projects.find(p=>p.id===command.projectId);
  if(!project)throw new ProjectError('This project is no longer available.',404);
  if((command.action==='create_task'||command.action==='import_task')&&project.tasks.some(task=>task.id===entityId)){
   throw new ProjectError('A brief with that brief ID already exists in this project.');
  }
  if(command.action==='import_task'){
   const meta=ImportedTaskMetadata.safeParse(importedTask);if(!meta.success)throw new ProjectError('Imported task metadata is missing or invalid.');
   if(project.tasks.length>=128)throw new ProjectError('This project supports up to 128 briefs.');
   if(project.tasks.some(t=>t.source?.secretaryInstanceId===command.sourceRef.secretaryInstanceId&&t.source?.sourceIdentity===command.sourceRef.sourceIdentity))throw new ProjectError('This Secretary task is already imported into this project.');
   const {title,...details}=meta.data;
   project.tasks.push({id:entityId,title,brief:command.brief,acceptance:command.acceptance,status:'planned',development:[],reviews:[],source:{...command.sourceRef,...details,importedAt:recordedAt}});
  }else if(command.action==='create_task'){
   if(project.tasks.length>=128)throw new ProjectError('This project supports up to 128 briefs.');
   project.tasks.push({id:entityId,title:command.title,brief:command.brief,acceptance:command.acceptance,status:'planned',development:[],reviews:[],
    ...(command.assignee ? {createdAt:recordedAt,coordination:{assignee:command.assignee,plannedDate:null,dueDate:null,priority:'normal' as const,dependencies:[]}} : {})});
  }else if(command.action==='add_task_comment'){
   const [task]=selectedProjectTasks(project,[command.taskId]);
   const comments=((task.triage??={}).comments??=[]);
   if(comments.length>=64)throw new ProjectError('This brief supports up to 64 comments.');
   comments.push({id:entityId,sender:'owner',text:command.text,timestamp:recordedAt});
  }else if(command.action==='reorder_tasks'){
   if(command.taskIds.length!==project.tasks.length)throw new ProjectError('Include every brief in the new queue order.');
   selectedProjectTasks(project,command.taskIds);
   project.taskOrder=command.taskIds;
  }else if(command.action==='update_task_triage'){
   updateTaskTriage(project,command.taskIds,command.patch);
  }else if(command.action==='save_task_macro'){
   const macros=project.taskMacros??=[];
   if(macros.length>=32)throw new ProjectError('This project supports up to 32 task macros.');
   if(macros.some(macro=>macro.id===entityId))throw new ProjectError('A macro with that macro ID already exists in this project.');
   if(macros.some(macro=>macro.name.toLowerCase()===command.name.toLowerCase()))throw new ProjectError('This project already has a macro with that name.');
   macros.push({id:entityId,name:command.name,patch:command.patch,createdAt:recordedAt,runCount:0});
  }else if(command.action==='delete_task_macro'||command.action==='run_task_macro'){
   const macro=project.taskMacros?.find(item=>item.id===command.macroId);
   if(!macro)throw new ProjectError('This macro does not belong to the selected project.',404);
   if(command.action==='delete_task_macro')project.taskMacros=project.taskMacros!.filter(item=>item.id!==macro.id);
   else{
    updateTaskTriage(project,command.taskIds,macro.patch);
    macro.runCount++;
    macro.lastRunAt=recordedAt;
   }
  }else{
   const task=project.tasks.find(t=>t.id===command.taskId);
   if(!task)throw new ProjectError('This task does not belong to the selected project.',404);
   const currentWork=taskWorkState(task);
   if(currentWork!=='open'&&command.action!=='set_task_work'&&command.action!=='revoke_execution')throw new ProjectError('Reopen this brief before changing coordination, recording development, QA or a new execution approval.');
   const blockers=dependencyBlockers(project,task);
   if(blockers.length&&(command.action==='approve_execution'||command.action==='record_development'||command.action==='record_review'||(command.action==='set_task_work'&&command.workState==='completed')))throw new ProjectError('Complete this brief’s prerequisites before development, QA, execution approval or owner completion.');
   if(command.action==='handoff_task'){
    if(command.fromAgentId===command.toAgentId||task.coordination?.assignee!==command.fromAgentId)throw new ProjectError('The assignment changed. Review the current assignee and choose a different recipient.');
    task.coordination.assignee=command.toAgentId;
   }else if(command.action==='set_task_coordination'){
    const reason=validateTaskCoordination(project,task.id,command.coordination);
    if(reason)throw new ProjectError(reason);
    task.coordination=command.coordination;
   }else if(command.action==='set_task_work'){
    if(command.workState===currentWork)throw new ProjectError('This brief already has that work state.');
    if(!taskWorkActions(task).includes(command.workState))throw new ProjectError('Reopen this brief before choosing that outcome.');
    if((task.workHistory?.length??0)>=64)throw new ProjectError('This brief has reached its owner work history limit.');
    const dev=task.development.at(-1);
    const review=task.reviews.at(-1);
    if(command.workState==='completed'&&dev&&(task.status!=='verified'||review?.revision!==dev.revision||review.outcome!=='passed'))throw new ProjectError('Record passed separate QA for the latest development revision before confirming completion.');
    (task.workHistory??=[]).push({from:currentWork,to:command.workState,note:command.note,actor:'owner',developmentRevision:dev?.revision??0,recordedAt});
    task.workState=command.workState;
    if(task.executionApproval)task.executionApproval.state='invalidated';
   }else if(command.action==='approve_execution'||command.action==='approve_bound_execution'){
    if(blockers.length)throw new ProjectError('Complete prerequisites before execution approval.');
    task.executionApproval={version:command.action==='approve_bound_execution'?2:1,...(executionInputs?{inputManifest:executionInputs}:{}),approvalId:command.idempotencyKey,projectId:project.id,taskId:task.id,state:'approved',policy:command.policy,approvedAt:recordedAt,expiresAt:new Date(Date.parse(recordedAt)+86400000).toISOString(),developmentRevision:task.development.at(-1)?.revision??0,network:false,vault:false,externalChanges:false};
   }else if(command.action==='revoke_execution'){
    if(!task.executionApproval||task.executionApproval.state!=='approved')throw new ProjectError('This task has no active execution approval.');
    task.executionApproval.state='revoked';
   }else if(command.action==='record_development'){
    if(task.development.length>=32)throw new ProjectError('This brief has reached its development revision limit.');
    if(task.development.some(d=>d.session.toLowerCase()===command.session.toLowerCase())||task.reviews.some(r=>r.session.toLowerCase()===command.session.toLowerCase()))throw new ProjectError('Use a new development session reference for each revision.');
    task.development.push({revision:task.development.length+1,session:command.session,evidence:command.evidence,recordedAt});
    task.status='awaiting_qa';
    if(task.executionApproval)task.executionApproval.state='invalidated';
   }else{
    const dev=task.development.at(-1);
    if(!dev||task.status!=='awaiting_qa')throw new ProjectError('Record a new development revision before QA.');
    if(task.development.some(d=>d.session.toLowerCase()===command.session.toLowerCase()))throw new ProjectError('QA must use a different session from development.');
    task.reviews.push({revision:dev.revision,session:command.session,findings:command.findings,outcome:command.outcome,recordedAt});
    task.status=command.outcome==='passed'?'verified':'changes_requested';
   }
   // QA alone changes neither the approved development revision nor owner completion.
   // Preserve old QA → revoke journals; coordination/work/revision changes invalidate grants.
   if(command.action==='set_task_work'||command.action==='set_task_coordination'||command.action==='handoff_task'||command.action==='record_development')invalidateCoordinationApprovals(project,task.id);
  }
 }
 refreshDependencyBlockers(state);
 state.revision++;return state;
}
