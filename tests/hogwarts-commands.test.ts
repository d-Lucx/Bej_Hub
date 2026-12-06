import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSecretaryCommand, createSecretaryCommandHandler } from '../src/hogwarts/secretary-commands.js';
const command={action:'rebuild_plan' as const,date:'2026-11-16',planId:'plan',snapshotVersion:'version',targetDate:'2026-11-17',capacity:120};
const key='synthetic-request-001';
test('command client selects only the required scope and uses the fixed loopback endpoint',async()=>{
 let scope='';
 const result=await runSecretaryCommand(command,key,{credential:async s=>{scope=s;return 'fake-token';},request:async(url,options)=>{
  assert.equal(String(url),'http://127.0.0.1:8766/bridge/hub/v1/commands');assert.equal(options?.redirect,'error');assert.equal(new Headers(options?.headers).get('idempotency-key'),key);
  return Response.json({version:1,action:'rebuild_plan',planId:'new',date:'2026-11-17',scheduledMinutes:30,unscheduledCount:0,replayed:false});
 }});
 assert.equal(scope,'planning');assert.equal(result.planId,'new');
 await assert.rejects(()=>runSecretaryCommand({...command,targetDate:'2026-02-30'},key,{credential:async()=>{throw new Error('must not read credential');}}),/details/);
});
test('upstream scope failures do not leak private transport text and uncertain actions remain explicit',async()=>{
 const deps={credential:async()=> 'fake-token',request:async()=>Response.json({error:'PRIVATE INPUT',code:'SCOPE_REQUIRED'},{status:401})};
 await assert.rejects(()=>runSecretaryCommand(command,key,deps),error=>!String(error).includes('PRIVATE INPUT')&&String(error).includes('Pair'));
 await assert.rejects(()=>runSecretaryCommand(command,key,{...deps,request:async()=>Response.json({code:'COMMAND_UNCERTAIN'},{status:409})}),error=>(error as {code:string}).code==='COMMAND_UNCERTAIN');
 await assert.rejects(()=>runSecretaryCommand(command,key,{...deps,request:async()=>Response.json({code:'DESTINATION_PAUSED'},{status:409})}),error=>(error as {code:string}).code==='DESTINATION_PAUSED');
});
test('local command proxy rejects remote, anonymous and foreign-origin requests before dispatch',async()=>{
 let calls=0;const send=async()=>{calls++;return {};};
 const request=(origin='http://127.0.0.1:3000')=>new Request('http://127.0.0.1:3000/api/hogwarts/secretary',{method:'POST',headers:{host:'127.0.0.1:3000',origin,'content-type':'application/json','idempotency-key':key},body:JSON.stringify(command)});
 assert.equal((await createSecretaryCommandHandler({localMode:()=>false,authorize:async()=>true,execute:send})(request())).status,403);
 assert.equal((await createSecretaryCommandHandler({localMode:()=>true,authorize:async()=>false,execute:send})(request())).status,401);
 assert.equal((await createSecretaryCommandHandler({localMode:()=>true,authorize:async()=>true,execute:send})(request('https://evil.example'))).status,403);assert.equal(calls,0);
 assert.equal((await createSecretaryCommandHandler({localMode:()=>true,authorize:async()=>true,execute:send})(request())).status,200);assert.equal(calls,1);
});
