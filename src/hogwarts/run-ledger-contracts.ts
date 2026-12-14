import {createHash} from 'node:crypto';
import {z} from 'zod';
import {BudgetControlSchema,budgetLimitEnabled} from './execution-policy.ts';
import {RunStart,UsageRecord} from './runtime-protocol.ts';
import {runnerFailureModes,runnerSettlementKinds} from '../lib/hogwarts/runner-failure.ts';
import {RunVaultAudit} from './vault-run-contracts.ts';
const id=z.string().regex(/^[a-f0-9]{24}$/),key=z.string().regex(/^[A-Za-z0-9_-]{12,128}$/),hash=z.string().regex(/^[a-f0-9]{64}$/);
const amount=z.object({milliseconds:z.number().int().min(0).max(1800000),tokens:z.number().int().min(0).max(100000),costMicrousd:z.number().int().min(0).max(100000000)}).strict();
const observedAmount=z.object({milliseconds:z.number().int().nonnegative().safe(),tokens:z.number().int().nonnegative().safe(),costMicrousd:z.number().int().nonnegative().safe()}).strict();
const metric=z.object({reported:z.number().int().nonnegative().safe().nullable(),estimated:z.number().int().nonnegative().safe().nullable()}).strict();
const observations=z.object({tokens:metric,costMicrousd:metric}).strict();
const base={expectedRevision:z.number().int().min(0),idempotencyKey:key};
export const PatchProposalReceipt=z.object({runId:key,projectId:id,taskId:id,workspaceRef:z.string().regex(/^workspace:[a-f0-9]{64}$/),inputManifestRef:z.string().regex(/^manifest:[a-f0-9]{64}$/),requestId:key,fileId:hash,beforeDigest:hash,afterDigest:hash,patchRef:z.string().regex(/^patch:[a-f0-9]{64}$/),commandRevision:z.number().int().min(0)}).strict();
const patchFields=PatchProposalReceipt.omit({commandRevision:true}).shape;
const faultKind=z.enum(runnerFailureModes),settlementKind=z.enum(runnerSettlementKinds),fence=z.number().int().positive().safe(),evidenceRef=z.string().regex(/^evidence:[a-f0-9]{64}$/);
export const AdapterFailureCode=z.enum(['rpc_framing','rpc_transport','rpc_timeout','invalid_notification','provider_retry','provider_error','child_exit','native_stderr']);
export const RpcFramingSubtype=z.enum([
 'invalid_json_line','malformed_envelope','invalid_request_id','invalid_response_id','unmatched_response_id',
 'unsupported_server_request','invalid_tool_call','tool_session_mismatch','tool_handler_failure',
 'invalid_tool_reply','tool_reply_send_failure','frame_processing_failure',
]);
export type RpcFramingSubtype=z.infer<typeof RpcFramingSubtype>;
export const AdapterFailureDiagnostic=z.object({
 code:AdapterFailureCode,subtype:RpcFramingSubtype.optional(),sessionRef:evidenceRef,terminationEvidenceRef:evidenceRef,
}).strict().refine(value=>value.subtype===undefined||value.code==='rpc_framing');
export type AdapterFailureDiagnostic=z.infer<typeof AdapterFailureDiagnostic>;
export const RunLedgerCommand=z.discriminatedUnion('action',[
 z.object({...base,action:z.literal('register_parent'),projectId:id,taskId:id,authorizationDigest:hash,budgetControl:BudgetControlSchema.optional(),limits:amount.refine(v=>v.milliseconds>0&&v.tokens>0)}).strict(),
 z.object({...base,action:z.literal('reserve_run'),run:RunStart}).strict(),
 z.object({...base,action:z.literal('start_run'),runId:key,sessionRef:z.string().regex(/^evidence:[a-f0-9]{64}$/)}).strict(),
 z.object({...base,action:z.literal('record_usage'),usage:UsageRecord}).strict(),
 z.object({...base,action:z.literal('mark_unknown'),runId:key,reason:z.enum(['termination_unconfirmed','telemetry_unavailable','supervision_lost']),adapterFailure:AdapterFailureDiagnostic.optional()}).strict(),
 z.object({...base,action:z.literal('recover_unadmitted'),runId:key,reviewDigest:hash}).strict(),
 z.object({...base,action:z.literal('recover_research'),runId:key,reviewDigest:hash,sessionRef:z.string().regex(/^evidence:[a-f0-9]{64}$/),terminationEvidenceRef:z.string().regex(/^evidence:[a-f0-9]{64}$/)}).strict(),
 z.object({...base,action:z.literal('recover_development'),runId:key,reviewDigest:hash,sessionRef:z.string().regex(/^evidence:[a-f0-9]{64}$/),terminationEvidenceRef:z.string().regex(/^evidence:[a-f0-9]{64}$/)}).strict(),
 z.object({...base,action:z.literal('recover_qa'),runId:key,reviewDigest:hash,sessionRef:z.string().regex(/^evidence:[a-f0-9]{64}$/),terminationEvidenceRef:z.string().regex(/^evidence:[a-f0-9]{64}$/)}).strict(),
 z.object({...base,action:z.literal('finish_run'),runId:key,outcome:z.enum(['completed','failed']),terminationEvidenceRef:z.string().regex(/^evidence:[a-f0-9]{64}$/),artifactManifestRef:z.string().regex(/^manifest:[a-f0-9]{64}$/)}).strict(),
 z.object({...base,action:z.literal('request_runner_fault'),runId:key,fence,kind:faultKind}).strict(),
 z.object({...base,action:z.literal('settle_runner_fault'),runId:key,fence,kind:settlementKind,sessionRef:evidenceRef,terminationEvidenceRef:evidenceRef,failureEvidenceRef:evidenceRef,elapsedMilliseconds:z.number().int().nonnegative().safe(),reportedTokens:z.number().int().nonnegative().safe().nullable()}).strict(),
 z.object({...base,action:z.literal('record_patch_proposal'),...patchFields}).strict(),
 z.object({...base,action:z.literal('record_vault_memory'),runId:key,result:RunVaultAudit}).strict(),
 z.object({...base,action:z.literal('ack_event'),eventId:hash}).strict(),
]);
const parent=z.object({projectId:id,taskId:id,authorizationDigest:hash,budgetControl:BudgetControlSchema.optional(),budgetReaction:z.enum(['none','steer','constrain','stop']).optional(),limits:amount,consumed:observedAmount}).strict().superRefine((parent,ctx)=>{if((!parent.budgetControl&&(!amount.safeParse(parent.consumed).success||parent.budgetReaction!==undefined))||(parent.budgetControl?.hardStop===false&&parent.budgetReaction==='stop'))ctx.addIssue({code:'custom',message:'Strict parent consumption must retain historical numeric bounds.'});});
const run=z.object({start:RunStart,fence:z.number().int().positive(),state:z.enum(['reserved','running','unknown','completed','failed','recovered']),usage:UsageRecord.nullable(),observedUsage:observations.optional(),sessionRef:evidenceRef.optional(),terminationEvidenceRef:evidenceRef.optional(),artifactManifestRef:z.string().regex(/^manifest:[a-f0-9]{64}$/).optional(),unknownReason:z.enum(['termination_unconfirmed','telemetry_unavailable','supervision_lost','budget_exceeded']).optional(),recoveryReviewDigest:hash.optional(),failureKind:settlementKind.optional(),failureEvidenceRef:evidenceRef.optional(),faultRequestedAt:z.iso.datetime().optional(),adapterFailure:AdapterFailureDiagnostic.optional(),vaultMemory:RunVaultAudit.optional()}).strict();
const event=z.object({id:hash,revision:z.number().int().positive(),projectId:id,taskId:id,runId:key.nullable(),kind:z.enum(['parent.registered','run.reserved','run.started','usage.recorded','run.unknown','run.finished','run.recovered','run.fault_requested','run.vault_memory','patch.proposed']),at:z.iso.datetime(),payloadDigest:hash,acknowledged:z.boolean()}).strict();
export const RunLedgerState=z.object({version:z.literal(1),revision:z.number().int().min(0),fence:z.number().int().min(0),activeRunId:key.nullable(),parents:z.array(parent).max(128),runs:z.array(run).max(1024),outbox:z.array(event).max(4096),patchProposals:z.array(PatchProposalReceipt).max(4096).optional()}).strict();
export type LedgerState=z.infer<typeof RunLedgerState>;
export type LedgerCommand=z.infer<typeof RunLedgerCommand>;
export const ledgerDigest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const emptyRunLedger=():LedgerState=>({version:1,revision:0,fence:0,activeRunId:null,parents:[],runs:[],outbox:[]});
export class RunLedgerError extends Error {}
const fields=['milliseconds','tokens','costMicrousd'] as const;
const zero=()=>({milliseconds:0,tokens:0,costMicrousd:0});

