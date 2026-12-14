import {createHash} from 'node:crypto';
import {z} from 'zod';
import {RunStart,ArtifactManifest,type RunStartRecord} from './runtime-protocol.ts';
import {ExecutionPolicyInput,type ExecutionApproval,type ExecutionPolicy} from './execution-policy.ts';
import type {ExecutionAccounting,BudgetReaction} from './execution-lease.ts';
import type {WindowsJobHandle} from './windows-job.ts';
import type {createExecutionReadBroker} from './execution-read-broker.ts';
import {CodexStdioRpc,reportedCodexTokens} from './codex-rpc.ts';
import {inspectCodexControlPlane,inspectCodexAccountAndModel} from './codex-controller.ts';
import {ledgerDigest,type AdapterFailureDiagnostic} from './run-ledger-contracts.ts';
import {RunnerFaultError,type RunnerSettlementKind} from '../lib/hogwarts/runner-failure.ts';

import type {createExecutionArtifactStore} from './execution-artifact-store.ts';
type ArtifactStore=ReturnType<typeof createExecutionArtifactStore>;
export type ResearchStorePorts=Pick<ArtifactStore,'publishSession'|'publishTermination'|'publishReadResult'|'publishResearch'>&Partial<Pick<ArtifactStore,'publishRunnerFault'>>;
export type CodexResearchOptions={
 run:RunStartRecord;parentApproval:ExecutionApproval;
 /** Validated private launch context; no request/model-controlled configuration or shell callbacks. */
 context:{cwd:string;model:string;accountRef:string;executableDigest:string;configurationDigest:string;brief:string};
 authorize:()=>Promise<boolean>;authorizeRun:ExecutionAccounting['authorize'];
 settleIncompleteRun?:boolean;
 vaultPrompt?:()=>Promise<string>;
 observeLessonCandidate?:(content:string)=>void;
 jobFactory:()=>Promise<WindowsJobHandle>;
 broker:Pick<ReturnType<typeof createExecutionReadBroker>,'readFile'>;
 credential:string;grantRef:string;store:ResearchStorePorts;monotonicNow?:()=>number;
};
const evidence=z.string().regex(/^evidence:[a-f0-9]{64}$/),hash=z.string().regex(/^[a-f0-9]{64}$/),id=z.string().min(1).max(200);
function providerFault(value:unknown){
 const parsed=z.object({codexErrorInfo:z.string()}).safeParse(value);
 if(!parsed.success)return null;
 if(parsed.data.codexErrorInfo==='contextWindowExceeded')return new RunnerFaultError('context_exhausted');
 if(parsed.data.codexErrorInfo==='rateLimitExceeded')return new RunnerFaultError('rate_limited');
 return null;
}
const readArgs=z.object({operation:z.literal('read_file'),fileId:hash,expectedDigest:hash}).strict();
const threadResult=z.object({model:z.string(),cwd:z.string(),approvalPolicy:z.literal('never'),activePermissionProfile:z.object({id:z.literal('bej-worker')}),thread:z.object({id,ephemeral:z.literal(true),turns:z.array(z.unknown()).max(0)})});
const fileArguments={fileId:{type:'string',pattern:'^[a-f0-9]{64}$'},expectedDigest:{type:'string',pattern:'^[a-f0-9]{64}$'}};
export const codexReadToolSchema={type:'object',additionalProperties:false,required:['operation','fileId','expectedDigest'],properties:{operation:{const:'read_file'},...fileArguments}};
export const steerAdvisoryNote='[Budget advisory: steer] Reported usage exceeded the configured threshold; wrap up with current evidence.';
export function isBudgetConstrained(reaction:BudgetReaction){return reaction==='constrain'||reaction==='stop';}
export function applySteerAdvisory(reply:{success:boolean;text:string},reaction:BudgetReaction){
 return reaction==='steer'?{...reply,text:`${reply.text}\n\n${steerAdvisoryNote}`}:reply;
}
export type CodexToolContext={
 requestId:string;sessionRef:string;signal:AbortSignal;authorize:()=>Promise<void>;budgetReaction:BudgetReaction;
};
export type CodexSessionOptions=Omit<CodexResearchOptions,'broker'|'credential'|'grantRef'|'store'>&{
 store:Pick<ResearchStorePorts,'publishSession'|'publishTermination'|'publishRunnerFault'>;
};
type Workflow={
 role:'research'|'development'|'qa';instructions:string;description:string;schema:object;retryReads?:boolean|((value:unknown)=>boolean);
 onTool:(value:unknown,context:CodexToolContext)=>Promise<{success:boolean;text:string}>;
 beforePublish?:(context:Pick<CodexToolContext,'signal'|'authorize'|'budgetReaction'>)=>Promise<void>|void;
 publish:(content:string,sessionRef:string,terminationRef:string)=>Promise<{reference:string;manifest:unknown}>;
};
/** Shared private transport. Role-specific wrappers supply a fixed schema and broker. */
export function createCodexControllerSession(options:CodexSessionOptions,workflow:Workflow){
 const run=RunStart.parse(structuredClone(options.run)),parentApproval=structuredClone(options.parentApproval),context=structuredClone(options.context);
 if(run.role!==workflow.role||run.policy.budgetControl?.mode!=='observational')throw Error('An exact observational role is required.');
 const kind={research:'research_brief',development:'change_set',qa:'qa_report'}[workflow.role];
 if(!/^account:[a-f0-9]{64}$/.test(context.accountRef)||context.model!==run.policy.model||!context.cwd||!context.brief||Buffer.byteLength(context.brief)>65536||!hash.safeParse(context.executableDigest).success||!hash.safeParse(context.configurationDigest).success)throw Error('Pinned Codex context is invalid.');
 if(parentApproval.version!==2||parentApproval.state!=='approved'||parentApproval.projectId!==run.projectId||parentApproval.taskId!==run.taskId)throw Error('Immutable approved parent allocation is required.');
 let monotonic=options.monotonicNow??(()=>performance.now());let started=0,stopped:number|undefined,sequence=0,tokens:number|undefined;
 let job:WindowsJobHandle|undefined,rpc:CodexStdioRpc|undefined,sessionRef:string|undefined,threadId:string|undefined,turnId:string|undefined;
 let notification:(method:string,value:unknown)=>void=()=>{};const pendingNotifications:{method:string;value:unknown}[]=[];
 let preparing=false,admitted=false,running=false,closed=false,terminationRef:string|undefined,artifactRef:string|undefined;
 let termination:Parameters<ArtifactStore['publishTermination']>[0]|undefined;
 type Output=Parameters<ArtifactStore['publishRunnerFault']>[1];
 const events:Output['events']=[];
 let captureLimited=false,eventsLimited=false,partialText='',partialBytes=0,recordedFault:RunnerFaultError|undefined;
 const capture=(text:string)=>{
  const max=Math.min(run.maxOutputBytes,262144);
  const bytes=Buffer.byteLength(text);
  if(partialBytes+bytes>max){
   if(!captureLimited){
    const prefix=new TextDecoder().decode(Buffer.from(text).subarray(0,max-partialBytes),{stream:true});
    partialText+=prefix;partialBytes+=Buffer.byteLength(prefix);
   }
   captureLimited=true;return;
  }
  if(!captureLimited){partialText+=text;partialBytes+=bytes;}
 };
 let budgetReaction:BudgetReaction='none';
 let resolveTurn!:(text:string)=>void,rejectTurn!:(e:Error)=>void;
 const turnDone=new Promise<string>((resolve,reject)=>{resolveTurn=resolve;rejectTurn=reject;});void turnDone.catch(()=>{});
 let firstFailure:Pick<AdapterFailureDiagnostic,'code'|'subtype'>|undefined;
 const failure=(e:Error,code?:AdapterFailureDiagnostic['code'],subtype?:AdapterFailureDiagnostic['subtype'])=>{
  if(!closed&&code&&!(e instanceof RunnerFaultError))firstFailure??={code,...(subtype?{subtype}:{})};
  if(e instanceof RunnerFaultError){recordedFault=e;if(e.kind==='truncated')captureLimited=true;}
  closed=true;rpc?.close();rejectTurn(e);
 };
 const authorize=async()=>{if(closed||await options.authorize()!==true)throw Error('Fresh research controller authority is required.');};
 const usage=(requireTokens=false)=>{if(requireTokens&&tokens===undefined)throw Error('CLI reported telemetry is unavailable.');return {version:1,runId:run.runId,parentTaskId:run.parentTaskId,sequence:++sequence,kind:'reported' as const,elapsedMilliseconds:Math.ceil(monotonic()-started),tokens:tokens??null,costMicrousd:null};};
 const stop=async(fault?:RunnerSettlementKind,graceful=false)=>{
  closed=true;rpc?.close();rejectTurn(Error('Research stopped by native termination.'));
  if(!job)return !preparing;
  if(graceful&&job.pty){
   job.stdin.end();
   let timer:ReturnType<typeof setTimeout>|undefined;
   try{await Promise.race([job.completion,new Promise<void>(resolve=>{timer=setTimeout(resolve,500);})]);}
   finally{clearTimeout(timer);}
  }
  if(!await job.terminate())return false;
  const completion=await job.completion;
  if(!completion.confirmed||completion.activeProcesses!==0||!Number.isSafeInteger(completion.exitCode))return false;
  stopped=monotonic();
  if(sessionRef&&!terminationRef){
   termination??={sessionRef,confirmed:true,activeProcesses:0,reason:z.enum(['exit','cancel','timeout','controller-disconnected']).parse(completion.reason),exitCode:completion.exitCode!};
   if(!fault||!options.store.publishRunnerFault)terminationRef=evidence.parse(await options.store.publishTermination(termination));
  }
  return true;
 };
  const accounting:ExecutionAccounting={run:structuredClone(run),parentApproval:structuredClone(parentApproval),authorize:options.authorizeRun,
  onBudgetReaction:(reaction)=>{budgetReaction=reaction;},
  async prepareStart(signal,timing){
   if(preparing)throw Error('Research preparation cannot be replayed.');preparing=true;if(timing)monotonic=timing.monotonicNow;started=timing?.startedAt??monotonic();signal.throwIfAborted();await authorize();signal.throwIfAborted();
   const abort=()=>failure(Error('Research canceled.'));signal.addEventListener('abort',abort,{once:true});
   try{
    job=await options.jobFactory();
    job.pty?.once('capture-limit',()=>failure(new RunnerFaultError('truncated')));
    job.pty?.resume();
    if(closed||signal.aborted){void job.terminate();throw Error('Research canceled during native startup.');}
    const native=await job.ready;signal.throwIfAborted();await authorize();if(!Number.isSafeInteger(native.pid)||native.pid<1)throw Error('Native process identity is unconfirmed.');
    job.stderr.on('data',(chunk:Buffer)=>{if(chunk.length>0)failure(Error('Unexpected private native diagnostics.'),'native_stderr');});
    void job.completion.then(result=>{if(!closed)failure(Error(result.confirmed?'Native process stopped before research completion.':'Native termination is unconfirmed.'),'child_exit');});
    rpc=new CodexStdioRpc({input:job.stdin,output:job.stdout,revalidateToolRetries:workflow.retryReads,strictServerRequests:true,maxOutputBytes:run.maxOutputBytes,onFailure:failure,authorizeTool:async()=>{try{signal.throwIfAborted();await authorize();return admitted&&running;}catch{return false;}},
     async onTool(value,callId){
      await authorize();
      const requestId=createHash('sha256').update(JSON.stringify([run.runId,threadId,turnId,callId])).digest('hex');
      return workflow.onTool(value,{requestId,sessionRef:sessionRef!,signal,authorize,budgetReaction});
     },onNotification:notification=(method,value)=>{
      try{
       const p=z.record(z.string(),z.unknown()).parse(value);
       if(running&&!turnId&&(p.turnId!==undefined||method==='turn/completed'||method==='turn/started')){if(pendingNotifications.length>=64)throw Error('Research pending notification bound exceeded.');pendingNotifications.push({method,value});return;}
       if(p.threadId!==undefined&&p.threadId!==threadId)throw Error('Unexpected research session.');
       if(p.turnId!==undefined&&turnId!==undefined&&p.turnId!==turnId)throw Error('Unexpected research turn.');
       if(running&&(method==='turn/started'||method==='turn/completed'||method==='error'||method==='thread/tokenUsage/updated'||method==='item/agentMessage/delta')){
        if(events.length<256)events.push(method);else eventsLimited=true;
       }
       if(running&&method==='item/agentMessage/delta'){
        if(p.threadId!==threadId||p.turnId!==turnId||typeof p.delta!=='string')throw Error('Unbound runner output.');
        capture(p.delta);
       }
       if(method==='thread/tokenUsage/updated'){if(!running)throw Error('Unexpected model usage before admission.');tokens=reportedCodexTokens(p.tokenUsage,tokens);}
       else if(method==='turn/completed'){
        const t=z.object({id,status:z.string(),error:z.unknown().optional(),items:z.array(z.object({type:z.string(),text:z.string().optional(),phase:z.string().nullable().optional()}).passthrough())}).parse(p.turn);
        if(!running||t.id!==turnId)throw Error('Unbound research completion.');
        if(t.items.some(i=>!['agentMessage','userMessage','reasoning','dynamicToolCall','plan'].includes(i.type)))throw Error('Unexpected research tool execution.');
        const final=t.items.filter(i=>i.type==='agentMessage'&&i.phase==='final_answer').map(i=>i.text??'').join('\n');
        if(!partialText&&final)capture(final);
        if(t.status!=='completed')throw providerFault(t.error)??Error('Research did not complete.');
        if(Buffer.byteLength(final)>run.maxOutputBytes)throw new RunnerFaultError('truncated');
        if(!final)throw Error('Research output is missing.');resolveTurn(final);
       }else if(method==='thread/started'){const t=z.object({id}).parse(p.thread);if(threadId&&t.id!==threadId)throw Error('Unexpected research thread.');}
       else if(method==='error'){
         failure((running&&p.willRetry!==true?providerFault(p.error):null)??Error('Unexpected research runtime event.'),p.willRetry===true?'provider_retry':'provider_error');
        }else if(method==='thread/realtime/started'||method==='model/rerouted')throw Error('Unexpected research runtime event.');
       else if(method==='item/started'||method==='item/completed'){const item=z.object({type:z.string()}).parse(p.item);if(!['agentMessage','userMessage','reasoning','dynamicToolCall','plan'].includes(item.type))throw Error('Unexpected research tool execution.');}
      }catch(error){failure(error instanceof Error?error:Error('Invalid research notification.'),'invalid_notification');}
     }});
    await inspectCodexControlPlane(rpc);await authorize();signal.throwIfAborted();
    await inspectCodexAccountAndModel(rpc,{accountRef:context.accountRef,model:context.model});await authorize();signal.throwIfAborted();
    const response=threadResult.parse(await rpc.request('thread/start',{model:context.model,cwd:context.cwd,permissions:'bej-worker',approvalPolicy:'never',ephemeral:true,allowProviderModelFallback:false,environments:[],runtimeWorkspaceRoots:[],baseInstructions:workflow.instructions,developerInstructions:'',dynamicTools:[{name:'bej_hub_tool',description:workflow.description,inputSchema:workflow.schema}]}));
    if(response.model!==context.model||response.cwd!==context.cwd)throw Error('Pinned research model or cwd changed.');threadId=response.thread.id;
    await authorize();signal.throwIfAborted();sessionRef=evidence.parse(await options.store.publishSession({processId:native.pid,threadId,turnId:null,executableDigest:context.executableDigest,configurationDigest:context.configurationDigest}));
    await authorize();signal.throwIfAborted();return {sessionRef};
   }catch(error){failure(error instanceof Error?error:Error('Research preparation failed.'));throw error;}
  },
  admitted(){if(!sessionRef||closed||admitted)throw Error('Confirmed research session required for admission.');admitted=true;},
  async sample(){return usage();},
  async collect(){if(!terminationRef||!artifactRef)throw Error('Research completion evidence is unavailable.');return {usage:usage(true),terminationEvidenceRef:terminationRef,artifactManifestRef:artifactRef};},
  failureDiagnostic(){
   if(firstFailure&&sessionRef&&terminationRef)return {...firstFailure,sessionRef,terminationEvidenceRef:terminationRef};
  },
  async collectFault(_candidate,kind){
   if(!termination||!options.store.publishRunnerFault)throw Error('Runner fault evidence is unavailable.');
   const pty=await job?.ptyCapture;
   return {...await options.store.publishRunnerFault(termination,{kind,partialText,events:[...events],
    captureLimited:captureLimited||eventsLimited||!!pty?.truncated,...(pty?{pty}:{} )}),reportedTokens:tokens??null};
  }
 };
 return {accounting,terminate:stop,
  async run(policy:ExecutionPolicy,signal:AbortSignal){
   if(!admitted||!rpc||!threadId||running||closed)throw Error('Research model gate has not been admitted.');
   if(ledgerDigest(ExecutionPolicyInput.parse(policy))!==ledgerDigest(run.policy))throw Error('Research policy changed.');
   await authorize();signal.throwIfAborted();running=true;
   let publishing=false;
   try{
    const vaultPrompt=await options.vaultPrompt?.()??'';
    await authorize();signal.throwIfAborted();
    const response=z.object({turn:z.object({id})}).parse(await rpc.request('turn/start',{threadId,model:context.model,cwd:context.cwd,permissions:'bej-worker',approvalPolicy:'never',environments:[],runtimeWorkspaceRoots:[],input:[{type:'text',text:context.brief+vaultPrompt,text_elements:[]}]}));
    turnId=response.turn.id;rpc.bindSession(threadId,turnId);
    for(const event of pendingNotifications.splice(0))notification(event.method,event.value);
    const content=await turnDone;await authorize();signal.throwIfAborted();await workflow.beforePublish?.({signal,authorize,budgetReaction});if(tokens===undefined)throw Error('CLI reported telemetry is unavailable.');
    if(!await stop(undefined,true)||!terminationRef)throw Error('Research native termination evidence is unavailable.');
    // stop closes transport; publication still requires independent current controller authority.
    if(await options.authorize()!==true)throw Error('Research authority revoked before artifact publication.');
    publishing=true;
    const artifact=await workflow.publish(content,sessionRef!,terminationRef!),manifest=ArtifactManifest.parse(artifact.manifest);
    if(manifest.producerRunId!==run.runId||manifest.projectId!==run.projectId||manifest.taskId!==run.taskId||manifest.parentTaskId!==run.parentTaskId||manifest.kind!==kind||manifest.taskRevision!==run.taskRevision||'manifest:'+manifest.inputManifestDigest!==run.inputManifestRef)throw Error('Codex artifact binding mismatch.');
    const reference=z.string().regex(/^manifest:[a-f0-9]{64}$/).parse(artifact.reference);
    if(await options.authorize()!==true)throw Error('Research authority revoked after artifact publication.');artifactRef=reference;
    options.observeLessonCandidate?.(content);
    return {terminated:true,value:{artifactManifestRef:reference}};
   }catch(error){
    const reason=recordedFault??(error instanceof RunnerFaultError?error:
     options.settleIncompleteRun&&!publishing?new RunnerFaultError('incomplete_run'):
     error instanceof Error?error:Error('Research failed.'));
    failure(reason);throw reason;
   }
  }
 };
}

