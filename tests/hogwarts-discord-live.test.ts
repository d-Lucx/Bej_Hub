import { consumeAdmissionCardApproval, previewAdmissionCardApproval } from '../src/hogwarts/admission-action-approval.ts';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { BaseGuildTextChannel, Client, MessageCreateOptions } from 'discord.js';
import { createDiscordCommandHandlers } from '../src/hogwarts/discord-command-handler.ts';
import { approvalButtonId, deliverPendingDiscordEvents, DiscordDeliveryRefusal, discordDeliveryMessage, guildDiscordDelivery, syncDiscordCardResolutions } from '../src/hogwarts/discord-delivery.ts';
import { hogwartsExtendedCommand, hogwartsReadCommand } from '../src/hogwarts/discord-office.ts';
import { claimDiscordDelivery, enqueueDiscordOutbox, readDiscordOutbox, recoverDiscordDeliveryClaims, type DiscordDeliveryEvent } from '../src/hogwarts/discord-outbox.ts';
import { createOfficeApprovalButtonHandler, discordOfficeSettings } from '../src/hogwarts/discord-runtime.ts';
import { decideAdmissionCard, issueAdmissionCard, readAdmissionCards, readWorkerAdmission, reviewWorkerAdmission, applyWorkerAdmission } from '../src/hogwarts/worker-admission.ts';
import { liveDiscordEnabled } from '../src/hogwarts/connection.ts';
import { emptyProjects } from '../src/hogwarts/project-contracts.ts';
import type { SecretarySnapshot } from '../src/hogwarts/contracts.ts';

const settings=discordOfficeSettings({NODE_ENV:'test',DISCORD_BOT_TOKEN:'disposable-token-123456789',
  DISCORD_APPLICATION_ID:'100000000000000001',DISCORD_GUILD_ID:'100000000000000002',DISCORD_CHANNEL_ID:'100000000000000003',
  DISCORD_ALLOWED_USER_IDS:'100000000000000004'});
const owner={guildId:settings.DISCORD_GUILD_ID,channelId:settings.DISCORD_CHANNEL_ID,userId:settings.DISCORD_ALLOWED_USER_IDS[0]};
const auth=async()=>true;
const clock=(value:string)=>()=>new Date(value);
const active=clock('2026-12-04T04:00:00Z');
const quiet=clock('2026-12-04T15:00:00Z');
const origin='http://127.0.0.1:3000';
const responseId='100000000000000008',threadId='100000000000000009';
const correlation={projectId:'a'.repeat(24),taskId:'b'.repeat(24),runId:'fixture-run-id',threadId:null};

async function fixture(run:(directory:string)=>Promise<void>){
  const directory=await mkdtemp(join(tmpdir(),'bej-discord-live-'));
  try{await run(directory);}finally{await rm(directory,{recursive:true,force:true});}
}
function request(body?:unknown,{crossOrigin=false,spoof=false}={}){
  return new Request(origin+'/api/discord/command',{
    method:body?'POST':'GET',
    headers:{host:'127.0.0.1:3000',...(body?{origin:crossOrigin?'https://outside.invalid':origin,'content-type':'application/json'}:{}),
      ...(spoof?{'x-bej-actor':'owner'}:{})},body:body?JSON.stringify(body):undefined,
  });
}
function interaction(id:string,decision:'approve'|'deny',messages:string[],identity=owner){
  const reply=async(value:{content?:string})=>{if(value.content)messages.push(value.content);};
  return {...identity,user:{id:identity.userId},customId:approvalButtonId(id,decision),reply,deferReply:reply,editReply:reply};
}
const queue=(directory:string,id:string,event:DiscordDeliveryEvent,now=active)=>
  enqueueDiscordOutbox({idempotencyKey:id,action:'event_notice',payload:null,event,correlation:event.kind==='approval_card'?null:correlation},{directory,now});