const observed=(r:LedgerState['runs'][number])=>r.start.policy.budgetControl?.mode==='observational';
const counters=(r:LedgerState['runs'][number])=>({milliseconds:r.usage?.elapsedMilliseconds??0,tokens:r.observedUsage?r.observedUsage.tokens.reported??0:r.usage?.tokens??0,costMicrousd:r.observedUsage?r.observedUsage.costMicrousd.reported??0:r.usage?.costMicrousd??0});
function assertParentPolicy(p:LedgerState['parents'][number],start:LedgerState['runs'][number]['start']){
 if(JSON.stringify(p.budgetControl)!==JSON.stringify(start.policy.budgetControl))throw new RunLedgerError('The immutable parent budget mode cannot change.');
 if(p.budgetControl&&(start.policy.maxMinutes*60000!==p.limits.milliseconds||start.policy.tokenBudget!==p.limits.tokens||Math.round(start.policy.maxCostUsd*1000000)!==p.limits.costMicrousd))throw new RunLedgerError('The immutable parent thresholds cannot change.');
}
/** Validate persisted internal consistency in addition to field schemas. */
export function checkedRunLedger(input:unknown):LedgerState{
 const s=RunLedgerState.parse(input),parents=new Set<string>(),runs=new Set<string>(),approvals=new Set<string>(),events=new Set<string>();
 const consumed=new Map<string,ReturnType<typeof zero>>();
 if(s.fence!==s.runs.length)throw Error('Invalid ledger fencing.');
 for(const p of s.parents){const key=`${p.projectId}/${p.taskId}`;if(parents.has(key))throw Error();parents.add(key);consumed.set(key,zero());for(const field of fields)if(((field==='milliseconds'&&budgetLimitEnabled(p.budgetControl,'time'))||!p.budgetControl)&&p.consumed[field]>p.limits[field])throw Error();}
 for(const [index,r] of s.runs.entries()){
  const grant=`${r.start.projectId}/${r.start.taskId}/${r.start.approvalId}`;
  if(runs.has(r.start.runId)||approvals.has(grant)||r.fence!==index+1||r.start.parentTaskId!==r.start.taskId||!parents.has(`${r.start.projectId}/${r.start.taskId}`))throw Error();runs.add(r.start.runId);approvals.add(grant);
  if(r.usage&&(r.usage.runId!==r.start.runId||r.usage.parentTaskId!==r.start.parentTaskId))throw Error();
  const parent=s.parents.find(p=>p.projectId===r.start.projectId&&p.taskId===r.start.taskId)!,used=consumed.get(`${r.start.projectId}/${r.start.taskId}`)!;
  assertParentPolicy(parent,r.start);
  for(const field of fields)if(((field==='milliseconds'&&budgetLimitEnabled(r.start.policy.budgetControl,'time'))||!observed(r))&&r.start.remaining[field]>parent.limits[field]-used[field])throw Error();
  if(!observed(r)&&r.observedUsage)throw Error();
  if(observed(r)&&r.usage){if(!r.observedUsage)throw Error();for(const field of ['tokens','costMicrousd'] as const){const value=r.usage[field],m=r.observedUsage[field];if(value!==null&&((r.usage.kind==='reported'||r.usage.kind==='measured')?m.reported===null||m.reported<value:r.usage.kind==='estimated'&&(m.estimated===null||m.estimated<value)))throw Error();}}
  if(r.state==='reserved'&&(r.usage||r.sessionRef))throw Error();
  if(['running','completed','failed'].includes(r.state)&&!r.sessionRef)throw Error();
  if(r.state==='unknown'&&!r.unknownReason)throw Error();
  if(r.state!=='unknown'&&r.unknownReason)throw Error();
  if(r.adapterFailure&&(r.adapterFailure.sessionRef!==r.sessionRef||r.adapterFailure.terminationEvidenceRef===r.sessionRef||
   !(r.state==='unknown'&&r.unknownReason==='telemetry_unavailable'||r.state==='recovered')))throw Error();
  if(r.state==='recovered'){
   const recoveredAdmitted=r.terminationEvidenceRef&&r.terminationEvidenceRef!==r.sessionRef&&isAdmittedWithoutArtifact(r);
   if(!r.recoveryReviewDigest||!(isUnadmittedResearch(r)||recoveredAdmitted))throw Error();
  }else if(r.recoveryReviewDigest)throw Error();
  if(r.state!=='unknown'&&r.usage&&((budgetLimitEnabled(r.start.policy.budgetControl,'time')&&r.usage.elapsedMilliseconds>r.start.remaining.milliseconds)||(!observed(r)&&(r.usage.kind!=='measured'||r.usage.tokens!>r.start.remaining.tokens||r.usage.costMicrousd!>r.start.remaining.costMicrousd))))throw Error();
  if(r.faultRequestedAt&&(!r.failureKind||!faultKind.safeParse(r.failureKind).success))throw Error();
  if(r.failureKind==='declined_by_owner'&&(r.start.role!=='development'||r.state!=='failed'))throw Error();
  if(r.failureKind&&(!observed(r)||!r.sessionRef||r.state==='completed'||(r.state==='failed'&&!r.failureEvidenceRef)))throw Error();
  if(r.failureEvidenceRef&&(r.state!=='failed'||!r.failureKind||r.artifactManifestRef||r.failureEvidenceRef===r.terminationEvidenceRef||r.failureEvidenceRef===r.sessionRef||r.terminationEvidenceRef===r.sessionRef))throw Error();
  if(['completed','failed'].includes(r.state)&&(!r.terminationEvidenceRef||(!r.artifactManifestRef&&!r.failureEvidenceRef)||!r.usage||(!observed(r)&&r.usage.kind!=='measured')))throw Error();
  if(['completed','failed','recovered'].includes(r.state)){const values=counters(r);for(const field of fields)used[field]+=values[field];}
 }
 const active=s.runs.filter(r=>['reserved','running','unknown'].includes(r.state));if(active.length>1||(active[0]?.start.runId??null)!==s.activeRunId)throw Error();
 for(const p of s.parents){if(JSON.stringify(consumed.get(`${p.projectId}/${p.taskId}`))!==JSON.stringify(p.consumed))throw Error();}
 const requests=new Set<string>();
 for(const p of s.patchProposals??[]){
  const r=s.runs.find(r=>r.start.runId===p.runId),request=p.runId+'/'+p.requestId;
  if(!r||requests.has(request)||p.commandRevision>=s.revision||r.start.projectId!==p.projectId||r.start.taskId!==p.taskId||r.start.workspaceRef!==p.workspaceRef||r.start.inputManifestRef!==p.inputManifestRef||r.start.role!=='development'||!r.start.policy.tools.includes('read_files')||!r.start.policy.tools.includes('edit_files'))throw Error();requests.add(request);
 }
 for(const e of s.outbox){if(events.has(e.id)||e.revision>s.revision||!parents.has(`${e.projectId}/${e.taskId}`)||(e.runId!==null&&!runs.has(e.runId)))throw Error();events.add(e.id);}
 return s;
}

