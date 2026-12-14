import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { discordDeliveryMessage, deliverPendingDiscordEvents } from '../src/hogwarts/discord-delivery.ts';
import { enqueueDiscordOutbox, readDiscordOutbox } from '../src/hogwarts/discord-outbox.ts';
import { checkOutputSummary, projectOfficeActivity, projectRunLog } from '../src/hogwarts/office-activity.ts';
import type { ProjectState } from '../src/hogwarts/project-contracts.ts';
import { emptyRunLedger, type LedgerState } from '../src/hogwarts/run-ledger-contracts.ts';
import { createTaskEvidenceHandler } from '../src/hogwarts/task-evidence-handler.ts';
import { publishNewVaultFile } from '../src/hogwarts/vault-filesystem.ts';

test('Windows lesson EPERM fallback publishes once, removes staging and protects exclusions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'v1-vault-copy-'));
  const parent = 'Agents/hermione-granger/lessons';
  const path = parent + '/lesson.md';
  const denied = async () => { throw Object.assign(new Error('No hard links'), { code:'EPERM' }); };
  try {
    await mkdir(join(root,parent), { recursive:true });
    const options = { platform:'win32' as const, linkFile:denied };
    await publishNewVaultFile(root,path,'original',async()=>{},options);
    await assert.rejects(publishNewVaultFile(root,path,'replacement',async()=>{},options), { status:409 });
    await assert.rejects(publishNewVaultFile(root,'Personal/auth.json','private',async()=>{},options), { status:403 });
    assert.equal(await readFile(join(root,path),'utf8'),'original');
    assert.deepEqual(await readdir(join(root,parent)), ['lesson.md']);
    const late = parent+'/late.md';
    await assert.rejects(publishNewVaultFile(root,late,'replacement',async()=>{},{
      ...options, linkFile:async()=>{await writeFile(join(root,late),'winner'); await denied();}
    }), {status:409});
    assert.equal(await readFile(join(root,late),'utf8'),'winner');
  } finally { await rm(root,{recursive:true,force:true}); }
});

const projectId = 'a'.repeat(24), taskId = 'b'.repeat(24);
const task = { id: taskId, title:'Improve lesson tests', brief:'Cover versioned lessons. token=mock-secret',
  acceptance:'Keep vault paths restricted.', status:'planned' as const, development:[], reviews:[] };
const projects: ProjectState = {version:1,revision:8,projects:[
  {id:projectId,name:'Office',repository:'fixture',memoryScope:'fixture',tasks:[task]},
]};
const runId = 'development-test-attempt';
const start = {runId,projectId,taskId,agentId:'harry-development',role:'development',inputManifestRef:'manifest:'+'f'.repeat(64)} as LedgerState['runs'][number]['start'];
const active = {...emptyRunLedger(),activeRunId:runId,runs:[{start,state:'running',usage:null,fence:1}]} satisfies LedgerState;

test('castle shows the actual worker and elapsed start, then clears the banner on settlement', async () => {
  const at = '2026-12-13T01:00:00.000Z';
  const ledger = {...active, outbox:[{at,runId,projectId,taskId,revision:2,kind:'run.started' as const,
    id:'c'.repeat(64),payloadDigest:'d'.repeat(64),acknowledged:false}]};
  const snapshot = projectOfficeActivity(projects,ledger,{agents:[]});
  assert.deepEqual(snapshot.agents.map(agent=>agent.state),['Idle','Idle','Working','Idle','Idle','Idle']);
  assert.equal(snapshot.agents[2].startedAt, at);
  assert.equal(snapshot.tasks[0].status, 'Working');
  const settled = projectOfficeActivity(projects,{...ledger,activeRunId:null,runs:[{...active.runs[0],state:'completed'}]},{agents:[]});
  assert.equal(settled.agents[2].state,'Idle');
  assert.equal(settled.tasks[0].status,'Completed');
  const failedCheck = projectOfficeActivity(projects,{...ledger,activeRunId:null,runs:[
    {...active.runs[0],state:'completed'},
  ]},{agents:[]},new Set([runId]));
  assert.equal(failedCheck.agents[2].state,'Needs Review');
  const runLog = projectRunLog(task, active.runs[0], ['tests/lesson.test.ts']);
  assert.match(runLog.request,/\[REDACTED\]/);
  assert.equal(runLog.settlement,'Working');
  assert.deepEqual(runLog.files,['tests/lesson.test.ts']);
  assert.deepEqual(checkOutputSummary(Buffer.from('# pass 2\n# fail 1').toString('base64'),
    Buffer.from('ERR_MODULE_NOT_FOUND\nBearer never-return-this').toString('base64')),
    {passed:2,failed:1,codes:['ERR_MODULE_NOT_FOUND']});
  const request = new Request('http://127.0.0.1:3000/api/hogwarts/task-evidence?view=office',{headers:{host:'127.0.0.1:3000'}});
  let calls=0;
  const denied = createTaskEvidenceHandler({local:()=>true,access:async()=>false,activity:async()=>{calls++;return snapshot;}});
  assert.equal((await denied(request)).status,401);
  assert.equal(calls,0);
  const accepted = createTaskEvidenceHandler({local:()=>true,access:async()=>true,activity:async()=>snapshot});
  assert.deepEqual(await (await accepted(request)).json(),snapshot);
});

test('headmaster milestone formats safe fields and network failure stays in the outbox', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'v1-headmaster-'));
  const now = () => new Date('2026-12-13T02:00:00Z');
  try {
    const {entry} = await enqueueDiscordOutbox({idempotencyKey:'milestone-synthetic',
      action:'event_notice',payload:null,correlation:{projectId,taskId,runId,threadId:null},
      event:{kind:'agent_progress',role:'development',state:'completed',milestone:{
        agent:'Harry',title:'token=do-not-export',files:['tests/safe.test.ts','Personal/private.md','src/auth.ts'],check:'passed',
      }}},{directory,now});
    const message=discordDeliveryMessage(entry);
    assert.deepEqual(message.allowedMentions,{parse:[]});
    const json=JSON.stringify(message);
    assert.match(json,/Dumbledore — Headmaster/);
    assert.match(json,/Private task/);
    assert.match(json,/safe\.test\.ts/);
    assert.doesNotMatch(json,/do-not-export|Personal|src\/auth/);
    const release=await enqueueDiscordOutbox({idempotencyKey:'release-synthetic',action:'event_notice',payload:null,
      event:{kind:'release_milestone',version:'v1.0'}},{directory,now});
    assert.match(JSON.stringify(discordDeliveryMessage(release.entry)),/Hogwarts Office v1\.0/);
    await deliverPendingDiscordEvents(directory,async()=>{throw new Error('Discord is offline');},{now,cards:()=>[]});
    assert.deepEqual((await readDiscordOutbox(directory)).entries.map(item=>item.status),['unknown_delivery','unknown_delivery']);
  } finally { await rm(directory,{recursive:true,force:true}); }
});
