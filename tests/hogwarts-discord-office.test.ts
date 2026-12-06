import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hogwartsReadCommand } from '../src/hogwarts/discord-office.ts';
import { secretaryReviewLink } from '../src/hogwarts/secretary-review.ts';
import { emptyProjects } from '../src/hogwarts/project-contracts.ts';
import type { SecretarySnapshot } from '../src/hogwarts/contracts.ts';
const settings={DISCORD_GUILD_ID:'guild',DISCORD_CHANNEL_ID:'channel',DISCORD_ALLOWED_USER_IDS:['owner']};
const identity={guildId:'guild',channelId:'channel',userId:'owner'};
const snapshot:SecretarySnapshot={version:1,secretaryInstanceId:'private-instance',snapshotVersion:'private-version',observedAt:'2026-11-16T12:00:00Z',timezone:'Asia/Manila',date:'2026-11-16',sourceFreshness:'saved-plan-not-rescanned',vaultMatchesConfiguredOffice:true,plan:{id:'private-plan',tasks:[{id:'a',sourceIdentity:'PRIVATE_SOURCE',sourceFingerprint:'PRIVATE_HASH',title:'Allowed task title',category:'work',minutes:30,start:'09:00',end:'09:30',placement:'scheduled'}],reminders:[{taskId:'a',channel:'desktop',state:'pending'}]}};
const dependencies={readProjects:async()=>emptyProjects(),readSnapshot:async()=>snapshot,now:()=>new Date('2026-11-16T12:00:00Z')};
test('Discord refuses unauthorized identities and ambiguous owners before reading private state',async()=>{
 let reads=0;const deps={...dependencies,readProjects:async()=>{reads++;return emptyProjects();},readSnapshot:async()=>{reads++;return snapshot;}};
 for(const candidate of [{...identity,userId:'stranger'},{...identity,guildId:null},{...identity,channelId:'other'}]){
  assert.match(await hogwartsReadCommand(candidate,settings,'today',deps),/restricted/i);
 }
 for(const users of [[],['owner','other']])assert.match(await hogwartsReadCommand(identity,{...settings,DISCORD_ALLOWED_USER_IDS:users},'attention',deps),/restricted/i);
 assert.equal(reads,0);
});
test('Discord today projects only task titles, times and bounded known reminder details',async()=>{
 const text=await hogwartsReadCommand(identity,settings,'today',dependencies);
 assert.match(text,/Allowed task title/);assert.match(text,/desktop: pending/);assert.match(text,/sources not rescanned/);
 assert.doesNotMatch(text,/PRIVATE|private-instance|private-version|private-plan|personal/);
 assert.match(text,/Runtime unavailable/);
});
test('Discord attention is deterministic counts without briefs, owner reasons or paths',async()=>{
 const state={...emptyProjects(),projects:[{id:'p',name:'PRIVATE_NAME',repository:'PRIVATE_PATH',memoryScope:'PRIVATE_SCOPE',tasks:[{id:'t',title:'Allowed title',brief:'PRIVATE_BRIEF',acceptance:'PRIVATE_CRITERIA',status:'planned' as const,development:[],reviews:[],workState:'blocked' as const,workHistory:[{from:'open' as const,to:'blocked' as const,actor:'owner' as const,note:'PRIVATE_REASON',recordedAt:'2026-11-16T12:00:00Z',developmentRevision:0}]}]}]};
 const deps={...dependencies,readProjects:async()=>state};
 const text=await hogwartsReadCommand(identity,settings,'attention',deps);
 assert.match(text,/Blocked work: 1/);assert.doesNotMatch(text,/PRIVATE|Allowed title/);
 assert.equal(text,await hogwartsReadCommand(identity,settings,'attention',deps));
});
test('Discord reports outages and unsupported actions without exception text or mutations',async()=>{
 const deps={...dependencies,readProjects:async()=>{throw new Error('PRIVATE_ERROR');},readSnapshot:async()=>{throw new Error('PRIVATE_SECRET');}};
 assert.match(await hogwartsReadCommand(identity,settings,'status',deps),/unavailable/i);
 assert.doesNotMatch(await hogwartsReadCommand(identity,settings,'status',deps),/PRIVATE/);
 let reads=0;assert.match(await hogwartsReadCommand(identity,settings,'approve',{...dependencies,readProjects:async()=>{reads++;return emptyProjects();}}),/read-only/i);assert.equal(reads,0);
});
test('Discord output cannot mention users, embed title links or overflow a reply',async()=>{
 const s=structuredClone(snapshot);s.plan!.tasks=Array.from({length:2000},(_,i)=>({...snapshot.plan!.tasks[0],id:String(i),title:'@everyone <@1234> [click](https://evil.invalid) '+ 'x'.repeat(200)}));s.plan!.reminders[0].state='PRIVATE_NOTE';
 const text=await hogwartsReadCommand(identity,settings,'today',{...dependencies,readSnapshot:async()=>s});
 assert(text.length<=1900);assert.doesNotMatch(text,/@|<|https:|PRIVATE_NOTE/);
});
test('review URLs are fixed, credential-free and absent in preview and remote views',()=>{
 assert.equal(secretaryReviewLink('sources'),'http://127.0.0.1:8766/?view=sources');
 assert.equal(secretaryReviewLink('outlook'),'http://127.0.0.1:8766/?view=today');
 assert.equal(secretaryReviewLink('sources',true),null);assert.equal(secretaryReviewLink('outlook',false,true),null);
});
test('review instructions and hosted mode never load local private records',async()=>{
 let reads=0;const deps={...dependencies,readProjects:async()=>{reads++;return emptyProjects();},readSnapshot:async()=>{reads++;return snapshot;}};
 const review=await hogwartsReadCommand(identity,settings,'review',deps);
 assert.match(review,/authenticated Secretary workspace/);assert.match(review,/http:\/\/127\.0\.0\.1:8766\/\?view=sources/);
 assert.doesNotMatch(review,/token=|PRIVATE|sourceIdentity|taskId/);
 for(const view of ['status','today','attention','review']){
  const result=await hogwartsReadCommand(identity,settings,view,{...deps,remote:true});
  assert.match(result,/Laptop unavailable/);assert.doesNotMatch(result,/http:|Allowed task title/);
 }
 assert.equal(reads,0);
});
