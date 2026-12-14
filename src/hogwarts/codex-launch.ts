import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,mkdir,open,realpath,readdir,unlink} from 'node:fs/promises';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {z} from 'zod';
import {budgetLimitEnabled} from './execution-policy.ts';
import {RunStart,type RunStartRecord} from './runtime-protocol.ts';
import {buildCodexControllerConfig} from './codex-controller.ts';
import {protectWindowsLaunchDirectory,assertWindowsLaunchPrivacy,assertWindowsLaunchParent} from './windows-launch-privacy.ts';
import {startWindowsJob,type WindowsJobOptions,type WindowsJobHandle} from './windows-job.ts';
import {liveCodexEnabled} from './connection.ts';
import {RunVaultReview} from './vault-run-contracts.ts';

const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const refused=()=>Error('Codex launch refused: pinned inputs, authentication, approval or private preparation are unavailable.');
const fold=(path:string)=>process.platform==='win32'?path.toLowerCase():path;
const contains=(root:string,target:string)=>{const r=relative(fold(root),fold(target));return r===''||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep));};
async function canonical(path:string,kind:'file'|'directory'){
 if(!isAbsolute(path)||path.startsWith('\\\\')||path.slice(2).includes(':')||resolve(path)!==path)throw refused();
 let cursor=path;for(;;){const stat=await lstat(cursor);if(stat.isSymbolicLink())throw refused();const parent=dirname(cursor);if(parent===cursor)break;cursor=parent;}
 if(fold(await realpath(path))!==fold(path))throw refused();const stat=await lstat(path,{bigint:true});
 if(kind==='directory'?!stat.isDirectory():!stat.isFile()||stat.nlink!==1n||stat.ino===0n)throw refused();return stat;
}
const stamp=(s:Awaited<ReturnType<typeof canonical>>)=>[s.dev,s.ino,s.nlink,s.size,s.mtimeNs,s.ctimeNs].join(':');
async function boundedFile(path:string,max:number){
 const before=await canonical(path,'file');if(before.size>BigInt(max))throw refused();
 const handle=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{
  if(stamp(await handle.stat({bigint:true}))!==stamp(before))throw refused();const bytes=Buffer.alloc(Number(before.size));let offset=0;
  while(offset<bytes.length){const result=await handle.read(bytes,offset,bytes.length-offset,offset);if(!result.bytesRead)throw refused();offset+=result.bytesRead;}
  if(stamp(await handle.stat({bigint:true}))!==stamp(before)||stamp(await canonical(path,'file'))!==stamp(before))throw refused();return {bytes,identity:stamp(before),digest:sha(bytes)};
 }finally{await handle.close();}
}
/** Hash large installed executables without allocating their full contents. */
async function executableFingerprint(path:string){
 const before=await canonical(path,'file');if(before.size>536870912n)throw refused();const file=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{if(stamp(await file.stat({bigint:true}))!==stamp(before))throw refused();const hash=createHash('sha256'),buffer=Buffer.alloc(65536);let total=0;
  for(;;){const result=await file.read(buffer,0,buffer.length,total);if(!result.bytesRead)break;total+=result.bytesRead;if(total>536870912)throw refused();hash.update(buffer.subarray(0,result.bytesRead));}
  if(BigInt(total)!==before.size||stamp(await file.stat({bigint:true}))!==stamp(before)||stamp(await canonical(path,'file'))!==stamp(before))throw refused();return {digest:hash.digest('hex'),identity:stamp(before)};
 }finally{await file.close();}
}
const secret=z.string().min(20).max(32768);
// Official TokenData fields: openai/codex codex-rs/login/src/token_data.rs.
// Provenance is preserved, never inferred from unverified JWT claims or used to authorize another issuer.
const authSchema=z.object({auth_mode:z.literal('chatgpt'),OPENAI_API_KEY:z.null().optional(),tokens:z.object({access_token:secret,refresh_token:secret,id_token:secret,account_id:z.string().min(1).max(512),oauth_provenance:z.object({issuer:z.enum(['https://auth.openai.com','https://auth.openai.com/']),client_id:z.string().min(1).max(512)}).strict().nullable().optional(),login_owner_id:z.string().min(1).max(512).nullable().optional()}).strict(),last_refresh:z.string().max(100).optional()}).strict();
/** Controller metadata only. Secret bytes are never returned by this identity seam. */
export async function inspectCodexLaunchIdentity(executable:string,authFile:string){
 try{
 const binary=await executableFingerprint(executable),auth=await boundedFile(authFile,1048576),parsed=authSchema.parse(JSON.parse(auth.bytes.toString('utf8')));
 return {executableDigest:binary.digest,executableIdentity:binary.identity,authentication:{mode:'existing-chatgpt-login' as const,accountRef:'account:'+sha(parsed.tokens.account_id),sourceDigest:auth.digest,sourceIdentity:auth.identity}};
 }catch{throw refused();}
}
export type CodexLaunchOptions={run:RunStartRecord;brief:string;executable:string;authFile:string;inputs:string;launchDirectory:string;privateRoots:string[];vaultMemory?:z.infer<typeof RunVaultReview>};
export function codexLaunchScope(run:RunStartRecord){
 if(run.policy.budgetControl?.mode!=='observational')return null;
 if(run.role==='research'&&JSON.stringify(run.policy.tools)==='["read_files"]')return 'research-native-launch' as const;
 if(run.role==='qa'&&run.policy.tools.length===2&&run.policy.tools.includes('read_files')&&run.policy.tools.includes('run_tests'))return 'qa-native-launch' as const;
 const developmentTools=['read_files','edit_files','run_tests'] as const;
 if(run.role==='development'&&run.policy.tools.length===developmentTools.length&&developmentTools.every(tool=>run.policy.tools.includes(tool)))return 'development-native-launch' as const;
 return null;
}
async function inspect(options:CodexLaunchOptions){
 const run=RunStart.parse(structuredClone(options.run));
 const scope=codexLaunchScope(run);
 const budget=run.policy.budgetControl;
 // The CLI reports some usage after the fact. It cannot enforce an exact provider spend ceiling.
 if(liveCodexEnabled()&&budget?.hardStop&&(budgetLimitEnabled(budget,'tokens')||budgetLimitEnabled(budget,'cost')))throw refused();
 if(!scope||!options.brief.trim()||Buffer.byteLength(options.brief)>65536||
  (scope!=='research-native-launch'&&run.briefRef!=='brief:'+sha(JSON.stringify(options.brief))))throw refused();
 await canonical(options.inputs,'directory');await canonical(dirname(options.launchDirectory),'directory');
 if(!isAbsolute(options.launchDirectory)||resolve(options.launchDirectory)!==options.launchDirectory)throw refused();
 const privateRoots=[...new Set([dirname(options.authFile),...options.privateRoots])];
 const roots=[options.inputs,options.launchDirectory,...privateRoots];
 for(const path of privateRoots)await canonical(path,'directory');
 if(contains(options.inputs,options.executable)||contains(options.inputs,options.authFile)||contains(options.launchDirectory,options.authFile)||contains(options.launchDirectory,options.executable))throw refused();
 for(let i=0;i<roots.length;i++)for(let j=i+1;j<roots.length;j++)if(contains(roots[i],roots[j])||contains(roots[j],roots[i]))throw refused();
 const ancestryDigest=await assertWindowsLaunchParent(dirname(options.launchDirectory));
 const binary=await executableFingerprint(options.executable),auth=await boundedFile(options.authFile,1048576),parsed=authSchema.parse(JSON.parse(auth.bytes.toString('utf8')));
 const home=join(options.launchDirectory,'home'),scratch=join(options.launchDirectory,'scratch'),control=join(options.launchDirectory,'control');
 const config=buildCodexControllerConfig({inputs:options.inputs,scratch,privateRoots:[home,control,...privateRoots]});
 const manifest={version:1 as const,scope,runDigest:sha(JSON.stringify(run)),briefDigest:sha(options.brief),model:run.policy.model,profileRevision:run.profileRevision,executable:options.executable,executableDigest:binary.digest,executableIdentity:binary.identity,authentication:{mode:'existing-chatgpt-login' as const,accountRef:'account:'+sha(parsed.tokens.account_id),sourceDigest:auth.digest,sourceIdentity:auth.identity},inputs:options.inputs,workspaceRef:run.workspaceRef,inputManifestRef:run.inputManifestRef,launchDirectory:options.launchDirectory,ancestryDigest,privateRoots,configurationDigest:sha(config),args:['app-server','--stdio','--strict-config'],...(liveCodexEnabled()?{terminalMode:'conpty-rpc' as const}:{}),...(options.vaultMemory?{vaultMemory:RunVaultReview.parse(options.vaultMemory)}:{}),timeoutMilliseconds:budgetLimitEnabled(run.policy.budgetControl,'time')?run.remaining.milliseconds:null,liveDispatchAllowed:false as const};
 return {run,manifest,digest:sha(JSON.stringify(manifest)),config,auth:auth.bytes,home,scratch,control};
}
/** No credentials, process or model side effects. Review metadata is integrity evidence, never authority. */
export async function reviewCodexLaunch(options:CodexLaunchOptions){try{const value=await inspect(options);return {manifest:value.manifest,digest:value.digest};}catch{throw refused();}}

