import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { SecretaryCommandFailure, type SecretaryCommandPayload } from '../src/hogwarts/command-contracts.ts';
import { liveSecretaryEnabled } from '../src/hogwarts/connection.ts';
import type { SecretarySnapshot } from '../src/hogwarts/contracts.ts';
import { buildReconnectCatchupSummary, evaluateAlertDispatchPolicy } from '../src/hogwarts/quiet-hours.ts';
import { changeProjects, readProjects } from '../src/hogwarts/projects.ts';
import { createSecretaryBridgeStore } from '../src/hogwarts/secretary-bridge-store.ts';
import { fetchSecretarySnapshot } from '../src/hogwarts/secretary-client.ts';
import { createSecretaryCommandHandler, runSecretaryCommand } from '../src/hogwarts/secretary-commands.ts';
import { readSecretaryBridge } from '../src/hogwarts/secretary-status.ts';

async function fixture(run:(dir:string)=>Promise<void>) {
  const dir=await mkdtemp(join(tmpdir(),'bej-secretary-bridge-'));
  try {await run(dir);}
  finally {await rm(dir,{recursive:true,force:true});}
}
const day='2026-12-04';
const key='secretary-fixture-key-01';
const task={id:'task-v1',sourceIdentity:'stable-task-id',title:'Selected task',category:'work' as const,minutes:30,
  start:'16:30',end:'17:00',placement:'scheduled' as const,sourceFingerprint:null};
const snapshot=(date=day,version='v1'):SecretarySnapshot=>({
  version:1,secretaryInstanceId:'fixture-office',snapshotVersion:version,observedAt:'2026-12-04T08:00:00Z',
  timezone:'Asia/Manila',date,sourceFreshness:'saved-plan-not-rescanned',vaultMatchesConfiguredOffice:true,
  plan:{id:'fixture-plan',tasks:[task],reminders:[
    {taskId:task.id,channel:'desktop',state:'missed',start:'16:30',end:'17:00'},
    {taskId:task.id,channel:'discord',state:'missed',start:'16:30',end:'17:00'},
    {taskId:'obsolete',channel:'desktop',state:'missed',start:'16:30'},
    {taskId:task.id,channel:'desktop',state:'missed',start:'09:00'},
  ]},
});
const reminder:SecretaryCommandPayload={action:'arm_reminders',date:day,planId:'fixture-plan',snapshotVersion:'v1',channel:'discord'};
const receipt={version:1,action:'arm_reminders',date:day,planId:'fixture-plan',channel:'discord',armed:1,replayed:false};
const isCode=(code:string)=>(error:unknown)=>(error as SecretaryCommandFailure).code===code;

test('live Secretary is opt-in and snapshots use only the scoped localhost GET with a strict payload',async()=>{
  assert.equal(liveSecretaryEnabled({}),false);
  assert.equal(liveSecretaryEnabled({BEJ_HUB_LIVE_SECRETARY:'1'}),true);
  for(const environment of [{CI:'true'},{NODE_TEST_CONTEXT:'fixture'},{BEJ_PUBLIC_URL:'https://fixture.invalid'}]){
    assert.equal(liveSecretaryEnabled({BEJ_HUB_LIVE_SECRETARY:'1',...environment}),false);
  }
  await assert.rejects(fetchSecretarySnapshot(day),/disabled/);
  const dependencies={credential:async()=> 'snapshot-fixture-token',request:async (url:RequestInfo|URL,init?:RequestInit)=>{
    assert.equal(String(url),'http://127.0.0.1:8766/bridge/hub/v1/snapshot?date='+day);
    assert.equal(init?.method,'GET');
    assert.equal(init?.body,undefined);
    assert.equal(init?.redirect,'error');
    assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer snapshot-fixture-token');
    assert.equal(new Headers(init?.headers).has('Origin'),false);
    return Response.json(snapshot());
  }};
  assert.deepEqual(await fetchSecretarySnapshot(day,dependencies),snapshot());
  await assert.rejects(fetchSecretarySnapshot(day,{...dependencies,request:async()=>Response.json({...snapshot(),transcript:'fixture'})}),/incompatible/);
});

test('snapshot re-sync and importing a newer presentation of the same source never duplicates a task',()=>fixture(async directory=>{
  const create={action:'create_project',name:'Scoped project',repository:'',expectedRevision:0,idempotencyKey:'bridge-create-fixture'};
  const projectId=(await changeProjects(create,{directory})).state.projects[0].id;
  const first={action:'import_task',projectId,brief:'Review the selected item',acceptance:'Record the reviewed result',
    sourceRef:{secretaryInstanceId:'fixture-office',snapshotVersion:'v1',date:day,taskId:task.id,sourceIdentity:task.sourceIdentity},
    idempotencyKey:'bridge-import-fixture',expectedRevision:1};
  await changeProjects(first,{directory,loadSnapshot:async()=>snapshot()});
  assert.ok((await changeProjects(first,{directory,loadSnapshot:async()=>snapshot()})).replayed);
  const next=snapshot(day,'v2');
  next.plan!.tasks[0]={...task,id:'task-v2'};
  await assert.rejects(changeProjects({...first,idempotencyKey:'bridge-resync-fixture',expectedRevision:2,
    sourceRef:{...first.sourceRef,snapshotVersion:'v2',taskId:'task-v2'}},{directory,loadSnapshot:async()=>next}),/already imported/);
  assert.equal((await readProjects(directory)).projects[0].tasks.length,1);
}));

