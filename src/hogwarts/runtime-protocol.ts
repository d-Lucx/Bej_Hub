import {z} from 'zod';
import {ExecutionPolicyInput} from './execution-policy.ts';

// Validation contracts only. Authentication, durable transactions and OS enforcement are server responsibilities.
const key=z.string().regex(/^[A-Za-z0-9_-]{12,128}$/);
const entity=z.string().regex(/^[a-f0-9]{24}$/);
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const ref=(kind:string)=>z.string().regex(new RegExp(`^${kind}:[a-f0-9]{64}$`));
const integer=(max=Number.MAX_SAFE_INTEGER)=>z.number().int().min(0).max(max);
const identity=z.object({kind:z.enum(['owner','controller','broker','adapter','agent']),id:key}).strict();
const bound={version:z.literal(1),runId:key,taskId:entity,projectId:entity};
const guarantee=z.enum(['verified','unverified','unsupported']);
export const AdapterDescriptor=z.object({version:z.literal(1),adapterId:key,engine:z.literal('codex'),adapterVersion:z.string().min(1).max(100),status:z.enum(['verified','experimental','unavailable','unsupported']),authentication:z.enum(['unconfigured','operator_verified','expired']),executable:z.object({reference:ref('toolchain'),version:z.string().min(1).max(100).nullable(),digest:hash.nullable()}).strict(),guarantees:z.object({filesystem:guarantee,network:guarantee,model:guarantee,budget:guarantee,termination:guarantee}).strict(),probeEvidenceRef:ref('evidence').nullable(),verifiedAt:z.iso.datetime().nullable()}).strict().superRefine((a,ctx)=>{
 if(a.status==='verified'&&(a.authentication!=='operator_verified'||!a.executable.version||!a.executable.digest||!a.probeEvidenceRef||!a.verifiedAt||Object.values(a.guarantees).some(v=>v!=='verified')))ctx.addIssue({code:'custom',message:'Verified adapters require current operator authentication, pinned executable and independent probe evidence for every guarantee.'});
});
export const RunStart=z.object({...bound,parentTaskId:entity,requestId:key,agentId:key,role:z.enum(['research','development','qa']),profileRevision:hash,adapterId:key,adapterDescriptorDigest:hash,approvalId:key,approvalDigest:hash,taskRevision:hash,workspaceRef:ref('workspace'),inputManifestRef:ref('manifest'),briefRef:ref('brief'),policyRevision:z.number().int().positive(),policy:ExecutionPolicyInput,remaining:z.object({milliseconds:integer(1800000),tokens:integer(100000),costMicrousd:integer(100000000)}).strict(),delegationDepth:z.literal(0).default(0),maxOutputBytes:z.number().int().min(1).max(2097152).default(2097152)}).strict().superRefine((run,ctx)=>{
 if(run.remaining.milliseconds<1||run.remaining.tokens<1||run.remaining.milliseconds>run.policy.maxMinutes*60000||run.remaining.tokens>run.policy.tokenBudget||run.remaining.costMicrousd>Math.round(run.policy.maxCostUsd*1000000))ctx.addIssue({code:'custom',message:'The run cannot exceed its remaining parent allocation.'});
});
export const RunEvent=z.object({...bound,eventId:key,sequence:z.number().int().positive(),at:z.iso.datetime(),correlationId:key,causationId:key.nullable(),sender:identity,recipient:identity,type:z.enum(['run.reserved','run.started','output.available','tool.requested','tool.completed','usage.recorded','cancel.requested','stop.confirmed','artifact.proposed','review.completed','run.blocked','run.failed','run.completed','run.unknown']),payloadRef:z.string().regex(/^(event|output|artifact|usage|tool|evidence):[a-f0-9]{64}$/),terminationEvidenceRef:ref('evidence').optional(),artifactManifestRef:ref('manifest').optional()}).strict().superRefine((event,ctx)=>{
 if(['run.reserved','run.started','run.blocked','run.failed','run.completed','run.unknown','review.completed'].includes(event.type)&&event.sender.kind!=='controller')ctx.addIssue({code:'custom',message:'Only the authenticated controller may declare authoritative run/review state.'});
 if(event.type==='stop.confirmed'&&!['adapter','controller'].includes(event.sender.kind))ctx.addIssue({code:'custom',message:'Stop confirmation must come from the process owner.'});
 if(event.type==='usage.recorded'&&!['adapter','broker','controller'].includes(event.sender.kind))ctx.addIssue({code:'custom',message:'Only authenticated accounting services may record usage.'});
 if(event.type==='tool.completed'&&!['broker','controller'].includes(event.sender.kind))ctx.addIssue({code:'custom',message:'Only the enforcing tool broker may record completion.'});
 if(event.type==='stop.confirmed'&&!event.terminationEvidenceRef)ctx.addIssue({code:'custom',message:'Stop confirmation requires persisted process-tree evidence.'});
 if(event.type==='run.completed'&&(!event.terminationEvidenceRef||!event.artifactManifestRef))ctx.addIssue({code:'custom',message:'Completion requires verified termination and persisted artifact references.'});
});
export const EventAck=z.object({version:z.literal(1),ackId:key,eventId:key,runId:key,payloadDigest:hash,receiver:identity,status:z.enum(['applied','duplicate','rejected','gap']),appliedSequence:integer(),expectedSequence:z.number().int().positive(),reason:z.enum(['sequence_gap','conflicting_reuse','unauthorized','invalid_payload']).nullable()}).strict().superRefine((ack,ctx)=>{
 if(ack.expectedSequence!==ack.appliedSequence+1||(['applied','duplicate'].includes(ack.status)&&ack.appliedSequence<1)||(['applied','duplicate'].includes(ack.status)&&ack.reason!==null)||(ack.status==='gap'&&ack.reason!=='sequence_gap')||(ack.status==='rejected'&&ack.reason===null))ctx.addIssue({code:'custom',message:'Acknowledgments must reflect the durable high-water mark and explicit outcome.'});
});
const tool={...bound,requestId:key,grantRef:ref('capability'),policyRevision:z.number().int().positive()};
export const ToolRequest=z.discriminatedUnion('operation',[
 z.object({...tool,operation:z.literal('read_file'),fileId:hash,expectedDigest:hash}).strict(),
 z.object({...tool,operation:z.literal('apply_patch'),fileId:hash,expectedDigest:hash,patchRef:ref('patch')}).strict(),
 z.object({...tool,operation:z.literal('run_check'),checkId:key}).strict(),
]);
const toolResult={...bound,requestId:key,evidenceRef:ref('evidence')};
export const ToolResult=z.discriminatedUnion('outcome',[
 z.object({...toolResult,outcome:z.literal('succeeded'),operation:z.enum(['read_file','apply_patch','run_check']),resultRef:ref('tool'),beforeDigest:hash.optional(),afterDigest:hash.optional()}).strict().superRefine((r,ctx)=>{if(r.operation==='apply_patch'&&(!r.beforeDigest||!r.afterDigest))ctx.addIssue({code:'custom',message:'Patch results require before and after digests.'});}),
 z.object({...toolResult,outcome:z.literal('denied'),code:z.enum(['scope_denied','stale_digest','expired_grant','budget_exhausted','unavailable'])}).strict(),
 z.object({...toolResult,outcome:z.literal('failed'),code:z.enum(['check_failed','io_failed','invalid_patch'])}).strict(),
 z.object({...toolResult,outcome:z.literal('unknown'),code:z.enum(['termination_unconfirmed','delivery_unknown'])}).strict(),
]);
export const ArtifactManifest=z.object({version:z.literal(1),artifactId:key,projectId:entity,taskId:entity,parentTaskId:entity,producerRunId:key,kind:z.enum(['research_brief','change_set','qa_report','handoff']),inputManifestDigest:hash,taskRevision:hash,contentRef:ref('artifact'),digest:hash,bytes:integer(20971520),mediaType:z.enum(['text/markdown','application/json','text/x-diff']),state:z.literal('proposed')}).strict();
export const ReviewDecision=z.object({version:z.literal(1),projectId:entity,taskId:entity,artifactId:key,artifactDigest:hash,producerRunId:key,reviewerRunId:key,outcome:z.enum(['passed','changes_requested']),findingsRef:ref('artifact')}).strict().refine(r=>r.producerRunId!==r.reviewerRunId,'Separate QA must use a different run identity.');
const usage={version:z.literal(1),runId:key,parentTaskId:entity,sequence:z.number().int().positive(),elapsedMilliseconds:integer()};
export const UsageRecord=z.discriminatedUnion('kind',[
 z.object({...usage,kind:z.literal('reported'),tokens:integer().nullable(),costMicrousd:integer().nullable()}).strict(),
 z.object({...usage,kind:z.literal('measured'),tokens:integer(),costMicrousd:integer()}).strict(),
 z.object({...usage,kind:z.literal('estimated'),tokens:integer().nullable(),costMicrousd:integer().nullable()}).strict(),
 z.object({...usage,kind:z.literal('unknown'),reason:z.enum(['telemetry_unavailable','unconfirmed_outcome']),tokens:z.null(),costMicrousd:z.null()}).strict(),
]);
export type RunStartRecord=z.infer<typeof RunStart>;
export type RuntimeEvent=z.infer<typeof RunEvent>;
export type BrokerToolRequest=z.infer<typeof ToolRequest>;
