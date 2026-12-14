import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createTriageHandlers } from '../src/hogwarts/triage-handler.ts';
import { createOwnerBootstrap, consumeOwnerBootstrap } from '../src/hogwarts/local-owner.ts';
import { defaultHogwartsAgents } from '../src/hogwarts/agent-manifests.ts';
import { saveAgentLesson } from '../src/hogwarts/vault-memory-broker.ts';
import { browseOfficeMemory } from '../src/hogwarts/office-memory.ts';
import { capabilities } from '../src/hogwarts/office-capabilities.ts';
import { projectOfficeActivity } from '../src/hogwarts/office-activity.ts';
import { emptyRunLedger } from '../src/hogwarts/run-ledger-contracts.ts';
import type { ProjectState } from '../src/hogwarts/project-contracts.ts';
import type { OperatorSnapshot } from '../src/hogwarts/operator-handler.ts';

const projectId='a'.repeat(24), taskId='b'.repeat(24);
const agents=defaultHogwartsAgents();

test('GET office memory authenticates before browsing and only returns safe project summaries', async t=>{
  const base=await mkdtemp(join(tmpdir(),'office-front-'));
  t.after(()=>rm(base,{recursive:true,force:true}));
  const root=join(base,'vault'), ownerDirectory=join(base,'owner');
  for (const folder of ['Personal','Hogwarts Office/Projects/Personal','Hogwarts Office/Projects/Restricted Section',
    'Hogwarts Office/Projects/.obsidian','Hogwarts Office/Projects/Alpha']) {
    await mkdir(join(root,folder),{recursive:true});
    await writeFile(join(root,folder,'notes.md'),folder.endsWith('Alpha')?
      '---\nmeta: skip\n---\n# Release\nVerify the queue.\n\nSkip this paragraph.':'forbidden');
  }
  let reads=0;
  const api=createTriageHandlers({ownerDirectory,agentsDirectory:join(base,'agents'),projectDirectory:join(base,'projects'),
    vaultRoots:async()=>{reads++;return [root];}});
  const get=(cookie='')=>api.vaultStatus(new Request('http://127.0.0.1:3000/api/hogwarts/memory?view=office',
    {headers:{host:'127.0.0.1:3000',cookie}}));
  const denied=await get();
  assert.equal(denied.status,401);
  assert.equal(reads,0);
  assert.match(denied.headers.get('cache-control')!,/no-store/);
  const session=await consumeOwnerBootstrap(await createOwnerBootstrap(ownerDirectory),ownerDirectory);
  const res=await get('bej_hogwarts='+session);
  assert.equal(res.status,200);
  const data=await res.json();
  assert.deepEqual(data.cards,[{agent:'Project',date:data.cards[0].date,title:'Release',summary:'Verify the queue.'}]);
});

test('lessons require matching project and active namespace and do not expose raw provenance',async t=>{
  const root=await mkdtemp(join(tmpdir(),'office-lesson-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const agent=agents.find(a=>a.agentId==='hermione-granger')!;
  const prefix=agent.memoryScope+'lessons/';
  await saveAgentLesson(root,{version:1,agentId:agent.agentId,projectId,readPrefixes:[prefix],writeLessonPrefix:prefix,
    explicitPersonalNotes:[],allowPolicyWrites:false,allowSourceEdits:false},
    {lessonId:'learning-'+taskId,kind:'observation',summary:'Check the version before writing.',
      evidenceRef:'evidence:'+'c'.repeat(64),runId:'research-example',taskId},{markdown:true});
  const rows=await browseOfficeMemory(root,agents,[projectId]);
  assert.equal(rows.cards.length,1);
  assert.equal(rows.cards[0].agent,agent.displayName);
  assert.equal(rows.cards[0].summary,'Check the version before writing.');
  assert.doesNotMatch(JSON.stringify(rows),/research-example|evidence:/);
  assert.equal((await browseOfficeMemory(root,agents,[taskId])).cards.length,0);
  assert.equal((await browseOfficeMemory(root,[{...agent,status:'disabled'}],[projectId])).cards.length,0);
});

test('Ask Me includes open reviews and unanswered findings once, excluding closed work',()=>{
  const task={id:taskId,title:'Check release',brief:'Review',acceptance:'Pass',status:'changes_requested' as const,
    development:[],reviews:[{revision:1,session:'qa',findings:'Which version?',outcome:'changes_requested' as const,recordedAt:new Date().toISOString()}]};
  const projects:ProjectState={version:1,revision:3,projects:[{id:projectId,name:'Office',memoryScope:'office',repository:'repo',
    tasks:[task,{...task,id:'c'.repeat(24),workState:'completed'},{...task,id:'d'.repeat(24),status:'awaiting_qa'}]}]};
  const result=projectOfficeActivity(projects,emptyRunLedger(),{agents});
  assert.deepEqual(result.inbox.map(i=>i.label),['Question','Needs Review']);
  assert.equal(result.inbox[0].context,'Which version?');
  assert.equal(result.projectRevision,3);
});

test('Capabilities maps real manifest permissions and never invents an engine for Ron',()=>{
  const activity=projectOfficeActivity({projects:[],revision:0,version:1},emptyRunLedger(),{agents});
  const snapshot={roster:{agents},discordOutbox:{entries:[]},vaultLayout:null} as unknown as OperatorSnapshot;
  const result=capabilities(activity,snapshot,false);
  assert.deepEqual(result.agents.map(a=>a.name),['Dumbledore','Hermione','Harry','Ron','Cedric','Minerva']);
  assert.equal(result.agents[1].engine,'Codex CLI');
  assert.equal(result.agents[2].tests,'Allowed');
  assert.equal(result.agents[3].engine,'Manual');
  assert.deepEqual(result.agents.map(a=>a.skills[0]),['daily-briefing','codebase-research','feature-implementation','task-triage','regression-verification','schedule-planning']);
  snapshot.roster.agents = snapshot.roster.agents.filter(a=>a.agentId!=='ron-weasley').map(a=>({...a,skills:['using-superpowers']}));
  const previous=capabilities(activity,snapshot,false);
  assert.equal(previous.agents[3].engine,'Unassigned');
  assert.deepEqual(previous.agents.map(a=>a.skills),result.agents.map(a=>a.skills));
  assert.doesNotMatch(JSON.stringify(result),/secretRefs|instructions/);
});
