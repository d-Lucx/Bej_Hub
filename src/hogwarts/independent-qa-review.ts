import {lstat,readdir} from 'node:fs/promises';
import {dirname,isAbsolute,join,resolve} from 'node:path';
import {hostedOffice} from './connection.ts';
import {readDevelopmentWorkspaceByReference} from './development-workspace.ts';
import {createExecutionArtifactStore} from './execution-artifact-store.ts';
import {taskBinding} from './execution-binding.ts';
import {assertExecutionMigration} from './execution-migration.ts';
import {readExecutionPatch} from './execution-patches.ts';
import {executionFileId} from './execution-read-broker.ts';
import {verifyReboundExecutionWorkspace} from './execution-workspaces.ts';
import {ownerDirectory} from './local-owner.ts';
import {readHistoricalProjectApproval,readProjects} from './projects.ts';
import {readRunLedger} from './run-ledger.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy} from './windows-launch-privacy.ts';

type Selection={runId:string;changeDigest:string};
type Options={repository?:string;ownerRoot?:string;verifyProbeLock?:()=>Promise<void>};
const refused=()=>Error('Independent QA review requires an idle worker and the exact completed Development change set, seal and candidate.');
const fixedCriteria=[
 'Verify project/category counts, empty and missing projects, and duplicate IDs against the exact candidate.',
 'Verify keyboard project selection, Open brief focus, narrow-screen layout and reduced motion with synthetic data.',
 'Verify the project board stays read-only and the filter preserves owner, preview and live boundaries without saved-state or Secretary changes.',
 'Record observed checks, reproducible defects, untested behavior and a separate verdict.'
];

async function requireIdle(lock:string){
 try{await lstat(lock);throw refused();}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
}