function isUnadmittedResearch(run:LedgerState['runs'][number]){
 return run.start.role==='research'&&!run.sessionRef&&!run.usage&&!run.observedUsage&&!run.artifactManifestRef&&!run.terminationEvidenceRef;
}

export function recoverableResearchRun(state:LedgerState,runId:string){
 const run=state.runs.find(entry=>entry.start.runId===runId);
 if(state.activeRunId!==runId||!run||run.state!=='unknown'||run.unknownReason!=='telemetry_unavailable'||!isUnadmittedResearch(run)){
  throw new RunLedgerError('Recovery requires the exact unadmitted research reservation and confirmed termination.');
 }
 return run;
}

function isAdmittedWithoutArtifact(run:LedgerState['runs'][number]){
 return observed(run)&&!!run.sessionRef&&!run.artifactManifestRef&&
  (run.start.role==='research'||(!!run.usage&&run.observedUsage?.tokens.reported!=null));
}

/** Evidence is verified by the private recovery controller before this transition. */
export function recoverableAdmittedRun(state:LedgerState,runId:string,role:'research'|'development'|'qa'){
 const run=state.runs.find(entry=>entry.start.runId===runId);
 if(state.activeRunId!==runId||!run||run.state!=='unknown'||run.unknownReason!=='telemetry_unavailable'||
  run.start.role!==role||!isAdmittedWithoutArtifact(run)||run.terminationEvidenceRef||(role!=='development'&&state.patchProposals?.some(p=>p.runId===runId))){
  throw new RunLedgerError('Recovery requires the exact admitted reservation without a published artifact and confirmed termination. Only Development can retain recorded patches. Development and QA require reported usage.');
 }
 return run;
}

