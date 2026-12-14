import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { officeBriefing, sceneOccupancy } from '../src/components/hogwarts/office-briefing.ts';
import { AgentStatusBanner } from '../app/hogwarts/office-activity.tsx';
import { CharacterDrawer } from '../src/components/hogwarts/CharacterDrawer.tsx';
import { defaultHogwartsAgents } from '../src/hogwarts/agent-manifests.ts';
import { emptyRunLedger } from '../src/hogwarts/run-ledger-contracts.ts';
import { projectOfficeActivity } from '../src/hogwarts/office-activity.ts';
import type { OperatorSnapshot } from '../src/hogwarts/operator-handler.ts';
import type { TodayRecords } from '../src/components/hogwarts/castle-office-data.ts';
import type { OfficeTask } from '../src/lib/hogwarts/office-types.ts';
import { getTimeOfDayLightingPreset } from '../src/scene/lighting.ts';

const agents=defaultHogwartsAgents();
const activity=projectOfficeActivity({version:1,revision:1,projects:[]},emptyRunLedger(),{agents});
const operator={roster:{agents},qaInbox:[{acknowledged:true},{acknowledged:false}]} as unknown as OperatorSnapshot;
const noop=()=>{};

test('briefing counts open decisions and distinguishes unavailable sources from empty plans',()=>{
  assert.equal(officeBriefing(null,null,null,null),null);
  const partial=officeBriefing(null,activity,null,null)!;
  assert.match(partial.summary,/unavailable/);
  assert.match(partial.secretary,/unavailable/);
  const today={snapshot:{date:'2026-12-14',plan:{tasks:[{},{}]}}} as TodayRecords;
  const result=officeBriefing(today,activity,operator,2)!;
  assert.match(result.secretary,/2 tasks for 2026-12-14/);
  assert.equal(result.count,3);
  assert.match(result.summary,/3 items/);
});

test('scene observations exclude props and count empty rooms as observed simulated zero',()=>{
  const hall={room:'great_hall' as const,x:0,y:0,z:0,nodeId:'hall'};
  const samples=sceneOccupancy({harry:hall,ron:hall,hedwig:hall,sorting_hat:hall},new Date());
  assert.equal(samples.find(s=>s.room==='great_hall')?.value,2);
  assert.equal(samples.find(s=>s.room==='library')?.value,0);
  assert.ok(samples.every(s=>s.source==='simulated'));
});

test('status strip has accessible inspector controls for the four live profiles',()=>{
  const html=renderToStaticMarkup(<AgentStatusBanner snapshot={activity} enabled unavailable={false} onTasks={noop} onInspect={noop}/>);
  for(const agent of activity.agents) assert.ok(html.includes('aria-label="Inspect '+agent.name+'"'));
});

test('inspector shows real manifest skills and only offers an eligible saved handoff',()=>{
  const task={id:'project:task',projectId:'project',taskId:'task',title:'Review an input',assigneeId:'harry',status:'ASSIGNED'} as OfficeTask;
  const render=(row:OfficeTask)=>renderToStaticMarkup(<CharacterDrawer activity={activity} operator={operator}
    character="harry" tasks={[row]} available reducedMotion busy={false} save={async()=>false}
    handoff={noop} onClose={noop} locate={noop} openTasks={noop}/>);
  const html=render(task);
  assert.match(html,/Codex CLI/);
  assert.match(html,/feature implementation · bug fixing · targeted testing · patch proposal/);
  assert.match(html,/Review an input/);
  assert.match(html,/Task to Transfer/);
  assert.doesNotMatch(render({...task,status:'IN_PROGRESS'}),/Task to Transfer/);
});

test('prototype daylight and night preserve warm daylight key and stronger night candles',()=>{
  const noon=getTimeOfDayLightingPreset(new Date(2026,11,14,12));
  const night=getTimeOfDayLightingPreset(new Date(2026,11,14,0));
  assert.equal(noon.keyColor,0xfff1d6);
  assert.equal(noon.keyIntensity,1.72);
  assert.equal(night.pointLightMultiplier,1.25);
  assert.equal(noon.pointLightMultiplier,0.55);
});
