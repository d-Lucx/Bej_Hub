import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir,writeFile,readFile,mkdir,symlink,link} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {createExecutionArtifactStore} from '../src/hogwarts/execution-artifact-store.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
const sha=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
const database=(directory:string)=>{const path=join(directory,'artifacts.sqlite');assert.ok(existsSync(path),'durable artifact database must exist');return new DatabaseSync(path);};
const run=()=>RunStart.parse({version:1,runId:'artifact-run-001',requestId:'artifact-request-001',agentId:'artifact-agent-001',role:'research',projectId:'1'.repeat(24),taskId:'2'.repeat(24),parentTaskId:'2'.repeat(24),profileRevision:'3'.repeat(64),adapterId:'artifact-adapter-001',adapterDescriptorDigest:'4'.repeat(64),approvalId:'artifact-approval-001',approvalDigest:'5'.repeat(64),taskRevision:'6'.repeat(64),workspaceRef:'workspace:'+'7'.repeat(64),inputManifestRef:'manifest:'+'8'.repeat(64),briefRef:'brief:'+'9'.repeat(64),policyRevision:1,policy:{model:'codex',allowedPaths:['a.ts'],tools:['read_files'],maxMinutes:6,tokenBudget:100,maxCostUsd:0,budgetControl:{mode:'observational',hardStop:false}},remaining:{milliseconds:360000,tokens:100,costMicrousd:0},delegationDepth:0,maxOutputBytes:2097152});
const session={processId:1234,threadId:'thread-one',turnId:null,executableDigest:'a'.repeat(64),configurationDigest:'b'.repeat(64)};
async function fixture(fn:(directory:string)=>Promise<void>){const base=await mkdtemp(join(tmpdir(),'hw-artifacts-'));try{await fn(join(base,'store'));}finally{await rm(base,{recursive:true,force:true});}}

