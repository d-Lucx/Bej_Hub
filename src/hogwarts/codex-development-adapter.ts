import {RunnerFaultError} from '../lib/hogwarts/runner-failure.ts';
import {z} from 'zod';
import {executionFileId} from './execution-read-broker.ts';
import type {ExecutionInputManifest} from './execution-input-contracts.ts';
import {selectedDevelopmentCheck,type DevelopmentReview} from './development-review.ts';
import type {DevelopmentCheckReview} from './development-checks.ts';
import {executeDevelopmentWorker,type createDevelopmentWorkerCheck} from './development-worker-check.ts';
import {ExactTextEdits,type createExecutionPatchPreparer} from './execution-patch-broker.ts';
import type {createExecutionArtifactStore,DevelopmentChangeSetInput} from './execution-artifact-store.ts';
import {RunStart} from './runtime-protocol.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {applySteerAdvisory,codexReadToolSchema,createCodexControllerSession,createCodexReadHandler,isBudgetConstrained,type CodexResearchOptions,type CodexToolContext} from './codex-research-adapter.ts';

type Checks=Pick<ReturnType<typeof createDevelopmentWorkerCheck>,'prepare'|'execute'>;
type Options=Omit<CodexResearchOptions,'store'>&{
 input:ExecutionInputManifest;review:DevelopmentReview;
 patchBroker:Pick<ReturnType<typeof createExecutionPatchPreparer>,'preparePatch'>;
 /** Return the exact owner-approved registration, or null when the owner declines. */
 registrationFor:(review:DevelopmentCheckReview,signal:AbortSignal)=>Promise<string|null>;
 store:Omit<CodexResearchOptions['store'],'publishResearch'>&Pick<ReturnType<typeof createExecutionArtifactStore>,'publishChangeSet'>;
};
const hash=z.string().regex(/^[a-f0-9]{64}$/),maxReplacement=240*1024;
const Tool=z.discriminatedUnion('operation',[
 z.object({operation:z.literal('read_file'),fileId:hash,expectedDigest:hash}).strict(),
 z.object({operation:z.literal('prepare_patch'),fileId:hash,expectedDigest:hash,
  edits:ExactTextEdits.optional(),replacementBase64:z.string().max(maxReplacement).optional()}).strict()
  .refine(args=>(args.edits===undefined)!==(args.replacementBase64===undefined)),
 z.object({operation:z.literal('run_check')}).strict()
]);
const refused=()=>Error('Development requires the exact reviewed inputs, patch receipts and registered check evidence.');

