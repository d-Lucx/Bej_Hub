import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAssignmentHandler } from '../src/hogwarts/assignment-handler.js';
import { AssignmentError } from '../src/hogwarts/assignments.js';
const payload={date:'2026-11-16',snapshotVersion:'version',secretaryInstanceId:'instance',taskId:'task',sourceIdentity:'source',assignee:'harry',expectedVersion:0};
function request(body:unknown=payload,headers:Record<string,string>={}){return new Request('http://127.0.0.1:3000/api/hogwarts/assignments',{method:'POST',headers:{host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000','content-type':'application/json','idempotency-key':'request-unique-key-001',...headers},body:JSON.stringify(body)});}
test('assignment mutation rejects remote, anonymous and foreign-origin requests before saving',async()=>{
 let calls=0;const save=async()=>{calls++;return {};};
 assert.equal((await createAssignmentHandler({localMode:()=>false,authorize:async()=>true,save})(request())).status,403);
 assert.equal((await createAssignmentHandler({localMode:()=>true,authorize:async()=>false,save})(request())).status,401);
 assert.equal((await createAssignmentHandler({localMode:()=>true,authorize:async()=>true,save})(request(payload,{origin:'https://evil.example'}))).status,403);
 assert.equal(calls,0);
});
test('assignment mutation bounds input, rejects arbitrary roles/fields and returns no-store responses',async()=>{
 let calls=0;const handler=createAssignmentHandler({localMode:()=>true,authorize:async()=>true,save:async command=>{calls++;assert.equal(command.idempotencyKey,'request-unique-key-001');return {saved:true};}});
 assert.equal((await handler(request({...payload,assignee:'administrator'}))).status,400);
 assert.equal((await handler(request({...payload,tool:'shell'}))).status,400);
 assert.equal((await handler(request(null))).status,400);
 assert.equal((await handler(request('x'.repeat(5000)))).status,413);
 const result=await handler(request());assert.equal(result.status,200);assert.match(result.headers.get('cache-control')!,/no-store/);assert.deepEqual(await result.json(),{saved:true});assert.equal(calls,1);
});
test('assignment conflicts return409 and unexpected storage failures do not leak private details',async()=>{
 const conflict=createAssignmentHandler({localMode:()=>true,authorize:async()=>true,save:async()=>{throw new AssignmentError('The assignment changed.');}});
 assert.equal((await conflict(request())).status,409);
 const failure=createAssignmentHandler({localMode:()=>true,authorize:async()=>true,save:async()=>{throw new Error('PRIVATE STORAGE INPUT');}});
 const result=await failure(request());assert.equal(result.status,503);assert(!(await result.text()).includes('PRIVATE STORAGE INPUT'));
});
