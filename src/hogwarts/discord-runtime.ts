import { MessageFlags,REST,Routes } from 'discord.js';
import { z } from 'zod';
import { authorized } from '../discord.ts';
import { createHogwartsCommand, createHogwartsExtendedCommand } from './discord-command.ts';
import { hogwartsExtendedCommand, hogwartsReadCommand, hogwartsReadViews, type ExtendedDiscordDeps } from './discord-office.ts';
import type { SecretarySnapshot } from './contracts.ts';
import type { ProjectState } from './project-contracts.ts';
import { approvalButtonId } from './discord-delivery.ts';
import { ButtonStyle,ComponentType } from 'discord.js';
export { acquireGatewayLease } from './discord-lease.ts';

const id=z.string().regex(/^\d{17,20}$/);
const Settings=z.object({DISCORD_BOT_TOKEN:z.string().trim().min(20).max(500),DISCORD_APPLICATION_ID:id,DISCORD_GUILD_ID:id,DISCORD_CHANNEL_ID:id,DISCORD_ALLOWED_USER_IDS:z.string().transform(s=>s.split(',').map(v=>v.trim()).filter(Boolean)).pipe(z.array(id).length(1))});
export type OfficeDiscordSettings=z.infer<typeof Settings>;
export function discordOfficeSettings(env:NodeJS.ProcessEnv=process.env):OfficeDiscordSettings {
 const parsed=Settings.safeParse(env);
 if(!parsed.success)throw Error(`Check Discord settings: ${[...new Set(parsed.error.issues.map(issue=>String(issue.path[0])))].join(', ')}. Exactly one owner is required.`);
 return parsed.data;
}
export function explicitMode(args:string[],flag:'--apply'|'--connect'|'--remote') {
 if(args.length===0)return 'preview' as const;
 if(args.length===1&&args[0]===flag)return 'apply' as const;
 throw Error(`Use no flag for a local preview, or exactly ${flag} for the live action.`);
}
type RestPort={get:(path:`/${string}`)=>Promise<unknown>;post:(path:`/${string}`,options:{body:unknown})=>Promise<unknown>};
export async function validateOfficeApplication(settings:OfficeDiscordSettings,rest:Pick<RestPort,'get'>) {
 const application=await rest.get('/oauth2/applications/@me') as {id?:string;interactions_endpoint_url?:string|null};
 if(application.id!==settings.DISCORD_APPLICATION_ID)throw Error('The bot token belongs to a different application. No command was registered.');
 if(application.interactions_endpoint_url)throw Error('This application uses an HTTP interactions endpoint. Review its delivery mode before using the Gateway reader; do not silently remove an existing endpoint.');
}
export async function inspectOfficeDiscord(settings:OfficeDiscordSettings,remote=false,providedRest?:Pick<RestPort,'get'>) {
 if(!remote)return {mode:'local-check',configurationValid:true,ownerCount:settings.DISCORD_ALLOWED_USER_IDS.length,discordRequests:0};
 const rest=providedRest??new REST({version:'10'}).setToken(settings.DISCORD_BOT_TOKEN);
 await validateOfficeApplication(settings,rest);
 const channel=await rest.get(Routes.channel(settings.DISCORD_CHANNEL_ID)) as {id?:string;guild_id?:string;type?:number};
 if(channel.id!==settings.DISCORD_CHANNEL_ID||channel.guild_id!==settings.DISCORD_GUILD_ID||![0,5].includes(channel.type??-1))throw Error('The configured server text channel is unavailable or belongs to another server. No settings changed.');
 return {mode:'remote-read-check',configurationValid:true,ownerCount:1,applicationMatches:true,configuredGuildChannelAccessible:true,interactionTransport:'gateway',discordWrites:0,messagesSent:0};
}
export async function registerOfficeCommand(settings:OfficeDiscordSettings,apply=false,providedRest?:RestPort,extended=false) {
 const command=(extended?createHogwartsExtendedCommand():createHogwartsCommand()).toJSON();
 if(!apply)return {mode:'preview',target:'configured guild only',writes:0,extended,command};
 const rest=providedRest??new REST({version:'10'}).setToken(settings.DISCORD_BOT_TOKEN);
 await validateOfficeApplication(settings,rest);
 const result=await rest.post(Routes.applicationGuildCommands(settings.DISCORD_APPLICATION_ID,settings.DISCORD_GUILD_ID),{body:command}) as {name?:string};
 if(result.name!=='hogwarts')throw Error('Registration response was not confirmed. Inspect installed commands before retrying.');
 return {mode:'registered',command:'hogwarts',extended,otherCommandsChanged:false};
}

type Replyable={guildId:string|null;channelId:string|null;user:{id:string};reply:(body:any)=>Promise<unknown>;deferReply:(body:any)=>Promise<unknown>;editReply:(body:any)=>Promise<unknown>};
type Interaction=Replyable&{isChatInputCommand:()=>boolean;commandName?:string;id?:string;
  options:{getString:(name:string)=>string|null;getSubcommand?:(required:false)=>string|null}};
