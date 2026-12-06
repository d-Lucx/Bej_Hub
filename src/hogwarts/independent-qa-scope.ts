import {createHash} from 'node:crypto';
import {readdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {captureDevelopmentWorkspace} from './development-workspace.ts';
import {createExecutionArtifactStore} from './execution-artifact-store.ts';
import {policyBinding,taskBinding} from './execution-binding.ts';
import type {ExecutionInputManifest} from './execution-input-contracts.ts';
import {approvalReadiness,budgetLimitEnabled,ExecutionPolicyInput} from './execution-policy.ts';
import {executionWorkspaceReference,sealQaExecutionWorkspace,verifyExecutionWorkspace} from './execution-workspaces.ts';
import {inspectIndependentQaCandidate} from './independent-qa-review.ts';
import type {ProjectTask} from './project-contracts.ts';
import {changeProjects,readHistoricalProjectApproval,readProjects,withProjectWriteLock} from './projects.ts';
import {readRunLedger} from './run-ledger.ts';
import {ledgerDigest,observationalBudgetStatus} from './run-ledger-contracts.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy} from './windows-launch-privacy.ts';

type Selection=Parameters<typeof inspectIndependentQaCandidate>[0];
type Options=Parameters<typeof inspectIndependentQaCandidate>[1];
type Authority={authorize:()=>Promise<boolean>;now?:()=>Date};
const refused=()=>Error('Independent QA scope requires the current exact candidate and owner approval.');

async function scope(selection:Selection,options:Options){
 const context=await inspectIndependentQaCandidate(selection,options);
 const {review,projectState,input,developmentPolicy}=context;
 const {projectId,development,proposedQa,files}=review;
 const binding=ledgerDigest({projectId,development,proposedQa,files});
 const taskKey='pilot-independent-qa-'+binding;
 const task:ProjectTask={
  id:createHash('sha256').update(taskKey).digest('hex').slice(0,24),
  title:'Project filter · independent QA',
  brief:'Review the exact Development change set in a fresh read/check-only session.',
  acceptance:proposedQa.criteria.join(' '),status:'planned',development:[],reviews:[]
 };
 const project=projectState.projects.find(item=>item.id===projectId)!;
 const saved=project.tasks.find(item=>item.id===task.id);
 const taskRevision=taskBinding(projectId,task);
 if(saved&&taskBinding(projectId,saved)!==taskRevision)throw refused();
 const policy=ExecutionPolicyInput.parse({...developmentPolicy,allowedPaths:files.map(file=>file.path),tools:proposedQa.tools});
 const qaSource={developmentRunId:development.runId,changeDigest:development.changeDigest,candidateRef:development.candidateRef,reviewDigest:binding};
 const manifestBody={version:1 as const,projectId,taskId:task.id,taskRevision,policyDigest:policyBinding(policy),
  vaultBoundaryDigest:input.vaultBoundaryDigest,repositoryIdentity:input.repositoryIdentity,
  files:files.map(({path,bytes,digest})=>({path,digest,identity:ledgerDigest([qaSource.candidateRef,path,digest]),bytes})),qaSource};
 const manifest:ExecutionInputManifest={...manifestBody,digest:ledgerDigest(manifestBody)};
 const body={version:1,kind:'independent_qa_scope',projectId,sourceReviewDigest:binding,development,policy,files,
  task:{id:task.id,title:task.title,brief:task.brief,acceptance:task.acceptance,revision:taskRevision},
  inputManifestDigest:manifest.digest,workspaceRef:executionWorkspaceReference(manifest),projectRevision:projectState.revision,
  ledgerRevision:review.ledgerRevision,saved:!!saved,readyToRun:false};
 const taskCommand={action:'create_task' as const,projectId,title:task.title,brief:task.brief,acceptance:task.acceptance,
  idempotencyKey:taskKey,expectedRevision:projectState.revision};
 return {context,manifest,saved,taskCommand,preview:{...body,digest:ledgerDigest(body)}};
}

export async function reviewIndependentQaScope(selection:Selection,options:Options={}){
 return (await scope(selection,options)).preview;
}

export async function readApprovedIndependentQaScope(selection:Selection,options:Options={}){
 const result=await scope(selection,options),{manifest,saved,context,preview}=result;
 const approval=saved?.executionApproval;
 if(!saved||approval?.version!==2||approval.inputManifest?.digest!==manifest.digest||!approvalReadiness(saved).ready)throw refused();
 const allocation=await qaAllocation(result);
 if(allocation.history.some(row=>row.start.approvalId===approval.approvalId))throw refused();
 await verifyExecutionWorkspace(preview.workspaceRef,manifest,{directory:context.workspaces});
 return {...result,approval,parentApproval:allocation.parentApproval??approval,remaining:allocation.remaining};
}

async function qaAllocation(result:Awaited<ReturnType<typeof scope>>){
 const {preview,manifest,context}=result,{projectId,task,policy}=preview;
 const ledger=await readRunLedger({directory:join(dirname(context.workspaces),'ledger')});
 if(ledger.revision!==preview.ledgerRevision||ledger.activeRunId!==null)throw refused();
 const history=ledger.runs.filter(row=>row.start.projectId===projectId&&row.start.taskId===task.id),last=history.at(-1);
 const parent=ledger.parents.find(row=>row.projectId===projectId&&row.taskId===task.id);
 const limits={milliseconds:policy.maxMinutes*60000,tokens:policy.tokenBudget,costMicrousd:Math.round(policy.maxCostUsd*1000000)};
 if(!parent){if(last)throw refused();return {history,remaining:limits,ledger};}
 if(!last||last.start.role!=='qa'||last.state!=='recovered'||!last.terminationEvidenceRef||!last.recoveryReviewDigest||
  last.start.workspaceRef!==preview.workspaceRef||last.start.inputManifestRef!=='manifest:'+manifest.digest||
  ledgerDigest(parent.limits)!==ledgerDigest(limits)||ledgerDigest(parent.budgetControl)!==ledgerDigest(policy.budgetControl))throw refused();
 const origin=history.find(row=>row.start.approvalDigest===parent.authorizationDigest);
 if(!origin)throw refused();
 const parentApproval=await readHistoricalProjectApproval(context.projects,projectId,task.id,origin.start.approvalId);
 if(parentApproval?.version!==2||parentApproval.state!=='approved'||ledgerDigest(parentApproval)!==parent.authorizationDigest||
  parentApproval.inputManifest?.digest!==manifest.digest||ledgerDigest(parentApproval.policy)!==ledgerDigest(policy))throw refused();
 const remaining={...limits};
 if(budgetLimitEnabled(parent.budgetControl,'time'))remaining.milliseconds-=parent.consumed.milliseconds;
 if(remaining.milliseconds<=0)throw refused();
 return {history,last,parent,parentApproval,remaining,ledger};
}

async function retryScope(selection:Selection,options:Options){
 const result=await scope(selection,options);
 const {preview,saved,manifest,context}=result;
 const {last,parent,remaining,ledger}=await qaAllocation(result);
 const approval=saved?.executionApproval;
 if(!last||!parent||approval?.version!==2||approval.state!=='approved'||approval.approvalId!==last.start.approvalId||
  ledgerDigest(approval)!==last.start.approvalDigest)throw refused();
 await verifyExecutionWorkspace(preview.workspaceRef,manifest,{directory:context.workspaces});
 const budget=observationalBudgetStatus(ledger,preview.projectId,preview.task.id);
 const body={...preview,kind:'independent_qa_retry_scope',previousRunId:last.start.runId,previousApprovalId:approval.approvalId,
  scopeReviewDigest:preview.digest,parentAuthorizationDigest:parent.authorizationDigest,
  usage:{elapsedMilliseconds:parent.consumed.milliseconds,tokens:budget.tokens.reported,costMicrousd:budget.costMicrousd.reported},remaining};
 const {digest:_scopeDigest,...review}=body;
 return {...result,preview:{...review,digest:ledgerDigest(review)}};
}

export async function reviewIndependentQaRetry(selection:Selection,options:Options={}){
 return (await retryScope(selection,options)).preview;
}

export async function approveIndependentQaRetry(selection:Selection,reviewedDigest:string,authority:Authority,options:Options={}){
 const {preview,context,manifest}=await retryScope(selection,options);
 if(preview.digest!==reviewedDigest||!await authority.authorize())throw refused();
 const approvalId='independent-qa-retry-'+reviewedDigest;
 const result=await changeProjects({action:'approve_bound_execution',projectId:preview.projectId,taskId:preview.task.id,
  policy:preview.policy,inputManifestDigest:manifest.digest,sealedReviewDigest:preview.sourceReviewDigest,
  expectedRevision:preview.projectRevision,idempotencyKey:approvalId},{
  directory:context.projects,now:authority.now,
  async resolveSealedInputs(){
   const fresh=await retryScope(selection,options);
   if(fresh.preview.digest!==reviewedDigest||!await authority.authorize())throw refused();
   return fresh.manifest;
  }
 });
 return {approvalId,projectRevision:result.state.revision,workspaceRef:preview.workspaceRef};
}

/** Owner-local evidence view. The ledger selects the report, even when the model published none. */
export async function readIndependentQaResult(selection:Selection,runId:string,options:Options={}){
 if(!/^qa-[a-f0-9]{32}$/.test(runId))throw refused();
 const {context,preview,manifest}=await scope(selection,options);
 const ledger=await readRunLedger({directory:join(dirname(context.workspaces),'ledger')});
 const run=ledger.runs.find(row=>row.start.runId===runId);
 if(ledger.revision!==preview.ledgerRevision||!run?.sessionRef||run.start.role!=='qa'||run.start.projectId!==preview.projectId||
  run.start.taskId!==preview.task.id||run.start.inputManifestRef!=='manifest:'+manifest.digest||
  !['completed','recovered'].includes(run.state))throw refused();
 const directory=join(context.ownerRoot,'artifacts');
 const store=createExecutionArtifactStore({run:run.start,directory,authorize:async()=>{
  await assertWindowsLaunchParent(directory);
  await assertWindowsLaunchPrivacy([directory,...(await readdir(directory)).map(name=>join(directory,name))]);
  return true;
 }});
 const check=await store.findQaCheck(run.sessionRef);
 if(check&&check.facts.development.changeDigest!==selection.changeDigest)throw refused();
 const published=run.artifactManifestRef?await store.readQaReport(run.artifactManifestRef):null;
 if(published&&(published.report.development.changeDigest!==selection.changeDigest||published.report.sessionRef!==run.sessionRef||
  published.report.terminationRef!==run.terminationEvidenceRef||(check&&published.report.checkEvidenceRef!==check.reference)))throw refused();
 return {runId,state:run.state,usage:run.usage,
  check:check?{reference:check.reference,evidence:check.facts.check.evidence,evidenceDigest:check.facts.check.evidenceDigest}:null,
  report:published?{reference:run.artifactManifestRef,digest:published.manifest.digest,verdict:published.report.verdict,assessment:published.report.assessment}:null};
}

/** Save the proposed task, then bind the approved scope under the normal project journal lock. */
export async function approveIndependentQaScope(selection:Selection,reviewedDigest:string,authority:Authority,options:Options={}){
 const before=await scope(selection,options);
 const {preview,context,manifest}=before;
 if(preview.digest!==reviewedDigest||before.saved?.executionApproval||!await authority.authorize())throw refused();
 if(!before.saved)await changeProjects(before.taskCommand,{directory:context.projects,now:authority.now});
 const expectedRevision=preview.projectRevision+(before.saved?0:1);
 const approvalId='independent-qa-'+reviewedDigest;
 const result=await changeProjects({action:'approve_bound_execution',projectId:preview.projectId,taskId:preview.task.id,
  policy:preview.policy,inputManifestDigest:manifest.digest,sealedReviewDigest:preview.sourceReviewDigest,
  expectedRevision,idempotencyKey:approvalId},{
  directory:context.projects,now:authority.now,
  async resolveSealedInputs(state){
   const fresh=await scope(selection,options);
   if(state.revision!==expectedRevision||fresh.preview.projectRevision!==expectedRevision||fresh.preview.ledgerRevision!==preview.ledgerRevision||
    !fresh.saved||fresh.saved.executionApproval||fresh.manifest.digest!==manifest.digest||!await authority.authorize())throw refused();
   return fresh.manifest;
  }
 });
 return {approvalId,projectRevision:result.state.revision,workspaceRef:preview.workspaceRef};
}

/** Recheck the saved grant, then copy only the verified candidate bytes into a separate QA seal. */
export async function stageApprovedIndependentQaScope(selection:Selection,options:Options&{now?:()=>Date}={}){
 const {context,manifest,preview,saved}=await scope(selection,options);
 const approved=saved?.executionApproval;
 if(!saved||approved?.version!==2||approved.inputManifest?.digest!==manifest.digest)throw refused();
 const authority=async()=>{
  const state=await readProjects(context.projects),task=state.projects.find(p=>p.id===preview.projectId)?.tasks.find(t=>t.id===preview.task.id);
  if(!task||state.revision!==preview.projectRevision||ledgerDigest(task.executionApproval)!==ledgerDigest(approved)||
   !approvalReadiness(task,options?.now?.()??new Date()).ready)throw refused();
 };
 return withProjectWriteLock(context.projects,async()=>{
  const {candidate,ownerRoot,workspaces}=context;
  const expected=ledgerDigest(candidate.revision);
  const contents=await captureDevelopmentWorkspace(candidate,{ownerRoot,baselineDirectory:workspaces,
   authorize:async binding=>{
    await authority();
    return ledgerDigest({...binding,id:candidate.revision.id})===expected;
   }
  });
  return sealQaExecutionWorkspace(manifest,contents,authority,{directory:workspaces});
 });
}