type ReadPorts=Pick<CodexResearchOptions,'run'|'broker'|'credential'|'grantRef'>&{
 store:Pick<ResearchStorePorts,'publishReadResult'>;
};
 export function createCodexReadHandler(options:ReadPorts){
 const run=RunStart.parse(structuredClone(options.run)),{credential,grantRef}=options;
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(credential)||!/^capability:[a-f0-9]{64}$/.test(grantRef))throw Error('Private read session credential and grant required.');
 return async (value:unknown,{requestId,sessionRef,authorize,budgetReaction}:CodexToolContext)=>{
  if(isBudgetConstrained(budgetReaction)){
   return {success:false,text:'Budget constrained: finish and summarize with the evidence already collected.'};
  }
  const args=readArgs.parse(value);
  const reply=await options.broker.readFile({version:1,runId:run.runId,projectId:run.projectId,taskId:run.taskId,requestId,grantRef,policyRevision:run.policyRevision,...args},credential);
  await authorize();
  const stored=await options.store.publishReadResult({sessionRef,requestId,fileId:args.fileId,digest:reply.outcome==='succeeded'?reply.digest:args.expectedDigest,content:reply.outcome==='succeeded'?reply.content:null,...(reply.outcome==='denied'?{code:reply.code}:{})});
  z.string().regex(/^tool:[a-f0-9]{64}$/).parse(stored.reference);evidence.parse(stored.evidenceRef);await authorize();
  const text=reply.outcome==='succeeded'?reply.content.toString('utf8'):'Read request denied.';
  if(Buffer.byteLength(text)>65536)throw Error('Brokered read output exceeds RPC limit.');
  return applySteerAdvisory({success:reply.outcome==='succeeded',text},budgetReaction);
 };
}

export function createCodexResearchAdapter(options:CodexResearchOptions){
 const run=RunStart.parse(structuredClone(options.run));
 if(run.role!=='research'||JSON.stringify(run.policy.tools)!==JSON.stringify(['read_files'])||run.policy.budgetControl?.mode!=='observational')throw Error('Only observational research with exactly read_files is implemented.');
 return createCodexControllerSession({...options,run},{
  role:'research',retryReads:true,onTool:createCodexReadHandler({...options,run}),
  instructions:'Use only bej_hub_tool to read approved files. Produce a research brief. No editing, checks, delegation or external operations.',
  description:'Read an approved immutable input by opaque file identity.',schema:codexReadToolSchema,
  publish:content=>options.store.publishResearch(content)
 });
}
