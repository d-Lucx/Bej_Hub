import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AdapterDescriptor,RunStart,RunEvent,EventAck,ToolRequest,ToolResult,ArtifactManifest,ReviewDecision,UsageRecord} from '../src/hogwarts/runtime-protocol.ts';
const hash='a'.repeat(64),id='sample-identity-001',projectId='1'.repeat(24),taskId='2'.repeat(24);
const start={version:1,runId:id,parentTaskId:taskId,taskId,projectId,requestId:'request-identity-001',agentId:'harry-worker-001',role:'development',profileRevision:hash,adapterId:'codex-local-v1',adapterDescriptorDigest:hash,approvalId:'approval-identity-001',approvalDigest:hash,taskRevision:hash,workspaceRef:`workspace:${hash}`,inputManifestRef:`manifest:${hash}`,briefRef:`brief:${hash}`,policyRevision:1,policy:{model:'selected-model',allowedPaths:['src/a.ts'],tools:['read_files'],maxMinutes:30,tokenBudget:1000,maxCostUsd:0},remaining:{milliseconds:1800000,tokens:1000,costMicrousd:0}};
test('run contract binds project/task/approval/revision and cannot exceed the remaining allocation',()=>{
 assert.equal(RunStart.safeParse(start).success,true);
 for(const remaining of [{...start.remaining,milliseconds:1800001},{...start.remaining,tokens:1001},{...start.remaining,costMicrousd:1}])assert.equal(RunStart.safeParse({...start,remaining}).success,false);
 assert.equal(RunStart.safeParse({...start,apiKey:'PRIVATE'}).success,false);
 assert.equal(RunStart.safeParse({...start,briefRef:'C:/private/note.md'}).success,false);
});
test('event envelopes carry refs, sequence and authenticated-actor declarations; agents cannot declare completion',()=>{
 const event={version:1,eventId:'event-identity-001',runId:id,taskId,projectId,sequence:1,at:'2026-11-16T18:00:00Z',correlationId:'correlation-identity-001',causationId:null,sender:{kind:'agent',id},recipient:{kind:'controller',id:'local-controller-001'},type:'artifact.proposed',payloadRef:`artifact:${hash}`};
 assert.equal(RunEvent.safeParse(event).success,true);
 assert.equal(RunEvent.safeParse({...event,type:'run.completed'}).success,false);
 assert.equal(RunEvent.safeParse({...event,rawOutput:'private note'}).success,false);
 assert.equal(RunEvent.safeParse({...event,sequence:0}).success,false);
 assert.equal(RunEvent.safeParse({...event,type:'usage.recorded'}).success,false);
 assert.equal(RunEvent.safeParse({...event,type:'tool.completed'}).success,false);
 assert.equal(RunEvent.safeParse({...event,type:'run.completed',sender:{kind:'controller',id},terminationEvidenceRef:`evidence:${hash}`,artifactManifestRef:`manifest:${hash}`}).success,true);
});
test('broker requests permit bounded read/patch/check operations and reject shell or arbitrary network payloads',()=>{
 const common={version:1,requestId:'request-identity-001',runId:id,taskId,projectId,grantRef:`capability:${hash}`,policyRevision:1};
 assert.equal(ToolRequest.safeParse({...common,operation:'read_file',fileId:hash,expectedDigest:hash}).success,true);
 assert.equal(ToolRequest.safeParse({...common,operation:'apply_patch',fileId:hash,expectedDigest:hash,patchRef:`patch:${hash}`}).success,true);
 assert.equal(ToolRequest.safeParse({...common,operation:'run_check',checkId:'registered-check-001'}).success,true);
 assert.equal(ToolRequest.safeParse({...common,operation:'exec',command:'powershell'}).success,false);
 assert.equal(ToolRequest.safeParse({...common,operation:'read_file',fileId:hash,expectedDigest:hash,url:'https://external.example'}).success,false);
});
test('artifact proposals are revision-bound and a different reviewer must assess the exact digest',()=>{
 const artifact={version:1,artifactId:'artifact-identity-001',projectId,taskId,parentTaskId:taskId,producerRunId:id,kind:'change_set',inputManifestDigest:hash,taskRevision:hash,contentRef:`artifact:${hash}`,digest:hash,bytes:120,mediaType:'text/x-diff',state:'proposed'};
 assert.equal(ArtifactManifest.safeParse(artifact).success,true);assert.equal(ArtifactManifest.safeParse({...artifact,state:'owner_approved'}).success,false);
 const review={version:1,projectId,taskId,artifactId:artifact.artifactId,artifactDigest:hash,producerRunId:id,reviewerRunId:'separate-reviewer-001',outcome:'passed',findingsRef:`artifact:${hash}`};
 assert.equal(ReviewDecision.safeParse(review).success,true);assert.equal(ReviewDecision.safeParse({...review,reviewerRunId:id}).success,false);
});
test('unknown telemetry is explicit and never represented as measured zero',()=>{
 const common={version:1,runId:id,parentTaskId:taskId,sequence:1,elapsedMilliseconds:100};
 assert.equal(UsageRecord.safeParse({...common,kind:'unknown',reason:'telemetry_unavailable',tokens:null,costMicrousd:null}).success,true);
 assert.equal(UsageRecord.safeParse({...common,kind:'unknown',reason:'telemetry_unavailable',tokens:0,costMicrousd:0}).success,false);
 assert.equal(UsageRecord.safeParse({...common,kind:'measured',tokens:12,costMicrousd:0}).success,true);
});
test('verified adapter declarations require every independent guarantee and evidence reference',()=>{
 const descriptor={version:1,adapterId:'codex-adapter-001',engine:'codex',adapterVersion:'1.0.0',status:'verified',authentication:'operator_verified',executable:{reference:`toolchain:${hash}`,version:'observed-version',digest:hash},guarantees:{filesystem:'verified',network:'verified',model:'verified',budget:'verified',termination:'verified'},probeEvidenceRef:`evidence:${hash}`,verifiedAt:'2026-11-16T18:00:00Z'};
 assert.equal(AdapterDescriptor.safeParse(descriptor).success,true);
 assert.equal(AdapterDescriptor.safeParse({...descriptor,probeEvidenceRef:null}).success,false);
 assert.equal(AdapterDescriptor.safeParse({...descriptor,guarantees:{...descriptor.guarantees,budget:'unverified'}}).success,false);
});
test('durable acknowledgments use explicit high-water marks and bounded rejection codes',()=>{
 const ack={version:1,ackId:'acknowledgment-001',eventId:'event-identity-001',runId:id,payloadDigest:hash,receiver:{kind:'controller',id:'local-controller-001'},status:'applied',appliedSequence:1,expectedSequence:2,reason:null};
 assert.equal(EventAck.safeParse(ack).success,true);
 assert.equal(EventAck.safeParse({...ack,status:'gap',reason:'sequence_gap'}).success,true);
 assert.equal(EventAck.safeParse({...ack,expectedSequence:1}).success,false);
 assert.equal(EventAck.safeParse({...ack,privateOutput:'note'}).success,false);
 assert.equal(EventAck.safeParse({...ack,status:'rejected',reason:null}).success,false);
 assert.equal(EventAck.safeParse({...ack,status:'duplicate',appliedSequence:0,expectedSequence:1}).success,false);
});
test('broker results separate success, denial and unknown outcomes without returning raw private output',()=>{
 const result={version:1,requestId:'request-identity-001',runId:id,taskId,projectId,operation:'apply_patch',outcome:'succeeded',resultRef:`tool:${hash}`,evidenceRef:`evidence:${hash}`,beforeDigest:hash,afterDigest:hash};
 assert.equal(ToolResult.safeParse(result).success,true);
 assert.equal(ToolResult.safeParse({...result,afterDigest:undefined}).success,false);
 assert.equal(ToolResult.safeParse({...result,rawOutput:'private content'}).success,false);
 assert.equal(ToolResult.safeParse({version:1,requestId:'request-identity-001',runId:id,taskId,projectId,outcome:'unknown',code:'termination_unconfirmed',evidenceRef:`evidence:${hash}`}).success,true);
});
