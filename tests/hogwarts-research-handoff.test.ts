import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createResearchHandoffHandler} from '../src/hogwarts/research-handoff.ts';
import type {LedgerState} from '../src/hogwarts/run-ledger-contracts.ts';
import {emptyProjects} from '../src/hogwarts/project-contracts.ts';
import type {prepareSealedDevelopmentScope} from '../src/hogwarts/development-scope.ts';
import {pilotTask,workerInspectionTask} from '../src/hogwarts/pilot-review.ts';

const projectId='1'.repeat(24),other='2'.repeat(24),runId='research-'+'3'.repeat(32);
const manifestRef='manifest:'+'4'.repeat(64);
const started={projectId,runId,taskId:pilotTask(projectId).id,role:'research',inputManifestRef:'manifest:'+'5'.repeat(64),taskRevision:'6'.repeat(64)};
function request(query='?projectId='+projectId,headers:HeadersInit={host:'127.0.0.1:3000'},method='GET'){
 return new Request('http://127.0.0.1:3000/api/hogwarts/research-handoff'+query,{headers,method});
}

test('research handoff only reads a completed run belonging to the selected project',async()=>{
 let reads=0;
 const record={start:started,state:'completed',artifactManifestRef:manifestRef,terminationEvidenceRef:'evidence:'+'7'.repeat(64)};
 const handler=createResearchHandoffHandler({
  local:()=>true,authorize:async()=>true,hasProject:async()=>true,
  readLedger:async()=>({outbox:[],runs:[record,{...record,start:{...started,runId:'research-'+'8'.repeat(32)},state:'unknown'}]} as unknown as LedgerState),
  readBrief:async(run,reference)=>{
   reads++;
   assert.equal(run.runId,runId);assert.equal(reference,manifestRef);
   return {digest:'9'.repeat(64),content:'<script>sample research text</script>'};
  }
 });
 for(const query of ['','?projectId='+projectId+'&file=secret','?projectId='+projectId+'&projectId='+projectId]){
  assert.equal((await handler(request(query))).status,400);
 }
 assert.equal((await handler(request('?projectId='+other+'&runId='+runId))).status,404);
 assert.equal((await handler(request('?projectId='+projectId+'&runId=research-'+'8'.repeat(32)))).status,404);
 assert.equal(reads,0);
 const result=await handler(request());
 assert.equal(result.status,200);assert.match(result.headers.get('cache-control')??'',/private.*no-store/);
 const {handoff}=await result.json();
 assert.equal(handoff.projectId,projectId);assert.equal(handoff.runId,runId);
 assert.equal(handoff.artifactManifestRef,manifestRef);assert.equal(handoff.content,'<script>sample research text</script>');
 assert.equal(reads,1);
});

test('development projection requires an exact completed run and omits brief text',async()=>{
 const record={start:started,state:'completed',artifactManifestRef:manifestRef,terminationEvidenceRef:'evidence:'+'7'.repeat(64)};
 const handler=createResearchHandoffHandler({
  local:()=>true,authorize:async()=>true,hasProject:async()=>true,
  readLedger:async()=>({outbox:[],runs:[record]} as unknown as LedgerState),
  readBrief:async()=>({digest:'9'.repeat(64),content:'private research body'}),
  buildDevelopmentReview:async source=>{
   assert.equal(source.run.runId,runId);
   assert.equal(source.artifactManifestRef,manifestRef);
   return {kind:'development_input_review',projectId,readyToRun:false} as Awaited<ReturnType<typeof import('../src/hogwarts/development-review.ts').buildDevelopmentReview>>;
  }
 });
 assert.equal((await handler(request('?projectId='+projectId+'&view=development'))).status,400);
 const result=await handler(request('?projectId='+projectId+'&runId='+runId+'&view=development'));
 assert.equal(result.status,200);
 const body=await result.json();
 assert.equal(body.review.readyToRun,false);
 assert.doesNotMatch(JSON.stringify(body),/private research body/);
});