test('owner and channel restrictions close both the web and button boundary before a decision',()=>fixture(async directory=>{
  const card=await issueAdmissionCard('pause',false,{directory,authorize:auth});
  const local=createDiscordCommandHandlers({directory,authorize:async()=>false});
  const payload={operation:'decide_admission',id:card.id,digest:card.digest,decision:'approve',approvalDigest:previewAdmissionCardApproval(card,'approve','hub').digest};
  assert.equal((await local.POST(request(payload,{spoof:true}))).status,403);
  const paired=createDiscordCommandHandlers({directory,authorize:auth});
  assert.equal((await paired.POST(request(payload,{crossOrigin:true}))).status,403);
  let changes=0;
  const button=createOfficeApprovalButtonHandler(settings,async()=>{
    changes++;
    return {decision:'approve',revision:1,state:'paused'};
  });
  for (const identity of [{...owner,userId:'222222222222222222'},{...owner,channelId:'222222222222222222'},
    {...owner,guildId:'222222222222222222'}]){
    const messages:string[]=[];
    await button(interaction(card.id,'approve',messages,identity));
    assert.match(messages[0],/restricted/);
    assert.doesNotMatch(messages[0],/222222/);
  }
  assert.equal(changes,0);
  assert.equal(readWorkerAdmission(directory).revision,0);
}));

test('a Discord click and web approval consume one record in a single admission journal',()=>fixture(async directory=>{
  const card=await issueAdmissionCard('pause',false,{directory,authorize:auth});
  const web=createDiscordCommandHandlers({directory,authorize:auth});
  const messages:string[]=[];
  const button=createOfficeApprovalButtonHandler(settings,(value,authorize)=>consumeAdmissionCardApproval(value,{directory,authorize,actorSource:'discord'}));
  const body={operation:'decide_admission',id:card.id,digest:card.digest,decision:'approve'};
  const [webResult]=await Promise.all([web.POST(request(body)),button(interaction(card.id,'deny',messages))]);
  const decision=readAdmissionCards(directory)[0].status;
  assert.ok(decision==='approve'||decision==='deny');
  assert.equal(readWorkerAdmission(directory).revision,1);
  assert.equal(readWorkerAdmission(directory).state,decision==='approve'?'paused':'open');
  assert.equal(webResult.status,decision==='approve'?200:409);
  assert.equal(messages.some(value=>value.startsWith('Decision saved')),decision==='deny');
  assert.equal((await web.POST(request(body))).status,409);
  await button(interaction(card.id,'approve',messages));
  assert.match(messages.at(-1)!,/already used/);
}));

test('stale revisions, wrong diffs and expired cards cannot authorize a worker change',()=>fixture(async directory=>{
  const card=await issueAdmissionCard('pause',false,{directory,now:active,authorize:auth});
  await assert.rejects(decideAdmissionCard({id:card.id,digest:'0'.repeat(64),decision:'approve'},{directory,now:active,authorize:auth}),/stale/);
  await assert.rejects(decideAdmissionCard({id:card.id,decision:'approve'},{directory,now:quiet,authorize:auth}),/expired/);
  await applyWorkerAdmission('pause',reviewWorkerAdmission('pause',directory).digest,{directory,now:active});
  await assert.rejects(decideAdmissionCard({id:card.id,decision:'deny'},{directory,now:active,authorize:auth}),/stale/);
  assert.equal(readWorkerAdmission(directory).revision,1);
}));

test('a web denial refreshes the original Discord card without posting a second message',()=>fixture(async directory=>{
  const card=await issueAdmissionCard('pause',false,{directory,now:active,authorize:auth});
  const cards=()=>readAdmissionCards(directory,active());
  await queue(directory,'fixture-delivered-card-'+card.id,{kind:'approval_card',cardId:card.id,action:'pause',
    revision:card.revision,expiresAt:card.expiresAt,ownerUrgent:false});
  let sent=0,edited=0;
  await deliverPendingDiscordEvents(directory,async()=>{sent++;return {messageId:responseId};},{now:active,cards});
  await decideAdmissionCard({id:card.id,digest:card.digest,decision:'deny'},{directory,now:active,authorize:auth});
  const sync=()=>syncDiscordCardResolutions(directory,async(entry,resolution)=>{
    assert.equal(entry.messageId,responseId);
    assert.equal(resolution,'deny');
    edited++;
  },{now:active,cards});
  await sync();await sync();
  assert.equal(sent,1);
  assert.equal(edited,1);
  assert.equal((await readDiscordOutbox(directory)).entries[0].cardResolution,'deny');
}));

