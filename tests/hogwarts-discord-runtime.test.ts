import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {discordOfficeSettings,registerOfficeCommand,inspectOfficeDiscord,createOfficeInteractionHandler,acquireGatewayLease,explicitMode} from '../src/hogwarts/discord-runtime.ts';
import {assignDiscordTask,startReadOnlyDiscord} from '../src/hogwarts/discord-reader.ts';
import {EventEmitter,once} from 'node:events';
import {Events,type Client} from 'discord.js';
import {emptyProjects} from '../src/hogwarts/project-contracts.ts';
import {changeProjects} from '../src/hogwarts/projects.ts';
import {readAgentRoster,seedAgentRoster} from '../src/hogwarts/agent-manifests.ts';
const env={DISCORD_BOT_TOKEN:'private-token-with-enough-characters',DISCORD_APPLICATION_ID:'111111111111111111',DISCORD_GUILD_ID:'222222222222222222',DISCORD_CHANNEL_ID:'333333333333333333',DISCORD_ALLOWED_USER_IDS:'444444444444444444'};
const settings=()=>discordOfficeSettings(env);

test('restricted Discord config needs only its five fields and refuses ambiguous owners without leaking values',()=>{
 assert.equal(settings().DISCORD_ALLOWED_USER_IDS.length,1);
 for(const change of [{DISCORD_ALLOWED_USER_IDS:''},{DISCORD_ALLOWED_USER_IDS:env.DISCORD_ALLOWED_USER_IDS+',555555555555555555'},{DISCORD_GUILD_ID:'invalid'}])assert.throws(()=>discordOfficeSettings({...env,...change}),error=>error instanceof Error&&!error.message.includes(env.DISCORD_BOT_TOKEN));
 assert.equal(explicitMode([],'--apply'),'preview');assert.equal(explicitMode(['--apply'],'--apply'),'apply');
 for(const args of [['--all'],['--apply','--apply'],['--apply','--connect']])assert.throws(()=>explicitMode(args,'--apply'));
});

test('registration previews offline and only upserts the Hogwarts command after explicit apply and application match',async()=>{
 const calls:{method:string;path:string;body?:any}[]=[];
 const rest={get:async(path:string)=>{calls.push({method:'get',path});return {id:env.DISCORD_APPLICATION_ID};},post:async(path:string,data:any)=>{calls.push({method:'post',path,body:data.body});return {name:'hogwarts'};}};
 const preview=await registerOfficeCommand(settings(),false,rest);assert.equal(preview.mode,'preview');assert.equal(calls.length,0);assert.doesNotMatch(JSON.stringify(preview),/private-token/);
 await registerOfficeCommand(settings(),true,rest);
 assert.equal(calls.filter(c=>c.method==='post').length,1);assert.equal(calls[1].body.name,'hogwarts');
 assert.deepEqual(calls[1].body.options[0].choices.map((c:any)=>c.value),['status','today','attention','review']);
 assert.match(calls[1].path,new RegExp(`/applications/${env.DISCORD_APPLICATION_ID}/guilds/${env.DISCORD_GUILD_ID}/commands$`));
 await assert.rejects(registerOfficeCommand(settings(),true,{...rest,get:async()=>({id:'different'})}));assert.equal(calls.filter(c=>c.method==='post').length,1);
});

test('read-only interaction listener ignores other commands and denies strangers before reads',async()=>{
 let reads=0;const replies:any[]=[];
 const listener=createOfficeInteractionHandler(settings(),{readProjects:async()=>{reads++;return emptyProjects();},readSnapshot:async()=>{reads++;throw Error('PRIVATE');}});
 const interaction={isChatInputCommand:()=>true,commandName:'mission',guildId:env.DISCORD_GUILD_ID,channelId:env.DISCORD_CHANNEL_ID,user:{id:env.DISCORD_ALLOWED_USER_IDS},options:{getString:()=>null},reply:async(x:any)=>{replies.push(x);},deferReply:async(x:any)=>{replies.push(x);},editReply:async(x:any)=>{replies.push(x);}};
 assert.equal(await listener(interaction),false);assert.equal(reads,0);assert.equal(replies.length,0);
 await listener({...interaction,commandName:'hogwarts',user:{id:'stranger'}});assert.equal(reads,0);assert.match(replies[0].content,/restricted/i);
 replies.length=0;await listener({...interaction,commandName:'hogwarts',options:{getString:()=> 'attention'}});
 assert.equal(reads,1);assert.equal(replies.length,2);assert.deepEqual(replies[1].allowedMentions,{parse:[]});assert.doesNotMatch(replies[1].content,/PRIVATE/);
});

