import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {TopBar} from '../src/components/hogwarts/TopBar.tsx';
import {DirectMessage,instruction} from '../app/hogwarts/direct-work.tsx';
import {changeProjects,readProjects} from '../src/hogwarts/projects.ts';
import {createProjectHandlers} from '../src/hogwarts/project-handler.ts';
import {projectOfficeActivity} from '../src/hogwarts/office-activity.ts';
import {emptyRunLedger} from '../src/hogwarts/run-ledger-contracts.ts';

test('Rooms and Operator are peers of Castle inside primary navigation',()=>{
  const html=renderToStaticMarkup(<TopBar current="castle" select={()=>{}}>+ New Project</TopBar>);
  const nav=html.split('</nav>')[0];
  assert.match(nav,/class="h4-tabs".*Castle.*Connections.*rooms-menu.*Rooms.*operator-menu.*Operator/i);
  assert.doesNotMatch(html.split('</nav>')[1],/popover/);
});

test('owner creates a project atomically, assigns a direct task and appends a scoped reply',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'office-direct-'));
  try {
    const api=createProjectHandlers({localMode:()=>true,authorize:async()=>true,save:c=>changeProjects(c,{directory})});
    const origin='http://127.0.0.1:3000';
    const post=(body:object,key:string)=>api.POST(new Request(origin+'/api/hogwarts/projects',{method:'POST',
      headers:{host:'127.0.0.1:3000',origin,'content-type':'application/json','idempotency-key':key},body:JSON.stringify(body)}));
    const create={action:'create_project',expectedRevision:0,name:'Atlas',goal:'Map the area',repository:'C:/Atlas',firstTask:'Review the map'};
    assert.equal((await post(create,'new-project-1234')).status,200);
    assert.equal((await post(create,'new-project-1234')).status,200);
    const state=await readProjects(directory);
    assert.equal(state.revision,1);
    const p=state.projects[0];
    assert.equal(p.goal,create.goal);
    assert.equal(p.tasks.length,1);
    assert.notEqual(p.tasks[0].id,p.id);
    assert.equal(p.tasks[0].title,create.firstTask);
    const task={...instruction(p,'ron','Track this request'),expectedRevision:1};
    assert.equal((await post(task,'task-direct-1234')).status,200);
    assert.equal((await post(task,'task-direct-stale')).status,409);
    const saved=(await readProjects(directory)).projects[0];
    const assigned=saved.tasks[1];
    assert.equal(assigned.coordination?.assignee,'ron');
    assert.equal(assigned.executionApproval,undefined);
    assert.equal(instruction(saved,'harry','wrong agent',assigned.id),null);
    assert.equal(instruction(saved,'ron','wrong project','f'.repeat(24)),null);
    assert.equal((await post({...instruction(saved,'ron','Any updates?',assigned.id),expectedRevision:2},'reply-direct-123')).status,200);
    const final=await readProjects(directory);
    const activity=projectOfficeActivity(final,emptyRunLedger(),{agents:[]});
    const item=activity.inbox.find(r=>r.taskId===assigned.id)!;
    assert.equal(item.agent,'Ron');
    assert.equal(item.lastReply,'Any updates?');
    assert.equal(item.runId,null);
    const html=renderToStaticMarkup(<DirectMessage character="ron" selector={null} project={final.projects[0]}
      busy={false} save={async()=>false} create={()=>{}} revision={3} activity={activity}/>);
    assert.match(html,/Talk to Ron.*Send \/ Assign.*Track this request.*Any updates/s);
    assert.doesNotMatch(html,/Review the map/);
  } finally { await rm(directory,{recursive:true,force:true}); }
});
