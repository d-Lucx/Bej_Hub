import {RunVaultReview} from './vault-run-contracts.ts';
import {DatabaseSync} from 'node:sqlite';
import {closeSync,lstatSync,openSync,realpathSync,readdirSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {dirname,isAbsolute,join,parse,resolve} from 'node:path';
import {z} from 'zod';
import {budgetLimitEnabled} from './execution-policy.ts';
import {codexLaunchScope} from './codex-launch.ts';
import {RunStart,type RunStartRecord} from './runtime-protocol.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy,protectWindowsLaunchDirectory} from './windows-launch-privacy.ts';

const hash=z.string().regex(/^[a-f0-9]{64}$/),key=z.string().regex(/^[A-Za-z0-9_-]{12,128}$/),path=z.string().min(3).max(1024),ref=(prefix:string)=>z.string().regex(new RegExp(`^${prefix}:[a-f0-9]{64}$`));
const Review=z.object({manifest:z.object({version:z.literal(1),scope:z.enum(['research-native-launch','development-native-launch','qa-native-launch']),runDigest:hash,briefDigest:hash,model:z.string().min(1).max(100),profileRevision:hash,executable:path,executableDigest:hash,executableIdentity:z.string().min(1).max(256),authentication:z.object({mode:z.literal('existing-chatgpt-login'),accountRef:ref('account'),sourceDigest:hash,sourceIdentity:z.string().min(1).max(256)}).strict(),inputs:path,workspaceRef:ref('workspace'),inputManifestRef:ref('manifest'),launchDirectory:path,ancestryDigest:hash,privateRoots:z.array(path).max(32),configurationDigest:hash,args:z.tuple([z.literal('app-server'),z.literal('--stdio'),z.literal('--strict-config')]),terminalMode:z.literal('conpty-rpc').optional(),vaultMemory:RunVaultReview.optional(),timeoutMilliseconds:z.number().int().positive().max(1800000).nullable(),liveDispatchAllowed:z.literal(false)}).strict(),digest:hash}).strict().refine(value=>ledgerDigest(value.manifest)===value.digest);
const Probe=z.object({version:z.literal(1),probeId:key,launchDigest:hash,runDigest:hash,executableDigest:hash,configurationDigest:hash,profileRevision:hash,adapterDescriptorDigest:hash,ancestryDigest:hash,evidenceRef:ref('evidence'),observedAt:z.iso.datetime(),expiresAt:z.iso.datetime(),checks:z.object({nativeZeroActive:z.literal(true),nestedChildrenStopped:z.literal(true),selectedInputReadable:z.literal(true),excludedRootsDenied:z.literal(true),networkDenied:z.literal(true),modelTurnStarted:z.literal(false)}).strict()}).strict();
const base={expectedRevision:z.number().int().nonnegative().max(512),idempotencyKey:key};
export const LaunchRegistryCommand=z.discriminatedUnion('action',[
 z.object({...base,action:z.literal('record_probe'),probe:Probe}).strict(),
 z.object({...base,action:z.literal('approve_launch'),registrationId:key,run:RunStart,review:Review,probeRef:ref('probe'),credentialStaging:z.literal(true),expiresAt:z.iso.datetime()}).strict(),
 z.object({...base,action:z.literal('revoke_launch'),registrationId:key}).strict()
]);
type Command=z.infer<typeof LaunchRegistryCommand>;
const State=z.object({version:z.literal(1),revision:z.number().int().nonnegative().max(512),probes:z.array(z.object({probe:Probe,reference:ref('probe'),recordedAt:z.iso.datetime()}).strict()).max(128),approvals:z.array(z.object({registrationId:key,run:RunStart,review:Review,probeRef:ref('probe'),credentialStaging:z.literal(true),approvedAt:z.iso.datetime(),expiresAt:z.iso.datetime(),revokedAt:z.iso.datetime().nullable()}).strict()).max(64)}).strict();
type RegistryState=z.infer<typeof State>;
const empty=():RegistryState=>({version:1,revision:0,probes:[],approvals:[]});
const fail=()=>Error('Launch registry refused: private storage, authenticated authority or exact current evidence is unavailable.');
function bind(run:RunStartRecord,review:z.infer<typeof Review>,probe:z.infer<typeof Probe>){
 const m=review.manifest;
 if(codexLaunchScope(run)!==m.scope||ledgerDigest(run)!==m.runDigest||probe.runDigest!==m.runDigest||probe.launchDigest!==review.digest||run.profileRevision!==m.profileRevision||run.policy.model!==m.model||run.workspaceRef!==m.workspaceRef||run.inputManifestRef!==m.inputManifestRef||(budgetLimitEnabled(run.policy.budgetControl,'time')?run.remaining.milliseconds:null)!==m.timeoutMilliseconds||probe.executableDigest!==m.executableDigest||probe.configurationDigest!==m.configurationDigest||probe.profileRevision!==run.profileRevision||probe.adapterDescriptorDigest!==run.adapterDescriptorDigest||probe.ancestryDigest!==m.ancestryDigest)throw fail();
}
function checked(input:unknown){
 const state=State.parse(input);if(state.revision!==state.probes.length+state.approvals.length+state.approvals.filter(a=>a.revokedAt!==null).length)throw fail();const ids=new Set<string>(),runs=new Set<string>(),probes=new Set<string>();
 for(const p of state.probes){if(p.reference!=='probe:'+ledgerDigest(p.probe)||probes.has(p.reference)||ids.has(p.probe.probeId)||Date.parse(p.probe.expiresAt)<=Date.parse(p.probe.observedAt)||Date.parse(p.probe.expiresAt)-Date.parse(p.probe.observedAt)>1800000||Date.parse(p.recordedAt)<Date.parse(p.probe.observedAt)||Date.parse(p.recordedAt)>=Date.parse(p.probe.expiresAt))throw fail();probes.add(p.reference);ids.add(p.probe.probeId);}
 for(const a of state.approvals){const p=state.probes.find(p=>p.reference===a.probeRef);if(!p||ids.has(a.registrationId)||runs.has(a.run.runId)||Date.parse(a.approvedAt)<Date.parse(p.recordedAt)||Date.parse(a.expiresAt)<=Date.parse(a.approvedAt)||Date.parse(a.expiresAt)>Date.parse(p.probe.expiresAt)||Date.parse(a.expiresAt)-Date.parse(a.approvedAt)>86400000||(a.revokedAt!==null&&Date.parse(a.revokedAt)<Date.parse(a.approvedAt)))throw fail();bind(a.run,a.review,p.probe);ids.add(a.registrationId);runs.add(a.run.runId);}
 return state;
}
function safeDirectory(directory:string){
 if(!isAbsolute(directory)||resolve(directory)!==directory||directory.startsWith('\\\\'))throw fail();const root=parse(directory).root;let cursor=root;
 for(const part of directory.slice(root.length).split(/[\\/]/).filter(Boolean)){cursor=join(cursor,part);const s=lstatSync(cursor);if(s.isSymbolicLink()||!s.isDirectory())throw fail();}
 if(realpathSync(directory).toLowerCase()!==directory.toLowerCase())throw fail();return lstatSync(directory,{bigint:true});
}
function files(directory:string){
 safeDirectory(directory);for(const name of readdirSync(directory)){
  if(!['registry.sqlite','registry.sqlite-wal','registry.sqlite-shm','registry.sqlite-journal'].includes(name))throw fail();const s=lstatSync(join(directory,name),{bigint:true});if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1n||s.ino===0n||s.size>33554432n)throw fail();
 }
 return lstatSync(join(directory,'registry.sqlite'),{bigint:true});
}
function configure(db:DatabaseSync,write:boolean){
 db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=0;');if(write)db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
 if((db.prepare('PRAGMA journal_mode').get() as {journal_mode:string}).journal_mode!=='wal'||(write&&(db.prepare('PRAGMA synchronous').get() as {synchronous:number}).synchronous!==2))throw fail();
}
/** Explicit zero-authority initialization. Refuses existing roots, including partial prior attempts. */
export async function initializeCodexLaunchRegistry(directory:string){
 let db:DatabaseSync|undefined;try{
  safeDirectory(dirname(directory));await assertWindowsLaunchParent(dirname(directory));await mkdir(directory,{mode:0o700});await protectWindowsLaunchDirectory(directory);
  const fd=openSync(join(directory,'registry.sqlite'),'wx',0o600);closeSync(fd);db=new DatabaseSync(join(directory,'registry.sqlite'));configure(db,true);
  db.exec('BEGIN IMMEDIATE; CREATE TABLE registry_state(id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL,digest TEXT NOT NULL); CREATE TABLE registry_commands(key TEXT PRIMARY KEY,digest TEXT NOT NULL,revision INTEGER NOT NULL UNIQUE,stateDigest TEXT NOT NULL); PRAGMA user_version=1;');
  const state=empty();db.prepare('INSERT INTO registry_state VALUES(1,?,?)').run(JSON.stringify(state),ledgerDigest(state));db.exec('COMMIT');db.close();db=undefined;files(directory);await assertWindowsLaunchPrivacy([directory,join(directory,'registry.sqlite')]);
 }catch{throw fail();}finally{db?.close();}
}
/** Private action-specific mutation authority must authenticate the actual no-model probe producer
 * for record_probe, and the exact human approval/revocation for owner actions. Schema/hash validity
 * never authenticates those facts. Reads need no mutation port and cannot create a missing store. */
