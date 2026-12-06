import {dirname,join} from 'node:path';
import {z} from 'zod';
import {privateResponse} from './access.ts';
import {hostedOffice} from './connection.ts';
import {privateLaunchOwnerAccess} from './codex-launch-operator.ts';
import {createExecutionArtifactStore} from './execution-artifact-store.ts';
import {ownerDirectory,trustedLocal} from './local-owner.ts';
import {readProjects} from './projects.ts';
import {readRunLedger} from './run-ledger.ts';
import type {LedgerState} from './run-ledger-contracts.ts';
import type {RunStartRecord} from './runtime-protocol.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy} from './windows-launch-privacy.ts';
import {buildDevelopmentReview} from './development-review.ts';
import {prepareSealedDevelopmentScope} from './development-scope.ts';
import {pilotTask,workerInspectionTask} from './pilot-review.ts';

const selection=z.object({
 projectId:z.string().regex(/^[a-f0-9]{24}$/),
 runId:z.string().regex(/^research-[a-f0-9]{32}$/).optional(),
 view:z.enum(['development','development-scope']).optional()
}).strict();

export type ResearchHandoff={
 projectId:string;taskId:string;runId:string;
 artifactManifestRef:string;inputManifestRef:string;digest:string;
 completedAt:string|null;content:string;
};
export type ArchivedResearchRun={runId:string;title:string;completedAt:string|null;developmentAvailable:boolean};

type Dependencies={
 local:()=>boolean;
 authorize:(request:Request)=>Promise<boolean>;
 hasProject:(projectId:string)=>Promise<boolean>;
 readLedger:()=>Promise<LedgerState>;
 readBrief:(run:RunStartRecord,reference:string,authorize:()=>Promise<boolean>)=>Promise<{digest:string;content:string}>;
 buildDevelopmentReview:typeof buildDevelopmentReview;
 loadProjects:typeof readProjects;
 prepareDevelopmentScope:typeof prepareSealedDevelopmentScope;
};

export async function readPrivateResearchArtifact(run:RunStartRecord,reference:string,authorize:()=>Promise<boolean>){
 const owner=ownerDirectory();
 const directory=join(dirname(owner),'artifacts');
 const verify=async()=>{
  if(!await authorize())return false;
  await assertWindowsLaunchParent(directory);
  await assertWindowsLaunchPrivacy([directory,join(directory,'artifacts.sqlite')]);
  return true;
 };
 const store=createExecutionArtifactStore({run,directory,authorize:verify});
 return store.readResearch(reference);
}

async function readPrivateBrief(run:RunStartRecord,reference:string,authorize:()=>Promise<boolean>){
 const {manifest,content}=await readPrivateResearchArtifact(run,reference,authorize);
 return {digest:manifest.digest,content:new TextDecoder('utf-8',{fatal:true}).decode(content)};
}

/** Owner archive read. The ledger selects the artifact; a supplied identifier cannot select a path. */
export function createResearchHandoffHandler(deps:Partial<Dependencies>={}){
 const local=deps.local??(()=>!hostedOffice());
 const authorize=deps.authorize??privateLaunchOwnerAccess;
 const loadProjects=deps.loadProjects??readProjects;
 const hasProject=deps.hasProject??(async id=>(await loadProjects()).projects.some(project=>project.id===id));
 const readLedger=deps.readLedger??readRunLedger;
 const readBrief=deps.readBrief??readPrivateBrief;
 const reviewDevelopment=deps.buildDevelopmentReview??buildDevelopmentReview;
 const prepareScope=deps.prepareDevelopmentScope??prepareSealedDevelopmentScope;
 const reconnect=()=>privateResponse({error:'Reconnect your local owner session to review the research brief.'},401);
 return async function GET(request:Request){
  if(request.method!=='GET')return privateResponse({error:'Research handoffs are read only.'},405);
  if(!local()||!trustedLocal(request))return privateResponse({error:'Research handoffs are available in the local office only.'},403);
  const currentOwner=()=>authorize(request);
  let ownerVerified=false;
  try{
   if(!await currentOwner())return reconnect();
   ownerVerified=true;
   const query=new URL(request.url).searchParams;
   const keys=[...query.keys()];
   const parsed=selection.safeParse(Object.fromEntries(query));
   if(new Set(keys).size!==keys.length||!parsed.success)return privateResponse({error:'Select one project and optional research run.'},400);
   const {projectId,runId,view}=parsed.data;
   if(view&&!runId)return privateResponse({error:'Select the exact completed research run before reviewing development.'},400);
   const missing=()=>privateResponse({error:'No completed research brief is saved for this selection.'},404);
   if(!await hasProject(projectId))return missing();
   const ledger=await readLedger();
   const completedRuns=ledger.runs.filter(record=>record.start.projectId===projectId&&record.start.role==='research'&&
    record.state==='completed'&&record.artifactManifestRef&&record.terminationEvidenceRef);
   const completed=runId?completedRuns.find(record=>record.start.runId===runId):completedRuns.at(-1);
   if(!completed?.artifactManifestRef||!completed.terminationEvidenceRef)return missing();
   const {start,artifactManifestRef}=completed;
   if(!await currentOwner())return reconnect();
   const pilot=pilotTask(projectId);
   if(view&&start.taskId!==pilot.id)return privateResponse({error:'Development inputs are unavailable for this Research run.'},404);
   const brief=await readBrief(start,artifactManifestRef,currentOwner);
   if(view){
    const review=await reviewDevelopment({run:start,artifactManifestRef,artifactDigest:brief.digest});
    const result=view==='development-scope'?{scope:await prepareScope(await loadProjects(),{source:review})}:{review};
    if(!await hasProject(projectId))return missing();
    if(!await currentOwner())return reconnect();
    return privateResponse(result);
   }
   if(!await hasProject(projectId))return missing();
   if(!await currentOwner())return reconnect();
   const finished=new Map(ledger.outbox.filter(event=>event.kind==='run.finished').map(event=>[event.runId,event.at]));
   const worker=workerInspectionTask();
   const runs:ArchivedResearchRun[]=completedRuns.toReversed().map(({start:run})=>({runId:run.runId,
    title:run.taskId===pilot.id?pilot.title:run.taskId===worker.id?worker.title:'Research brief',
    completedAt:finished.get(run.runId)??null,developmentAvailable:run.taskId===pilot.id}));
   const handoff:ResearchHandoff={projectId,taskId:start.taskId,runId:start.runId,artifactManifestRef,
    inputManifestRef:start.inputManifestRef,completedAt:finished.get(start.runId)??null,...brief};
   return privateResponse({handoff,runs});
  }catch{
   if(ownerVerified&&await currentOwner().then(allowed=>!allowed,()=>false))return reconnect();
   return privateResponse({error:'The research brief could not be verified from local storage.'},503);
  }
 };
}