test('outbox retries the exact command across restart and returns a single receipt after a lost response',()=>fixture(async directory=>{
  const stored=createSecretaryBridgeStore(directory);
  let posts=0;
  const applied=new Map<string,unknown>();
  const execute=(command:SecretaryCommandPayload,id:string)=>runSecretaryCommand(command,id,{credential:async()=> 'fixture',
    request:async(_url,options)=>{
      posts++;
      assert.equal(new Headers(options?.headers).get('idempotency-key'),key);
      assert.deepEqual(JSON.parse(String(options?.body)),reminder);
      if(applied.has(id))return Response.json({...receipt,replayed:true});
      applied.set(id,receipt);
      throw Error('response lost after commit');
    }});
  const owner=async()=>true;
  await assert.rejects(stored.command(reminder,key,execute,owner),isCode('TRANSPORT_RETRY'));
  assert.equal(stored.status().pending[0].state,'queued');
  const restarted=createSecretaryBridgeStore(directory);
  await assert.rejects(restarted.command(reminder,'different-fixture-key',execute,owner),isCode('RESUME_REQUIRED'));
  await assert.rejects(restarted.command({...reminder,channel:'desktop'},key,execute,owner),isCode('KEY_CONFLICT'));
  assert.equal((await restarted.command(undefined,key,execute,owner)).replayed,true);
  assert.equal((await restarted.command(reminder,key,execute,owner)).replayed,true);
  assert.equal(posts,2);
  assert.equal(applied.size,1);
  assert.deepEqual(restarted.status().pending,[]);
}));

test('the outbox refuses foreign origin, owner revocation, concurrent replay and ambiguous upstream results',()=>fixture(async directory=>{
  const store=createSecretaryBridgeStore(directory);
  let tokenValid=true;
  let executions=0;
  let enter!:()=>void, release!:()=>void;
  const entered=new Promise<void>(resolve=>{enter=resolve;});
  const gate=new Promise<void>(resolve=>{release=resolve;});
  const handler=createSecretaryCommandHandler({localMode:()=>true,authorize:async()=>tokenValid,store,execute:async()=>{
    executions++;
    enter();
    await gate;
    throw new SecretaryCommandFailure('Inspect the authoritative scheduler.',409);
  }});
  const make=(body:unknown,origin='http://127.0.0.1:3000',id=key)=>new Request('http://127.0.0.1:3000/api/hogwarts/secretary',{
    method:'POST',headers:{host:'127.0.0.1:3000',origin,'content-type':'application/json','idempotency-key':id},body:JSON.stringify(body)});
  assert.equal((await handler(make(reminder,'https://elsewhere.invalid'))).status,403);
  tokenValid=false;
  assert.equal((await handler(make(reminder))).status,401);
  tokenValid=true;
  const consent={...reminder,discordOptIn:true};
  const first=handler(make(consent));
  await entered;
  assert.equal((await handler(make({action:'resume_pending'}))).status,409);
  release();
  assert.equal((await first).status,409);
  const resumed=await handler(make({action:'resume_pending'}));
  assert.equal(resumed.status,409);
  assert.equal((await resumed.json()).code,'COMMAND_UNCERTAIN');
  assert.equal((await handler(make(consent,undefined,'different-fixture-key'))).status,409);
  assert.equal(executions,1);
  assert.equal(store.status().pending[0].state,'review');
}));

test('quiet-hour reconnect persists last contact and exposes one current missed-reminder summary after 06:00 Manila',()=>fixture(async directory=>{
  let now=Date.parse('2026-12-04T08:00:00Z');
  let available=true;
  let reconciledThrough: string | undefined;
  let pending = true;
  const store=createSecretaryBridgeStore(directory,()=>now);
  const pulls:string[]=[];
  const load=async(date:string)=>{
    pulls.push(date);
    if(!available)throw Error('offline');
    const current = date===day?snapshot():{...snapshot(date),plan:null};
    if (current.plan) {
      current.plan.reminders.push({taskId:task.id,channel:'desktop',state:'missed',start:'16:40',end:'17:10'});
      if (pending) current.plan.reminders[0].state='pending';
    }
    return {...current, observedAt: new Date(now).toISOString(), remindersReconciledThrough: reconciledThrough};
  };
  const get=(date:string,connection=store)=>readSecretaryBridge(date,{snapshot:load,store:connection,enabled:true});
  const first=await get(day);
  available=false;
  const lost=await get(day);
  assert.equal(lost.state,'disconnected');
  assert.equal(lost.lastContact,first.lastContact);
  now=Date.parse('2026-12-04T16:30:00Z');
  available=true;
  const resumed=await get('2026-12-05',createSecretaryBridgeStore(directory,()=>now));
  assert.equal(resumed.catchupDeferred,true);
  assert.equal(resumed.catchup,null);
  assert.equal(evaluateAlertDispatchPolicy({now:new Date(now),ownerMarkedUrgent:false,agentSuggestedUrgent:true}).decision,'defer_until_quiet_hours_end');
  assert.equal(evaluateAlertDispatchPolicy({now:new Date(now),ownerMarkedUrgent:true}).bypassReason,'owner_marked_urgent');
  assert.equal(buildReconnectCatchupSummary({reconnectEpochKey:'epoch',reconnectAt:new Date(now),tasks:[],deliveredEpochs:[]}).status,'deferred_quiet_hours');
  now=Date.parse('2026-12-04T22:01:00Z');
  const waiting=await get('2026-12-05');
  assert.equal(waiting.catchup,null);
  reconciledThrough=new Date(now).toISOString();
  assert.equal((await get('2026-12-05')).catchup,null);
  pending=false;
  const visible=await get('2026-12-05');
  assert.equal(visible.catchup?.count,1);
  assert.equal(visible.catchupDeferred,false);
  assert.deepEqual(pulls.slice(-2),['2026-12-05','2026-12-04']);
  assert.deepEqual((await get('2026-12-05')).catchup,visible.catchup);
  assert.equal(pulls.at(-1),'2026-12-05');
}));
