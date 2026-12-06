import {verifyExecutionWorkspace} from './execution-workspaces.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {PILOT_FILES,pilotTask} from './pilot-review.ts';
import {projectDirectory,readHistoricalProjectApproval} from './projects.ts';
import type {RunStartRecord} from './runtime-protocol.ts';
import {developmentCheckProposals} from './development-checks.ts';

const readOnlyPath='app/hogwarts/project-board.tsx';
const fail=()=>Error('The original research scope could not be verified for development review.');

type Source={run:RunStartRecord;artifactManifestRef:string;artifactDigest:string};
type Dependencies={
 loadApproval:typeof readHistoricalProjectApproval;
 verifyWorkspace:typeof verifyExecutionWorkspace;
};

/** Review only. Resolve the original snapshot, rather than silently using today's working tree. */
export async function buildDevelopmentReview(source:Source,deps:Partial<Dependencies>={}){
 const {run,artifactManifestRef,artifactDigest}=source;
 if(run.role!=='research'||run.taskId!==pilotTask(run.projectId).id
  ||!/^manifest:[a-f0-9]{64}$/.test(artifactManifestRef)||!/^[a-f0-9]{64}$/.test(artifactDigest))throw fail();
 const original=await (deps.loadApproval??readHistoricalProjectApproval)(projectDirectory(),run.projectId,run.taskId,run.approvalId);
 const manifest=original?.inputManifest;
 if(original?.version!==2||original.state!=='approved'||original.approvalId!==run.approvalId
  ||ledgerDigest(original)!==run.approvalDigest||!manifest||manifest.projectId!==run.projectId||manifest.taskId!==run.taskId
  ||manifest.taskRevision!==run.taskRevision||'manifest:'+manifest.digest!==run.inputManifestRef)throw fail();
 const paths=new Set(manifest.files.map(file=>file.path));
 if(manifest.files.length!==PILOT_FILES.length||!PILOT_FILES.every(path=>paths.has(path)))throw fail();
 await (deps.verifyWorkspace??verifyExecutionWorkspace)(run.workspaceRef,manifest);
 const body={
  version:1 as const,kind:'development_input_review' as const,projectId:run.projectId,
  task:{title:'Project filter · development',state:'proposed' as const},
  upstream:{runId:run.runId,taskId:run.taskId,artifactManifestRef,artifactDigest},
  baseline:{
   kind:'sealed_reproduction' as const,workspaceRef:run.workspaceRef,inputManifestRef:run.inputManifestRef,
   files:manifest.files.map(({path,bytes,digest})=>({path,bytes,digest,access:path===readOnlyPath?'read' as const:'proposed-edit' as const}))
  },
  checks:developmentCheckProposals(),
  readyToRun:false as const
 };
 return {...body,digest:ledgerDigest(body)};
}

export type DevelopmentReview=Awaited<ReturnType<typeof buildDevelopmentReview>>;