test('quiet hours defer routine notices and allow only a persisted owner-urgent card',()=>fixture(async directory=>{
  const regular=await issueAdmissionCard('pause',false,{directory,now:quiet,authorize:auth});
  const urgent=await issueAdmissionCard('pause',true,{directory,now:quiet,authorize:auth});
  const cards=()=>readAdmissionCards(directory,quiet());
  for(const card of [regular,urgent])await queue(directory,'fixture-card-'+card.id,{
    kind:'approval_card',cardId:card.id,action:card.action,revision:card.revision,expiresAt:card.expiresAt,ownerUrgent:card.ownerUrgent,
  },quiet);
  await queue(directory,'fixture-progress-quiet',{kind:'task_progress',state:'blocked'},quiet);
  await queue(directory,'fixture-forged-urgent',{kind:'approval_card',cardId:regular.id,action:regular.action,
    revision:regular.revision,expiresAt:regular.expiresAt,ownerUrgent:true},quiet);
  const seen:string[]=[];
  const run=()=>deliverPendingDiscordEvents(directory,async entry=>{
    seen.push(entry.idempotencyKey);
    assert.deepEqual(discordDeliveryMessage(entry).allowedMentions,{parse:[]});
    return {messageId:responseId};
  },{now:quiet,cards});
  await run();await run();
  assert.deepEqual(seen,['fixture-card-'+urgent.id]);
  assert.equal((await readDiscordOutbox(directory)).entries.filter(entry=>entry.status==='pending').length,2);
  await assert.rejects(queue(directory,'fixture-refused-reminder',{kind:'reminder',state:'pending'} as never,quiet));
}));

test('known declines back off, ambiguous sends never auto-retry, and delivered events retain thread correlation',()=>fixture(async directory=>{
  let now=active();
  const clockNow=()=>now;
  const cards=()=>[];
  const first='fixture-progress-first',second='fixture-progress-second',uncertain='fixture-progress-unknown';
  await queue(directory,first,{kind:'task_progress',state:'planned'});
  await queue(directory,second,{kind:'agent_progress',state:'completed',role:'research'});
  await queue(directory,uncertain,{kind:'task_progress',state:'blocked'});
  const sent:string[]=[];
  let declined=true;
  const run=()=>deliverPendingDiscordEvents(directory,async(entry,thread)=>{
    sent.push(entry.idempotencyKey);
    if(entry.idempotencyKey===first&&declined){declined=false;throw new DiscordDeliveryRefusal('pending');}
    if(entry.idempotencyKey===uncertain)throw Error('Lost reply after send');
    if(entry.idempotencyKey===first)assert.equal(thread,threadId);
    return {messageId:responseId,threadId};
  },{now:clockNow,cards});
  await run();await run();
  assert.deepEqual(sent,[first,second,uncertain]);
  now=new Date(now.getTime()+31_000);
  await run();await run();
  assert.deepEqual(sent,[first,second,uncertain,first]);
  const crash='fixture-progress-crash';
  await queue(directory,crash,{kind:'task_progress',state:'verified'},clockNow);
  assert.ok(await claimDiscordDelivery(crash,{directory,now:clockNow}));
  await recoverDiscordDeliveryClaims(directory,now);
  await run();
  const entries=(await readDiscordOutbox(directory)).entries;
  assert.deepEqual(entries.map(entry=>entry.status),['delivered','delivered','unknown_delivery','unknown_delivery']);
  assert.ok(entries.slice(0,2).every(entry=>entry.correlation?.threadId===threadId));
  assert.equal(sent.includes(crash),false);
}));

