import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { changeProjects,readProjects } from '../src/hogwarts/projects.ts';
import type { SecretarySnapshot } from '../src/hogwarts/contracts.ts';
const snapshot=():SecretarySnapshot=>({version:1,secretaryInstanceId:'instance',snapshotVersion:'v1',observedAt:'2026-11-16T00:00:00Z',timezone:'Asia/Manila',date:'2026-11-16',sourceFreshness:'saved-plan-not-rescanned',vaultMatchesConfiguredOffice:true,plan:{id:'plan-1',tasks:[{id:'task-1',sourceIdentity:'source-1',title:'Exact saved task title',category:'work',minutes:30,start:'09:00',end:'09:30',placement:'scheduled',sourceFingerprint:'PRIVATE-FINGERPRINT'}],reminders:[]}});
async function setup(fn:(dir:string,projectId:string)=>Promise<void>){const directory=await mkdtemp(join(tmpdir(),'hw-import-'));try{const {state}=await changeProjects({action:'create_project',name:'Hub',repository:'',expectedRevision:0,idempotencyKey:'import-project-key'},{directory});await fn(directory,state.projects[0].id);}finally{await rm(directory,{recursive:true,force:true});}}
function command(projectId:string){return {action:'import_task',projectId,brief:'Do only the scoped task',acceptance:'Required checks pass',sourceRef:{secretaryInstanceId:'instance',snapshotVersion:'v1',date:'2026-11-16',taskId:'task-1',sourceIdentity:'source-1'},expectedRevision:1,idempotencyKey:'import-source-key'};}
test('import copies only selected server metadata; replay survives outage and preserves later state',()=>setup(async(directory,projectId)=>{
 let calls=0;const loadSnapshot=async()=>{calls++;return snapshot();};const cmd=command(projectId);
 let {state}=await changeProjects(cmd,{directory,loadSnapshot});const task=state.projects[0].tasks[0];
 assert.equal(task.title,'Exact saved task title');assert.equal(task.source?.sourceIdentity,'source-1');assert.equal(task.source?.minutes,30);assert.equal(task.status,'planned');assert.equal(task.executionApproval,undefined);
 const raw=await readFile(join(directory,'000000000002.json'),'utf8');assert(!raw.includes('PRIVATE-FINGERPRINT'));assert(!raw.includes('reminders'));assert.deepEqual(await readProjects(directory),state);
 ({state}=await changeProjects({action:'create_task',projectId,title:'Later brief',brief:'Later scope',acceptance:'Later checks',expectedRevision:2,idempotencyKey:'later-import-key'},{directory}));
 const replay=await changeProjects(cmd,{directory,loadSnapshot:async()=>{throw new Error('offline');}});assert.equal(replay.replayed,true);assert.equal(replay.state.revision,3);assert.equal(calls,1);
 await assert.rejects(changeProjects({...cmd,brief:'Changed key payload'},{directory,loadSnapshot}),/key/);
}));
test('stale, wrong-instance, missing and mismatched-vault snapshots cannot import',()=>setup(async(directory,projectId)=>{
 for(const change of [{snapshotVersion:'v2'},{secretaryInstanceId:'other'},{date:'2026-11-17'},{vaultMatchesConfiguredOffice:false},{plan:null}])await assert.rejects(changeProjects(command(projectId),{directory,loadSnapshot:async()=>({...snapshot(),...change})}));
 const wrong=snapshot();wrong.plan!.tasks[0].sourceIdentity='another-source';await assert.rejects(changeProjects(command(projectId),{directory,loadSnapshot:async()=>wrong}));
 assert.equal((await readProjects(directory)).revision,1);
 await assert.rejects(changeProjects({...command(projectId),importedTask:{title:'forged'}},{directory,loadSnapshot:async()=>snapshot()}),/Invalid/);
}));
test('source deduplication survives new draft IDs and separate projects remain independent',()=>setup(async(directory,projectId)=>{
 await changeProjects(command(projectId),{directory,loadSnapshot:async()=>snapshot()});
 const next=snapshot();next.snapshotVersion='v2';next.plan!.id='plan-2';next.plan!.tasks[0].id='task-2';
 const cmd={...command(projectId),sourceRef:{...command(projectId).sourceRef,snapshotVersion:'v2',taskId:'task-2'},expectedRevision:2,idempotencyKey:'second-import-key'};
 await assert.rejects(changeProjects(cmd,{directory,loadSnapshot:async()=>next}),/already imported/);
 let {state}=await changeProjects({action:'create_project',name:'Other',repository:'',expectedRevision:2,idempotencyKey:'other-project-key'},{directory});
 ({state}=await changeProjects({...cmd,projectId:state.projects[1].id,expectedRevision:3},{directory,loadSnapshot:async()=>next}));assert.equal(state.projects[0].tasks.length,1);assert.equal(state.projects[1].tasks.length,1);
}));
test('missing import metadata in a saved receipt fails closed on replay',()=>setup(async(directory,projectId)=>{
 await changeProjects(command(projectId),{directory,loadSnapshot:async()=>snapshot()});const path=join(directory,'000000000002.json');const record=JSON.parse(await readFile(path,'utf8'));delete record.importedTask;await writeFile(path,JSON.stringify(record));await assert.rejects(readProjects(directory),/recovery/);
}));