/** Patch retries, as well as new receipts, require current active running scope. */
export function assertPatchProposalScope(state:LedgerState,command:LedgerCommand){
 if(command.action!=='record_patch_proposal')return;
 const r=state.runs.find(r=>r.start.runId===command.runId);
 if(!r||state.activeRunId!==command.runId||r.state!=='running'||r.start.projectId!==command.projectId||r.start.taskId!==command.taskId||r.start.workspaceRef!==command.workspaceRef||r.start.inputManifestRef!==command.inputManifestRef||r.start.role!=='development'||!r.start.policy.tools.includes('read_files')||!r.start.policy.tools.includes('edit_files'))throw new RunLedgerError('Patch proposal requires the exact active running development scope.');
}

/** Pure controller transition. IDs/references here do not authenticate a caller or prove process evidence. */
export function applyRunLedgerCommand(previous:LedgerState,command:LedgerCommand,at:string){
 if(previous.revision!==command.expectedRevision)throw new RunLedgerError('The run ledger changed. Refresh before committing.');
 assertPatchProposalScope(previous,command);
 const s=structuredClone(previous);let owner:{projectId:string;taskId:string},runId:string|null=null,kind:z.infer<typeof event>['kind']|null=null;
 if(command.action==='register_parent'){
  if(s.parents.some(p=>p.projectId===command.projectId&&p.taskId===command.taskId))throw new RunLedgerError('This parent budget already exists; a new approval cannot reset its limits.');
  if(s.parents.length>=128)throw new RunLedgerError('Run ledger parent capacity reached.');
  s.parents.push({projectId:command.projectId,taskId:command.taskId,authorizationDigest:command.authorizationDigest,limits:command.limits,consumed:zero(),...(command.budgetControl?{budgetControl:command.budgetControl}:{})});owner=command;kind='parent.registered';
 }else if(command.action==='reserve_run'){
  if(s.activeRunId)throw new RunLedgerError('An active or unknown worker reservation requires explicit recovery before another run.');
  const start=command.run,p=s.parents.find(p=>p.projectId===start.projectId&&p.taskId===start.taskId);
  if(!p||start.parentTaskId!==start.taskId)throw new RunLedgerError('Register the exact parent task budget before reservation.');
  if(s.runs.some(r=>r.start.runId===start.runId))throw new RunLedgerError('This run identity was already used.');
  if(s.runs.some(r=>r.start.projectId===start.projectId&&r.start.taskId===start.taskId&&r.start.approvalId===start.approvalId))throw new RunLedgerError('This approval allocation was already used.');
  if(s.runs.length>=1024)throw new RunLedgerError('Run ledger history capacity reached.');
  assertParentPolicy(p,start);
  for(const field of fields)if(((field==='milliseconds'&&budgetLimitEnabled(p.budgetControl,'time'))||!p.budgetControl)&&start.remaining[field]>p.limits[field]-p.consumed[field])throw new RunLedgerError('The remaining parent budget cannot cover this reservation.');
  s.fence++;s.activeRunId=start.runId;s.runs.push({start,fence:s.fence,state:'reserved',usage:null});owner=start;runId=start.runId;kind='run.reserved';
 }else if(command.action==='ack_event'){
  const e=s.outbox.find(e=>e.id===command.eventId);if(!e)throw new RunLedgerError('This outbox event is not available.');e.acknowledged=true;owner=e;
 }else if(command.action==='record_vault_memory'){
  const r=s.runs.find(run=>run.start.runId===command.runId);
  if(!r||r.vaultMemory||!(r.state==='completed'||r.state==='failed'||(r.state==='unknown'&&command.result.outcome==='policy_denied'))){
   throw new RunLedgerError('Vault memory audit requires an eligible settled run.');
  }
  r.vaultMemory=command.result;owner=r.start;runId=r.start.runId;kind='run.vault_memory';
 }else{
  const id=command.action==='record_usage'?command.usage.runId:command.runId,r=s.runs.find(r=>r.start.runId===id);
  if(!r||s.activeRunId!==id)throw new RunLedgerError('This run is not the active reservation.');owner=r.start;runId=id;
  if(command.action==='start_run'){
   if(r.state!=='reserved')throw new RunLedgerError('Only a reserved run can start.');r.state='running';r.sessionRef=command.sessionRef;kind='run.started';
  }else if(command.action==='record_patch_proposal'){
   s.patchProposals??=[];
   if(s.patchProposals.length>=4096||s.patchProposals.some(p=>p.runId===command.runId&&p.requestId===command.requestId))throw new RunLedgerError('Patch proposal request already recorded or capacity reached.');
   const {action:_action,expectedRevision,idempotencyKey:_key,...metadata}=command;
   s.patchProposals.push({...metadata,commandRevision:expectedRevision});kind='patch.proposed';
  }else if(command.action==='record_usage'){
   const u=command.usage;if(r.state!=='running'||u.parentTaskId!==r.start.parentTaskId||u.sequence!==(r.usage?.sequence??0)+1||u.elapsedMilliseconds<(r.usage?.elapsedMilliseconds??0))throw new RunLedgerError('Usage sequence, run state or cumulative elapsed usage is invalid.');
   if(observed(r)){
    r.observedUsage??={tokens:{reported:null,estimated:null},costMicrousd:{reported:null,estimated:null}};
    for(const field of ['tokens','costMicrousd'] as const){const value=u[field];if(value===null)continue;const source=u.kind==='estimated'?'estimated':'reported',m=r.observedUsage[field];if(source==='reported'&&m.reported!==null&&value<m.reported)throw new RunLedgerError('Cumulative reported usage must be monotonic.');m[source]=Math.max(m[source]??0,value);}
    r.usage=u;kind='usage.recorded';
    const parent=s.parents.find(p=>p.projectId===r.start.projectId&&p.taskId===r.start.taskId)!;
    if((u.kind==='reported'||u.kind==='measured')&&(u.tokens!==null||u.costMicrousd!==null))parent.budgetReaction=nextBudgetReaction(parent.budgetReaction??'none',observationalBudgetStatus(s,r.start.projectId,r.start.taskId).breached,parent.budgetControl!.hardStop);
    if((budgetLimitEnabled(r.start.policy.budgetControl,'time')&&u.elapsedMilliseconds>r.start.remaining.milliseconds)||observationalBudgetStatus(s,r.start.projectId,r.start.taskId).shouldStop){r.state='unknown';r.unknownReason='budget_exceeded';}
   }else{
    if(u.kind!=='unknown'&&r.usage&&r.usage.kind!=='unknown'&&((u.tokens??-1)<(r.usage.tokens??0)||(u.costMicrousd??-1)<(r.usage.costMicrousd??0)))throw new RunLedgerError('Cumulative usage must be monotonic.');
    r.usage=u;kind='usage.recorded';
    if(u.kind!=='measured'){r.state='unknown';r.unknownReason='telemetry_unavailable';}
    else if(u.elapsedMilliseconds>r.start.remaining.milliseconds||u.tokens>r.start.remaining.tokens||u.costMicrousd>r.start.remaining.costMicrousd){r.state='unknown';r.unknownReason='budget_exceeded';}
   }
  }else if(command.action==='request_runner_fault'){
   if(r.fence!==command.fence||r.state!=='running'||!observed(r)||r.failureKind)throw new RunLedgerError('Runner fault requires the current running reservation and fence.');
   r.failureKind=command.kind;r.faultRequestedAt=at;kind='run.fault_requested';
  }else if(command.action==='settle_runner_fault'){
   if(r.fence!==command.fence||r.state!=='running'||!observed(r)||r.sessionRef!==command.sessionRef||(r.failureKind&&r.failureKind!==command.kind))throw new RunLedgerError('Fault settlement requires the exact active observational run and session.');
   if(command.kind==='declined_by_owner'&&r.start.role!=='development')throw new RunLedgerError('Only Development can settle an owner-declined check.');
   const elapsedMilliseconds=Math.max(command.elapsedMilliseconds,r.usage?.elapsedMilliseconds??0);
   const prior=r.observedUsage??{tokens:{reported:null,estimated:null},costMicrousd:{reported:null,estimated:null}};
   if(command.reportedTokens!==null)prior.tokens.reported=Math.max(prior.tokens.reported??0,command.reportedTokens);
   r.observedUsage=prior;
   const identity={version:1 as const,runId:id,parentTaskId:r.start.parentTaskId,sequence:(r.usage?.sequence??0)+1,elapsedMilliseconds};
   r.usage=prior.tokens.reported!==null||prior.costMicrousd.reported!==null
    ?{...identity,kind:'reported',tokens:prior.tokens.reported,costMicrousd:prior.costMicrousd.reported}
    :{...identity,kind:'unknown',reason:'unconfirmed_outcome',tokens:null,costMicrousd:null};
   const p=s.parents.find(p=>p.projectId===r.start.projectId&&p.taskId===r.start.taskId)!;
   const values=counters(r);for(const field of fields)p.consumed[field]+=values[field];
   r.failureKind=command.kind;r.failureEvidenceRef=command.failureEvidenceRef;r.terminationEvidenceRef=command.terminationEvidenceRef;
   r.state='failed';s.activeRunId=null;kind='run.finished';
  }else if(command.action==='mark_unknown'){
   if(r.state!=='running'&&r.state!=='reserved')throw new RunLedgerError('This run already needs recovery.');if(command.adapterFailure){
    if(r.state!=='running'||command.reason!=='telemetry_unavailable'||r.sessionRef!==command.adapterFailure.sessionRef||r.sessionRef===command.adapterFailure.terminationEvidenceRef)throw new RunLedgerError('Adapter failure must bind the admitted session and native receipt.');
    r.adapterFailure=command.adapterFailure;
   }
   r.state='unknown';r.unknownReason=command.reason;kind='run.unknown';
  }else if(command.action==='recover_unadmitted'||command.action==='recover_research'||command.action==='recover_development'||command.action==='recover_qa'){
   if(command.action==='recover_unadmitted')recoverableResearchRun(s,id);
   else{
    const recovering=recoverableAdmittedRun(s,id,command.action==='recover_qa'?'qa':command.action==='recover_research'?'research':'development');
    if(recovering.sessionRef!==command.sessionRef||command.terminationEvidenceRef===command.sessionRef)throw new RunLedgerError('Recovery evidence must bind the exact admitted session.');
    const p=s.parents.find(p=>p.projectId===r.start.projectId&&p.taskId===r.start.taskId)!;
    const values=counters(r);for(const field of fields)p.consumed[field]+=values[field];
    r.terminationEvidenceRef=command.terminationEvidenceRef;
   }
   r.state='recovered';delete r.unknownReason;r.recoveryReviewDigest=command.reviewDigest;
   s.activeRunId=null;kind='run.recovered';
  }else{
   if(r.failureKind)throw new RunLedgerError('An accepted runner fault requires controller settlement.');
   if(r.state!=='running'||!r.usage||(!observed(r)&&r.usage.kind!=='measured'))throw new RunLedgerError('Confirmed termination and measured usage are required; unknown runs need explicit recovery.');
   const p=s.parents.find(p=>p.projectId===r.start.projectId&&p.taskId===r.start.taskId)!;
   const values=counters(r);for(const field of fields)p.consumed[field]+=values[field];
   r.state=command.outcome;r.terminationEvidenceRef=command.terminationEvidenceRef;r.artifactManifestRef=command.artifactManifestRef;s.activeRunId=null;kind='run.finished';
  }
 }
 s.revision++;
 let generated:z.infer<typeof event>|undefined;
 if(kind){
  if(s.outbox.length>=4096)throw new RunLedgerError('Run ledger outbox capacity reached; recover before continuing.');
  generated={id:ledgerDigest([command.idempotencyKey,s.revision]),revision:s.revision,projectId:owner.projectId,taskId:owner.taskId,runId,kind,at,payloadDigest:ledgerDigest(command),acknowledged:false};
  s.outbox.push(generated);
 }
 return {state:checkedRunLedger(s),event:generated};
}