test('gateway lease excludes either runtime, rejects legacy active bot, and never removes a replacement lock',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'hogwarts-discord-'));const statusPath=join(directory,'legacy.json');
 try{
  const lease=await acquireGatewayLease({directory,statusPath,mode:'hogwarts-readonly'});
  await assert.rejects(acquireGatewayLease({directory,statusPath,mode:'studio'}),/busy|locked/i);
  await lease.release();
  await writeFile(statusPath,JSON.stringify({online:true,updatedAt:new Date().toISOString()}));
  await assert.rejects(acquireGatewayLease({directory,statusPath,mode:'hogwarts-readonly'}),/already|active/i);
  await writeFile(statusPath,JSON.stringify({online:false}));
  const next=await acquireGatewayLease({directory,statusPath,mode:'studio'});
  await writeFile(join(directory,'worker.lock'),JSON.stringify({nonce:'replacement'}));
  await assert.rejects(next.release(),/changed|ownership/i);assert.equal(JSON.parse(await readFile(join(directory,'worker.lock'),'utf8')).nonce,'replacement');
 }finally{await rm(directory,{recursive:true,force:true});}
});

async function exitedProcessId() {
 const child=spawn(process.execPath,['-e','process.exit(0)'],{windowsHide:true,stdio:'ignore'});
 const pid=child.pid;
 assert.ok(pid);
 assert.deepEqual(await once(child,'exit'),[0,null]);
 assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
 return pid;
}

function readerLock(pid:number) {
 return {version:1,pid,mode:'hogwarts-readonly',createdAt:new Date().toISOString(),nonce:randomUUID()};
}

