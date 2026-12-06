import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {buildPilotReview,PILOT_FILES,pilotTask,suggestedPilotModel,pilotReviewMarkdown} from '../src/hogwarts/pilot-review.ts';
import {createPilotReviewHandlers} from '../src/hogwarts/pilot-review-handler.ts';
import {syntheticPilotReview} from '../src/hogwarts/pilot-review-contracts.ts';
import type {ProjectState} from '../src/hogwarts/project-contracts.ts';
async function fixture(run:(f:{repository:string;vault:string;state:ProjectState})=>Promise<void>){
 const root=await mkdtemp(join(tmpdir(),'bej-pilot-review-'));
 try{const repository=join(root,'repo'),vault=join(root,'vault');await mkdir(vault);for(const file of PILOT_FILES){await mkdir(dirname(join(repository,file)),{recursive:true});await writeFile(join(repository,file),'// synthetic selected source\n');}
 const state:ProjectState={version:1,revision:4,projects:[{id:'1'.repeat(24),name:'Pilot project',repository,memoryScope:'project-only',tasks:[]}]};await run({repository,vault,state});
 }finally{await rm(root,{recursive:true,force:true});}
}
test('pilot draft binds exact current source and model without creating a task or approval',()=>fixture(async f=>{
 const original=JSON.stringify(f.state),options={state:f.state,repository:f.repository,vaultRoots:[f.vault],model:{model:'test-model',source:'environment' as const}};
 const first=await buildPilotReview(options),again=await buildPilotReview({...options,now:()=>new Date('2026-11-18T00:00:00Z')});
 assert.equal(first.digest,again.digest);assert.equal(first.task.saved,false);assert.deepEqual(first.files.map(v=>v.path),[...PILOT_FILES].sort());assert.deepEqual(first.policy.tools,['read_files']);assert.equal(first.policy.budgetControl?.hardStop,false);assert.equal(first.policy.budgetControl?.limits?.time,false);
 assert.equal(JSON.stringify(f.state),original);assert.deepEqual((await readdir(f.repository)).sort(),['app','src','tests']);assert.doesNotMatch(JSON.stringify(first),/synthetic selected source|bej-pilot-review-/);assert.deepEqual(first.effects,{agentsStarted:false,credentialsCopied:false,approvalGranted:false});
 assert.match(pilotReviewMarkdown(first),/Time limit unset/);
 await writeFile(join(f.repository,PILOT_FILES[0]),'// changed\n');assert.notEqual((await buildPilotReview(options)).digest,first.digest);
 assert.notEqual((await buildPilotReview({...options,model:{model:'different-model',source:'environment'}})).digest,(await buildPilotReview(options)).digest);
}));
test('model suggestion reads only simple root config and explicit environment without asserting account access',async()=>{
 const root=await mkdtemp(join(tmpdir(),'bej-model-suggestion-')),previousHome=process.env.CODEX_HOME,previousModel=process.env.BEJ_HOGWARTS_CODEX_MODEL;
 try{
  process.env.CODEX_HOME=root;delete process.env.BEJ_HOGWARTS_CODEX_MODEL;
  await writeFile(join(root,'config.toml'),'model = "configured-model"\n[profiles.other]\nmodel = "profile-model"\n');assert.deepEqual(await suggestedPilotModel(),{model:'configured-model',source:'cli-config'});
  await writeFile(join(root,'config.toml'),'[profiles.other]\nmodel = "profile-model"\n');assert.deepEqual(await suggestedPilotModel(),{model:'codex',source:'unconfigured'});
  process.env.BEJ_HOGWARTS_CODEX_MODEL='explicit-model';assert.deepEqual(await suggestedPilotModel(),{model:'explicit-model',source:'environment'});
  process.env.BEJ_HOGWARTS_CODEX_MODEL='../bad model';await assert.rejects(suggestedPilotModel());
 }finally{
  if(previousHome===undefined)delete process.env.CODEX_HOME;else process.env.CODEX_HOME=previousHome;
  if(previousModel===undefined)delete process.env.BEJ_HOGWARTS_CODEX_MODEL;else process.env.BEJ_HOGWARTS_CODEX_MODEL=previousModel;
  await rm(root,{recursive:true,force:true});
 }
});
test('queue pilot draft seals only the queue review, intent and heartbeat sources',()=>fixture(async f=>{
 const files=['src/hogwarts/queue-intents.ts','src/hogwarts/queue-review.ts','src/hogwarts/worker-heartbeat.ts'];
 for(const file of files){await mkdir(dirname(join(f.repository,file)),{recursive:true});await writeFile(join(f.repository,file),'// fixture');}
 const review=await buildPilotReview({state:f.state,repository:f.repository,vaultRoots:[f.vault],model:{model:'gpt-6.2-sol',source:'environment'},purpose:'queue-intent'});
 assert.deepEqual(review.files.map(file=>file.path),files);
 assert.equal(review.task.saved,false);
 assert.equal(review.policy.model,'gpt-6.2-sol');
 assert.deepEqual(review.policy.tools,['read_files']);
 assert.equal(review.gates.find(gate=>gate.id==='scope')?.status,'pending');
 assert.deepEqual(review.effects,{agentsStarted:false,credentialsCopied:false,approvalGranted:false});
 assert.equal(f.state.projects[0].tasks.length,0);
}));