/** Advisory reaction to reported cumulative parent usage, never a provider pre-request cap.
 * Nullable totals are deliberate: compatibility consumed counters are only known lower bounds. */
export function observationalBudgetStatus(state:LedgerState,projectId:string,taskId:string){
 const parent=state.parents.find(p=>p.projectId===projectId&&p.taskId===taskId);
 if(!parent?.budgetControl)throw new RunLedgerError('An observational parent is required.');
 const attempts=state.runs.filter(r=>r.start.projectId===projectId&&r.start.taskId===taskId);
 const summary=(field:'tokens'|'costMicrousd')=>{
  let reported:number|null=null,estimated:number|null=null,incomplete=attempts.length===0;
  for(const r of attempts){const m=r.observedUsage?.[field];if(m?.reported!==null&&m?.reported!==undefined)reported=(reported??0)+m.reported;if(m?.estimated!==null&&m?.estimated!==undefined)estimated=(estimated??0)+m.estimated;
   if(!r.usage||!['reported','measured'].includes(r.usage.kind)||r.usage[field]===null)incomplete=true;
  }
  return {reported,estimated,source:reported!==null?'reported' as const:estimated!==null?'estimated' as const:'unknown' as const,incomplete};
 };
 const tokens=summary('tokens'),costMicrousd=summary('costMicrousd');
 const ratios=[!budgetLimitEnabled(parent.budgetControl,'tokens')||tokens.reported===null?null:tokens.reported/parent.limits.tokens,!budgetLimitEnabled(parent.budgetControl,'cost')||costMicrousd.reported===null?null:parent.limits.costMicrousd===0?(costMicrousd.reported>0?Infinity:0):costMicrousd.reported/parent.limits.costMicrousd].filter((v):v is number=>v!==null);
 const breached=Math.max(0,...ratios)>1,reaction=parent.budgetReaction??'none';
 return {tokens,costMicrousd,reaction,breached,shouldStop:parent.budgetControl.hardStop&&reaction==='stop'};
}

/** Match the reference breaker: one rung per reported observation, healthy recovery, advisory ceiling. */
export function nextBudgetReaction(previous:'none'|'steer'|'constrain'|'stop',breached:boolean,hardStop=false){
 const ladder=['none','steer','constrain','stop'] as const,index=ladder.indexOf(previous);
 return ladder[Math.max(0,Math.min(hardStop?3:2,index+(breached?1:-1)))];
}
