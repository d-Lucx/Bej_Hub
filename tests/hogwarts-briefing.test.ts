import { test } from 'node:test';
import assert from 'node:assert/strict';
import { officeBriefing, taskLifecycle } from '../src/hogwarts/briefing.ts';
import { emptyProjects, type ProjectTask } from '../src/hogwarts/project-contracts.ts';
import type { SecretarySnapshot } from '../src/hogwarts/contracts.ts';
import type { AssignmentMap } from '../src/hogwarts/assignment-contracts.ts';

const a='aaaaaaaaaaaaaaaaaaaaaaaa', b='bbbbbbbbbbbbbbbbbbbbbbbb', p='111111111111111111111111';
const brief=(id=a):ProjectTask=>({id,title:`Task ${id}`,brief:'PRIVATE INSTRUCTIONS',acceptance:'PRIVATE ACCEPTANCE',status:'planned',development:[],reviews:[]});
const state=(tasks:ProjectTask[])=>({...emptyProjects(),projects:[{id:p,name:'Hub',repository:'PRIVATE PATH',memoryScope:'PRIVATE SCOPE',tasks}]});
const snapshot=():SecretarySnapshot=>({version:1,secretaryInstanceId:'instance',snapshotVersion:'saved',observedAt:'2026-11-16T00:00:00Z',timezone:'Asia/Manila',date:'2026-11-16',sourceFreshness:'saved-plan-not-rescanned',vaultMatchesConfiguredOffice:true,plan:{id:'plan',capacity:60,tasks:[{id:'changed-plan-task-id',sourceIdentity:'stable-source',title:'Source task',category:'work',minutes:30,start:'09:00',end:'09:30',placement:'scheduled',sourceFingerprint:'fingerprint'}],reminders:[{taskId:'changed-plan-task-id',channel:'desktop',state:'pending'}]}});

test('lifecycle joins stable plan assignment identity without inventing actual runs or exposing evidence',()=>{
 const task=brief();task.source={secretaryInstanceId:'instance',sourceIdentity:'stable-source',snapshotVersion:'older',date:'2026-11-15',taskId:'old-task-id',minutes:30,category:'work',planId:'old-plan',importedAt:'2026-11-15T00:00:00Z'};
 const assignments:AssignmentMap={'changed-plan-task-id':{taskKey:'a'.repeat(64),secretaryInstanceId:'instance',sourceIdentity:'stable-source',assignee:'hermione',version:2,updatedAt:'2026-11-16T00:00:00Z',execution:'unavailable'}};
 const result=taskLifecycle(state([task]),snapshot(),assignments);
 assert.equal(result[0].sourceState,'matched');assert.equal(result[0].sourceAssignee,'hermione');
 assert.equal(result[0].sourceAssignmentVersion,2);assert.equal(result[0].reminders[0].state,'pending');
 assert.equal(result[0].actualRun,null);assert.equal(result[0].execution,'unavailable');
 assert.equal(result[0].projectId,p);assert.equal(result[0].taskId,a);
 assert(!JSON.stringify(result).includes('PRIVATE'));
 const wrong={...snapshot(),secretaryInstanceId:'other'};
 const missing=taskLifecycle(state([task]),wrong,assignments)[0];
 assert.equal(missing.sourceState,'not_in_selected_plan');assert.equal(missing.sourceAssignee,undefined);assert.deepEqual(missing.reminders,[]);
});

test('daily briefing identifies explicit due dates, carryover and dependencies without changing saved state',()=>{
 const one=brief(),two=brief(b);
 one.coordination={assignee:'owner',plannedDate:'2026-11-15',dueDate:'2026-11-15',priority:'high',dependencies:[b]};one.dependencyBlockers=[b];
 two.workState='completed';
 const projects=state([one,two]);const before=JSON.stringify(projects);
 const result=officeBriefing(projects,null,{},'2026-11-16');
 assert.equal(result.overdue.length,1);assert.equal(result.carryover.length,1);assert.equal(result.dependencies.length,1);
 assert.equal(result.completed.length,1);assert.equal(result.planState,'unavailable');
 assert.equal(result.overdue[0].dueDate,'2026-11-15');assert.equal(JSON.stringify(projects),before);
 assert(!JSON.stringify(result).includes('PRIVATE'));
 const noDates=officeBriefing(state([brief()]),null,{},'2026-11-16');
 assert.deepEqual(noDates.overdue,[]);assert.deepEqual(noDates.carryover,[]);
 assert.throws(()=>officeBriefing(projects,null,{},'2026-02-30'),/date/i);
});