type Reads={readProjects:()=>Promise<ProjectState>;readSnapshot:(day:string)=>Promise<SecretarySnapshot>;now?:()=>Date;
 requestAdmission?:(action:'pause'|'resume')=>Promise<{id:string;revision:number;expiresAt:string;approvalDigest?:string}>}&Partial<ExtendedDiscordDeps>;
const matchesOwner=(settings:OfficeDiscordSettings,interaction:Replyable)=>settings.DISCORD_ALLOWED_USER_IDS.length===1&&
 authorized(interaction.guildId,interaction.channelId,interaction.user.id,settings);
async function deny(interaction:Replyable){
 console.warn('Discord authorization denied an office interaction.');
 await interaction.reply({content:'Hogwarts is restricted to the configured owner and private office channel.',flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
}
export function createOfficeInteractionHandler(settings:OfficeDiscordSettings,reads:Reads) {
 return async(interaction:Interaction)=>{
  if(!interaction.isChatInputCommand()||interaction.commandName!=='hogwarts')return false;
  let deferred=false;
  try{
   if(!matchesOwner(settings,interaction)){await deny(interaction);return true;}
   await interaction.deferReply({flags:MessageFlags.Ephemeral});deferred=true;
   const view=interaction.options.getSubcommand?.(false)??interaction.options.getString('view')??'status';
   if(view==='pause'&&reads.requestAdmission){
    if(interaction.options.getString('confirm_digest')){
     await interaction.editReply({content:'Open a current approval card to confirm this admission change.',allowedMentions:{parse:[]}});
     return true;
    }
    const action=interaction.options.getString('target_state')==='resume'?'resume':'pause';
    const card=await reads.requestAdmission(action);
    await interaction.editReply({content:`Review worker admission ${action} · revision ${card.revision} · expires <t:${Math.floor(Date.parse(card.expiresAt)/1000)}:R>.${card.approvalDigest?` Approval digest ${card.approvalDigest}.`:''}`,
     allowedMentions:{parse:[]},components:[{type:ComponentType.ActionRow,components:[
      {type:ComponentType.Button,style:ButtonStyle.Success,label:'Approve',custom_id:approvalButtonId(card.id,'approve')},
      {type:ComponentType.Button,style:ButtonStyle.Danger,label:'Deny',custom_id:approvalButtonId(card.id,'deny')},
     ]}]});
    return true;
   }
   const identity={guildId:interaction.guildId,channelId:interaction.channelId,userId:interaction.user.id};
   const content=(hogwartsReadViews as readonly string[]).includes(view)
    ? await hogwartsReadCommand(identity,settings,view,{...reads,remote:false})
    : await hogwartsExtendedCommand(identity,settings,{
       action:view,
       query:interaction.options.getString('query')??undefined,
       taskId:interaction.options.getString('task_id')??undefined,
       assignee:interaction.options.getString('assignee')??undefined,
       targetState:interaction.options.getString('target_state')==='resume'?'resume':interaction.options.getString('target_state')==='pause'?'pause':undefined,
       confirmationDigest:interaction.options.getString('confirm_digest')??undefined,
       idempotencyKey:interaction.id?`discord-${interaction.id}`:undefined,
      },{...reads,remote:false});
   await interaction.editReply({content,allowedMentions:{parse:[]}});
  }catch{
   try{if(deferred)await interaction.editReply({content:'The saved office response could not be confirmed. Check the local office; no agent was started.',allowedMentions:{parse:[]}});else await interaction.reply({content:'The office response is unavailable.',flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});}catch{}
  }
  return true;
 };
}

export function createOfficeApprovalButtonHandler(settings:OfficeDiscordSettings,
 decide:(input:{id:string;decision:'approve'|'deny'},authorize:()=>Promise<boolean>)=>Promise<{decision:'approve'|'deny';revision:number;state:string}>){
 return async(interaction:Replyable&{customId:string})=>{
  if(!interaction.customId.startsWith('hw-admission:'))return false;
  let deferred=false;
  try{
   if(!matchesOwner(settings,interaction)){await deny(interaction);return true;}
   const parsed=/^hw-admission:([a-f0-9]{32}):(approve|deny)$/.exec(interaction.customId);
   await interaction.deferReply({flags:MessageFlags.Ephemeral});
   deferred=true;
   if(!parsed)throw Error();
   const result=await decide({id:parsed[1],decision:parsed[2]==='approve'?'approve':'deny'},async()=>matchesOwner(settings,interaction));
   await interaction.editReply({content:`Decision saved · revision ${result.revision} · worker admission ${result.state}.`,allowedMentions:{parse:[]}});
  }catch{
   if(deferred)await interaction.editReply({content:'Approval expired, changed, or was already used. Refresh the owner view.',allowedMentions:{parse:[]}}).catch(()=>{});
  }
  return true;
 };
}
