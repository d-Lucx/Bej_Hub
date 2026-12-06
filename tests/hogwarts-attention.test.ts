import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectAttention } from '../src/hogwarts/attention.ts';
import { emptyProjects,type ProjectTask,type ProjectWorkspace } from '../src/hogwarts/project-contracts.ts';
const now=new Date('2026-11-16T18:00:00Z');
const brief=(id:string,status:ProjectTask['status']='planned'):ProjectTask=>({id,title:id,brief:'Private scope',acceptance:'Private criteria',status,development:[],reviews:[]});
const project=(id:string,tasks:ProjectTask[]):ProjectWorkspace=>({id,name:id,repository:'',memoryScope:`projects/${id}`,tasks});
function approve(task:ProjectTask,projectId:string){task.executionApproval={version:1,approvalId:'approval-request-key',projectId,taskId:task.id,state:'approved',approvedAt:'2026-11-16T17:00:00Z',expiresAt:'2026-11-17T17:00:00Z',developmentRevision:0,network:false,vault:false,externalChanges:false,policy:{model:'model',allowedPaths:['src/a.ts'],tools:['read_files'],maxMinutes:30,tokenBudget:1000,maxCostUsd:0}};return task;}
const p='111111111111111111111111';const q='222222222222222222222222';const a='aaaaaaaaaaaaaaaaaaaaaaaa';const b='bbbbbbbbbbbbbbbbbbbbbbbb';
test('attention ranks owner actions across projects, excludes verified and does not expose briefs',()=>{
 const ready=approve(brief(a),p);const s={...emptyProjects(),projects:[project(p,[ready,brief(b,'verified')]),project(q,[brief(a,'awaiting_qa'),brief(b,'changes_requested'),brief('cccccccccccccccccccccccc')])]};
 const result=projectAttention(s,now);assert.deepEqual(result.items.map(i=>i.kind),['changes_requested','awaiting_qa','approval_required','runtime_pending']);
 assert.equal(result.total,5);assert.equal(result.verified,1);assert.equal(result.ownerActions,3);assert.equal(result.counts.runtime_pending,1);
 assert.equal(result.items[0].projectId,q);assert(!JSON.stringify(result).includes('Private scope'));assert(!JSON.stringify(result).includes('Private criteria'));
});
test('expired, revoked, invalidated, wrong-project and changed-revision approvals need attention',()=>{
 for(const mode of ['expired','revoked','invalidated','project','revision','malformed']){
  const task=approve(brief(a),p);const grant=task.executionApproval!;
  if(mode==='expired')grant.expiresAt='2026-11-16T17:00:00Z';if(mode==='revoked')grant.state='revoked';if(mode==='invalidated')grant.state='invalidated';if(mode==='project')grant.projectId=q;if(mode==='revision')task.development=[{revision:1,session:'dev',evidence:'checks',recordedAt:now.toISOString()}];if(mode==='malformed')grant.policy.maxMinutes=31;
  const result=projectAttention({...emptyProjects(),projects:[project(p,[task])]},now);assert.equal(result.items[0].kind,'approval_required',mode);assert.equal(result.ownerActions,1,mode);
 }
});
test('manual QA work is classified before approval requirements and ordering is stable',()=>{
 const left=project(p,[brief(b,'awaiting_qa'),brief(a,'awaiting_qa')]);const right=project(q,[brief(a,'awaiting_qa')]);
 const state={...emptyProjects(),projects:[right,left]};const before=JSON.stringify(state);
 const result=projectAttention(state,now);assert.deepEqual(result.items.map(i=>[i.projectId,i.taskId]),[[p,a],[p,b],[q,a]]);assert.equal(JSON.stringify(state),before);
 assert.deepEqual(projectAttention(emptyProjects(),now).items,[]);
});

test('attention prioritizes blocked briefs, counts outcomes and omits private owner evidence',()=>{
 const blocked=approve(brief(a,'verified'),p);blocked.workState='blocked';
 blocked.workHistory=[{from:'open',to:'blocked',actor:'owner',note:'PRIVATE REASON',recordedAt:now.toISOString(),developmentRevision:0}];
 const completed=brief(b,'verified');completed.workState='completed';
 const cancelled=brief('cccccccccccccccccccccccc');cancelled.workState='cancelled';
 const state={...emptyProjects(),projects:[project(p,[blocked,completed,cancelled,brief('dddddddddddddddddddddddd','changes_requested'),brief('eeeeeeeeeeeeeeeeeeeeeeee','verified')])]};
 const result=projectAttention(state,now);
 assert.deepEqual(result.items.map(i=>i.kind),['blocked','changes_requested']);
 assert.equal(result.counts.blocked,1);assert.equal(result.completed,1);assert.equal(result.cancelled,1);
 assert.equal(result.verified,3);assert.equal(result.total,5);assert.equal(result.ownerActions,2);
 assert(!JSON.stringify(result).includes('PRIVATE REASON'));
});

test('reopened prerequisites surface even for QA-passed dependent work',()=>{
 const task=brief(a,'verified');task.dependencyBlockers=[b];
 const result=projectAttention({...emptyProjects(),projects:[project(p,[task])]},now);
 assert.equal(result.items[0]?.kind,'dependency_blocked');
 assert.equal(result.ownerActions,1);
});

test('project scope reconciles the list and every count even when task IDs repeat',()=>{
 const completed=brief(b,'verified');completed.workState='completed';
 const cancelled=brief('cccccccccccccccccccccccc');cancelled.workState='cancelled';
 const state={...emptyProjects(),projects:[project(p,[approve(brief(a),p),completed,cancelled]),project(q,[brief(a,'awaiting_qa'),brief(b,'changes_requested')])]};
 const before=JSON.stringify(state);
 const left=projectAttention(state,now,p),right=projectAttention(state,now,q);
 assert.deepEqual(left.items.map(item=>[item.projectId,item.taskId,item.kind]),[[p,a,'runtime_pending']]);
 assert.deepEqual(left.counts,{blocked:0,dependency_blocked:0,changes_requested:0,awaiting_qa:0,approval_required:0,runtime_pending:1});
 assert.deepEqual([left.ownerActions,left.completed,left.cancelled,left.verified,left.total],[0,1,1,1,3]);
 assert.deepEqual(right.items.map(item=>[item.projectId,item.taskId]),[[q,b],[q,a]]);
 assert.deepEqual([right.ownerActions,right.completed,right.cancelled,right.verified,right.total],[2,0,0,0,2]);
 assert.equal(projectAttention(state,now).total,5);
 assert.equal(JSON.stringify(state),before);
});

test('empty and unavailable projects keep zero counts without broadening to all projects',()=>{
 const state={...emptyProjects(),projects:[project(p,[brief(a)]),project(q,[])]};
 for(const projectId of [q,'9'.repeat(24)]){
  const result=projectAttention(state,now,projectId);
  assert.deepEqual(result,projectAttention(emptyProjects(),now));
 }
 assert.equal(projectAttention(state,now).ownerActions,1);
});
