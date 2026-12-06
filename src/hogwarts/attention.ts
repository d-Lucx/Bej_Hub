import { approvalReadiness } from './execution-policy.ts';
import type { ProjectState } from './project-contracts.ts';
import { taskWorkState } from './task-work.ts';

export const attentionKinds=['blocked','dependency_blocked','changes_requested','awaiting_qa','approval_required','runtime_pending'] as const;
export type AttentionKind=typeof attentionKinds[number];
export type AttentionItem={projectId:string;projectName:string;taskId:string;title:string;kind:AttentionKind;reason:string};
export const attentionLabels:Record<AttentionKind,string>={blocked:'Blocked work',dependency_blocked:'Waiting for prerequisites',changes_requested:'Changes requested',awaiting_qa:'Separate QA review',approval_required:'Scope approval',runtime_pending:'Approved planning'};
/** Deterministic summaries of saved owner records. No model or runtime inference. */
export function projectAttention(state:ProjectState,now=new Date(),projectId?:string){
 const items:AttentionItem[]=[];const counts:Record<AttentionKind,number>={blocked:0,dependency_blocked:0,changes_requested:0,awaiting_qa:0,approval_required:0,runtime_pending:0};let total=0,verified=0,completed=0,cancelled=0;
 const projects=projectId===undefined?state.projects:state.projects.filter(project=>project.id===projectId);
 for(const project of projects)for(const task of project.tasks){
  total++;
  if(task.status==='verified')verified++;
  const work=taskWorkState(task);
  if(work==='completed'){completed++;continue;}
  if(work==='cancelled'){cancelled++;continue;}
  if(work==='open'&&task.status==='verified'&&!task.dependencyBlockers?.length)continue;
  let kind:AttentionKind;let reason:string;
  if(work==='blocked'){kind='blocked';reason='The owner marked this work blocked. Open the brief to review its history and decide when to reopen it.';}
  else if(task.dependencyBlockers?.length){kind='dependency_blocked';reason='Complete the outstanding prerequisites before development, QA, scope approval or completion. Open the brief to review the dependency chain.';}
  else if(task.status==='changes_requested'){kind='changes_requested';reason='QA requested changes. Record a new development revision before another review.';}
  else if(task.status==='awaiting_qa'){kind='awaiting_qa';reason='Development evidence is saved. Record a review from a separate QA session.';}
  else{
   const approval=approvalReadiness(task,now);
   if(!approval.ready||task.executionApproval?.projectId!==project.id){kind='approval_required';reason=approval.reasons[0]??'The approval belongs to a different project.';}
   else{kind='runtime_pending';reason='Scope approval is recorded. Live execution is not connected; no worker has started.';}
  }
  counts[kind]++;items.push({projectId:project.id,projectName:project.name,taskId:task.id,title:task.title,kind,reason});
 }
 const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
 items.sort((a,b)=>attentionKinds.indexOf(a.kind)-attentionKinds.indexOf(b.kind)||compare(a.projectName,b.projectName)||compare(a.title,b.title)||compare(a.projectId,b.projectId)||compare(a.taskId,b.taskId));
 return {items,counts,total,verified,completed,cancelled,ownerActions:items.length-counts.runtime_pending};
}