test('the archive lists both completed Research runs while Development stays tied to the filter pilot',async()=>{
 const workerRunId='research-'+'a'.repeat(32);
 const pilot={start:started,state:'completed',artifactManifestRef:manifestRef,terminationEvidenceRef:'evidence:'+'7'.repeat(64)};
 const worker={...pilot,start:{...started,runId:workerRunId,taskId:workerInspectionTask().id}};
 const foreign={...pilot,start:{...started,projectId:other,runId:'research-'+'b'.repeat(32)}};
 const recovered={...worker,state:'recovered',start:{...worker.start,runId:'research-'+'c'.repeat(32)}};
 const readRuns:string[]=[];
 const handler=createResearchHandoffHandler({
  local:()=>true,authorize:async()=>true,hasProject:async()=>true,
  readLedger:async()=>({outbox:[],runs:[pilot,worker,foreign,recovered]} as unknown as LedgerState),
  readBrief:async run=>{readRuns.push(run.runId);return {digest:'9'.repeat(64),content:'selected brief only'};}
 });
 const latest=await (await handler(request())).json();
 assert.equal(latest.handoff.runId,workerRunId);
 assert.deepEqual(latest.runs.map(({runId,developmentAvailable}: {runId:string;developmentAvailable:boolean})=>[runId,developmentAvailable]),[[workerRunId,false],[runId,true]]);
 const older=await (await handler(request('?projectId='+projectId+'&runId='+runId))).json();
 assert.equal(older.handoff.runId,runId);
 for(const view of ['development','development-scope']){
  assert.equal((await handler(request('?projectId='+projectId+'&runId='+workerRunId+'&view='+view))).status,404);
 }
 assert.deepEqual(readRuns,[workerRunId,runId]);
});

test('handoff refuses unauthenticated, remote and expired sessions without returning content',async()=>{
 const record={start:started,state:'completed',artifactManifestRef:manifestRef,terminationEvidenceRef:'evidence:'+'7'.repeat(64)};
 let reads=0;
 const deps={local:()=>true,authorize:async()=>false,hasProject:async()=>true,
  readLedger:async()=>({outbox:[],runs:[record]} as unknown as LedgerState),
  readBrief:async()=>{reads++;return {digest:'9'.repeat(64),content:'private sample'};}};
 assert.equal((await createResearchHandoffHandler(deps)(request())).status,401);
 assert.equal((await createResearchHandoffHandler({...deps,local:()=>false})(request())).status,403);
 assert.equal((await createResearchHandoffHandler(deps)(request(undefined,{host:'public.example'}))).status,403);
 assert.equal((await createResearchHandoffHandler(deps)(request(undefined,undefined,'POST'))).status,405);
 assert.equal(reads,0);
 let checks=0;
 const result=await createResearchHandoffHandler({...deps,authorize:async()=>++checks<=2})(request());
 assert.equal(result.status,401);assert.doesNotMatch(await result.text(),/private sample/);
 assert.equal(reads,1);
});

test('a revoked owner receives a reconnect response even when the private read aborts',async()=>{
 const record={start:started,state:'completed',artifactManifestRef:manifestRef,terminationEvidenceRef:'evidence:'+'7'.repeat(64)};
 let owner=true,expire=true;
 const handler=createResearchHandoffHandler({
  local:()=>true,authorize:async()=>owner,hasProject:async()=>true,
  readLedger:async()=>({outbox:[],runs:[record]} as unknown as LedgerState),
  readBrief:async()=>{
   if(expire)owner=false;
   throw new Error('Private storage detail');
  }
 });
 const denied=await handler(request('?projectId='+projectId+'&runId='+runId+'&view=development'));
 assert.equal(denied.status,401);
 assert.match(denied.headers.get('cache-control')??'',/private.*no-store/);
 assert.deepEqual(await denied.json(),{error:'Reconnect your local owner session to review the research brief.'});
 owner=true;expire=false;
 const unavailable=await handler(request());
 assert.equal(unavailable.status,503);
 assert.doesNotMatch(await unavailable.text(),/Private storage detail/);
});

test('exact Development scope preview rechecks the owner and uses the bound research handoff',async()=>{
 const record={start:{...started,policy:{model:'fixture-model'}},state:'completed',artifactManifestRef:manifestRef,terminationEvidenceRef:'evidence:'+'7'.repeat(64)};
 const query='?projectId='+projectId+'&runId='+runId+'&view=development-scope';
 let owner=true,previews=0,expire=false;
 const handler=createResearchHandoffHandler({
  local:()=>true,authorize:async()=>owner,hasProject:async()=>true,
  readLedger:async()=>({outbox:[],runs:[record]} as unknown as LedgerState),
  readBrief:async()=>({digest:'9'.repeat(64),content:'private research body'}),
  buildDevelopmentReview:async()=>({projectId,readyToRun:false} as never),
  loadProjects:async()=>emptyProjects(),
  prepareDevelopmentScope:async(_state,config)=>{
   previews++;assert.equal(config.source.projectId,projectId);
   if(expire)owner=false;
   return {digest:'a'.repeat(64),readyToRun:false} as Awaited<ReturnType<typeof prepareSealedDevelopmentScope>>;
  }
 });
 assert.equal((await handler(request('?projectId='+projectId+'&view=development-scope'))).status,400);
 const result=await handler(request(query));
 assert.equal(result.status,200);assert.match(result.headers.get('cache-control')??'',/no-store/);
 const text=await result.text();assert.equal(JSON.parse(text).scope.readyToRun,false);assert.doesNotMatch(text,/private research body/);
 expire=true;
 assert.equal((await handler(request(query))).status,401);
 assert.equal(previews,2);
});