test('research artifacts publish bytes before proposed scoped manifests and read back with authorization',()=>fixture(async directory=>{
 const store=createExecutionArtifactStore({run:run(),directory,authorize:async()=>true});const saved=await store.publishResearch('Cited findings');
 assert.match(saved.reference,/^manifest:[a-f0-9]{64}$/);assert.equal(saved.manifest.state,'proposed');assert.equal(saved.manifest.producerRunId,run().runId);
 assert.equal((await store.readResearch(saved.reference)).content.toString(),'Cited findings');assert.equal((await store.publishResearch('Cited findings')).reference,saved.reference);
 const other=run();other.runId='artifact-other-run';await assert.rejects(createExecutionArtifactStore({run:other,directory,authorize:async()=>true}).readResearch(saved.reference),/refused|scope/i);
 const changed=run();changed.approvalDigest='f'.repeat(64);await assert.rejects(createExecutionArtifactStore({run:changed,directory,authorize:async()=>true}).readResearch(saved.reference),/refused|scope/i);
}));
test('denied publication creates no store, and revocation returns no private reference',()=>fixture(async directory=>{
 await assert.rejects(createExecutionArtifactStore({run:run(),directory,authorize:async()=>false}).publishResearch('private'),/refused|authority/i);await assert.rejects(readdir(directory),/ENOENT/);
 let checks=0;await assert.rejects(createExecutionArtifactStore({run:run(),directory,authorize:async()=>++checks===1}).publishResearch('retained private orphan'),/refused|authority/i);
 assert.ok((await readdir(directory)).length>0);
}));
test('session, termination and read-result receipts bind exact run and reject conflicting retries',()=>fixture(async directory=>{
 const store=createExecutionArtifactStore({run:run(),directory,authorize:async()=>true});const sessionRef=await store.publishSession(session);assert.match(sessionRef,/^evidence:/);
 const request={sessionRef,requestId:'artifact-tool-call-001',fileId:'c'.repeat(64),digest:sha('selected'),content:Buffer.from('selected')};
 const result=await store.publishReadResult(request);assert.deepEqual(await store.publishReadResult(request),result);
 await assert.rejects(store.publishReadResult({...request,digest:sha('changed'),content:Buffer.from('changed')}),/refused|conflict/i);
 await assert.rejects(store.publishReadResult({...request,requestId:'artifact-tool-call-002',content:Buffer.from('mismatch')}),/refused|digest/i);
 const termination={sessionRef,confirmed:true as const,activeProcesses:0 as const,reason:'exit' as const,exitCode:0};
 const terminationRef=await store.publishTermination(termination);assert.match(terminationRef,/^evidence:/);
 assert.deepEqual(await store.readTermination(terminationRef,sessionRef),{termination,session});
 const otherSession=await store.publishSession({...session,threadId:'different-thread'});
 await assert.rejects(store.readTermination(terminationRef,otherSession),/refused/i);
 await assert.rejects(store.readTermination(sessionRef,sessionRef),/refused/i);
 const other=run();other.runId='artifact-other-run';await assert.rejects(createExecutionArtifactStore({run:other,directory,authorize:async()=>true}).publishTermination({sessionRef,confirmed:true,activeProcesses:0,reason:'exit',exitCode:0}),/refused|scope/i);
}));
test('corrupt content and linked storage cannot become valid artifact evidence',()=>fixture(async directory=>{
 const store=createExecutionArtifactStore({run:run(),directory,authorize:async()=>true});const saved=await store.publishResearch('findings');
 const db=database(directory);db.prepare('UPDATE objects SET payload=? WHERE reference=?').run(Buffer.from('corrupt'),saved.manifest.contentRef);db.close();await assert.rejects(store.readResearch(saved.reference),/refused|integrity/i);
 const outside=join(directory,'..','outside');await mkdir(outside);const alias=join(directory,'..','alias');await symlink(outside,alias,'junction');await assert.rejects(createExecutionArtifactStore({run:run(),directory:alias,authorize:async()=>true}).publishResearch('no alias'),/refused|unsafe/i);
}));
test('committed research and read receipts refuse missing dependencies instead of repairing them',()=>fixture(async directory=>{
 const store=createExecutionArtifactStore({run:run(),directory,authorize:async()=>true});const saved=await store.publishResearch('committed body');
 let db=database(directory);db.prepare('DELETE FROM objects WHERE reference=?').run(saved.manifest.contentRef);db.close();
 await assert.rejects(store.publishResearch('committed body'),/refused|recovery/i);
 db=database(directory);assert.equal((db.prepare('SELECT COUNT(*) AS n FROM objects WHERE reference=?').get(saved.manifest.contentRef) as any).n,0);db.close();
 const sessionRef=await store.publishSession(session),request={sessionRef,requestId:'committed-request-01',fileId:'d'.repeat(64),digest:sha('read'),content:Buffer.from('read')};
 const receipt=await store.publishReadResult(request);db=database(directory);db.prepare('DELETE FROM objects WHERE reference=?').run(receipt.evidenceRef);db.close();
 await assert.rejects(store.publishReadResult(request),/refused|recovery/i);
}));
test('a transaction failure publishes neither partial bytes nor a committed manifest',()=>fixture(async directory=>{
 const store=createExecutionArtifactStore({run:run(),directory,authorize:async()=>true});await store.publishSession(session);
 let db=database(directory);const before=(db.prepare('SELECT COUNT(*) AS n FROM objects').get() as any).n;
 db.exec("CREATE TRIGGER stop_publish BEFORE INSERT ON publications BEGIN SELECT RAISE(ABORT,'synthetic transaction interruption'); END");db.close();
 await assert.rejects(store.publishResearch('must roll back'),/refused/i);db=database(directory);
 assert.equal((db.prepare('SELECT COUNT(*) AS n FROM objects').get() as any).n,before);db.exec('DROP TRIGGER stop_publish');db.close();
 assert.equal((await store.readResearch((await store.publishResearch('must roll back')).reference)).content.toString(),'must roll back');
}));

test('hard-linked databases and final read revocation fail closed',()=>fixture(async directory=>{
 const store=createExecutionArtifactStore({run:run(),directory,authorize:async()=>true});const saved=await store.publishResearch('private findings');
 let calls=0;const revoked=createExecutionArtifactStore({run:run(),directory,authorize:async()=>++calls===1});await assert.rejects(revoked.readResearch(saved.reference),/refused/i);
 await link(join(directory,'artifacts.sqlite'),join(directory,'..','database-alias'));
 await assert.rejects(store.readResearch(saved.reference),/refused/i);
}));

test('research publication enforces the immutable run output cap',()=>fixture(async directory=>{
 const bounded=run();bounded.maxOutputBytes=4;const store=createExecutionArtifactStore({run:bounded,directory,authorize:async()=>true});
 await assert.rejects(store.publishResearch('oversized'),/refused/i);
 assert.equal((await store.readResearch((await store.publishResearch('okay')).reference)).content.toString(),'okay');
}));