test('briefing flags scheduled overlaps, invalid intervals, over-capacity and unplaced due work',()=>{
 const saved=snapshot();const first=saved.plan!.tasks[0];
 saved.plan!.capacity=30;
 saved.plan!.tasks.push({...first,id:'second',sourceIdentity:'second',title:'Other source task',start:'09:15',end:'09:45'});
 saved.plan!.tasks.push({...first,id:'unplaced',sourceIdentity:'unplaced',title:'Unplaced due task',placement:'unscheduled',start:null,end:null,dueDate:'2026-11-16',priority:'urgent'});
 saved.plan!.tasks.push({...first,id:'invalid',sourceIdentity:'invalid',title:'Invalid interval',start:'10:00',end:'09:00'});
 const result=officeBriefing(emptyProjects(),saved,{},'2026-11-16');
 assert.equal(result.planState,'saved');assert.equal(result.unscheduled.length,1);assert.equal(result.dueToday.length,1);
 assert(result.conflicts.some(x=>x.kind==='overlap'));assert(result.conflicts.some(x=>x.kind==='invalid_interval'));assert(result.conflicts.some(x=>x.kind==='capacity'));
 assert.equal(result.sourceFreshness,'saved-plan-not-rescanned');
 assert(!JSON.stringify(result).includes('fingerprint'));
});

test('terminal outcomes leave carryover/deadline proposals and duplicate source mapping is explicit',()=>{
 const done=brief(),cancelled=brief(b);done.workState='completed';cancelled.workState='cancelled';
 for(const task of [done,cancelled])task.coordination={assignee:null,plannedDate:'2026-11-14',dueDate:'2026-11-14',priority:'normal',dependencies:[]};
 const result=officeBriefing(state([done,cancelled]),null,{},'2026-11-16');
 assert.deepEqual(result.carryover,[]);assert.deepEqual(result.overdue,[]);assert.equal(result.cancelled.length,1);
 const imported=brief();imported.source={secretaryInstanceId:'instance',sourceIdentity:'stable-source',snapshotVersion:'saved',date:'2026-11-16',taskId:'old',minutes:30,category:'work',planId:'plan',importedAt:'2026-11-16T00:00:00Z'};
 const saved=snapshot();saved.plan!.tasks.push({...saved.plan!.tasks[0],id:'duplicate'});
 assert.equal(taskLifecycle(state([imported]),saved,{})[0].sourceState,'ambiguous');
});

test('linked deadlines are not double-counted and Hub completion does not hide an open source deadline',()=>{
 const task=brief();task.source={secretaryInstanceId:'instance',sourceIdentity:'stable-source',snapshotVersion:'saved',date:'2026-11-16',taskId:'old',minutes:30,category:'work',planId:'plan',importedAt:'2026-11-16T00:00:00Z'};
 const saved=snapshot();saved.plan!.tasks[0].dueDate='2026-11-15';
 assert.equal(officeBriefing(state([task]),saved,{},'2026-11-16').overdue.length,1);
 task.workState='completed';
 const completed=officeBriefing(state([task]),saved,{},'2026-11-16');
 assert.equal(completed.overdue.length,1);assert.equal(completed.overdue[0].title,'Source task');
 task.workState='open';task.coordination={assignee:null,plannedDate:null,dueDate:'2026-11-17',priority:'normal',dependencies:[]};
 assert(officeBriefing(state([task]),saved,{},'2026-11-16').conflicts.some(item=>item.kind==='deadline_mismatch'));
});

test('a snapshot from another date cannot supply this briefing’s assignments or reminders',()=>{
 const task=brief();task.source={secretaryInstanceId:'instance',sourceIdentity:'stable-source',snapshotVersion:'saved',date:'2026-11-16',taskId:'old',minutes:30,category:'work',planId:'plan',importedAt:'2026-11-16T00:00:00Z'};
 const result=officeBriefing(state([task]),snapshot(),{},'2026-11-17');
 assert.equal(result.planState,'unavailable');assert.equal(result.lifecycle[0].sourceState,'unavailable');
 assert.deepEqual(result.lifecycle[0].reminders,[]);
});