test('Discord.js delivery rechecks parent privacy and routes progress only into its own task thread',()=>fixture(async directory=>{
  const queued=await queue(directory,'fixture-discordjs-progress',{kind:'agent_progress',state:'completed',role:'research'});
  const sent:{destination:string;body:MessageCreateOptions}[]=[];
  let publicParent=false;
  let threadParent=owner.channelId;
  const destination=(id:string)=>({
    id,guildId:owner.guildId,isSendable:()=>true,
    send:async(body:MessageCreateOptions)=>{
      sent.push({destination:id,body});
      return {id:responseId,startThread:async()=>({id:threadId})};
    },
  });
  const parent={...destination(owner.channelId),type:0,permissionsFor:()=>({has:()=>publicParent}),guild:{roles:{everyone:{}}},messages:{}};
  const client={isReady:()=>true,channels:{fetch:async(id:string)=>id===parent.id?parent:{
    ...destination(threadId),isThread:()=>true,parentId:threadParent,
  }}} as unknown as Client;
  const send=guildDiscordDelivery(client,parent as unknown as BaseGuildTextChannel,active);
  await send(queued.entry,null);
  await send(queued.entry,threadId);
  assert.deepEqual(sent.map(entry=>entry.destination),[parent.id,threadId]);
  assert.deepEqual(sent[0].body.allowedMentions,{parse:[]});
  assert.equal(sent[0].body.enforceNonce,true);
  assert.doesNotMatch(String(sent[0].body.content),/fixture-run-id/);
  threadParent='100000000000000099';
  await assert.rejects(send(queued.entry,threadId),DiscordDeliveryRefusal);
  publicParent=true;
  await assert.rejects(send(queued.entry,null),DiscordDeliveryRefusal);
  assert.equal(sent.length,2);
}));

test('allowed task context suppresses personal titles, note paths, secret text and ask echoes',async()=>{
  const reads={readProjects:async()=>emptyProjects(),readSnapshot:async():Promise<SecretarySnapshot>=>({
    version:1,secretaryInstanceId:'fixture',snapshotVersion:'fixture',observedAt:active().toISOString(),timezone:'Asia/Manila',
    date:'2026-12-04',sourceFreshness:'saved-plan-not-rescanned',vaultMatchesConfiguredOffice:true,
    plan:{id:'fixture',tasks:[{id:'1',sourceIdentity:'1',title:'Confidential appointment',category:'personal',minutes:15,start:null,end:null,placement:'unscheduled',sourceFingerprint:null},
      {id:'2',sourceIdentity:'2',title:'Restricted Section transcript sk-privatefixture',category:'work',minutes:15,start:null,end:null,placement:'unscheduled',sourceFingerprint:null}],
      reminders:[]},
  }),now:active};
  const today=await hogwartsReadCommand(owner,settings,'today',reads);
  assert.doesNotMatch(today,/appointment|Restricted Section|transcript|sk-privatefixture/);
  const ask=await hogwartsExtendedCommand(owner,settings,{action:'ask',query:'private user sent text'},reads);
  assert.doesNotMatch(ask,/private user sent text/);
  assert.equal(liveDiscordEnabled({NODE_ENV:'test',BEJ_HUB_LIVE_DISCORD:'1'}),false);
  assert.equal(liveDiscordEnabled({NODE_ENV:'production',BEJ_HUB_LIVE_DISCORD:'1'}),true);
});

test('milestones-only delivery leaves ordinary progress and cards pending',()=>fixture(async directory=>{
  await queue(directory,'fixture-ordinary-task',{kind:'task_progress',state:'planned'});
  await queue(directory,'fixture-ordinary-progress',{kind:'agent_progress',state:'running',role:'research'});
  await queue(directory,'fixture-admission-card',{kind:'approval_card',cardId:'a'.repeat(32),action:'pause',revision:1,ownerUrgent:false,expiresAt:'2030-12-01T00:00:00.000Z'});
  await queue(directory,'fixture-milestone',{kind:'agent_progress',state:'running',role:'research',
    milestone:{agent:'Hermione',title:'Check',files:[],check:'pending'}});
  const sent:string[]=[];
  await deliverPendingDiscordEvents(directory,async entry=>{
    sent.push(entry.idempotencyKey);
    return {messageId:responseId};
  },{now:active,milestonesOnly:true,cards:()=>{throw Error('Unexpected admission card read');}});
  assert.deepEqual(sent,['fixture-milestone']);
  assert.equal((await readDiscordOutbox(directory)).entries.filter(entry=>entry.status==='pending').length,3);
}));