test('emergency-stop-live scope binds operator, stop, and admission files',()=>fixture(async f=>{
 const files=['src/hogwarts/operator-handler.ts','src/hogwarts/worker-stop.ts','src/hogwarts/worker-admission.ts'];
 for(const file of files){await mkdir(dirname(join(f.repository,file)),{recursive:true});await writeFile(join(f.repository,file),'// fixture');}
 const review=await buildPilotReview({state:f.state,repository:f.repository,vaultRoots:[f.vault],model:{model:'gpt-6.2-sol',source:'environment'},purpose:'emergency-stop-live'});
 assert.deepEqual(review.files.map(file=>file.path).sort(),[...files].sort());
 assert.equal(review.task.title,'Emergency stop cancellation · native live acceptance');
}));
test('draft refuses foreign projects, ambiguous repositories, vault overlap and a conflicting saved task',()=>fixture(async f=>{
 const options={state:f.state,repository:f.repository,vaultRoots:[f.vault],model:{model:'test-model',source:'environment' as const}};
 await assert.rejects(buildPilotReview({...options,projectId:'2'.repeat(24)}));
 await assert.rejects(buildPilotReview({...options,state:{...f.state,projects:[...f.state.projects,{...f.state.projects[0],id:'2'.repeat(24)}]}}));
 await assert.rejects(buildPilotReview({...options,vaultRoots:[f.repository]}));
 const task=pilotTask(f.state.projects[0].id);f.state.projects[0].tasks.push({...task,title:'Unrelated existing work'});await assert.rejects(buildPilotReview(options));
}));
test('private draft GET rejects foreign/hosted/anonymous and all query input beyond one project id before reading',async()=>{
 let reads=0,auth=0;const handler=createPilotReviewHandlers({localMode:()=>true,authorize:async()=>{auth++;return true;},build:async()=>{reads++;return syntheticPilotReview();}});
 const req=(url='http://localhost:3000/api/hogwarts/pilot-review',headers:Record<string,string>={})=>new Request(url,{headers:{host:'localhost:3000',...headers}});
 for(const url of ['?path=.env','?projectId=x','?projectId='+'1'.repeat(24)+'&projectId='+'2'.repeat(24)])assert.equal((await handler.GET(req('http://localhost:3000/api/hogwarts/pilot-review'+url))).status,400);
 assert.equal((await handler.GET(req(undefined,{origin:'http://evil.test'}))).status,403);assert.equal(reads,0);
 assert.equal((await createPilotReviewHandlers({localMode:()=>false}).GET(req())).status,403);
 assert.equal((await createPilotReviewHandlers({authorize:async()=>false,localMode:()=>true}).GET(req())).status,401);
 const response=await handler.GET(req());assert.equal(response.status,200);assert.match(response.headers.get('cache-control')??'',/no-store/);assert.equal(reads,1);assert.ok(auth>=2);assert.deepEqual(Object.keys(handler),['GET']);
 let checks=0;const expired=createPilotReviewHandlers({localMode:()=>true,authorize:async()=>++checks===1,build:async()=>syntheticPilotReview()});assert.equal((await expired.GET(req())).status,401);
 const broken=createPilotReviewHandlers({localMode:()=>true,authorize:async()=>true,build:async()=>{throw Error('C:\\private\\secret');}});assert.doesNotMatch(await (await broken.GET(req())).text(),/private|secret/);
});
