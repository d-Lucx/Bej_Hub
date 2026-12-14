import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createOwnerBootstrap, consumeOwnerBootstrap, localOwnerAccess, resetOwnerAccess } from '../src/hogwarts/local-owner.js';
import { fetchSecretarySnapshot } from '../src/hogwarts/secretary-client.js';
import { connectionState } from '../src/hogwarts/connection.js';
import { GET as today } from '../app/api/hogwarts/today/route.js';
import { POST as session } from '../app/api/hogwarts/session/route.js';
import { snapshotAfterFailure,initialPreview } from '../src/hogwarts/client-state.js';

const local = (cookie = '', origin?: string) => new Request('http://127.0.0.1:3000/api/hogwarts/today', {headers:{host:'127.0.0.1:3000',cookie,...(origin ? {origin}: {})}});
test('local owner bootstrap is one-use, expiring, and session scope expires after eight hours', async () => {
  const root = await mkdtemp(join(tmpdir(),'hogwarts-'));
  const dir = join(root,'new-owner-state');
  try {
    const code = await createOwnerBootstrap(dir,1000);
    const results = await Promise.all(Array.from({length:20},()=>consumeOwnerBootstrap(code,dir,2000)));
    assert.equal(results.filter(Boolean).length,1);
    const token = results.find(Boolean)!;
    assert(await localOwnerAccess(local(`bej_hogwarts=${token}`),dir,3000));
    assert(!await localOwnerAccess(local(`bej_hogwarts=${token}`,'https://evil.example'),dir,3000));
    assert(!await localOwnerAccess(local(`bej_hogwarts=${token}`),dir,2000+8*60*60*1000));
    assert(!await localOwnerAccess(local(),dir,3000));
    const expired = await createOwnerBootstrap(dir,1000);
    assert.equal(await consumeOwnerBootstrap(expired,dir,1000+10*60*1000),null);
  } finally { await rm(root,{recursive:true,force:true}); }
});

test('reachability uses receipt age, never pretends no receipt is online', () => {
  assert.equal(connectionState(null,50000),'not_connected');
  assert.equal(connectionState(1000,46000),'online');
  assert.equal(connectionState(1000,46001),'unreachable');
});
test('explicit stopped-service reset removes an abandoned lock and revokes existing sessions',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'hogwarts-reset-'));
 try{const code=await createOwnerBootstrap(dir);const token=await consumeOwnerBootstrap(code,dir);await writeFile(join(dir,'consume.lock'),'abandoned');await resetOwnerAccess(dir);assert(!await localOwnerAccess(local(`bej_hogwarts=${token}`),dir));const fresh=await createOwnerBootstrap(dir);assert(await consumeOwnerBootstrap(fresh,dir));}finally{await rm(dir,{recursive:true,force:true});}
});

test('a successful private snapshot is cleared on auth denial but retained on service outage',()=>{
  const privateData={plan:{title:'private task'}};
  assert.deepEqual(snapshotAfterFailure(privateData,'last-fetch',401),{snapshot:null,receivedAt:''});
  assert.deepEqual(snapshotAfterFailure(privateData,'last-fetch',403),{snapshot:null,receivedAt:''});
  assert.deepEqual(snapshotAfterFailure(privateData,'last-fetch',503),{snapshot:privateData,receivedAt:'last-fetch'});
});
test('owner connection handoff enters live mode and preview state links remain synthetic',()=>{
  assert.deepEqual(initialPreview('?mode=live'),{preview:false,state:'connected'});
  assert.deepEqual(initialPreview('?preview=offline'),{preview:true,state:'offline'});
  assert.deepEqual(initialPreview('?preview=unknown'),{preview:true,state:'connected'});
});

test('live Today requires the local owner session and session exchange rejects cross-origin input', async () => {
  const result=await today(local());
  assert.equal(result.status,401);
  assert.match(result.headers.get('cache-control')!,/no-store/);
  const response=await session(new Request('http://127.0.0.1:3000/api/hogwarts/session',{method:'POST',headers:{host:'127.0.0.1:3000',origin:'https://evil.example','content-type':'application/json'},body:JSON.stringify({code:'a'.repeat(32)})}));
  assert.equal(response.status,403);
});

test('Secretary adapter rejects invalid date before credentials and never follows redirects or leaks errors', async () => {
  let calls = 0;
  const dependencies = {credential:async()=>{calls++;return 'private-token';},request:async()=>new Response('',{status:302,headers:{location:'https://evil.example'}})};
  await assert.rejects(()=>fetchSecretarySnapshot('2026-02-30',dependencies),/date/);
  assert.equal(calls,0);
  await assert.rejects(()=>fetchSecretarySnapshot('2026-11-16',dependencies),/unavailable/);
  await assert.rejects(()=>fetchSecretarySnapshot('2026-11-16',{...dependencies,request:async()=>new Response('private-token',{status:500})}),error=> !String(error).includes('private-token'));
  await assert.rejects(()=>fetchSecretarySnapshot('2026-11-16',{...dependencies,request:async()=>new Response('x'.repeat(1048577))}),/large/);
});

test('disabled Secretary is an authenticated Today availability status with no plan', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hogwarts-today-'));
  const previous = process.env.BEJ_HOGWARTS_OWNER_DIRECTORY;
  process.env.BEJ_HOGWARTS_OWNER_DIRECTORY = directory;
  try {
    const token = await consumeOwnerBootstrap(await createOwnerBootstrap(directory), directory);
    const result = await today(local('bej_hogwarts=' + token));
    const body = await result.json();
    assert.equal(result.status, 200);
    assert.match(result.headers.get('cache-control')!, /private, no-store/);
    assert.equal(body.state, 'disabled');
    assert.equal(body.snapshot, null);
    assert.equal(body.outlookEnabled, undefined);
    assert.equal(body.reminderActionsEnabled, undefined);
  } finally {
    if (previous === undefined) delete process.env.BEJ_HOGWARTS_OWNER_DIRECTORY;
    else process.env.BEJ_HOGWARTS_OWNER_DIRECTORY = previous;
    await rm(directory, { recursive: true, force: true });
  }
});