test('development change sets bind the patch, check logs and confirmed native session',()=>fixture(async directory=>{
 const development=run();development.role='development';development.policy.tools.push('edit_files','run_tests');
 const store=createExecutionArtifactStore({run:development,directory,authorize:async()=>true});
 const sessionRef=await store.publishSession(session);
 const terminationRef=await store.publishTermination({sessionRef,confirmed:true,activeProcesses:0,reason:'exit',exitCode:0});
 const stdout=Buffer.from('synthetic tests passed'),stderr=Buffer.alloc(0),digest='c'.repeat(64);
 const evidence={version:1,checkId:'attention-focused-tests',candidateRef:'change-workspace:'+digest,
  registrationRef:'check-registration:'+digest,completion:{confirmed:true,activeProcesses:0,reason:'exit',exitCode:0},
  outcome:'passed',limitExceeded:false,outputBytes:stdout.length,stdoutDigest:sha(stdout),stderrDigest:sha(stderr)};
 const change={sessionRef,terminationRef,summary:'Reproduced the filter',patchRefs:['patch:'+digest],
  check:{evidence,evidenceDigest:ledgerDigest(evidence),stdout,stderr}};
 await assert.rejects(store.publishChangeSet({...change,terminationRef:sessionRef}),/refused/);
 await assert.rejects(store.publishChangeSet({...change,check:{...change.check,stdout:Buffer.from('altered')}}),/refused/);
 const saved=await store.publishChangeSet(change);
 assert.equal(saved.manifest.kind,'change_set');
 assert.deepEqual(await store.publishChangeSet(change),saved);
 const read=await store.readChangeSet(saved.reference);
 assert.deepEqual(read.changeSet.patchRefs,change.patchRefs);
 assert.equal(Buffer.from(read.changeSet.check.stdoutBase64,'base64').toString(),stdout.toString());
 const otherRun=run();otherRun.role='development';otherRun.runId='other-development-run';
 await assert.rejects(createExecutionArtifactStore({run:otherRun,directory,authorize:async()=>true}).readChangeSet(saved.reference),/refused/);
 const qa=run();qa.role='qa';qa.runId='artifact-reviewer-001';qa.taskId='9'.repeat(24);qa.parentTaskId=qa.taskId;
 qa.policy.tools.push('run_tests');
 const reviewer=createExecutionArtifactStore({run:qa,directory,authorize:async()=>true});
 const reviewerSession=await reviewer.publishSession({...session,threadId:'qa-fresh-session'});
 const reviewerTermination=await reviewer.publishTermination({sessionRef:reviewerSession,confirmed:true,activeProcesses:0,reason:'exit',exitCode:0});
 const source={runId:development.runId,manifestRef:saved.reference,changeDigest:saved.manifest.digest,
  candidateRef:evidence.candidateRef,registrationRef:evidence.registrationRef};
 const checkEvidenceRef=await reviewer.publishQaCheck({development:source,sessionRef:reviewerSession,check:change.check});
 assert.match(checkEvidenceRef,/^evidence:/);
 assert.equal((await reviewer.readQaCheck(checkEvidenceRef)).check.evidenceDigest,change.check.evidenceDigest);
 assert.equal((await reviewer.findQaCheck(reviewerSession))?.reference,checkEvidenceRef);
 assert.equal(await reviewer.publishQaCheck({development:source,sessionRef:reviewerSession,check:change.check}),checkEvidenceRef);
 const conflictingLog=Buffer.from('different check output');
 const conflictingEvidence={...evidence,outputBytes:conflictingLog.length,stdoutDigest:sha(conflictingLog)};
 await assert.rejects(reviewer.publishQaCheck({development:source,sessionRef:reviewerSession,check:{
  evidence:conflictingEvidence,evidenceDigest:ledgerDigest(conflictingEvidence),stdout:conflictingLog,stderr}}),/refused/i);
 await assert.rejects(store.readQaCheck(checkEvidenceRef),/refused/i);
 const report={development:source,sessionRef:reviewerSession,terminationRef:reviewerTermination,
  assessment:{summary:'Reviewed the filter',defects:[],untested:['Browser focus']},checkEvidenceRef};
 await assert.rejects(reviewer.publishQaReport({...report,checkEvidenceRef:reviewerSession}),/refused/i);
 await assert.rejects(reviewer.publishQaReport({...report,sessionRef}),/refused/i);
 await assert.rejects(reviewer.publishQaReport({...report,development:{...report.development,changeDigest:'0'.repeat(64)}}),/refused/i);
 const qaArtifact=await reviewer.publishQaReport(report);
 assert.equal(qaArtifact.manifest.kind,'qa_report');
 const qaReport=(await reviewer.readQaReport(qaArtifact.reference)).report;
 assert.equal(qaReport.verdict,'changes_requested');
 assert.equal(qaReport.checkEvidenceRef,checkEvidenceRef);
 await assert.rejects(store.readQaReport(qaArtifact.reference),/refused/i);
}));
