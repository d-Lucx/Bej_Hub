import { createHash } from 'node:crypto';
import { ButtonStyle, ComponentType, PermissionFlagsBits, type BaseGuildTextChannel, type Client, type MessageCreateOptions } from 'discord.js';
import { containsUnsafeCredentialText } from './audit-export.ts';
import { discordOfficeTitle } from './discord-office.ts';
import { milestoneAgentName, readOfficeCheck, recordedRunFiles } from './office-activity.ts';
import { evaluateAlertDispatchPolicy } from './quiet-hours.ts';
import { readAdmissionCards } from './worker-admission.ts';
import { readProjects } from './projects.ts';
import { readRunLedger } from './run-ledger.ts';
import { taskWorkState } from './task-work.ts';
import { claimDiscordDelivery, enqueueDiscordOutbox, finishDiscordDelivery, readDiscordOutbox, recordDiscordCardResolution, saveDiscordCheckpoint,
  type DiscordOutboxEntry, DiscordDeliveryEvent } from './discord-outbox.ts';

export type DiscordDeliveryPort = (entry:DiscordOutboxEntry,correlatedThread:string|null) => Promise<{messageId:string;threadId?:string}>;
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export const approvalButtonId=(id:string,decision:'approve'|'deny')=>`hw-admission:${id}:${decision}`;

const headmaster = { name: 'Dumbledore — Headmaster' };
const shareableFile = (path: string) => /^(?:src|app|tests|scripts)\/(?:[\w.-]+\/)*[\w.-]+\.(?:[cm]?[jt]sx?|css)$/.test(path) &&
  !path.split('/').some(part => part.startsWith('.') || /secret|credential|password|private|auth|token/i.test(part)) &&
  !containsUnsafeCredentialText(path);

export function discordDeliveryMessage(entry:DiscordOutboxEntry):MessageCreateOptions {
  const event=DiscordDeliveryEvent.parse(entry.event);
  const base={allowedMentions:{parse:[] as []},nonce:digest(entry.idempotencyKey).slice(0,24),enforceNonce:true};
  if(event.kind==='approval_card'){
    return {...base,content:`Hub owner approval · ${event.action} worker admission · revision ${event.revision}. Expires <t:${Math.floor(Date.parse(event.expiresAt)/1000)}:R>.`,
      components:[{type:ComponentType.ActionRow,components:[
        {type:ComponentType.Button,style:ButtonStyle.Success,label:'Approve',custom_id:approvalButtonId(event.cardId,'approve')},
        {type:ComponentType.Button,style:ButtonStyle.Danger,label:'Deny',custom_id:approvalButtonId(event.cardId,'deny')},
      ]}]};
  }
  if(event.kind==='release_milestone') {
    return {...base,embeds:[{author:headmaster,title:'Hogwarts Office ' + event.version,description:'The owner logged the release milestone.',color:0xe8c574}]};
  }
  if(event.kind==='agent_progress' && event.milestone){
    const { agent, check, files, title } = event.milestone;
    const label = { running:'Started',completed:'Completed',failed:'Failed',unknown:'Needs review',recovered:'Recovered' }[event.state];
    const visibleFiles = files.filter(shareableFile);
    const fields = [
      {name:'Agent',value:discordOfficeTitle(agent)||'Office agent',inline:true},
      {name:'Check',value:check.replaceAll('_',' '),inline:true},
      {name:'Changed files',value:visibleFiles.join('\n') || 'No shareable changes recorded'},
    ];
    return {...base,embeds:[{author:headmaster,title:label+' · '+(discordOfficeTitle(title)||'Office task'),
      fields,color:event.state==='failed'||event.state==='unknown'?0xd56d66:0xe8c574}]};
  }
  const task=entry.correlation;
  if(!task||!/^[a-f0-9]{24}$/.test(task.taskId))throw Error('Progress needs an exact task correlation.');
  return {...base,content:event.kind==='task_progress'? `Hub task ${task.taskId} · ${event.state.replaceAll('_',' ')}`
    : `Hub task ${task.taskId} · ${event.role} run · ${event.state}`};
}

export class DiscordDeliveryRefusal extends Error {
  constructor(readonly outcome:'pending'|'failed_exhausted'|'unknown_delivery'){super('Discord delivery refused.');}
}

async function fetchPrivateDiscordChannel(client:Client,channel:BaseGuildTextChannel){
  if(!client.isReady())throw new DiscordDeliveryRefusal('pending');
  let parent;
  try{parent=await client.channels.fetch(channel.id,{force:true});}
  catch{throw new DiscordDeliveryRefusal('pending');}
  if(!parent||parent.id!==channel.id||!('guildId' in parent)||parent.guildId!==channel.guildId||
    ![0,5].includes(parent.type)||!('permissionsFor' in parent)||!('messages' in parent))throw new DiscordDeliveryRefusal('failed_exhausted');
  const everyone=parent.permissionsFor(channel.guild.roles.everyone);
  if(!everyone||everyone.has(PermissionFlagsBits.ViewChannel))throw new DiscordDeliveryRefusal('failed_exhausted');
  return parent;
}

