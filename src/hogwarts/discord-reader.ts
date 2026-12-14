import { Client,Events,GatewayIntentBits,REST,type BaseGuildTextChannel } from 'discord.js';
import { readOwnerQaInbox } from './agent-inbox.ts';
import { agentsDirectory,changeAgentRoster,readAgentRoster } from './agent-manifests.ts';
import { hostedOffice,liveDiscordEnabled } from './connection.ts';
import { projectDirectory,readProjects,withProjectWriteLock } from './projects.ts';
import { runLedgerDirectory } from './run-ledger.ts';
import { fetchSecretarySnapshot } from './secretary-client.ts';
import { acquireGatewayLease,gatewayOutboxDirectory } from './discord-lease.ts';
import { createOfficeApprovalButtonHandler,createOfficeInteractionHandler,validateOfficeApplication,type OfficeDiscordSettings } from './discord-runtime.ts';
import { consumeAdmissionCardApproval,previewAdmissionCardApproval } from './admission-action-approval.ts';
import { applyWorkerAdmission,issueAdmissionCard,reviewWorkerAdmission } from './worker-admission.ts';
import { taskWorkState } from './task-work.ts';
import { recoverDiscordDeliveryClaims } from './discord-outbox.ts';
import { deliverPendingDiscordEvents,guildDiscordCardUpdate,guildDiscordDelivery,projectDiscordUpdates,syncDiscordCardResolutions } from './discord-delivery.ts';

export async function assignDiscordTask(
 {taskId,assignee,confirmationDigest,version}:{taskId:string;assignee:string;confirmationDigest:string;
  version?:{projectRevision:number;rosterRevision:number;expiresAt:number}},
 {projectsDirectory=projectDirectory(),rosterDirectory=agentsDirectory()}:{projectsDirectory?:string;rosterDirectory?:string}={},
){
 const entity=/^[a-f0-9]{24}$/;
 const [projectId,briefId,extra]=taskId.split(':');
 if(!entity.test(projectId)||!entity.test(briefId??'')||extra!==undefined){
  throw Error('Provide task_id as <projectId24>:<taskId24> to assign an agent.');
 }
 return withProjectWriteLock(projectsDirectory,async()=>{
  const {projects,revision}=await readProjects(projectsDirectory);
  const brief=projects.find(project=>project.id===projectId)?.tasks.find(task=>task.id===briefId);
  if(!brief||taskWorkState(brief)!=='open')throw Error('Discord assignment requires a saved open task in the selected project.');
  const roster=await readAgentRoster(rosterDirectory);
  if(version&&(version.projectRevision!==revision||version.rosterRevision!==roster.revision||version.expiresAt<=Date.now())){
   throw Error('The exact assignment preview expired or changed.');
  }
  const match=roster.agents.find(agent=>agent.agentId===assignee||agent.displayName.toLowerCase()===assignee.toLowerCase());
  if(!match)throw Error(`Unknown roster agent "${assignee}".`);
  const {state}=await changeAgentRoster({
   action:'reassign_agent_task',agentId:match.agentId,currentTask:{projectId,taskId:briefId},
   expectedRevision:roster.revision,idempotencyKey:`discord-assign-${confirmationDigest.slice(0,16)}`,
  },{directory:rosterDirectory,...(version?{authorize:async()=>version.expiresAt>Date.now()}: {})});
  return {summary:`Assigned ${match.displayName} (roster rev ${state.revision}).`};
 });
}

