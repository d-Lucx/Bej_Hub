import { SecretaryCommand, SecretaryCommandFailure, CommandReceipt, RequestKey, type SecretaryCommandPayload } from './command-contracts.ts';
import { secretaryCredential, type SecretaryScope } from './credentials.ts';
import { hostedOffice, liveSecretaryActionsEnabled, liveSecretaryEnabled } from './connection.ts';
import { localOwnerAccess, trustedLocal } from './local-owner.ts';
import { privateResponse } from './access.ts';
import { secretaryBridgeBase } from './secretary-client.ts';
import { createSecretaryBridgeStore } from './secretary-bridge-store.ts';
export { SecretaryCommandFailure } from './command-contracts.ts';
export async function boundedJSON(body:ReadableStream<Uint8Array>|null,limit:number):Promise<unknown>{
  const reader=body?.getReader();if(!reader)throw new Error('Missing body');
  const chunks:Uint8Array[]=[];let size=0;
  try{for(;;){const{done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Error('Too large');}chunks.push(value);}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}
  finally{reader.releaseLock();}
}
function checkReminderAction(command:SecretaryCommandPayload, enabled:boolean) {
  if(command.action==='rebuild_plan')return;
  if(!enabled)throw new SecretaryCommandFailure('Live reminder controls are disabled.',403,'REMINDER_ACTIONS_DISABLED');
  if(command.action==='arm_reminders'&&command.channel==='discord'&&!command.discordOptIn){
    throw new SecretaryCommandFailure('Explicitly opt in before arming Discord reminders.',403,'DISCORD_OPT_IN_REQUIRED');
  }
}
export async function runSecretaryCommand(input:unknown,key:string,dependencies:{credential?:(scope:SecretaryScope)=>Promise<string>;request?:typeof fetch}={}){
  const parsed=SecretaryCommand.safeParse(input);
  if(!parsed.success||!RequestKey.safeParse(key).success)throw new SecretaryCommandFailure('Invalid command details.',400,'NOT_STARTED');
  if (!(dependencies.credential&&dependencies.request) && !liveSecretaryEnabled()) {
    throw new SecretaryCommandFailure('The local Secretary bridge is disabled.',503,'BRIDGE_DISABLED');
  }
  const command=parsed.data;const scope=command.action==='rebuild_plan'?'planning':'reminders';
  if(!(dependencies.credential&&dependencies.request))checkReminderAction(command,liveSecretaryActionsEnabled());
  const wire=command.action==='arm_reminders'
    ? {action:command.action,date:command.date,planId:command.planId,snapshotVersion:command.snapshotVersion,channel:command.channel,
      urgentTaskIds:command.urgentTaskIds}
    : command;
  let token:string;
  try{token=await(dependencies.credential??secretaryCredential)(scope);}catch{throw new SecretaryCommandFailure(`Pair the Secretary ${scope} scope locally.`,503,'SCOPE_REQUIRED');}
  let response:Response;
  try{response=await(dependencies.request??fetch)(`${secretaryBridgeBase}/commands`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(wire),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});}
  catch{throw new SecretaryCommandFailure('Secretary could not be reached or the reply was lost. Resume the same command from the outbox.',503,'TRANSPORT_RETRY');}
  let body:unknown;
  try{body=await boundedJSON(response.body,65536);}catch{throw new SecretaryCommandFailure('The result could not be confirmed. Check Secretary before creating another request.');}
  if(!response.ok){
    const code=(body&&typeof body==='object'&&'code' in body)?body.code:undefined;
    if(code==='SCOPE_REQUIRED'||response.status===401)throw new SecretaryCommandFailure(`Pair the Secretary ${scope} scope locally.`,503,'SCOPE_REQUIRED');
    if(code==='DESTINATION_PAUSED')throw new SecretaryCommandFailure('This destination is paused. Resume it in Secretary before arming this plan.',409,'DESTINATION_PAUSED');
    if(code==='REFRESH_REQUIRED'||code==='SOURCE_CHANGED')throw new SecretaryCommandFailure('The plan or source tasks changed. Review Secretary and refresh.',409,String(code));
    if(code==='NOT_STARTED')throw new SecretaryCommandFailure('Secretary is unavailable. Refresh before trying again.',503,'NOT_STARTED');
    throw new SecretaryCommandFailure('The result could not be confirmed. Check Secretary before creating another request.',response.status===409?409:503);
  }
  const result=CommandReceipt.safeParse(body);
  if(!result.success||result.data.action!==command.action)throw new SecretaryCommandFailure('Secretary returned an incompatible action receipt. Check it before another request.');
  return result.data;
}
export function createSecretaryCommandHandler(dependencies:{localMode?:()=>boolean;authorize?:(request:Request)=>Promise<boolean>;
  execute?:(command:SecretaryCommandPayload,key:string)=>Promise<unknown>;store?:ReturnType<typeof createSecretaryBridgeStore>;
  reminderActions?:()=>boolean}={}){
  return async(request:Request):Promise<Response>=>{
    if(!(dependencies.localMode?.()??!hostedOffice())||!trustedLocal(request,true))return privateResponse({error:'Use the local office for Secretary controls.'},403);
    const authorize=()=> (dependencies.authorize??localOwnerAccess)(request);
    if(!await authorize())return privateResponse({error:'Connect your local owner session.'},401);
    if(new URL(request.url).search)return privateResponse({error:'Secretary commands do not accept query parameters.'},400);
    if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return privateResponse({error:'JSON required.'},415);
    let body:unknown;try{body=await boundedJSON(request.body,4096);}catch{return privateResponse({error:'Invalid or oversized command details.'},400);}
    const parsed=SecretaryCommand.safeParse(body);const key=RequestKey.safeParse(request.headers.get('idempotency-key'));
    const resume=!!body&&typeof body==='object'&&'action' in body&&body.action==='resume_pending'&&Object.keys(body).length===1;
    if((!parsed.success&&!resume)||!key.success)return privateResponse({error:'Check the plan, date, destination and request key.'},400);
    if(!dependencies.execute&&!liveSecretaryEnabled())return privateResponse({error:'The local Secretary bridge is disabled.',code:'BRIDGE_DISABLED'},503);
    if(!await authorize())return privateResponse({error:'Connect your local owner session.'},401);
    try {
      const gate=(command:SecretaryCommandPayload)=>checkReminderAction(command,
        dependencies.reminderActions?.()??(!!dependencies.execute||liveSecretaryActionsEnabled()));
      if(parsed.success)gate(parsed.data);
      if(dependencies.execute&&!dependencies.store&&!resume)return privateResponse(await dependencies.execute(parsed.data!,key.data));
      const store=dependencies.store??createSecretaryBridgeStore();
      return privateResponse(await store.command(parsed.data,key.data,dependencies.execute??runSecretaryCommand,authorize,gate));
    }
    catch(error){if(error instanceof SecretaryCommandFailure)return privateResponse({error:error.message,code:error.code},error.status);return privateResponse({error:'The result could not be confirmed. Inspect Secretary before another action.',code:'COMMAND_UNCERTAIN'},503);}
  };
}
