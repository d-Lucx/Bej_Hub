import { z } from 'zod';
import { taskWorkState, type TaskWorkState } from './task-work.ts';
import {ExecutionInputManifestSchema,type ExecutionInputManifest} from './execution-input-contracts.ts';

const reserved=/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const privateSegment=/^(\.git|\.ssh|\.aws|\.codex|credentials?|secrets?|private)(?:\.|$)/i;
const path=z.string().min(1).max(512).refine(value=>{
 if(value!==value.trim()||/[\\:*?"<>|\x00-\x1f\x7f]/.test(value)||value.startsWith('/'))return false;
 return value.split('/').every(part=>part!==''&&part!=='.'&&part!=='..'&&!/[ .]$/.test(part)&&!reserved.test(part)&&!privateSegment.test(part)&&!/^\.env(?:\.|$)/i.test(part)&&! /\.(pem|key|pfx|p12)$/i.test(part));
},'Use exact relative project files; traversal, globs and private paths are not allowed.');
export const BudgetControlSchema=z.object({mode:z.literal('observational'),hardStop:z.boolean().default(false),limits:z.object({time:z.boolean(),tokens:z.boolean(),cost:z.boolean()}).strict().optional()}).strict();
/** Missing switches preserve historical approvals. Unset reference limits are explicit and digest-bound. */
export const budgetLimitEnabled=(control:z.infer<typeof BudgetControlSchema>|undefined,field:'time'|'tokens'|'cost')=>control?.limits?.[field]!==false;
export const referenceBudgetControl=()=>({mode:'observational' as const,hardStop:false,limits:{time:false,tokens:false,cost:false}});
export const ExecutionPolicyInput=z.object({
 budgetControl:BudgetControlSchema.optional(),
 model:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/),
 allowedPaths:z.array(path).min(1).max(64).refine(paths=>new Set(paths.map(p=>p.toLowerCase())).size===paths.length,'List each file only once.'),
 tools:z.array(z.enum(['read_files','edit_files','run_tests'])).min(1).max(3).refine(v=>new Set(v).size===v.length&&v.includes('read_files'),'Reading is required; tools must be unique.'),
 maxMinutes:z.number().int().min(1).max(30),tokenBudget:z.number().int().min(1).max(100000),maxCostUsd:z.number().min(0).max(100).multipleOf(.000001),
}).strict();
export type ExecutionPolicy=z.infer<typeof ExecutionPolicyInput>;
export type ExecutionApproval={version:1|2;inputManifest?:ExecutionInputManifest;approvalId:string;projectId:string;taskId:string;state:'approved'|'revoked'|'invalidated';policy:ExecutionPolicy;approvedAt:string;expiresAt:string;developmentRevision:number;network:false;vault:false;externalChanges:false};
export type AdapterCapabilities={available:boolean;restrictedFiles:boolean;networkDenied:boolean;budgetEnforced:boolean;budgetObserved?:boolean;processTreeTermination:boolean};
type ExecutionTask={id?:string;workState?:TaskWorkState;coordination?:{dependencies:string[]};dependencyBlockers?:string[];executionApproval?:ExecutionApproval;development:{revision:number}[]};
export function approvalReadiness(task:ExecutionTask,now=new Date()){
 const reasons:string[]=[];const approval=task.executionApproval;
 if(taskWorkState(task)!=='open')reasons.push('Reopen this brief and approve a fresh scope before execution.');
 if(task.dependencyBlockers?.length)reasons.push('Complete the unresolved prerequisites before execution.');
 if(task.coordination?.dependencies.length&&!Array.isArray(task.dependencyBlockers))reasons.push('Refresh project dependency status before execution.');
 if(!approval||approval.state!=='approved')reasons.push('An active owner approval is required.');
 else{
  const start=Date.parse(approval.approvedAt),end=Date.parse(approval.expiresAt),time=now.getTime();
  if(!Number.isFinite(time)||!Number.isFinite(start)||!Number.isFinite(end)||time<start||time>=end||end-start!==86400000)reasons.push('The approval expired or its clock bounds are invalid.');
  if(approval.developmentRevision!==(task.development.at(-1)?.revision??0))reasons.push('The task revision changed; approve a new scope.');
  if(![1,2].includes(approval.version)||! /^[\w-]{12,128}$/.test(approval.approvalId)||! /^[a-f0-9]{24}$/.test(approval.projectId)||! /^[a-f0-9]{24}$/.test(approval.taskId)||(task.id!==undefined&&task.id!==approval.taskId)||!ExecutionPolicyInput.safeParse(approval.policy).success||approval.network!==false||approval.vault!==false||approval.externalChanges!==false)reasons.push('The approval does not match the supported restricted policy.');
 }
 return {ready:reasons.length===0,reasons};
}
export function executionReadiness(task:ExecutionTask,capabilities?:AdapterCapabilities,now=new Date()){
 const reasons=[...approvalReadiness(task,now).reasons];
 const manifest=ExecutionInputManifestSchema.safeParse(task.executionApproval?.inputManifest);
 if(task.executionApproval?.version!==2||!manifest.success||manifest.data.projectId!==task.executionApproval.projectId||manifest.data.taskId!==task.executionApproval.taskId)reasons.push('Review and approve an exact input preview; historical policy-only approvals cannot execute.');
 if(!capabilities?.available)reasons.push('The live Codex adapter is not configured.');
 if(!capabilities?.restrictedFiles||!capabilities.networkDenied)reasons.push('File isolation and network denial must be enforced by the adapter.');
 if(task.executionApproval?.policy.budgetControl?.mode==='observational'){if(!capabilities?.budgetObserved)reasons.push('Trusted reported budget observation is required before dispatch.');}
 else if(!capabilities?.budgetEnforced)reasons.push('Model, token and cost limits must be enforced before dispatch.');
 if(!capabilities?.processTreeTermination)reasons.push('Confirmed process-tree termination is required.');
 return {ready:reasons.length===0,reasons};
}

export function canonicalExecutionPolicy(policy:ExecutionPolicy){return {model:policy.model,allowedPaths:[...policy.allowedPaths].sort(),tools:[...policy.tools].sort(),maxMinutes:policy.maxMinutes,tokenBudget:policy.tokenBudget,maxCostUsd:policy.maxCostUsd,...(policy.budgetControl?{budgetControl:{mode:policy.budgetControl.mode,hardStop:policy.budgetControl.hardStop,...(policy.budgetControl.limits?{limits:{time:policy.budgetControl.limits.time,tokens:policy.budgetControl.limits.tokens,cost:policy.budgetControl.limits.cost}}:{})}}:{})};}
