import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { changeProjects, readProjects } from '../src/hogwarts/projects.ts';
import {applyProjectCommand,emptyProjects,ProjectCommand} from '../src/hogwarts/project-contracts.ts';

async function setup(fn:(dir:string)=>Promise<void>){const dir=await mkdtemp(join(tmpdir(),'hw-projects-'));try{await fn(dir);}finally{await rm(dir,{recursive:true,force:true});}}
const command=(revision:number, action:Record<string,unknown>, key=`request-key-${revision}-abcdef`)=>({expectedRevision:revision,idempotencyKey:key,...action});

test('the shared project transition refuses duplicate allocated IDs within each namespace',()=>{
 const at='2026-11-19T19:00:00Z',alpha='a'.repeat(24),beta='b'.repeat(24),brief='c'.repeat(24);
 const create=(state:ReturnType<typeof emptyProjects>,action:Record<string,unknown>,id:string)=>applyProjectCommand(
  state,ProjectCommand.parse(command(state.revision,action)),id,at);
 const first=create(emptyProjects(),{action:'create_project',name:'Alpha',repository:''},alpha);
 assert.throws(()=>create(first,{action:'create_project',name:'Duplicate Alpha',repository:''},alpha),/project ID/i);
 const two=create(first,{action:'create_project',name:'Beta',repository:''},beta);
 const task={action:'create_task',projectId:alpha,title:'Shared title',brief:'Work',acceptance:'Check'};
 const oneTask=create(two,task,brief);
 assert.throws(()=>create(oneTask,task,brief),/brief ID/i);
 const importTask=ProjectCommand.parse(command(oneTask.revision,{action:'import_task',projectId:alpha,brief:'Import',acceptance:'Check',
  sourceRef:{secretaryInstanceId:'secretary',snapshotVersion:'snapshot',date:'2026-11-19',taskId:'legacy',sourceIdentity:'synthetic'}}));
 assert.throws(()=>applyProjectCommand(oneTask,importTask,brief,at,{
  title:'Imported brief',minutes:15,category:'work',planId:'fixture-plan'
 }),/brief ID/i);
 const crossProject=create(oneTask,{...task,projectId:beta},brief);
 assert.deepEqual(crossProject.projects.map(project=>project.tasks[0].id),[brief,brief]);
 assert.equal(oneTask.projects[1].tasks.length,0);
});

test('projects persist separately scoped briefs and replay returns the latest state after restart',()=>setup(async directory=>{
 const first=command(0,{action:'create_project',name:'Bej Hub',repository:'C:\\Projects\\Hub'});
 let result=await changeProjects(first,{directory});const one=result.state.projects[0];
 result=await changeProjects(command(1,{action:'create_project',name:'Secretary',repository:''}),{directory});const two=result.state.projects[1];
 assert.notEqual(one.memoryScope,two.memoryScope);
 result=await changeProjects(command(2,{action:'create_task',projectId:one.id,title:'Build workspace controls',brief:'Only local project files',acceptance:'Owner can select a project'}),{directory});
 assert.equal(result.state.projects[0].tasks.length,1);assert.equal(result.state.projects[1].tasks.length,0);
 assert.deepEqual(await readProjects(directory),result.state);
 const replay=await changeProjects(first,{directory});assert.equal(replay.replayed,true);assert.equal(replay.state.revision,3);
 await assert.rejects(changeProjects({...first,name:'Different'},{directory}),/key/);
 await assert.rejects(changeProjects(command(0,{action:'create_project',name:'Stale',repository:''},'stale-request-abcdef'),{directory}),/changed/);
}));

test('project replay preserves the legacy Discord outbox and still refuses unexpected journal files',()=>setup(async directory=>{
 const first=await changeProjects(command(0,{action:'create_project',name:'Fixture',repository:''}),{directory});
 const outbox=join(directory,'discord-outbox.json');
 const original='{"version":1,"revision":0,"entries":[]}';
 await writeFile(outbox,original);
 assert.deepEqual(await readProjects(directory),first.state);
 const second=await changeProjects(command(1,{action:'create_project',name:'Next fixture',repository:''}),{directory});
 assert.equal(second.state.revision,2);
 assert.equal(await readFile(outbox,'utf8'),original);
 await writeFile(join(directory,'unexpected.json'),'{}');
 await assert.rejects(readProjects(directory),/recovery/);
}));

test('QA requires development evidence, a distinct reviewer session and the correct project',()=>setup(async directory=>{
 let {state}=await changeProjects(command(0,{action:'create_project',name:'One',repository:''}),{directory});const projectId=state.projects[0].id;
 ({state}=await changeProjects(command(1,{action:'create_project',name:'Two',repository:''}),{directory}));const other=state.projects[1].id;
 ({state}=await changeProjects(command(2,{action:'create_task',projectId,title:'Implement feature',brief:'Bounded change',acceptance:'All required checks pass'}),{directory}));const taskId=state.projects[0].tasks[0].id;
 const review={action:'record_review',projectId,taskId,session:'qa-session',findings:'Checked acceptance criteria',outcome:'passed'};
 await assert.rejects(changeProjects(command(3,review),{directory}),/development/);
 await assert.rejects(changeProjects(command(3,{action:'record_development',projectId:other,taskId,session:'dev-session',evidence:'diff and checks'}),{directory}),/task/);
 ({state}=await changeProjects(command(3,{action:'record_development',projectId,taskId,session:'dev-session',evidence:'Local diff and check results'}),{directory}));assert.equal(state.projects[0].tasks[0].status,'awaiting_qa');
 await assert.rejects(changeProjects(command(4,{...review,session:'DEV-SESSION'}),{directory}),/different/);
 ({state}=await changeProjects(command(4,{...review,outcome:'changes_requested'}),{directory}));assert.equal(state.projects[0].tasks[0].status,'changes_requested');
 await assert.rejects(changeProjects(command(5,review),{directory}),/development/);
 ({state}=await changeProjects(command(5,{action:'record_development',projectId,taskId,session:'dev-session-2',evidence:'Addressed QA findings'}),{directory}));
 assert.equal(state.projects[0].tasks[0].reviews.length,1);
 ({state}=await changeProjects(command(6,review),{directory}));assert.equal(state.projects[0].tasks[0].status,'verified');
 ({state}=await changeProjects(command(7,{action:'record_development',projectId,taskId,session:'dev-session-3',evidence:'New revision'}),{directory}));assert.equal(state.projects[0].tasks[0].status,'awaiting_qa');
 assert.equal(state.projects[0].tasks[0].reviews.length,2);
}));