export function guildDiscordDelivery(client:Client,channel:BaseGuildTextChannel,now=()=>new Date(),{milestonesOnly=false}={}):DiscordDeliveryPort {
  return async(entry,threadId)=>{
    const body=discordDeliveryMessage(entry);
    const parent=await fetchPrivateDiscordChannel(client,channel);
    let target:Awaited<ReturnType<Client['channels']['fetch']>>=parent;
    if(threadId&&!milestonesOnly){
      try{target=await client.channels.fetch(threadId,{force:true});}
      catch{throw new DiscordDeliveryRefusal('pending');}
      if(!target?.isThread()||target.parentId!==channel.id||target.guildId!==channel.guildId)throw new DiscordDeliveryRefusal('failed_exhausted');
    }
    if(!target?.isSendable())throw new DiscordDeliveryRefusal('failed_exhausted');
    const event=DiscordDeliveryEvent.parse(entry.event);
    const at=now();
    if(event.kind==='approval_card'&&Date.parse(event.expiresAt)<=at.getTime())throw new DiscordDeliveryRefusal('failed_exhausted');
    if(evaluateAlertDispatchPolicy({now:at,ownerMarkedUrgent:event.kind==='approval_card'&&event.ownerUrgent}).decision!=='dispatch_now'){
      throw new DiscordDeliveryRefusal('pending');
    }
    let sent;
    try{sent=await target.send(body);}
    catch(error){
      const status=(error as {status?:number}).status;
      throw new DiscordDeliveryRefusal(status===429||error instanceof Error&&error.name==='RateLimitError'?'pending':
        status!==undefined&&[400,401,403,404].includes(status)?'failed_exhausted':'unknown_delivery');
    }
    if(milestonesOnly)return {messageId:sent.id};
    if(threadId||!entry.correlation)return {messageId:sent.id,threadId:threadId??undefined};
    // One thread per root message. Failure here cannot undo a confirmed message.
    try{
      const thread=await sent.startThread({name:`Hub task ${entry.correlation.taskId.slice(0,12)}`});
      return {messageId:sent.id,threadId:thread.id};
    }catch{return {messageId:sent.id};}
  };
}

type CardResolution=NonNullable<DiscordOutboxEntry['cardResolution']>;
const cardResolutionLabel:Record<CardResolution,string>={approve:'Approved',deny:'Denied',stale:'Stale',expired:'Expired'};

export function guildDiscordCardUpdate(client:Client,channel:BaseGuildTextChannel){
  return async(entry:DiscordOutboxEntry,resolution:CardResolution)=>{
    const card=entry.event;
    if(card?.kind!=='approval_card'||!entry.messageId)throw Error('Exact Discord card receipt required.');
    const parent=await fetchPrivateDiscordChannel(client,channel);
    const message=await parent.messages.fetch({message:entry.messageId,force:true});
    const label=`Hub owner approval · ${card.action} worker admission · revision ${card.revision} · ${cardResolutionLabel[resolution]}.`;
    if(message.author.id!==client.user?.id)throw Error('Discord card sender changed.');
    if(message.components.length===0&&message.content===label)return;
    const matches=message.components.some(row=>row.toJSON().type===ComponentType.ActionRow&&
      'components' in row&&row.components.some(child=>'customId' in child&&child.customId===approvalButtonId(card.cardId,'approve')));
    if(!matches)throw Error('Discord card identity changed.');
    await message.edit({content:label,components:[],allowedMentions:{parse:[]}});
  };
}

export async function syncDiscordCardResolutions(directory:string,edit:(entry:DiscordOutboxEntry,resolution:CardResolution)=>Promise<void>,
  {now=()=>new Date(),cards=readAdmissionCards}={}){
  const current=new Map(cards(undefined,now()).map(card=>[card.id,card.status]));
  const {entries}=await readDiscordOutbox(directory);
  for(const entry of entries.filter(item=>item.event?.kind==='approval_card'&&item.status==='delivered'&&
    item.messageId&&!item.cardResolution).slice(-8)){
    if(entry.event?.kind!=='approval_card')continue;
    const resolution=current.get(entry.event.cardId);
    if(!resolution||resolution==='pending')continue;
    try{
      await edit(entry,resolution);
      await recordDiscordCardResolution(entry,resolution,{directory,now});
    }catch{/* The authoritative decision is already saved. A later pass can refresh the original card. */}
  }
}

