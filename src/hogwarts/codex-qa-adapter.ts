import {z} from 'zod';
import {applySteerAdvisory,codexReadToolSchema,createCodexControllerSession,createCodexReadHandler,type CodexResearchOptions} from './codex-research-adapter.ts';
import {QaDevelopmentSource,QaFindings,type createExecutionArtifactStore,type DevelopmentChangeSetInput} from './execution-artifact-store.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {RunStart} from './runtime-protocol.ts';

type Options=Omit<CodexResearchOptions,'store'>&{
 development:z.infer<typeof QaDevelopmentSource>;
 store:Omit<CodexResearchOptions['store'],'publishResearch'>&Pick<ReturnType<typeof createExecutionArtifactStore>,'publishQaCheck'|'publishQaReport'>;
 /** Controller-owned fixed check. It revalidates current QA scope and owns native cancellation. */
 runCheck:(signal:AbortSignal)=>Promise<DevelopmentChangeSetInput['check']>;
};
const read=z.object({operation:z.literal('read_file'),fileId:z.string().regex(/^[a-f0-9]{64}$/),
 expectedDigest:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
const runCheck=z.object({operation:z.literal('run_check')}).strict();
const refused=()=>Error('QA requires a fresh read/check-only session and independent check evidence.');
const assessmentObject=z.object({summary:z.unknown(),defects:z.array(z.unknown()).max(16),untested:z.array(z.unknown()).max(16)}).strict();

function assessmentText(value:unknown){
 return value&&typeof value==='object'&&!Array.isArray(value)?JSON.stringify(value):value;
}

function parseAssessment(content:string){
 try{
  const value=assessmentObject.parse(JSON.parse(content));
  return QaFindings.parse({summary:assessmentText(value.summary),defects:value.defects.map(assessmentText),untested:value.untested.map(assessmentText)});
 }catch{
  return {summary:'The reviewer response could not be validated. The fixed check evidence is preserved.',
   defects:[],untested:['Review findings and acceptance criteria require a valid assessment.']};
 }
}

export function createCodexQaAdapter(options:Options){
 const run=RunStart.parse(options.run),development=QaDevelopmentSource.parse(options.development);
 if(run.role!=='qa'||run.runId===development.runId||run.policy.tools.length!==2||
  !run.policy.tools.includes('read_files')||!run.policy.tools.includes('run_tests')||
  run.briefRef!=='brief:'+ledgerDigest(options.context.brief))throw refused();
 const readFile=createCodexReadHandler({...options,run});
 let requested=false,checkEvidenceRef:string|undefined;
 return createCodexControllerSession({...options,run},{
  role:'qa',retryReads:value=>read.safeParse(value).success,
  instructions:'Review only the exact approved candidate. Read selected files with bej_hub_tool and run the fixed QA check once. Return only JSON shaped as {"summary":"text","defects":["text"],"untested":["text"]}. Cite files and identify every untested criterion. You have no browser or editing tool.',
  description:'Read an exact candidate file or run the fixed QA check.',
  schema:{type:'object',additionalProperties:false,required:['operation'],properties:{
   ...codexReadToolSchema.properties,operation:{enum:['read_file','run_check']}
  }},
  async onTool(value,context){
   if(read.safeParse(value).success)return readFile(value,context);
   if(!runCheck.safeParse(value).success||requested)return {success:false,text:'QA tool request denied.'};
   requested=true;
   const received=await options.runCheck(context.signal);
   context.signal.throwIfAborted();await context.authorize();
   const evidence=z.object({candidateRef:z.string(),registrationRef:z.string(),outcome:z.enum(['passed','failed','output_limit','timeout','interrupted']),
    completion:z.object({confirmed:z.literal(true),activeProcesses:z.literal(0)})}).parse(received.evidence);
   if(evidence.candidateRef!==development.candidateRef||evidence.registrationRef!==development.registrationRef||
    ledgerDigest(received.evidence)!==received.evidenceDigest)throw refused();
   checkEvidenceRef=await options.store.publishQaCheck({development,sessionRef:context.sessionRef,check:received});
   context.signal.throwIfAborted();await context.authorize();
   return applySteerAdvisory({success:evidence.outcome==='passed',text:'Independent check outcome: '+evidence.outcome+'.'},context.budgetReaction);
  },
  publish(content,sessionRef,terminationRef){
   if(!checkEvidenceRef)throw refused();
   const assessment=parseAssessment(content);
   const browser='Browser behavior was untested in this read/check-only session.';
   assessment.untested=[...new Set([...assessment.untested.slice(0,15),browser])];
   return options.store.publishQaReport({development,sessionRef,terminationRef,assessment,checkEvidenceRef});
  }
 });
}