/** Private controller seam: authorize must check the exact approval AND current run/input authority, including verified trusted path ancestry.
 * Full-chain ACL evidence is pinned at review and revalidated before staging/startup.
 * Preparation is deliberately separate from native startup and creates no model/session.
 * Tests may replace startJob; neither dependency may originate from HTTP/model fields. */
export async function prepareCodexLaunch(options:CodexLaunchOptions,approval:{reviewedDigest:string;authorize:()=>Promise<boolean>;cleanupStagedLogin?:boolean;startJob?:(options:WindowsJobOptions)=>Promise<WindowsJobHandle>}){
 try{
  if(!approval.startJob&&!liveCodexEnabled())throw refused();
  const frozen=structuredClone(options);if(await approval.authorize()!==true)throw refused();const value=await inspect(frozen);
  if(value.digest!==approval.reviewedDigest||!/^[a-f0-9]{64}$/.test(approval.reviewedDigest))throw refused();
  if(await approval.authorize()!==true)throw refused();
  // Exclusive creation refuses previous attempts. Never erase an unknown or interrupted home.
  if(await assertWindowsLaunchParent(dirname(frozen.launchDirectory))!==value.manifest.ancestryDigest)throw refused();
  await mkdir(frozen.launchDirectory,{mode:0o700});await canonical(frozen.launchDirectory,'directory');
  await protectWindowsLaunchDirectory(frozen.launchDirectory);
  for(const path of [value.home,value.scratch,value.control,join(value.home,'appdata'),join(value.home,'localappdata')])await mkdir(path,{mode:0o700});
  await assertWindowsLaunchPrivacy([frozen.launchDirectory,value.home,value.control,value.scratch,join(value.home,'appdata'),join(value.home,'localappdata')]);
  const publish=async(path:string,bytes:Buffer|string)=>{const file=await open(path,'wx',0o600);try{await file.writeFile(bytes);await file.sync();}finally{await file.close();}};
  const authPath=join(value.home,'auth.json');
  await publish(join(value.home,'config.toml'),value.config);await publish(authPath,value.auth);
  const staged=await canonical(authPath,'file');
  const rootIdentity=await canonical(frozen.launchDirectory,'directory');
  const pinnedDigest=value.digest,review=structuredClone({manifest:value.manifest,digest:value.digest});
  let used=false,attempted=false,job:WindowsJobHandle|undefined;
  const cleanup=async()=>{
   if(!approval.cleanupStagedLogin)return;
   if(attempted){
    if(!job)throw refused();
    const ended=await job.completion;
    if(!ended.confirmed||ended.activeProcesses!==0)throw refused();
   }
   await assertWindowsLaunchPrivacy([frozen.launchDirectory,value.home,authPath]);
   const root=await canonical(frozen.launchDirectory,'directory'),current=await canonical(authPath,'file');
   if(root.dev!==rootIdentity.dev||root.ino!==rootIdentity.ino||current.dev!==staged.dev||current.ino!==staged.ino||current.birthtimeNs!==staged.birthtimeNs)throw refused();
   await unlink(authPath);
  };
  const verify=async()=>{
   if(await approval.authorize()!==true)throw refused();const fresh=await inspect(frozen);if(fresh.digest!==pinnedDigest)throw refused();
   if(await assertWindowsLaunchParent(dirname(frozen.launchDirectory))!==value.manifest.ancestryDigest)throw refused();
   const current=await canonical(frozen.launchDirectory,'directory');if(current.dev!==rootIdentity.dev||current.ino!==rootIdentity.ino)throw refused();
   for(const [path,expected] of [[join(value.home,'config.toml'),sha(value.config)],[join(value.home,'auth.json'),sha(value.auth)]] as const)if((await boundedFile(path,1048576)).digest!==expected)throw refused();
   for(const [path,expected] of [[frozen.launchDirectory,['control','home','scratch']],[value.home,['appdata','auth.json','config.toml','localappdata']],[value.scratch,[]],[value.control,[]],[join(value.home,'appdata'),[]],[join(value.home,'localappdata'),[]]] as [string,string[]][]){await canonical(path,'directory');if(JSON.stringify((await readdir(path)).sort())!==JSON.stringify(expected.sort()))throw refused();}
   await assertWindowsLaunchPrivacy([frozen.launchDirectory,value.home,value.control,value.scratch,join(value.home,'appdata'),join(value.home,'localappdata'),join(value.home,'auth.json'),join(value.home,'config.toml')]);
   if(await approval.authorize()!==true)throw refused();
  };
  try{await verify();}catch(error){await cleanup();throw error;}
  return {review,home:value.home,configurationDigest:value.manifest.configurationDigest,cleanup,
   async jobFactory(){
    if(used)throw refused();used=true;
    try{await verify();
     if(!approval.startJob&&!value.manifest.terminalMode)throw refused();
     const systemRoot=process.env.SystemRoot??'C:\\Windows';
     if(!/^[A-Za-z]:\\Windows$/i.test(systemRoot))throw refused();
     const environment={SystemRoot:systemRoot,SystemDrive:systemRoot.slice(0,2),WINDIR:systemRoot,PATH:join(systemRoot,'System32'),USERPROFILE:value.home,CODEX_HOME:value.home,APPDATA:join(value.home,'appdata'),LOCALAPPDATA:join(value.home,'localappdata'),TEMP:value.scratch,TMP:value.scratch};
     attempted=true;
     job=await (approval.startJob??startWindowsJob)({executable:frozen.executable,executableSha256:value.manifest.executableDigest,args:value.manifest.args,cwd:frozen.inputs,environment,controlDirectory:value.control,workerReadableRoots:[frozen.inputs,value.scratch],timeoutMs:budgetLimitEnabled(value.run.policy.budgetControl,'time')?value.run.remaining.milliseconds:null,terminalMode:value.manifest.terminalMode});
     return job;
    }catch{throw refused();}
   }
  };
 }catch{throw refused();}
}
