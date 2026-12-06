import { dirname, join } from 'node:path';
import { configuredExecutionVaultRoots } from './execution-binding.ts';
import { prepareExecutionInputs } from './execution-inputs.ts';
import { inspectIndependentQaCandidate } from './independent-qa-review.ts';
import { readIndependentQaResult } from './independent-qa-scope.ts';
import { readProjects } from './projects.ts';
import { readRunLedger } from './run-ledger.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';

type CandidateFile={path:string;beforeDigest:string;digest:string;patchRef:string|null};
type CheckoutFile={path:string;digest:string};

export function compareQaCheckout(candidate:readonly CandidateFile[],checkout:readonly CheckoutFile[]){
 const byPath=new Map(checkout.map(file=>[file.path,file.digest]));
 if(candidate.length!==checkout.length||byPath.size!==checkout.length||
  new Set(candidate.map(file=>file.path)).size!==candidate.length||candidate.some(file=>!byPath.has(file.path))){
  throw Error('The checkout comparison requires the exact candidate files.');
 }
 return candidate.map(file=>{
  const checkoutDigest=byPath.get(file.path)!;
  const checkoutState=checkoutDigest===file.digest?'matches_candidate':
   checkoutDigest===file.beforeDigest?'matches_baseline':'differs_from_both';
  return {path:file.path,changedByCandidate:file.patchRef!==null,baselineDigest:file.beforeDigest,
   candidateDigest:file.digest,checkoutDigest,checkoutState};
 });
}

/** Read-only snapshot for the owner. It grants no authority to write the proposed files. */
export async function reviewIndependentQaDisposition(selection:Parameters<typeof inspectIndependentQaCandidate>[0],qaRunId:string){
 const context=await inspectIndependentQaCandidate(selection);
 const {review,input,developmentPolicy}=context;
 const qa=await readIndependentQaResult(selection,qaRunId);
 if(qa.state!=='completed'||!qa.report?.reference||!qa.check)throw Error('A completed independent QA report and check receipt are required.');

 const checkout=await prepareExecutionInputs({repository:process.cwd(),vaultRoots:await configuredExecutionVaultRoots(),
  projectId:input.projectId,taskId:input.taskId,taskRevision:input.taskRevision,policy:developmentPolicy});
 if(checkout.repositoryIdentity!==input.repositoryIdentity||checkout.vaultBoundaryDigest!==input.vaultBoundaryDigest){
  throw Error('The checkout or vault boundary changed since the sealed Development input.');
 }
 const files=compareQaCheckout(review.files,checkout.files);
 const [ledger,projects]=await Promise.all([readRunLedger({directory:join(dirname(context.workspaces),'ledger')}),readProjects(context.projects)]);
 if(ledger.activeRunId!==null||ledger.revision!==review.ledgerRevision||projects.revision!==review.projectRevision){
  throw Error('The project or execution ledger changed during the comparison. Run a fresh review.');
 }
 const body={version:1,kind:'independent_qa_disposition_review',projectId:review.projectId,
  projectRevision:review.projectRevision,ledgerRevision:review.ledgerRevision,
  development:{...review.development,state:'proposed'},
  qa:{runId:qa.runId,reportRef:qa.report.reference,reportDigest:qa.report.digest,verdict:qa.report.verdict,
   checkRef:qa.check.reference,checkOutcome:qa.check.evidence.outcome},files};
 return {...body,digest:ledgerDigest(body)};
}
