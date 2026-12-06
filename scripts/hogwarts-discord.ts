import { access } from 'node:fs/promises';
import { writeSync } from 'node:fs';
import { join } from 'node:path';
import { discordOfficeSettings,explicitMode,inspectOfficeDiscord,registerOfficeCommand } from '../src/hogwarts/discord-runtime.ts';
import { gatewayDirectory,legacyBotActive } from '../src/hogwarts/discord-lease.ts';
import { startReadOnlyDiscord } from '../src/hogwarts/discord-reader.ts';
import { hostedOffice } from '../src/hogwarts/connection.ts';

async function main(){
 const [action,...args]=process.argv.slice(2);const settings=discordOfficeSettings();
 if(action==='check'){
  const remote=explicitMode(args,'--remote')==='apply';
  console.log(JSON.stringify(await inspectOfficeDiscord(settings,remote),null,2));return;
 }
 if(action==='register'){
  const extended=args.includes('--extended');
  const filtered=args.filter(arg=>arg!=='--extended');
  const apply=explicitMode(filtered,'--apply')==='apply';
  console.log(JSON.stringify(await registerOfficeCommand(settings,apply,undefined,extended),null,2));return;
 }
 if(action==='run'){
  const connect=explicitMode(args,'--connect')==='apply';
  if(!connect){
   let leasePresent=false;try{await access(join(gatewayDirectory(),'worker.lock'));leasePresent=true;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
   const existingBotActive=await legacyBotActive();
   console.log(JSON.stringify({mode:'preview',localOnly:true,remoteMode:hostedOffice(),existingBotActive,leasePresent,canStart:!hostedOffice()&&!existingBotActive&&!leasePresent,intents:['Guilds'],ownerCount:1,modelWorkers:false,missionQueue:false,startupMessages:false,discordLoginAttempted:false},null,2));return;
  }
  let worker:Awaited<ReturnType<typeof startReadOnlyDiscord>>|undefined;
  let shuttingDown=false;
  const shutdown=(code:number,message?:string)=>{
   if(shuttingDown)return;
   shuttingDown=true;
   if(message)writeSync(2,message+'\n');
   if(!worker)process.exit(code);
   const timeout=setTimeout(()=>{
    writeSync(2,'Reader shutdown timed out. Inspect its gateway lock before restarting.\n');
    process.exit(1);
   },10000);
   void worker.stop().then(()=>{
    clearTimeout(timeout);
    process.exit(code);
   },()=>{
    writeSync(2,'Reader shutdown was not confirmed. Inspect its gateway lock before restarting.\n');
    process.exit(1);
   });
  };
  process.on('unhandledRejection',()=>shutdown(1,'Hogwarts Discord reader encountered an unhandled rejection.'));
  process.on('uncaughtException',()=>shutdown(1,'Hogwarts Discord reader encountered an uncaught exception.'));
  for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>shutdown(0));
  worker=await startReadOnlyDiscord(settings);
  console.log(worker.deliveryEnabled?'Hogwarts Discord Gateway connected with owner approvals and progress delivery.':
   'Read-only Hogwarts Discord reader connected.');
  void worker.connectionLost.then(()=>shutdown(1));
  return;
 }
 throw Error('Choose check, register or run.');
}
main().catch(error=>{const status=typeof error?.status==='number'?` (HTTP ${error.status})`:'';console.error(`Discord setup was not confirmed${status}. Check the local guide and configured bot/application/server/channel. No credential values are shown; inspect installed commands before retrying an uncertain registration.`);process.exitCode=1;});