export async function projectDiscordUpdates(directory:string,now=()=>new Date(),{milestonesOnly=false}={}){
  const [state,ledger,outbox]=await Promise.all([readProjects(),readRunLedger(),readDiscordOutbox(directory)]);
  const tasks:Record<string,string>=Object.create(null);
  const activeStates=new Map<string,Extract<DiscordDeliveryEvent,{kind:'task_progress'}>['state']>();
  const owned=new Map<string,string>();
  const enqueued=new Set(outbox.entries.map(entry=>entry.idempotencyKey));
  for(const project of state.projects)for(const task of project.tasks){
    if(task.source?.category==='personal')continue;
    const key=`${project.id}:${task.id}`;
    const work=taskWorkState(task);
    const value=work==='open'?task.status:work;
    owned.set(key,discordOfficeTitle(task.title)||'Office task');
    activeStates.set(key,value);
    tasks[key]=digest(JSON.stringify([value,task.workHistory?.length??0,task.development.at(-1)?.revision??0,task.reviews.length]));
  }
  const save=(id:string,event:DiscordDeliveryEvent,correlation:DiscordOutboxEntry['correlation'])=>
    enqueueDiscordOutbox({idempotencyKey:id,action:'event_notice',payload:null,event,correlation},{directory,now});
  if(outbox.checkpoint){
    if(!milestonesOnly)for(const [key,value] of Object.entries(tasks)){
      if(outbox.checkpoint.tasks[key]===value)continue;
      const [projectId,taskId]=key.split(':');
      // Revisions identify actual changes. Store only identifiers and the projected state.
      await save('hub-task-'+digest(`${key}:${value}`),
        {kind:'task_progress',state:activeStates.get(key)!},
        {projectId,taskId,runId:null,threadId:null});
    }
    const runs=new Map(ledger.runs.map(run=>[run.start.runId,run]));
    for(const event of ledger.outbox){
      if(event.revision<=outbox.checkpoint.ledgerRevision||!event.runId||!owned.has(`${event.projectId}:${event.taskId}`))continue;
      const run=runs.get(event.runId);
      if(!run)continue;
      const state=event.kind==='run.started'?'running':event.kind==='run.finished'?(run.state==='failed'?'failed':'completed'):
        event.kind==='run.unknown'?'unknown':event.kind==='run.recovered'?'recovered':null;
      const key = 'hub-run-'+event.id;
      if (!state || enqueued.has(key)) continue;
      const [files, evidence] = state === 'running' ? [[], null] : await Promise.all([
        recordedRunFiles(run.start,ledger).catch(()=>[]), readOfficeCheck(run,async()=>true).catch(()=>null),
      ]);
      await save(key,{kind:'agent_progress',state,role:run.start.role,
        milestone:{agent:milestoneAgentName(run.start),title:owned.get(event.projectId+':'+event.taskId)!,
          files:files.filter(path=>path.length<=150 && shareableFile(path)).slice(0,6),
          check:state==='running'?'pending':evidence?.check.evidence.outcome??'unavailable'}},
        {projectId:event.projectId,taskId:event.taskId,runId:event.runId,threadId:null});
    }
  }
  if(!outbox.checkpoint||state.revision!==outbox.checkpoint.projectRevision||ledger.revision!==outbox.checkpoint.ledgerRevision){
    await saveDiscordCheckpoint({projectRevision:state.revision,ledgerRevision:ledger.revision,tasks},directory);
  }
  if(milestonesOnly)return;
  for(const card of readAdmissionCards(undefined,now()).filter(card=>card.status==='pending')){
    await save('hub-approval-'+card.id,{kind:'approval_card',cardId:card.id,action:card.action,revision:card.revision,
      expiresAt:card.expiresAt,ownerUrgent:card.ownerUrgent},null);
  }
}

export async function deliverPendingDiscordEvents(directory:string,deliver:DiscordDeliveryPort,{milestonesOnly=false,now=()=>new Date(),cards=readAdmissionCards}={}){
  const snapshot=await readDiscordOutbox(directory);
  const active=new Map(milestonesOnly?[]:cards(undefined,now()).filter(card=>card.status==='pending').map(card=>[card.id,card]));
  let attempted=0;
  for(const entry of snapshot.entries){
    const event=entry.event;
    if(entry.status!=='pending'||!event)continue;
    if(milestonesOnly && event.kind!=='release_milestone' && !(event.kind==='agent_progress' && event.milestone))continue;
    const card=event.kind==='approval_card'?active.get(event.cardId):undefined;
    const expired=event.kind==='approval_card'&&(!card||Date.parse(card.expiresAt)<=now().getTime()||
      card.revision!==event.revision||card.action!==event.action||card.expiresAt!==event.expiresAt||card.ownerUrgent!==event.ownerUrgent);
    const quiet=evaluateAlertDispatchPolicy({now:now(),ownerMarkedUrgent:card?.ownerUrgent===true});
    if(!expired&&quiet.decision!=='dispatch_now')continue;
    const claim=await claimDiscordDelivery(entry.idempotencyKey,{directory,now});
    if(!claim)continue;
    if(expired){await finishDiscordDelivery(claim,{status:'failed_exhausted'},{directory,now});continue;}
    const thread=(await readDiscordOutbox(directory)).entries.findLast(item=>item.status==='delivered'&&
      item.correlation?.projectId===claim.correlation?.projectId&&item.correlation?.taskId===claim.correlation?.taskId&&item.correlation?.threadId)?.correlation?.threadId;
    let result;
    try{result=await deliver(claim,thread??null);}
    catch(error){
      await finishDiscordDelivery(claim,{status:error instanceof DiscordDeliveryRefusal?error.outcome:'unknown_delivery'},{directory,now});
    }
    if(result)await finishDiscordDelivery(claim,{status:'delivered',...result},{directory,now});
    if(++attempted>=8)break;
  }
}