/** Dedicated Gateway entrypoint: no Studio, providers, webhook, queue, cloud sync or scheduler. */
export async function startReadOnlyDiscord(settings:OfficeDiscordSettings,options:{env?:NodeJS.ProcessEnv;client?:Client;directory?:string;statusPath?:string;rest?:{get:(path:`/${string}`)=>Promise<unknown>};readyTimeoutMs?:number;reconnectTimeoutMs?:number}={}) {
 if(hostedOffice(options.env??process.env))throw Error('Run the read-only office on the configured local laptop, not a hosted process.');
 const env=options.env??process.env;
 const live=liveDiscordEnabled(env);
 const milestonesOnly=!live && liveDiscordEnabled({...env,BEJ_HUB_LIVE_DISCORD:env.BEJ_HUB_DISCORD_MILESTONES});
 const lease=await acquireGatewayLease({directory:options.directory,statusPath:options.statusPath,mode:'hogwarts-readonly'});
 const exitRelease=()=>lease.releaseSync();process.once('exit',exitRelease);
 const client=options.client??new Client({intents:[GatewayIntentBits.Guilds],...(live||milestonesOnly?{rest:{retries:0}}:{})});
 client.on(Events.Error,()=>console.error('Read-only Discord connection interrupted; inspect connectivity in the local office.'));
 let readyTimer:ReturnType<typeof setTimeout>|undefined;
 const ready=new Promise<void>((resolve,reject)=>{
  client.once(Events.ClientReady,()=>resolve());
  readyTimer=setTimeout(()=>reject(Error('Discord did not become ready in time.')),options.readyTimeoutMs??20000);
 });
 void ready.catch(()=>{});
 let stopped=false;
 let timer:ReturnType<typeof setInterval>|undefined,pumping:Promise<void>|undefined;
 let reconnectTimer:ReturnType<typeof setTimeout>|undefined;
 const disconnectedShards=new Set<number>();
 let signalConnectionLost!:()=>void;
 const connectionLost=new Promise<void>(resolve=>{signalConnectionLost=resolve;});
 const restart=()=>{
  if(stopped)return;
  clearTimeout(reconnectTimer);
  console.error('Hogwarts Discord Gateway did not recover. Requesting a supervised restart.');
  signalConnectionLost();
 };
 const shardAvailable=(shard:number)=>{
  if(disconnectedShards.delete(shard)&&disconnectedShards.size===0){
   clearTimeout(reconnectTimer);reconnectTimer=undefined;
   if(!live)console.log('Read-only Hogwarts Discord Gateway reconnected.');
  }
 };
 const stop=async()=>{
  if(stopped)return;stopped=true;
  clearInterval(timer);
  clearTimeout(reconnectTimer);
  await client.destroy();await pumping;await lease.release();process.removeListener('exit',exitRelease);
 };
 try{
  await Promise.all([client.login(settings.DISCORD_BOT_TOKEN),ready]);
  clearTimeout(readyTimer);
  if(client.application?.id!==settings.DISCORD_APPLICATION_ID)throw Error('The connected bot application does not match local settings.');
  await validateOfficeApplication(settings,options.rest??new REST({version:'10'}).setToken(settings.DISCORD_BOT_TOKEN));
  const channel=await client.channels.fetch(settings.DISCORD_CHANNEL_ID);
  if(!channel||!channel.isTextBased()||![0,5].includes(channel.type)||!('guildId' in channel)||channel.guildId!==settings.DISCORD_GUILD_ID)throw Error('The configured private server text channel is unavailable.');
  client.on(Events.ShardDisconnect,(_event,shard)=>{
   if(stopped||disconnectedShards.has(shard))return;
   console.error('Hogwarts Discord Gateway shard disconnected. Waiting for automatic reconnect.');
   disconnectedShards.add(shard);
   reconnectTimer??=setTimeout(restart,options.reconnectTimeoutMs??60000);
  });
  client.on(Events.ShardReady,shardAvailable);
  client.on(Events.ShardResume,shardAvailable);
  client.once(Events.Invalidated,restart);
  const outboxDirectory=gatewayOutboxDirectory(options.directory);
  const listener=createOfficeInteractionHandler(settings,{
   readProjects,
   readSnapshot:fetchSecretarySnapshot,
   outboxDirectory,
   approvalDirectory:projectDirectory(),
   assignmentVersion:async()=>({projectRevision:(await readProjects()).revision,rosterRevision:(await readAgentRoster()).revision}),
   readInbox:async()=>{
    const items=await readOwnerQaInbox({directory:projectDirectory(),ledgerDirectory:runLedgerDirectory()})??[];
    return {development:items.length,qa:items.length,pendingAck:items.filter(item=>!item.acknowledged).length};
   },
   reviewAdmission:reviewWorkerAdmission,
   onPause:async({targetState,confirmationDigest})=>{
    const applied=await applyWorkerAdmission(targetState,confirmationDigest,{directory:projectDirectory()});
    return {summary:`Worker admission ${applied.state} (rev ${applied.revision}, confirmed ${confirmationDigest.slice(0,8)}).`};
   },
   onAssign:assignDiscordTask,
   ...(live?{
    requestAdmission:async(action:'pause'|'resume')=>{
     const card=await issueAdmissionCard(action,false,{authorize:async()=>client.isReady()});
     return {...card,approvalDigest:previewAdmissionCardApproval(card,'approve','discord').digest};
    },
   }:{}),
  });
  const button=createOfficeApprovalButtonHandler(settings,(input,authorize)=>
   consumeAdmissionCardApproval(input,{actorSource:'discord',authorize}));
  client.on(Events.InteractionCreate,async interaction=>{
   if(interaction.applicationId!==settings.DISCORD_APPLICATION_ID)return;
   try{
    if(interaction.isChatInputCommand())await listener(interaction);
    else if(live&&interaction.isButton())await button(interaction);
   }catch{
    console.error('Hogwarts Discord interaction failed. Review the local office.');
   }
  });
  if(live||milestonesOnly){
   let announced=false;
   const send=guildDiscordDelivery(client,channel as BaseGuildTextChannel,undefined,{milestonesOnly});
   const updateCard=guildDiscordCardUpdate(client,channel as BaseGuildTextChannel);
   let recovered=false;
   const pump=()=>{
    if(stopped||pumping)return;
    pumping=(async()=>{
     if(live&&!recovered){await recoverDiscordDeliveryClaims(outboxDirectory);recovered=true;}
     if(milestonesOnly){
      await projectDiscordUpdates(outboxDirectory,undefined,{milestonesOnly});
      if(!announced){console.log('Hogwarts Discord milestones active.');announced=true;}
     }else try{await projectDiscordUpdates(outboxDirectory);}catch{/* Existing receipts can still drain. */}
     if(!stopped&&client.isReady()){
      await deliverPendingDiscordEvents(outboxDirectory,send,{milestonesOnly});
      if(live)await syncDiscordCardResolutions(outboxDirectory,updateCard);
     }
    })().catch(()=>{console.error('Discord delivery is unavailable. Review the local outbox.');}).finally(()=>{pumping=undefined;});
   };
   timer=setInterval(pump,15000);
   timer.unref();
   pump();
  }
  return {stop,client,deliveryEnabled:live,connectionLost};
 }catch(error){clearTimeout(readyTimer);await stop();throw error;}
}
