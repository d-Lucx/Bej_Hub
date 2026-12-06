import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assignTask, assignmentsForSnapshot, resetAssignmentLock } from '../src/hogwarts/assignments.js';
import type { SecretarySnapshot } from '../src/hogwarts/contracts.js';
import { mergeAssignments } from '../src/hogwarts/assignment-contracts.js';

function snapshot():SecretarySnapshot {return {version:1,secretaryInstanceId:'local-instance',snapshotVersion:'snapshot-a',observedAt:'2026-11-16T01:00:00Z',timezone:'Asia/Manila',date:'2026-11-16',sourceFreshness:'saved-plan-not-rescanned',vaultMatchesConfiguredOffice:true,plan:{id:'draft-one',tasks:[{id:'task-one',sourceIdentity:'source-one',title:'PRIVATE TITLE MUST NEVER BE STORED',category:'work',minutes:30,start:'09:00',end:'09:30',placement:'scheduled',sourceFingerprint:'note-version'}],reminders:[]}};}
function command(){return {date:'2026-11-16',snapshotVersion:'snapshot-a',secretaryInstanceId:'local-instance',taskId:'task-one',sourceIdentity:'source-one',assignee:'hermione' as const,expectedVersion:0,idempotencyKey:'request-key-first-001'};}
async function temporary(work:(directory:string)=>Promise<void>){const directory=await mkdtemp(join(tmpdir(),'hogwarts-assign-'));try{await work(directory);}finally{await rm(directory,{recursive:true,force:true});}}

test('assignments persist with independent history, stable draft mapping and no private task text',()=>temporary(async directory=>{
 const first=await assignTask(command(),{directory,loadSnapshot:async()=>snapshot()});
 assert.equal(first.current.assignee,'hermione');assert.equal(first.current.version,1);assert.equal(first.current.execution,'unavailable');
 assert.equal(mergeAssignments({'task-one':{...first.current,version:2,assignee:'harry'}},{'task-one':first.current})['task-one'].version,2);
 assert.equal(mergeAssignments({'task-one':first.current},{},snapshot())['task-one']?.assignee,'hermione');
 assert.deepEqual(mergeAssignments({'task-one':first.current},{},{...snapshot(),plan:null}),{});
 const changedSource=snapshot();changedSource.plan!.tasks[0].sourceIdentity='different-source';
 assert.deepEqual(mergeAssignments({'task-one':first.current},{},changedSource),{});
 const next=snapshot();next.plan!.id='draft-two';next.plan!.tasks[0].id='task-two';next.snapshotVersion='snapshot-b';
 const projected=await assignmentsForSnapshot(next,directory);
 assert.equal(projected['task-two']?.assignee,'hermione');
 const cleared=await assignTask({...command(),taskId:'task-two',snapshotVersion:'snapshot-b',assignee:null,expectedVersion:1,idempotencyKey:'request-key-second-002'},{directory,loadSnapshot:async()=>next});
 assert.equal(cleared.current.assignee,null);assert.equal(cleared.current.version,2);
 const commits=await readdir(directory);assert.equal(commits.filter(n=>n.endsWith('.json')).length,2);
 for(const name of commits.filter(n=>n.endsWith('.json')))assert(!String(await readFile(join(directory,name))).includes('PRIVATE TITLE'));
 assert.equal(cleared.current.version,2);assert.equal(cleared.current.assignee,null);
 const files=(await readdir(directory)).filter(name=>name.endsWith('.json'));
 assert.equal(files.length,2);
 for(const file of files)assert(!String(await readFile(join(directory,file))).includes('PRIVATE TITLE'));
 assert.equal((await assignmentsForSnapshot(next,directory))['task-two']?.version,2);
}));

test('lost-response retries are idempotent, and key reuse with another payload conflicts',()=>temporary(async directory=>{
 const deps={directory,loadSnapshot:async()=>snapshot()};
 await assignTask(command(),deps);
 const replay=await assignTask(command(),{directory,loadSnapshot:async()=>{throw new Error('Retry must not depend on Secretary connectivity');}});
 assert.equal(replay.replayed,true);assert.equal(replay.current.version,1);
 await assert.rejects(()=>assignTask({...command(),assignee:'harry'},deps),/idempotency/i);
 assert.equal((await readdir(directory)).filter(n=>n.endsWith('.json')).length,1);
}));

test('stale plans, absent tasks and foreign instance identities cannot create assignments',()=>temporary(async directory=>{
 const deps={directory,loadSnapshot:async()=>snapshot()};
 await assert.rejects(()=>assignTask({...command(),snapshotVersion:'old'},deps),/plan changed/i);
 await assert.rejects(()=>assignTask({...command(),taskId:'missing'},deps),/task/i);
 await assert.rejects(()=>assignTask({...command(),secretaryInstanceId:'another'},deps),/plan changed/i);
 assert.deepEqual(await assignmentsForSnapshot(snapshot(),directory),{});
}));

test('concurrent stale edits never overwrite one another and partial files are not committed',()=>temporary(async directory=>{
 const deps={directory,loadSnapshot:async()=>snapshot()};
 const results=await Promise.allSettled([assignTask(command(),deps),assignTask({...command(),assignee:'harry',idempotencyKey:'request-key-competing-003'},deps)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 await writeFile(join(directory,'pending-interrupted.tmp'),'incomplete');
 assert.equal((await assignmentsForSnapshot(snapshot(),directory))['task-one']?.version,1);
 await assert.rejects(()=>assignTask({...command(),idempotencyKey:'request-key-stale-edit-004'},deps),/assignment changed/i);
}));

test('corrupt commits fail closed; explicit stopped-service recovery removes only an abandoned lock',()=>temporary(async directory=>{
 await writeFile(join(directory,'write.lock'),'abandoned');
 await assert.rejects(()=>assignTask(command(),{directory,loadSnapshot:async()=>snapshot()}),/busy|lock/i);
 await resetAssignmentLock(directory);
 await assignTask(command(),{directory,loadSnapshot:async()=>snapshot()});
 await writeFile(join(directory,'000000000002.json'),'{corrupt');
 await assert.rejects(()=>assignmentsForSnapshot(snapshot(),directory),/storage/i);
}));