test('the reader archives a dead-PID lock and only one competing startup acquires a lease',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'hogwarts-discord-recovery-'));
 const options={directory,statusPath:join(directory,'legacy.json'),mode:'hogwarts-readonly'} as const;
 const path=join(directory,'worker.lock');
 try{
  const pid=await exitedProcessId();
  const stale=JSON.stringify(readerLock(pid));
  await writeFile(path,stale);
  const results=await Promise.allSettled([acquireGatewayLease(options),acquireGatewayLease(options)]);
  const winners=results.filter(result=>result.status==='fulfilled');
  assert.equal(winners.length,1);
  const lease=winners[0].value;
  try{
   const loser=results.find(result=>result.status==='rejected');
   assert.match(String(loser?.reason),/busy or locked/i);
   const archives=(await readdir(directory)).filter(name=>name.startsWith(`worker.lock.orphaned-${pid}-`));
   assert.equal(archives.length,1);
   assert.equal(await readFile(join(directory,archives[0]),'utf8'),stale);
   const current=JSON.parse(await readFile(path,'utf8'));
   assert.equal(current.pid,process.pid);
   assert.notEqual(current.nonce,JSON.parse(stale).nonce);
  }finally{await lease.release();}
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('the reader preserves live, malformed and non-reader locks',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'hogwarts-discord-no-recovery-'));
 const options={directory,statusPath:join(directory,'legacy.json'),mode:'hogwarts-readonly'} as const;
 const path=join(directory,'worker.lock');
 try{
  const dead=readerLock(await exitedProcessId());
  await writeFile(path,JSON.stringify(dead));
  await assert.rejects(acquireGatewayLease({...options,mode:'studio'}),/busy or locked/i);
  assert.equal(await readFile(path,'utf8'),JSON.stringify(dead));
  const blocked=[
   JSON.stringify({...readerLock(process.pid),createdAt:'2020-01-01T00:00:00.000Z'}),
   '{invalid',
   JSON.stringify({...dead,version:2}),
   JSON.stringify({...dead,mode:'studio'}),
   JSON.stringify({...dead,createdAt:'invalid'}),
   JSON.stringify({...dead,nonce:'invalid'}),
   JSON.stringify({...dead,pid:0}),
  ];
  for(const contents of blocked){
   await writeFile(path,contents);
   await assert.rejects(acquireGatewayLease(options),/busy or locked/i);
   assert.equal(await readFile(path,'utf8'),contents);
  }
  assert.deepEqual(await readdir(directory),['worker.lock']);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('remote doctor reads only application/channel metadata and never returns identifiers or private fields',async()=>{
 const calls:string[]=[];const rest={get:async(path:string)=>{calls.push(path);return path.includes('/oauth2/')?{id:env.DISCORD_APPLICATION_ID,private:'PRIVATE'}:{id:env.DISCORD_CHANNEL_ID,guild_id:env.DISCORD_GUILD_ID,type:0,topic:'PRIVATE'};}};
 await inspectOfficeDiscord(settings(),false,rest);assert.equal(calls.length,0);
 const report=await inspectOfficeDiscord(settings(),true,rest);assert.equal(calls.length,2);assert.equal(report.messagesSent,0);assert.doesNotMatch(JSON.stringify(report),/PRIVATE|111111|222222|333333|private-token/);
 await assert.rejects(inspectOfficeDiscord(settings(),true,{get:async(path:string)=>path.includes('/oauth2/')?{id:env.DISCORD_APPLICATION_ID}:{id:env.DISCORD_CHANNEL_ID,guild_id:'wrong',type:0}}));
});

class FakeClient extends EventEmitter {
 application={id:env.DISCORD_APPLICATION_ID};logins=0;destroyed=false;emitReady=true;
 channels={fetch:async()=>({guildId:env.DISCORD_GUILD_ID,type:0,isTextBased:()=>true})};
 async login(_token:string){this.logins++;if(this.emitReady)queueMicrotask(()=>this.emit(Events.ClientReady));return 'not-a-real-token';}
 async destroy(){this.destroyed=true;}
}
test('restricted runtime starts only its listener and releases its singleton after shutdown or failed identity',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'hogwarts-reader-'));const statusPath=join(directory,'status.json');const rest={get:async()=>({id:env.DISCORD_APPLICATION_ID})};
 try{
  const fake=new FakeClient();const worker=await startReadOnlyDiscord(settings(),{env:{},directory,statusPath,client:fake as unknown as Client,rest});
  assert.equal(fake.logins,1);assert.equal(fake.listenerCount(Events.InteractionCreate),1);
  let replies=0;fake.emit(Events.InteractionCreate,{isChatInputCommand:()=>true,commandName:'mission',reply:async()=>{replies++;}});await new Promise(r=>setImmediate(r));assert.equal(replies,0);
  await worker.stop();assert.equal(fake.destroyed,true);
  const wrong=new FakeClient();wrong.application.id='wrong';
  await assert.rejects(startReadOnlyDiscord(settings(),{env:{},directory,statusPath,client:wrong as unknown as Client,rest}),/application/);assert.equal(wrong.destroyed,true);
  const lease=await acquireGatewayLease({directory,statusPath,mode:'studio'});await lease.release();
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('hosted startup and a gateway readiness timeout do not retain a live reader lease',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'hogwarts-reader-timeout-'));const statusPath=join(directory,'status.json');
 try{
  const fake=new FakeClient();await assert.rejects(startReadOnlyDiscord(settings(),{env:{RENDER:'true'},directory,statusPath,client:fake as unknown as Client}));assert.equal(fake.logins,0);
  fake.emitReady=false;await assert.rejects(startReadOnlyDiscord(settings(),{env:{},directory,statusPath,client:fake as unknown as Client,readyTimeoutMs:20}),/ready/);assert.equal(fake.destroyed,true);
  const lease=await acquireGatewayLease({directory,statusPath,mode:'studio'});await lease.release();
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('a resumed shard cancels the restart signal while a persistent disconnect requests it',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'hogwarts-reader-reconnect-'));
 const statusPath=join(directory,'status.json');
 try{
  const fake=new FakeClient();
  const worker=await startReadOnlyDiscord(settings(),{env:{},directory,statusPath,client:fake as unknown as Client,
   rest:{get:async()=>({id:env.DISCORD_APPLICATION_ID})},reconnectTimeoutMs:20});
  try{
   assert.ok(worker.connectionLost instanceof Promise);
   const restart=worker.connectionLost.then(()=>true);
   fake.emit(Events.ShardDisconnect,{code:1006},0);
   fake.emit(Events.ShardResume,0);
   assert.equal(await Promise.race([restart,delay(40,false)]),false);
   fake.emit(Events.ShardDisconnect,{code:1006},0);
   assert.equal(await Promise.race([restart,delay(1000,false,{ref:false})]),true);
  }finally{await worker.stop();}
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('Discord assignment accepts only a saved open task in the selected project',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'hogwarts-discord-assign-'));
 const projectsDirectory=join(directory,'projects'), rosterDirectory=join(directory,'agents');
 try{
  const {agents}=await seedAgentRoster({directory:rosterDirectory});
  const agent=agents.find(entry=>entry.agentId==='hermione-granger')!;
  const projectOptions={directory:projectsDirectory};
  const project=(await changeProjects({action:'create_project',name:'Assignment fixture',repository:directory,expectedRevision:0,idempotencyKey:'fixture-discord-project'},projectOptions)).state.projects[0];
  const task=(await changeProjects({action:'create_task',projectId:project.id,title:'Assignment test',brief:'Local fixture',acceptance:'No live change',expectedRevision:1,idempotencyKey:'fixture-discord-task'},projectOptions)).state.projects[0].tasks[0];
  const options={projectsDirectory,rosterDirectory};
  const command={taskId:project.id+':'+task.id,assignee:agent.agentId,confirmationDigest:'a'.repeat(64)};
  await assert.rejects(assignDiscordTask({...command,taskId:project.id+':'+ '0'.repeat(24)},options),/saved open task/i);
  assert.equal((await readAgentRoster(rosterDirectory)).agents.find(entry=>entry.agentId===agent.agentId)?.currentTask,null);
  await assignDiscordTask(command,options);
  assert.deepEqual((await readAgentRoster(rosterDirectory)).agents.find(entry=>entry.agentId===agent.agentId)?.currentTask,{projectId:project.id,taskId:task.id});
  await changeProjects({action:'set_task_work',projectId:project.id,taskId:task.id,workState:'cancelled',note:'Fixture cancelled',expectedRevision:2,idempotencyKey:'fixture-discord-close'},projectOptions);
  await assert.rejects(assignDiscordTask({...command,confirmationDigest:'b'.repeat(64)},options),/saved open task/i);
 }finally{await rm(directory,{recursive:true,force:true});}
});
