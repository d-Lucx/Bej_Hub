import {createHash} from 'node:crypto';
import {hostedOffice} from './connection.ts';
import {developmentSourceFiles,isLessonDevelopmentSource,lessonDevelopmentSource,lessonDevelopmentTitle,type DevelopmentReview} from './development-review.ts';
import {bindingDigest,policyBinding,taskBinding} from './execution-binding.ts';
import type {ExecutionInputManifest} from './execution-input-contracts.ts';
import {approvalReadiness,ExecutionPolicyInput,referenceBudgetControl} from './execution-policy.ts';
import {executionWorkspaceReference,readOriginalExecutionSeal,sealReboundExecutionWorkspace} from './execution-workspaces.ts';
import {pilotTask} from './pilot-review.ts';
import type {ProjectState,ProjectTask} from './project-contracts.ts';
import {changeProjects,projectDirectory,readProjects,withProjectWriteLock} from './projects.ts';

type Config={source:DevelopmentReview;workspaceDirectory?:string;directory?:string};
type OwnerOptions=Config&{authorize:()=>Promise<boolean>;now?:()=>Date};
const refused=()=>Error('Sealed Development scope refused. Verify the research seal, task revision and exact owner decision.');

function proposedTask(projectId:string,lesson:boolean){
 const idempotencyKey=(lesson?'receipt-561-development-':'pilot-development-')+projectId;
 const task:ProjectTask={
  id:createHash('sha256').update(idempotencyKey).digest('hex').slice(0,24),
  title:lesson?lessonDevelopmentTitle:'Project filter · development',
  brief:lesson?'Review the sealed vault broker and run-memory logic for stale lesson-context invalidation. Propose a regression-test-only patch in tests/hogwarts-vault-memory.test.ts and request the focused hogwarts-vault-memory check.':'Reproduce the attention desk project filter from the sealed pre-filter baseline. Propose the smallest changes to the four editable files. Keep the project board read-only. Request the registered attention check.',
  acceptance:lesson?'Keep both runtime sources read-only. Produce an exact private test patch and request separate owner approval for one focused check. The live castle must show Harry Working while the receipt-bound Development run is active and clear the cue after settlement.':'Show project-scoped counts, handle a missing project, and preserve exact Open brief navigation. Produce a private proposed change set with the patch and registered check evidence for independent QA.',
  status:'planned',development:[],reviews:[]
 };
 return {task,idempotencyKey};
}

