import {verifyExecutionWorkspace} from './execution-workspaces.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {PILOT_FILES,pilotTask} from './pilot-review.ts';
import {projectDirectory,readHistoricalProjectApproval} from './projects.ts';
import type {RunStartRecord} from './runtime-protocol.ts';
import {readDevelopmentInbox} from './development-inbox.ts';
import {developmentCheckProposals} from './development-checks.ts';

const readOnlyPath='app/hogwarts/project-board.tsx';
export const lessonDevelopmentSource=Object.freeze({
 projectId:'d16fc994a91f31684a2d9818', sourceEventRevision:561,
 receiptDigest:'96cae76baf33ade3259598565913d0b03782989b8e5ca9f012c8a178e7cdb4d7',
 taskId:'2d0f545514f35ca6dc81071d',runId:'research-62182799a832cf4bcb1ada6654b423ee',
 artifactManifestRef:'manifest:2958dceea5223645f075a41b750b9688e9b73733ffa4ca5ca2616191ef296cd2',
 artifactDigest:'38e1f833be05d5a21b0bdc65317191f97bf74a226dfd8e73deac42862d2c62b1',
 inputManifestRef:'manifest:744173fe68009453226d4e86fcaeb580dd2400248e72a6123cb8bab26724f8d5',
 workspaceRef:'workspace:0ec02a0b7bd71910d4a3ef3820352e3e09b5ca0c60317a9a5d7abc3c1be12e2a',
});
const lessonTest='tests/hogwarts-vault-memory.test.ts';
const lessonFiles=['src/hogwarts/vault-memory-broker.ts','src/hogwarts/vault-run-memory.ts',lessonTest];
export const lessonDevelopmentTitle='Vault lesson review regression · development';
type SourceBinding={projectId:string;upstream:{runId:string;taskId:string;artifactManifestRef:string;artifactDigest:string};
 baseline:{inputManifestRef:string;workspaceRef:string}};
export function isLessonDevelopmentSource({projectId,upstream,baseline}:SourceBinding){
 const expected=lessonDevelopmentSource;
 return projectId===expected.projectId&&upstream.taskId===expected.taskId&&upstream.runId===expected.runId&&
  upstream.artifactManifestRef===expected.artifactManifestRef&&upstream.artifactDigest===expected.artifactDigest&&
  baseline.inputManifestRef===expected.inputManifestRef&&baseline.workspaceRef===expected.workspaceRef;
}
export function developmentSourceFiles(lesson:boolean){
 const paths=lesson?lessonFiles:PILOT_FILES;
 return paths.map(path=>({path,access:(lesson?path===lessonTest:path!==readOnlyPath)?'proposed-edit' as const:'read' as const}));
}
export function selectedDevelopmentCheck(review:DevelopmentReview){
 return isLessonDevelopmentSource(review)?'hogwarts-vault-memory' as const:'attention-focused-tests' as const;
}
const fail=()=>Error('The original research scope could not be verified for development review.');

type Source={run:RunStartRecord;artifactManifestRef:string;artifactDigest:string};
type Dependencies={
 loadApproval:typeof readHistoricalProjectApproval;
 verifyWorkspace:typeof verifyExecutionWorkspace;
 readInbox:typeof readDevelopmentInbox;
};

/** Review only. Resolve the original snapshot, rather than silently using today's working tree. */
export async function buildDevelopmentReview(source:Source,deps:Partial<Dependencies>={}){
 const {run,artifactManifestRef,artifactDigest}=source;
 const upstream={runId:run.runId,taskId:run.taskId,artifactManifestRef,artifactDigest};
 const baseline={workspaceRef:run.workspaceRef,inputManifestRef:run.inputManifestRef};
 const lesson=isLessonDevelopmentSource({projectId:run.projectId,upstream,baseline});
 if(run.role!=='research'||(!lesson&&run.taskId!==pilotTask(run.projectId).id)
  ||!/^manifest:[a-f0-9]{64}$/.test(artifactManifestRef)||!/^[a-f0-9]{64}$/.test(artifactDigest))throw fail();
 if(lesson){
  const receipt=(await (deps.readInbox??readDevelopmentInbox)()).find(item=>item.sourceEventRevision===lessonDevelopmentSource.sourceEventRevision);
  if(!receipt||receipt.digest!==lessonDevelopmentSource.receiptDigest||receipt.message.runId!==run.runId||
   receipt.message.projectId!==run.projectId||receipt.message.taskId!==run.taskId||
   receipt.message.artifactManifestRef!==artifactManifestRef)throw fail();
 }
 const original=await (deps.loadApproval??readHistoricalProjectApproval)(projectDirectory(),run.projectId,run.taskId,run.approvalId);
 const manifest=original?.inputManifest;
 if(original?.version!==2||original.state!=='approved'||original.approvalId!==run.approvalId
  ||ledgerDigest(original)!==run.approvalDigest||!manifest||manifest.projectId!==run.projectId||manifest.taskId!==run.taskId
  ||manifest.taskRevision!==run.taskRevision||'manifest:'+manifest.digest!==run.inputManifestRef)throw fail();
 const access=new Map(developmentSourceFiles(lesson).map(file=>[file.path,file.access]));
 if(manifest.files.length!==access.size||!manifest.files.every(file=>access.has(file.path)))throw fail();
 await (deps.verifyWorkspace??verifyExecutionWorkspace)(run.workspaceRef,manifest);
 const body={
  version:1 as const,kind:'development_input_review' as const,projectId:run.projectId,
  task:{title:lesson?lessonDevelopmentTitle:'Project filter · development',state:'proposed' as const},
  upstream,
  ...(lesson?{sourceReceipt:{revision:lessonDevelopmentSource.sourceEventRevision,digest:lessonDevelopmentSource.receiptDigest}}:{}),
  baseline:{
   kind:'sealed_reproduction' as const,workspaceRef:run.workspaceRef,inputManifestRef:run.inputManifestRef,
   files:manifest.files.map(({path,bytes,digest})=>({path,bytes,digest,access:access.get(path)!}))
  },
  checks:developmentCheckProposals(lesson?'hogwarts-vault-memory':undefined),
  readyToRun:false as const
 };
 return {...body,digest:ledgerDigest(body)};
}

export type DevelopmentReview=Awaited<ReturnType<typeof buildDevelopmentReview>>;