test('project commands reject unknown permissions, empty briefs, corruption and active locks',()=>setup(async directory=>{
 await assert.rejects(changeProjects(command(0,{action:'create_project',name:' ',repository:'',permissions:['shell']}),{directory}),/Invalid/);
 await writeFile(join(directory,'write.lock'),'');
 await assert.rejects(changeProjects(command(0,{action:'create_project',name:'Locked',repository:''}),{directory}),/locked/);
 await rm(join(directory,'write.lock'));
 await writeFile(join(directory,'000000000001.json'),'{broken');
 await assert.rejects(readProjects(directory),/recovery/);
 await assert.rejects(changeProjects(command(0,{action:'create_project',name:'Blocked',repository:''}),{directory}),/recovery/);
}));

test('simultaneous project mutations never overwrite a committed revision',()=>setup(async directory=>{
 const results=await Promise.allSettled(['One','Two'].map((name,i)=>changeProjects(command(0,{action:'create_project',name,repository:''},`concurrent-key-${i}`),{directory})));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await readProjects(directory)).projects.length,1);
}));

test('legacy project journals replay with atomic triage metadata and scoped macros', () => setup(async directory => {
  const save = (revision: number, action: Record<string, unknown>) => changeProjects(command(revision, action), { directory });
  const created = await save(0, { action: 'create_project', name: 'Triage', repository: '' });
  const projectId = created.state.projects[0].id;
  const brief = { action: 'create_task', projectId, title: 'Legacy brief', brief: 'Work', acceptance: 'Verify' };
  await save(1, brief);
  await save(2, { ...brief, title: 'Second brief' });
  const legacy = await readProjects(directory);
  const [first, second] = legacy.projects[0].tasks;
  const before = await readFile(join(directory, '000000000002.json'), 'utf8');
  assert.equal(first.triage, undefined);

  const comment = { action: 'add_task_comment', projectId, taskId: first.id, text: '  Review this next  ' };
  await save(3, comment);
  assert.equal((await save(3, comment)).replayed, true);
  await save(4, { action: 'save_task_macro', projectId, name: 'Escalate', patch: { priority: 'high', addTags: ['#QA', 'qa'] } });
  const macroId = (await readProjects(directory)).projects[0].taskMacros![0].id;
  const run = { action: 'run_task_macro', projectId, macroId, taskIds: [first.id, second.id] };
  await assert.rejects(save(5, { ...run, taskIds: [first.id, 'a'.repeat(24)] }), /selected project/);
  assert.equal((await readProjects(directory)).revision, 5);
  await save(5, run);
  await assert.rejects(save(6, { action: 'reorder_tasks', projectId, taskIds: [first.id] }), /every brief/i);
  await save(6, { action: 'reorder_tasks', projectId, taskIds: [second.id, first.id] });
  await assert.rejects(changeProjects(command(6, { ...comment, text: 'Stale' }, 'fresh-stale-key-12'), { directory }), /changed/);

  const replayed = (await readProjects(directory)).projects[0];
  assert.deepEqual(replayed.taskOrder, [second.id, first.id]);
  assert.deepEqual(replayed.tasks.map(task => task.status), ['planned', 'planned']);
  assert.deepEqual(replayed.tasks.map(task => task.triage?.tags), [['qa'], ['qa']]);
  assert.deepEqual(replayed.tasks.map(task => task.triage?.priority), ['high', 'high']);
  assert.equal(replayed.tasks[0].triage?.comments?.length, 1);
  assert.equal(replayed.tasks[0].triage?.comments?.[0].text, 'Review this next');
  assert.equal(await readFile(join(directory, '000000000002.json'), 'utf8'), before);
}));

test('normalized Unicode tags survive replay and a bulk tag overflow leaves all briefs unchanged', () => setup(async directory => {
  const save = (revision: number, action: Record<string, unknown>) => changeProjects(command(revision, action), { directory });
  const { state } = await save(0, { action: 'create_project', name: 'Tags', repository: '' });
  const projectId = state.projects[0].id;
  for (const revision of [1, 2]) {
    await save(revision, { action: 'create_task', projectId, title: `Task ${revision}`, brief: 'Work', acceptance: 'Verify' });
  }
  const [first, second] = (await readProjects(directory)).projects[0].tasks;
  const update = { action: 'update_task_triage', projectId };
  await save(3, { ...update, taskIds: [second.id], patch: { addTags: ['#İstanbul', ...Array.from({ length: 15 }, (_, index) => `tag-${index}`)] } });
  const filled = await readProjects(directory);
  assert.equal(filled.projects[0].tasks[1].triage?.tags?.[0], 'i\u0307stanbul');
  await assert.rejects(save(4, { ...update, taskIds: [first.id, second.id], patch: { addTags: ['overflow'] } }), /16 tags/);
  assert.deepEqual(await readProjects(directory), filled);
}));