/** Read-only local owner review with no model or test execution. */
export async function inspectIndependentQaCandidate(selection:Selection,options:Options={}){
 const {runId,changeDigest}=selection,repository=options.repository??process.cwd();
 if(hostedOffice()||!isAbsolute(repository)||resolve(repository)!==repository||
  !/^development-[a-f0-9]{32}$/.test(runId)||!/^[a-f0-9]{64}$/.test(changeDigest))throw refused();
 const ownerRoot=options.ownerRoot??dirname(ownerDirectory()),artifacts=join(ownerRoot,'artifacts');
 const execution=join(repository,'data','hogwarts-execution'),ledgerDirectory=join(execution,'ledger');
 const projects=join(repository,'data','hogwarts-projects'),workspaces=join(execution,'workspaces'),lock=join(execution,'worker.lock');
 assertExecutionMigration(execution);
 const verifyLock=options.verifyProbeLock??(()=>requireIdle(lock));
 await verifyLock();
 const ledger=await readRunLedger({directory:ledgerDirectory}),run=ledger.runs.find(row=>row.start.runId===runId);
 if(ledger.activeRunId!==null||run?.state!=='completed'||run.start.role!=='development'||
  !run.artifactManifestRef||!run.sessionRef||!run.terminationEvidenceRef||
  ledger.runs.some(row=>row.fence>run.fence&&row.start.projectId===run.start.projectId&&
   row.start.taskId===run.start.taskId&&row.start.role==='development'))throw refused();

 const {start}=run,state=await readProjects(projects),project=state.projects.find(item=>item.id===start.projectId);
 const task=project?.tasks.find(item=>item.id===start.taskId);
 if(!project||project.repository.toLowerCase()!==repository.toLowerCase()||!task||taskBinding(project.id,task)!==start.taskRevision)throw refused();
 const grant=await readHistoricalProjectApproval(projects,start.projectId,start.taskId,start.approvalId);
 const input=grant?.inputManifest,source=input?.sealedSource;
 if(grant?.version!==2||grant.state!=='approved'||ledgerDigest(grant)!==start.approvalDigest||
  !input||!source||'manifest:'+input.digest!==start.inputManifestRef)throw refused();
 await verifyReboundExecutionWorkspace(start.workspaceRef,input,{directory:workspaces});

 const privateRead=async()=>{
  await assertWindowsLaunchParent(artifacts);
  await assertWindowsLaunchPrivacy([ownerRoot,artifacts,...(await readdir(artifacts)).map(name=>join(artifacts,name))]);
  return true;
 };
 const store=createExecutionArtifactStore({run:start,directory:artifacts,authorize:privateRead});
 const {manifest,changeSet}=await store.readChangeSet(run.artifactManifestRef);
 if(manifest.digest!==changeDigest||changeSet.sessionRef!==run.sessionRef||changeSet.terminationRef!==run.terminationEvidenceRef)throw refused();
 const {termination}=await store.readTermination(run.terminationEvidenceRef,run.sessionRef);
 const check=changeSet.check.evidence,receipts=ledger.patchProposals?.filter(row=>row.runId===runId)??[];
 const selected=changeSet.patchRefs.map(ref=>{
  const matches=receipts.filter(row=>row.patchRef===ref);
  if(matches.length!==1)throw refused();
  return matches[0];
 });
 const fileIds=new Map(input.files.map(file=>[executionFileId(input,file.path),file]));
 const edits=new Map<string,{patchRef:string;afterDigest:string}>();
 const patchDirectory=join(ownerRoot,'patches');
 await assertWindowsLaunchPrivacy([patchDirectory]);
 for(const receipt of selected){
  const file=fileIds.get(receipt.fileId);
  if(!file||!source.editablePaths.includes(file.path)||file.digest!==receipt.beforeDigest||edits.has(file.path))throw refused();
  await assertWindowsLaunchPrivacy([join(patchDirectory,receipt.patchRef.slice(6)+'.json')]);
  const patch=await readExecutionPatch(receipt.patchRef,{directory:patchDirectory});
  if(patch.runId!==runId||patch.projectId!==start.projectId||patch.taskId!==start.taskId||patch.workspaceRef!==start.workspaceRef||
   patch.inputManifestDigest!==input.digest||patch.fileId!==receipt.fileId||patch.beforeDigest!==receipt.beforeDigest||
   patch.afterDigest!==receipt.afterDigest)throw refused();
  edits.set(file.path,{patchRef:receipt.patchRef,afterDigest:receipt.afterDigest});
 }

 const patchSource={runId,runDigest:ledgerDigest(start),patches:selected.map(({requestId,patchRef})=>({requestId,patchRef}))};
 const candidate=await readDevelopmentWorkspaceByReference(check.candidateRef,{
  ownerRoot,baselineDirectory:workspaces,
  authorize:async binding=>binding.projectId===start.projectId&&binding.reviewDigest===source.reviewDigest&&
   binding.workspaceRef===source.workspaceRef&&binding.inputManifestRef==='manifest:'+source.inputManifestDigest&&
   ledgerDigest(binding.patchSource)===ledgerDigest(patchSource)&&binding.files.length===input.files.length&&
   input.files.every(file=>binding.files.some(entry=>entry.path===file.path&&entry.beforeDigest===file.digest&&
    entry.digest===(edits.get(file.path)?.afterDigest??file.digest)))
 });
 const files=candidate.revision.files.map(file=>({...file,patchRef:edits.get(file.path)?.patchRef??null}));
 const body={version:1,kind:'independent_qa_input_review',projectId:project.id,ledgerRevision:ledger.revision,projectRevision:state.revision,
  development:{runId,taskId:task.id,artifactManifestRef:run.artifactManifestRef,changeDigest,workspaceRef:start.workspaceRef,
   inputManifestRef:start.inputManifestRef,candidateRef:candidate.reference,terminationRef:run.terminationEvidenceRef,terminationConfirmed:termination.confirmed,
   check:{checkId:check.checkId,registrationRef:check.registrationRef,outcome:check.outcome,evidenceDigest:changeSet.check.evidenceDigest}},
  proposedQa:{role:'qa',reviewer:'Cedric',model:start.policy.model,tools:['read_files','run_tests'],
   criteria:[...fixedCriteria],artifactKind:'qa_report',requiresFreshSession:true},
  files,readyToRun:false};
 if((await readRunLedger({directory:ledgerDirectory})).revision!==ledger.revision||(await readProjects(projects)).revision!==state.revision)throw refused();
 await verifyLock();
 return {review:{...body,digest:ledgerDigest(body)},candidate,input,developmentPolicy:grant.policy,projectState:state,ownerRoot,projects,workspaces};
}

export async function reviewIndependentQa(selection:Selection,options:Options={}){
 return (await inspectIndependentQaCandidate(selection,options)).review;
}