export async function openCodexLaunchRegistry(options:{directory:string;now?:()=>Date;authorizeMutation?:(command:Command)=>boolean}){
 const directory=options.directory,{now,authorizeMutation}=options;
 try{
  const root=safeDirectory(directory),identity=files(directory);await assertWindowsLaunchParent(dirname(directory));await assertWindowsLaunchPrivacy([directory,...readdirSync(directory).map(name=>join(directory,name))]);
  const unchanged=()=>{const r=safeDirectory(directory),f=files(directory);if(r.dev!==root.dev||r.ino!==root.ino||f.dev!==identity.dev||f.ino!==identity.ino)throw fail();};
  const load=(db:DatabaseSync)=>{
   if((db.prepare('PRAGMA user_version').get() as {user_version:number}).user_version!==1)throw fail();
   const row=db.prepare('SELECT payload,digest FROM registry_state WHERE id=1').get() as {payload:string;digest:string}|undefined;if(!row||Buffer.byteLength(row.payload)>524288||ledgerDigest(JSON.parse(row.payload))!==row.digest)throw fail();const state=checked(JSON.parse(row.payload));
   const receipts=db.prepare('SELECT key,digest,revision,stateDigest FROM registry_commands ORDER BY revision').all() as {key:string;digest:string;revision:number;stateDigest:string}[];
   if(receipts.length!==state.revision||receipts.some((r,i)=>r.revision!==i+1||!key.safeParse(r.key).success||!hash.safeParse(r.digest).success||!hash.safeParse(r.stateDigest).success)||(receipts.length&&receipts.at(-1)!.stateDigest!==row.digest))throw fail();return state;
  };
  const transaction=<T>(write:boolean,fn:(db:DatabaseSync)=>T)=>{let db:DatabaseSync|undefined,begun=false;try{unchanged();db=new DatabaseSync(join(directory,'registry.sqlite'),{readOnly:!write});configure(db,write);db.exec(write?'BEGIN IMMEDIATE':'BEGIN');begun=true;const value=fn(db);unchanged();db.exec('COMMIT');begun=false;return value;}catch{if(begun)try{db?.exec('ROLLBACK');}catch{}throw fail();}finally{db?.close();}};
  const authorize=(command:Command)=>{if(!authorizeMutation||authorizeMutation(structuredClone(command))!==true)throw fail();};
  // Validate established schema immediately; opening never repairs or resets it.
  transaction(false,db=>load(db));
  return {
   read:()=>transaction(false,db=>load(db)),
   change(input:unknown){try{const command=LaunchRegistryCommand.parse(input);authorize(command);return transaction(true,db=>{
    const state=load(db),digest=ledgerDigest(command),old=db.prepare('SELECT digest FROM registry_commands WHERE key=?').get(command.idempotencyKey) as {digest:string}|undefined;
    if(old){if(old.digest!==digest)throw fail();authorize(command);return {state,replayed:true,...(command.action==='record_probe'?{probeRef:'probe:'+ledgerDigest(command.probe)}:{})};}
    if(state.revision!==command.expectedRevision||state.revision>=512)throw fail();const time=now?.()??new Date(),at=time.toISOString(),clock=time.getTime();
    if(command.action==='record_probe'){
     const p=command.probe;if(clock<Date.parse(p.observedAt)||clock>=Date.parse(p.expiresAt)||Date.parse(p.expiresAt)-Date.parse(p.observedAt)>1800000)throw fail();state.probes.push({probe:p,reference:'probe:'+ledgerDigest(p),recordedAt:at});
    }else if(command.action==='approve_launch'){
     const p=state.probes.find(p=>p.reference===command.probeRef);if(!p||clock>=Date.parse(p.probe.expiresAt)||Date.parse(command.expiresAt)<=clock)throw fail();bind(command.run,command.review,p.probe);state.approvals.push({registrationId:command.registrationId,run:command.run,review:command.review,probeRef:command.probeRef,credentialStaging:true,approvedAt:at,expiresAt:command.expiresAt,revokedAt:null});
    }else{const grant=state.approvals.find(a=>a.registrationId===command.registrationId);if(!grant||grant.revokedAt!==null)throw fail();grant.revokedAt=at;}
    state.revision++;const next=checked(state),stateDigest=ledgerDigest(next);if(Buffer.byteLength(JSON.stringify(next))>524288)throw fail();
    db.prepare('UPDATE registry_state SET payload=?,digest=? WHERE id=1').run(JSON.stringify(next),stateDigest);db.prepare('INSERT INTO registry_commands VALUES(?,?,?,?)').run(command.idempotencyKey,digest,next.revision,stateDigest);load(db);authorize(command);
    return {state:next,replayed:false,...(command.action==='record_probe'?{probeRef:'probe:'+ledgerDigest(command.probe)}:{})};
   });}catch{throw fail();}},
   authorize(input:RunStartRecord,launchDigest:string){try{const run=RunStart.parse(input),time=(now?.()??new Date()).getTime();if(!Number.isFinite(time))return false;return transaction(false,db=>{const state=load(db),grant=state.approvals.find(a=>a.run.runId===run.runId&&a.review.digest===launchDigest&&ledgerDigest(a.run)===ledgerDigest(run));if(!grant||grant.revokedAt!==null||time<Date.parse(grant.approvedAt)||time>=Date.parse(grant.expiresAt))return false;const p=state.probes.find(p=>p.reference===grant.probeRef);return !!p&&time>=Date.parse(p.probe.observedAt)&&time<Date.parse(p.probe.expiresAt);});}catch{return false;}}
  };
 }catch{throw fail();}
}
