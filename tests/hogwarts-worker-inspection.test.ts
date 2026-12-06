import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { inspectWorkerLock } from '../src/hogwarts/worker-inspection.ts';
import { projectRunStatus, summarizeWorkerObservation, workerObservationChanged } from '../src/hogwarts/run-status.ts';
import { emptyRunLedger } from '../src/hogwarts/run-ledger-contracts.ts';

test('worker inspection distinguishes an absent lock, a probe lock, a live PID and an exited PID', {skip:process.platform!=='win32',timeout:20000}, async t=>{
 const root=resolve(tmpdir()),directory=await mkdtemp(join(root,'bej-worker-inspection-'));
 assert.equal(dirname(directory),root);
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const lock=join(directory,'worker.lock');
 assert.equal((await inspectWorkerLock(lock)).state,'no_lock');
 await writeFile(lock,JSON.stringify({version:1,pid:process.pid,scope:'no-model-current-profile-probe'}));
 assert.equal((await inspectWorkerLock(lock)).state,'unbound_lock');

 const child=spawn(process.execPath,['-e',"console.log('ready'); setTimeout(()=>{},30000)"],{windowsHide:true,stdio:['ignore','pipe','ignore']});
 const exited=once(child,'exit');
 try{
  await once(child.stdout,'data');
  await writeFile(lock,JSON.stringify({version:1,pid:child.pid,startedAt:new Date().toISOString()}));
  const present=await inspectWorkerLock(lock);
  assert.equal(present.state,'pid_present_before_lease');
  assert.equal('runId' in present,false);
  await writeFile(lock,JSON.stringify({version:1,pid:child.pid,startedAt:'2001-01-01T00:00:00.000Z'}));
  assert.equal((await inspectWorkerLock(lock)).state,'pid_newer_than_lease');
  child.kill();
  await exited;
  assert.equal((await inspectWorkerLock(lock)).state,'pid_not_observed');
 }finally{if(child.exitCode===null&&child.signalCode===null)child.kill();await exited;}
});

test('process evidence is discarded when the worker lock is replaced during lookup',async t=>{
 const root=resolve(tmpdir()),directory=await mkdtemp(join(root,'bej-worker-inspection-'));
 assert.equal(dirname(directory),root);
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const lock=join(directory,'worker.lock'),marker=JSON.stringify({version:1,pid:process.pid,startedAt:new Date().toISOString()});
 await writeFile(lock,marker);
 assert.deepEqual(await inspectWorkerLock(lock,async()=>{
  await rename(lock,join(directory,'previous.lock'));
  await writeFile(lock,marker);
  return Date.now();
 }),{state:'lock_changed'});
});

test('recovery status requires a present PID bound to the active run',async t=>{
 const root=resolve(tmpdir()),directory=await mkdtemp(join(root,'bej-worker-binding-'));
 assert.equal(dirname(directory),root);
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const lock=join(directory,'worker.lock'),startedAt=new Date().toISOString(),runId='synthetic-run-0001';
 const lookup=async()=>Date.parse(startedAt)-1;
 const worker={activeRunId:runId,ledgerState:'running',lockObservation:'present'} as const;
 const idle={activeRunId:null,ledgerState:'no_reservation',lockObservation:'absent'} as const;
 await writeFile(lock,JSON.stringify({version:2,pid:process.pid,startedAt,runId}));
 const bound=await inspectWorkerLock(lock,lookup);
 assert.deepEqual(summarizeWorkerObservation(worker,bound),{reservationBinding:'matched',recovery:'reservation_present'});
 assert.deepEqual(summarizeWorkerObservation({...worker,activeRunId:'synthetic-run-0002'},bound),
  {reservationBinding:'mismatch',recovery:'review_reservation'});
 assert.equal(summarizeWorkerObservation({...worker,ledgerState:'unknown'},bound).recovery,'review_reservation');
 assert.equal(summarizeWorkerObservation(idle,bound).recovery,'review_worker_lock');
 await writeFile(lock,JSON.stringify({version:1,pid:process.pid,startedAt,runId}));
 const legacy=await inspectWorkerLock(lock,lookup);
 assert.equal(legacy.state,'pid_present_before_lease');
 assert.deepEqual(summarizeWorkerObservation(worker,legacy),{reservationBinding:'unverified',recovery:'review_reservation'});
 await writeFile(lock,JSON.stringify({version:2,pid:process.pid,startedAt,runId:'invalid'}));
 assert.deepEqual(await inspectWorkerLock(lock,lookup),{state:'unbound_lock'});
 assert.equal(summarizeWorkerObservation(idle,{state:'no_lock'}).recovery,'no_recovery_indicated');
 assert.equal(summarizeWorkerObservation(worker,{state:'no_lock'}).recovery,'review_reservation');
 assert.equal(summarizeWorkerObservation(worker,{state:'lock_changed'}).recovery,'snapshot_changed');
});

test('usage revisions preserve an observation only while the same running reservation and lock remain',()=>{
 const status=projectRunStatus(emptyRunLedger(),'present');
 const worker={activeRunId:'synthetic-run-0001',ledgerState:'running',lockObservation:'present'} as const;
 const before={status:{...status,ledgerRevision:391,worker},lockIdentity:'same-lock'};
 const after={...before,status:{...before.status,ledgerRevision:396}};
 assert.equal(workerObservationChanged(before,after,'present'),false);
 assert.equal(workerObservationChanged(after,before,'present'),true);
 assert.equal(workerObservationChanged(before,{...after,lockIdentity:'replacement'},'present'),true);
 assert.equal(workerObservationChanged(before,{...after,status:{...after.status,worker:{...worker,ledgerState:'unknown'}}},'present'),true);
 assert.equal(workerObservationChanged(before,{...after,status:{...after.status,worker:{...worker,activeRunId:null,ledgerState:'no_reservation'}}},'present'),true);
 assert.equal(workerObservationChanged(before,after,'absent'),true);
});