/** Role-specific native Codex transport. The admitted controller owns checks and authorizations. */
export function createCodexDevelopmentAdapter(options:Options){
 const run=RunStart.parse(structuredClone(options.run));
 const {input,review}=structuredClone({input:options.input,review:options.review});
 const {digest,...body}=review;
 const tools=['read_files','edit_files','run_tests'] as const;
 if(run.role!=='development'||!tools.every(tool=>run.policy.tools.includes(tool))||
  run.policy.budgetControl?.mode!=='observational'||review.projectId!==run.projectId||review.kind!=='development_input_review'||
  ledgerDigest(body)!==digest||input.projectId!==run.projectId||input.taskId!==run.taskId||
  input.taskRevision!==run.taskRevision||run.inputManifestRef!=='manifest:'+input.digest||
  run.briefRef!=='brief:'+ledgerDigest(options.context.brief)||
  input.files.length!==review.baseline.files.length||run.policy.allowedPaths.length!==input.files.length)throw refused();
 const checkId=selectedDevelopmentCheck(review);
 const editable=new Map<string,string>();
 for(const file of input.files){
  const reviewed=review.baseline.files.find(entry=>entry.path===file.path);
  if(!reviewed||reviewed.digest!==file.digest||reviewed.bytes!==file.bytes||!run.policy.allowedPaths.includes(file.path))throw refused();
  if(reviewed.access==='proposed-edit')editable.set(executionFileId(input,file.path),file.digest);
 }
 if(!editable.size)throw refused();
 const {credential,grantRef}=options;
 const read=createCodexReadHandler({...options,run});
 const patches=new Map<string,string>();
 let checks:Checks|undefined,checkRequested=false,checkDeclined=false,lastCheck:DevelopmentChangeSetInput['check']|undefined;
 async function runCheck({signal,authorize,budgetReaction}:Pick<CodexToolContext,'signal'|'authorize'|'budgetReaction'>){
  if(!checks||!patches.size||lastCheck)return {success:false,text:'Check request denied.'};
  if(checkDeclined)return {success:false,text:JSON.stringify({outcome:'declined_by_owner'})};
  checkRequested=true;
  const draft=await checks.prepare([...patches.values()]);
  if(draft.checkId!==checkId)throw refused();
  await authorize();
  const registrationRef=await options.registrationFor(draft,signal);
  signal.throwIfAborted();await authorize();
  if(!registrationRef){
   checkDeclined=true;
   return {success:false,text:JSON.stringify({outcome:'declined_by_owner'})};
  }
  if(registrationRef!=='check-registration:'+draft.digest)throw refused();
  const result=await checks.execute(registrationRef);
  await authorize();
  if(!result.publishable||!result.stdout||!result.stderr||!result.evidence.completion.confirmed||
   result.evidence.completion.activeProcesses!==0||result.evidence.candidateRef!==draft.candidateRef||
   result.evidence.registrationRef!==registrationRef||result.evidence.checkId!==checkId||
   result.evidenceDigest!==ledgerDigest(result.evidence))throw refused();
  lastCheck={evidence:structuredClone(result.evidence),evidenceDigest:result.evidenceDigest,
   stdout:Buffer.from(result.stdout),stderr:Buffer.from(result.stderr)};
  return applySteerAdvisory({success:result.evidence.outcome==='passed',text:`Development check outcome: ${result.evidence.outcome}.`},budgetReaction);
 }
 const bridge=createCodexControllerSession({...options,run},{
  role:'development',
  retryReads:value=>Tool.safeParse(value).data?.operation==='read_file',
  instructions:'Use only bej_hub_tool with the fileId and SHA-256 listed in the brief. Read the relevant sealed file, then call prepare_patch with edits, an array of {find, replace} text pairs. Copy each find span exactly from the source, with enough context for one unique match. The controller applies the pairs in order and accepts one successful proposal per editable file. You may correct a rejected edit and retry with a new call. After the needed proposals succeed, call run_check to request owner review. Summarize the actual patch and check results.',
  description:'Read an approved input, propose exact text changes to an editable file, or request the fixed scope-bound check.',
  schema:{type:'object',additionalProperties:false,required:['operation'],properties:{
   ...codexReadToolSchema.properties,operation:{enum:['read_file','prepare_patch','run_check']},
   edits:{type:'array',minItems:1,maxItems:12,items:{type:'object',additionalProperties:false,required:['find','replace'],
    properties:{find:{type:'string',minLength:1,maxLength:8192},replace:{type:'string',maxLength:16384}}}}
  }},
  async onTool(value,context){
   const parsed=Tool.safeParse(value);
   if(!parsed.success)return {success:false,text:'Tool request denied.'};
   const args=parsed.data;
   if(args.operation==='read_file')return read(args,context);
   const {requestId,signal,authorize,budgetReaction}=context;
   if(args.operation==='prepare_patch'){
    if(isBudgetConstrained(budgetReaction))return {success:false,text:'Budget constrained: finish checks and summarize proposed changes.'};
    if(checkRequested||patches.has(args.fileId)||editable.get(args.fileId)!==args.expectedDigest)return {success:false,text:'Patch request denied.'};
    const result=await options.patchBroker.preparePatch({
     version:1,runId:run.runId,projectId:run.projectId,taskId:run.taskId,requestId,grantRef,policyRevision:run.policyRevision,...args
    },credential);
    await authorize();
    if(result.outcome!=='proposed')return {success:false,text:result.code==='edit_conflict'
     ?'Each edit must match one exact span. Read the sealed file and retry with unique surrounding text.':'Patch request denied.'};
    if(result.requestId!==requestId||result.beforeDigest!==args.expectedDigest||!hash.safeParse(result.afterDigest).success||
     !/^patch:[a-f0-9]{64}$/.test(result.patchRef))throw refused();
    patches.set(args.fileId,result.patchRef);
    return applySteerAdvisory({success:true,text:`Patch proposed. ${result.patchRef}`},budgetReaction);
   }
   return runCheck({signal,authorize,budgetReaction});
  },
  async beforePublish(context){
   if(options.settleIncompleteRun&&!checkRequested&&patches.size)await runCheck(context);
   if(checkDeclined)throw new RunnerFaultError('declined_by_owner');
   if(options.settleIncompleteRun&&!lastCheck)throw new RunnerFaultError('incomplete_run');
  },
  publish(summary,sessionRef,terminationRef){
   if(!lastCheck||!patches.size)throw refused();
   return options.store.publishChangeSet({summary,sessionRef,terminationRef,patchRefs:[...patches.values()],check:lastCheck});
  }
 });
 return {accounting:bridge.accounting,terminate:bridge.terminate,
  async run(policy:Parameters<typeof bridge.run>[0],signal:AbortSignal,workerChecks:Checks){
   if(checks)throw refused();
   checks=workerChecks;
   try{return await bridge.run(policy,signal);}finally{checks=undefined;}
  }
 };
}

/** Private admission path for a reviewed Development adapter. */
export function executeCodexDevelopment(options:Omit<Parameters<typeof executeDevelopmentWorker<{artifactManifestRef:string}>>[0],'accounting'|'run'|'terminate'>&{
 adapter:ReturnType<typeof createCodexDevelopmentAdapter>;
}){
 const {adapter,...admission}=options;
 return executeDevelopmentWorker({...admission,accounting:adapter.accounting,run:adapter.run,terminate:adapter.terminate});
}
