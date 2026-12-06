import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProjectHandlers } from '../src/hogwarts/project-handler.ts';
import { emptyProjects } from '../src/hogwarts/project-contracts.ts';
const payload={action:'create_project',name:'Hub',repository:'',expectedRevision:0};
function request(method='POST',body:unknown=payload,headers:Record<string,string>={}){return new Request('http://127.0.0.1:3000/api/hogwarts/projects',{method,headers:{host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000','content-type':'application/json','idempotency-key':'request-key-abcdef',...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});}
test('project reads and writes deny hosted, foreign origin and anonymous callers before storage',async()=>{
 let calls=0;const deps={read:async()=>{calls++;return emptyProjects();},save:async()=>{calls++;return {state:emptyProjects(),replayed:false};}};
 for(const method of ['GET','POST'] as const){
  assert.equal((await createProjectHandlers({...deps,localMode:()=>false,authorize:async()=>true})[method](request(method))).status,403);
  assert.equal((await createProjectHandlers({...deps,localMode:()=>true,authorize:async()=>false})[method](request(method))).status,401);
  assert.equal((await createProjectHandlers({...deps,localMode:()=>true,authorize:async()=>true})[method](request(method,payload,{origin:'https://foreign.example'}))).status,403);
 }assert.equal(calls,0);
});
test('project API bounds commands, rejects extra access fields and returns private state',async()=>{
 let calls=0;const handlers=createProjectHandlers({localMode:()=>true,authorize:async()=>true,read:async()=>emptyProjects(),save:async c=>{calls++;assert.equal(c.idempotencyKey,'request-key-abcdef');return {state:emptyProjects(),replayed:false};}});
 assert.equal((await handlers.POST(request('POST',{...payload,shell:true}))).status,400);
 assert.equal((await handlers.POST(request('POST','x'.repeat(17000)))).status,413);
 assert.equal((await handlers.POST(request('POST',payload,{'content-type':'text/plain'}))).status,415);
 assert.equal((await handlers.POST(request('POST',null))).status,400);
 const result=await handlers.POST(request());assert.equal(result.status,200);assert.match(result.headers.get('cache-control')!,/no-store/);assert.equal(calls,1);
 assert.deepEqual(await (await handlers.GET(request('GET'))).json(),{state:emptyProjects()});
});
test('unexpected project storage failures are sanitized',async()=>{
 const handlers=createProjectHandlers({localMode:()=>true,authorize:async()=>true,read:async()=>{throw new Error('PRIVATE PATH');}});
 const result=await handlers.GET(request('GET'));assert.equal(result.status,503);assert(!(await result.text()).includes('PRIVATE PATH'));
});

test('owner outcome commands retain local authorization and reject forged history fields',async()=>{
 const outcome={action:'set_task_work',projectId:'111111111111111111111111',taskId:'222222222222222222222222',workState:'completed',note:'Owner checked the result',expectedRevision:2};
 let calls=0;
 const save=async()=>{calls++;return {state:emptyProjects(),replayed:false};};
 for(const deps of [{localMode:()=>false,authorize:async()=>true},{localMode:()=>true,authorize:async()=>false}]){
  assert.notEqual((await createProjectHandlers({...deps,save}).POST(request('POST',outcome))).status,200);
 }
 const handlers=createProjectHandlers({localMode:()=>true,authorize:async()=>true,save});
 assert.equal((await handlers.POST(request('POST',outcome,{origin:'https://foreign.example'}))).status,403);
 assert.equal((await handlers.POST(request('POST',{...outcome,actor:'agent',recordedAt:'forged'}))).status,400);
 assert.equal(calls,0);
 assert.equal((await handlers.POST(request('POST',outcome))).status,200);
 assert.equal(calls,1);
});