async function scope(state:ProjectState,config:Config){
 if(hostedOffice())throw refused();
 const source=structuredClone(config.source),{digest:reviewDigest,...review}=source;
 const lesson=isLessonDevelopmentSource(source);
 const project=state.projects.find(item=>item.id===source.projectId);
 if(!project||source.kind!=='development_input_review'||source.baseline.kind!=='sealed_reproduction'||
  (!lesson&&source.upstream.taskId!==pilotTask(project.id).id)||bindingDigest(review)!==reviewDigest||
  (lesson&&(source.sourceReceipt?.revision!==lessonDevelopmentSource.sourceEventRevision||
   source.sourceReceipt.digest!==lessonDevelopmentSource.receiptDigest||source.checks.length!==1||
   source.checks[0].id!=='hogwarts-vault-memory')))throw refused();
 const original=await readOriginalExecutionSeal(source.baseline.workspaceRef,{directory:config.workspaceDirectory});
 const access=new Map(developmentSourceFiles(lesson).map(file=>[file.path,file.access]));
 if(original.files.length!==access.size||!original.files.every(file=>access.has(file.path)))throw refused();
 const files=original.files.map(({path,digest,bytes})=>({path,digest,bytes,access:access.get(path)!}));
 if(original.projectId!==project.id||original.taskId!==source.upstream.taskId||
  'manifest:'+original.digest!==source.baseline.inputManifestRef||
  bindingDigest(files)!==bindingDigest(source.baseline.files.map(({path,digest,bytes,access})=>({path,digest,bytes,access}))))throw refused();

 const {task,idempotencyKey}=proposedTask(project.id,lesson);
 const saved=project.tasks.find(item=>item.id===task.id);
 const taskRevision=taskBinding(project.id,task);
 if(saved&&taskBinding(project.id,saved)!==taskRevision)throw refused();
 const policy=ExecutionPolicyInput.parse({model:'gpt-6.2-sol',allowedPaths:files.map(file=>file.path),
  tools:['read_files','edit_files','run_tests'],maxMinutes:30,tokenBudget:100000,maxCostUsd:0,
  budgetControl:referenceBudgetControl()});
 const sealedSource={workspaceRef:source.baseline.workspaceRef,inputManifestDigest:original.digest,reviewDigest,
  editablePaths:files.filter(file=>file.access==='proposed-edit').map(file=>file.path)};
 const body={version:1 as const,projectId:project.id,taskId:task.id,taskRevision,policyDigest:policyBinding(policy),
  vaultBoundaryDigest:original.vaultBoundaryDigest,repositoryIdentity:original.repositoryIdentity,files:original.files,sealedSource};
 const manifest:ExecutionInputManifest={...body,digest:bindingDigest(body)};
 const {id,title,brief,acceptance}=task;
 const details={version:1 as const,kind:'sealed_development_scope' as const,projectId:project.id,upstream:source.upstream,
  task:{id,title,brief,acceptance,revision:taskRevision},policy,files,sealedSource,
  ...(lesson?{sourceReceipt:source.sourceReceipt,checks:source.checks}:{}),
  inputManifestDigest:manifest.digest,workspaceRef:executionWorkspaceReference(manifest),readyToRun:false as const};
 const preview={...details,digest:bindingDigest(details),projectRevision:state.revision,task:{...details.task,saved:!!saved},
  ...(!saved?{saveTask:{action:'create_task' as const,projectId:project.id,title,brief,acceptance,idempotencyKey,expectedRevision:state.revision}}:{})};
 return {manifest,preview,saved};
}

/** Exact owner review metadata from the verified research handoff. Carries no grant. */
export async function prepareSealedDevelopmentScope(state:ProjectState,config:Config){
 return (await scope(state,config)).preview;
}

/** Private approval entry point. The controller must authenticate the exact owner decision. */
export async function approveSealedDevelopmentScope(input:{reviewDigest:string;idempotencyKey:string;expectedRevision:number},options:OwnerOptions){
 const directory=options.directory??projectDirectory();
 if(await options.authorize()!==true)throw refused();
 const {preview,saved}=await scope(await readProjects(directory),options);
 if(!saved||input.reviewDigest!==preview.digest)throw refused();
 const result=await changeProjects({action:'approve_bound_execution',projectId:preview.projectId,taskId:preview.task.id,
  policy:preview.policy,inputManifestDigest:preview.inputManifestDigest,sealedReviewDigest:preview.sealedSource.reviewDigest,
  expectedRevision:input.expectedRevision,idempotencyKey:input.idempotencyKey},{
  directory,now:options.now,async resolveSealedInputs(state){
   const fresh=await scope(state,options);
   if(!fresh.saved||fresh.preview.digest!==input.reviewDigest||await options.authorize()!==true)throw refused();
   return fresh.manifest;
  }
 });
 if(await options.authorize()!==true)throw refused();
 return result;
}

/** Publish the derived workspace only under the matching, unexpired saved approval. */
export async function stageApprovedDevelopmentScope(taskId:string,options:OwnerOptions){
 const directory=options.directory??projectDirectory();
 if(await options.authorize()!==true)throw refused();
 return withProjectWriteLock(directory,async()=>{
  const {manifest,saved}=await scope(await readProjects(directory),options);
  const approved=saved?.executionApproval;
  const authorize=async()=>{
   if(!saved||saved.id!==taskId||approved?.version!==2||approved.inputManifest?.digest!==manifest.digest||
    !approvalReadiness(saved,options.now?.()??new Date()).ready||await options.authorize()!==true)throw refused();
  };
  return sealReboundExecutionWorkspace(manifest,authorize,{directory:options.workspaceDirectory});
 });
}
