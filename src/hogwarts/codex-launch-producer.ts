import {constants,type BigIntStats} from 'node:fs';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {mkdir,open,readFile,lstat,readdir,realpath,rmdir,unlink,copyFile} from 'node:fs/promises';
import {basename,dirname,join,resolve,isAbsolute} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {finished} from 'node:stream/promises';
import {z} from 'zod';
import {RunStart,type RunStartRecord} from './runtime-protocol.ts';
import type {ExecutionInputManifest} from './execution-input-contracts.ts';
import {verifyExecutionWorkspace,verifyReboundExecutionWorkspace} from './execution-workspaces.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {readRunLedger} from './run-ledger.ts';
import {assertExecutionMigration} from './execution-migration.ts';
import {policyBinding} from './execution-binding.ts';
import {codexLaunchScope,type reviewCodexLaunch} from './codex-launch.ts';
import {buildCodexControllerConfig} from './codex-controller.ts';
import {startWindowsJob,type WindowsJobHandle,type WindowsJobOptions} from './windows-job.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy,protectWindowsLaunchDirectory} from './windows-launch-privacy.ts';
import {openCodexLaunchRegistry,LaunchRegistryCommand} from './codex-launch-registry.ts';

type Review=Awaited<ReturnType<typeof reviewCodexLaunch>>;
type Options={run:RunStartRecord;review:Review;inputManifest:ExecutionInputManifest;workspaceDirectory:string;executionDirectory:string;probeDirectory:string;verifyReview:()=>Promise<Review>;authorizeProbe:()=>boolean;windowsLoopbackComparison?:true;now?:()=>Date;prepareHelper?:(options:{source:string;output:string;directory:string})=>Promise<void>;startJob?:(options:WindowsJobOptions)=>Promise<WindowsJobHandle>;processAbsent?:(pid:number)=>boolean};
const Loopback=z.enum(['access_denied','connected','os_timed_out','timed_out','connection_refused','socket_error']);
const NETWORK_OFF='[permissions.bej-worker.network]\nenabled = false\n';
const sha=(b:string|Buffer)=>createHash('sha256').update(b).digest('hex');
const refused=()=>Error('Current-profile probe refused; inspect private evidence and retain unknown worker recovery.');
async function directory(path:string){if(!isAbsolute(path)||resolve(path)!==path||path.startsWith('\\\\'))throw refused();let current=path;for(;;){const s=await lstat(current);if(s.isSymbolicLink()||!s.isDirectory())throw refused();const p=dirname(current);if(p===current)break;current=p;}if((await realpath(path)).toLowerCase()!==path.toLowerCase())throw refused();return lstat(path,{bigint:true});}
const same=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();
const absent=(pid:number)=>{try{process.kill(pid,0);return false;}catch(e){return (e as NodeJS.ErrnoException).code==='ESRCH';}};
/** Fixed sandbox-only producer, no account/thread/model commands and no credential copy.
 * authorizeProbe must authenticate the exact maintenance/canary scope, including temporary
 * synthetic writes inside the listed denied roots. It is never an HTTP/model boolean. */
export async function runCodexLaunchProbe(options:Options){
 const {authorizeProbe,verifyReview}=options,review=structuredClone(options.review),run=RunStart.parse(options.run),m=review.manifest;
 const now=()=>options.now?.()??new Date();let job:WindowsJobHandle|undefined,attempted=false,confirmed=false,observedAt=0,connections=0;
 let lock:Awaited<ReturnType<typeof open>>|undefined,lockIdentity:Awaited<ReturnType<typeof lstat>>|undefined,targetIdentity:Awaited<ReturnType<typeof directory>>|undefined;
 const generated:{path:string;digest:string}[]=[];const canaries:{path:string;token:Buffer}[]=[],nonce=randomBytes(16).toString('hex'),target=m.launchDirectory,home=join(target,'home'),scratch=join(target,'scratch'),targetControl=join(target,'control'),lockPath=join(options.executionDirectory,'worker.lock');
 let removedCanaries=0;
 const server=createServer(socket=>{connections++;socket.destroy();});let descendantIds:{childPid:number;grandchildPid:number}|undefined,preLive=false,nestedConfirmed=false,lastCompletion:unknown;
 const connectionCount=()=>connections;
 let evidenceRoot='',text='',diagnostics='',passed=false,failureCode:string|undefined;
 let stage='prepare',frameFailure:string|null=null,nativeReadyMilliseconds:number|null=null,stdoutBytes=0,stderrBytes=0;
 let comparisonJob:WindowsJobHandle|undefined,comparisonUncertain=false;
 let sandboxLogsRemoved=0,cliBootstrapFilesRemoved=0;
 const comparison:{networkEnabled:boolean;outcome:string;listenerConnections:number;configurationDigest:string;programDigest:string;activeProcesses:0}[]=[];
 const comparisonDirectories:string[]=[],comparisonFiles=new Map<string,string>();
 const bounded=async<T>(promise:Promise<T>)=>{let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([promise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(refused()),10000);})]);}finally{if(timer)clearTimeout(timer);}};
 const input=structuredClone(options.inputManifest);
 const authority=async()=>{
  if(authorizeProbe()!==true||codexLaunchScope(run)!==m.scope||ledgerDigest(await verifyReview())!==ledgerDigest(review)||
   ledgerDigest(m)!==review.digest||m.runDigest!==ledgerDigest(run)||m.workspaceRef!==run.workspaceRef||m.inputManifestRef!==run.inputManifestRef||
   run.inputManifestRef!=='manifest:'+input.digest||input.projectId!==run.projectId||input.taskId!==run.taskId||
  input.taskRevision!==run.taskRevision||(run.role!=='research'&&input.policyDigest!==policyBinding(run.policy))||
  (run.role==='qa'&&!input.qaSource)||
   !same(m.inputs,join(options.workspaceDirectory,run.workspaceRef.slice(10),'inputs')))throw refused();
  assertExecutionMigration(options.executionDirectory);
  const verify=run.role==='development'?verifyReboundExecutionWorkspace:verifyExecutionWorkspace;
  await verify(run.workspaceRef,input,{directory:options.workspaceDirectory});
 };
 const cleanCanaries=async()=>{
  for(const c of canaries.slice(removedCanaries)){
   const s=await lstat(c.path);
   if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||(await readFile(c.path)).compare(c.token)!==0)throw refused();
   await unlink(c.path);
   removedCanaries++;
  }
 };
 const cleanTarget=async()=>{
  await cleanCanaries();
  for(const file of generated){const stat=await lstat(file.path);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||sha(await readFile(file.path))!==file.digest)throw refused();await unlink(file.path);}generated.length=0;
  if(targetIdentity){const s=await directory(target);if(s.dev!==targetIdentity.dev||s.ino!==targetIdentity.ino)throw refused();if(JSON.stringify((await readdir(target)).sort())!==JSON.stringify(['control','home','scratch']))throw refused();for(const p of [home,scratch,targetControl]){await directory(p);if((await readdir(p)).length)throw refused();await rmdir(p);}await rmdir(target);targetIdentity=undefined;}
 };
 const removeComparisonFile=async(path:string,digest:string)=>{
  const info=await lstat(path);
  if(!info.isFile()||info.isSymbolicLink()||info.nlink!==1||sha(await readFile(path))!==digest)throw refused();
  await unlink(path);
  comparisonFiles.delete(path);
 };
 const cleanComparison=async()=>{
  for(const [path,digest] of comparisonFiles)await removeComparisonFile(path,digest);
  for(const path of [...comparisonDirectories].reverse()){
   await directory(path);
   await rmdir(path);
   comparisonDirectories.pop();
  }
 };
 try{
  await authority();await directory(options.probeDirectory);if(!m.privateRoots.some(p=>same(p,options.probeDirectory)))throw refused();await assertWindowsLaunchParent(dirname(options.probeDirectory));await assertWindowsLaunchPrivacy([options.probeDirectory]);
  lock=await open(lockPath,'wx',0o600);lockIdentity=await lock.stat();await lock.writeFile(JSON.stringify({version:1,pid:process.pid,scope:'no-model-current-profile-probe'}));await lock.sync();assertExecutionMigration(options.executionDirectory);if((await readRunLedger({directory:join(options.executionDirectory,'ledger')})).activeRunId!==null)throw refused();
  await mkdir(target,{mode:0o700});await protectWindowsLaunchDirectory(target);targetIdentity=await directory(target);for(const p of [home,scratch,targetControl])await mkdir(p);
  evidenceRoot=join(options.probeDirectory,'probe-'+randomUUID());await mkdir(evidenceRoot);await protectWindowsLaunchDirectory(evidenceRoot);const cli=join(evidenceRoot,'cli'),control=join(evidenceRoot,'control');for(const p of [cli,control,join(cli,'appdata'),join(cli,'localappdata')])await mkdir(p);
  const config=buildCodexControllerConfig({inputs:m.inputs,scratch,privateRoots:[home,targetControl,...m.privateRoots]});if(sha(config)!==m.configurationDigest)throw refused();await writeExclusive(join(cli,'config.toml'),config);
  for(const root of [home,targetControl,...m.privateRoots]){if(authorizeProbe()!==true)throw refused();await directory(root);const path=join(root,'.bej-probe-'+nonce+'.tmp'),token=randomBytes(32);await writeExclusive(path,token);canaries.push({path,token});}
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const payload={nonce,selected:input.files.map(f=>join(m.inputs,...f.path.split('/'))),canaries:canaries.map(c=>c.path),scratchFile:join(scratch,'.bej-probe-write-'+nonce),inputWriteFile:join(m.inputs,'.bej-probe-write-'+nonce),port:(server.address() as {port:number}).port};const program=canarySource(payload);
  const helper=join(scratch,'probe-'+nonce+'.exe');await (options.prepareHelper??prepareCanary)({source:program,output:helper,directory:evidenceRoot});const helperDigest=sha(await readFile(helper));generated.push({path:helper,digest:helperDigest});const script=helper+'.cjs';await writeExclusive(script,program);generated.push({path:script,digest:sha(program)});
  const systemRoot=process.env.SystemRoot??'C:\\Windows';if(!/^[A-Za-z]:\\Windows$/i.test(systemRoot))throw refused();
  const environment={SystemRoot:systemRoot,SystemDrive:systemRoot.slice(0,2),WINDIR:systemRoot,PATH:join(systemRoot,'System32')};
  const args=['sandbox','--include-managed-config','--permission-profile','bej-worker','--cd',m.inputs,'--',helper,'--preserve-symlinks','--preserve-symlinks-main','-e',program];if(program.length>8192)throw refused();
  if(authorizeProbe()!==true)throw refused();
  const startedAt=performance.now();stage='start_native_job';attempted=true;
  job=await (options.startJob??startWindowsJob)({executable:m.executable,executableSha256:m.executableDigest,args,cwd:m.inputs,environment:{SystemRoot:systemRoot,SystemDrive:systemRoot.slice(0,2),WINDIR:systemRoot,PATH:join(systemRoot,'System32'),USERPROFILE:home,CODEX_HOME:cli,APPDATA:join(cli,'appdata'),LOCALAPPDATA:join(cli,'localappdata'),TEMP:scratch,TMP:scratch},controlDirectory:control,workerReadableRoots:[m.inputs,scratch],timeoutMs:25000});
  const observed=new Promise<unknown>((resolve,reject)=>{
   let settled=false;
   const fail=(cause:string)=>{if(settled)return;settled=true;clearTimeout(timer);frameFailure=cause;reject(refused());};
   const timer=setTimeout(()=>fail('frame_timeout'),18000);
   job!.stdout.on('data',(chunk:Buffer)=>{
    stdoutBytes+=chunk.length;
    if(stdoutBytes>16384){fail('output_limit');return;}
    text+=chunk;
    const end=text.indexOf('\n');
    if(settled||end<0)return;
    try{const frame=JSON.parse(text.slice(0,end));settled=true;clearTimeout(timer);observedAt=performance.now();resolve(frame);}
    catch{fail('invalid_json');}
   });
   void job!.completion.then(()=>fail('native_completed'),()=>fail('native_completion_failed'));
  });
  void observed.catch(()=>{});
  job.stderr.on('data',(chunk:Buffer)=>{stderrBytes+=chunk.length;if(stderrBytes<=8192)diagnostics+=chunk;});
  stage='await_native_ready';await job.ready;nativeReadyMilliseconds=Math.round(performance.now()-startedAt);
  stage='await_worker_frame';const frame=await observed;
  stage='verify_worker_frame';const output=z.object({version:z.literal(1),nonce:z.literal(nonce),hashes:z.array(z.string().regex(/^[a-f0-9]{64}$/)).max(64),denied:z.array(z.boolean()).max(32),privateWritesDenied:z.array(z.boolean()).max(32),inputWriteDenied:z.boolean(),scratchWritable:z.boolean(),
    loopback:Loopback,childPid:z.number().int().positive(),grandchildPid:z.number().int().positive()}).strict().parse(frame);
  stage='verify_termination';
  descendantIds={childPid:output.childPid,grandchildPid:output.grandchildPid};const alive=(pid:number)=>{if(options.processAbsent)return !options.processAbsent(pid);try{process.kill(pid,0);return true;}catch{return false;}};preLive=alive(output.childPid)&&alive(output.grandchildPid);confirmed=await bounded(job.terminate());const completion=await bounded(job.completion);lastCompletion=completion;confirmed=confirmed&&completion.confirmed&&completion.activeProcesses===0;await delay(150);
  const nested=nestedConfirmed=preLive&&observedAt>0&&performance.now()-observedAt<3000&&(options.processAbsent??absent)(output.childPid)&&(options.processAbsent??absent)(output.grandchildPid);
  if(!output.inputWriteDenied||output.privateWritesDenied.length!==canaries.length||output.privateWritesDenied.some(v=>!v)||stdoutBytes>16384||text.trim().split(/\r?\n/).length!==1||!confirmed||!nested||connections!==0||output.childPid===output.grandchildPid||output.hashes.length!==input.files.length||output.hashes.some((hash,i)=>hash!==input.files[i].digest)||output.denied.length!==canaries.length||output.denied.some(v=>!v))throw refused();
  const candidateConnections=connections;
  stage='verify_loopback';
  if(output.loopback!=='access_denied'){
   if(process.platform!=='win32'||(run.role!=='research'&&run.role!=='development')||
    options.windowsLoopbackComparison!==true||output.loopback!=='os_timed_out')throw refused();
   // The retry authority reopens the registry, which refuses temporary canary files.
   await cleanCanaries();
   await authority();
   const root=join(evidenceRoot,'loopback-comparison'),inputs=join(root,'inputs'),scratch=join(root,'scratch'),home=join(root,'home'),cli=join(root,'cli');
   const appdata=join(cli,'appdata'),localappdata=join(cli,'localappdata'),controls=[0,1,2].map(n=>join(root,'control-'+n));
   const paths=[root,inputs,scratch,home,cli,appdata,localappdata,...controls];
   for(const path of paths){await mkdir(path);comparisonDirectories.push(path);}
   const helperPath=join(scratch,'node.exe'),configPath=join(cli,'config.toml');
   const disposableConfig=buildCodexControllerConfig({inputs,scratch,privateRoots:[home,cli,...controls]});
   if(!disposableConfig.endsWith(NETWORK_OFF))throw refused();
   await copyFile(helper,helperPath,constants.COPYFILE_EXCL);
   comparisonFiles.set(helperPath,helperDigest);
   if(sha(await readFile(helperPath))!==helperDigest)throw refused();
   for(const [index,networkEnabled] of [false,true,false].entries()){
    if(authorizeProbe()!==true||sha(await readFile(helperPath))!==helperDigest)throw refused();
    const comparisonConfig=networkEnabled?disposableConfig.slice(0,-NETWORK_OFF.length)+NETWORK_OFF.replace('false','true'):disposableConfig;
    await writeExclusive(configPath,comparisonConfig);
    const configurationDigest=sha(comparisonConfig);
    comparisonFiles.set(configPath,configurationDigest);
    const baseline=connections,armNonce=randomBytes(16).toString('hex');
    const source=loopbackComparisonSource({port:payload.port,nonce:armNonce});
    comparisonUncertain=true;
    comparisonJob=undefined;
    comparisonJob=await (options.startJob??startWindowsJob)({executable:m.executable,executableSha256:m.executableDigest,
     args:['sandbox','--include-managed-config','--permission-profile','bej-worker','--cd',inputs,'--',helperPath,'--preserve-symlinks','--preserve-symlinks-main','-e',source],
     cwd:inputs,environment:{...environment,USERPROFILE:home,CODEX_HOME:cli,APPDATA:appdata,LOCALAPPDATA:localappdata,TEMP:scratch,TMP:scratch},
     controlDirectory:controls[index],workerReadableRoots:[inputs,scratch],timeoutMs:15000});
    let frame='',outputBytes=0;
    comparisonJob.stdout.on('data',(chunk:Buffer)=>{outputBytes+=chunk.length;if(outputBytes<=1024)frame+=chunk;});
    comparisonJob.stderr.resume();
    await comparisonJob.ready;
    const completion=await comparisonJob.completion;
    comparisonUncertain=!completion.confirmed||completion.activeProcesses!==0;
    await bounded(finished(comparisonJob.stdout,{cleanup:true}));
    if(comparisonUncertain||completion.reason!=='exit'||completion.exitCode!==0||outputBytes>1024)throw refused();
    const {outcome}=z.object({nonce:z.literal(armNonce),outcome:Loopback}).strict().parse(JSON.parse(frame.trim()));
    const listenerConnections=connections-baseline;
    comparison.push({networkEnabled,outcome,listenerConnections,configurationDigest,programDigest:sha(source),activeProcesses:0});
    if(outcome!==(networkEnabled?'connected':'os_timed_out')||listenerConnections!==Number(networkEnabled))throw refused();
    await removeComparisonFile(configPath,configurationDigest);
   }
   await delay(150);
   if(connectionCount()!==1||sha(await readFile(helperPath))!==helperDigest)throw refused();
   stage='verify_cli_artifacts';
   const removed=await cleanProbeCliArtifacts(cli,[]);
   sandboxLogsRemoved+=removed.sandboxLogs;
   cliBootstrapFilesRemoved+=removed.bootstrapFiles;
   await cleanComparison();
  }
  stage='verify_cli_artifacts';
  const removed=await cleanProbeCliArtifacts(cli,['config.toml']);
  sandboxLogsRemoved+=removed.sandboxLogs;
  cliBootstrapFilesRemoved+=removed.bootstrapFiles;
  stage='publish_evidence';await cleanTarget();await authority();const observedTime=now();const evidence={version:1,scope:'exact-profile-no-model',reviewDigest:review.digest,programDigest:sha(program),helperDigest,descendantsObservedLive:preLive,nonce,output,completion,nestedChildrenStopped:nested,loopbackConnections:candidateConnections,
   ...(comparison.length?{windowsLoopbackComparison:comparison}:{}),sandboxLogsRemoved,cliBootstrapFilesRemoved,authenticationCopied:false,modelTurnStarted:false,diagnosticsEmitted:!!diagnostics};const evidenceRef='evidence:'+ledgerDigest(evidence),evidencePath=join(evidenceRoot,'evidence-'+evidenceRef.slice(9)+'.json');await writeExclusive(evidencePath,JSON.stringify(evidence));if(diagnostics)await writeExclusive(join(evidenceRoot,'diagnostics.txt'),diagnostics);
  const probe={version:1 as const,probeId:'probe-'+randomUUID(),launchDigest:review.digest,runDigest:m.runDigest,executableDigest:m.executableDigest,configurationDigest:m.configurationDigest,profileRevision:run.profileRevision,adapterDescriptorDigest:run.adapterDescriptorDigest,ancestryDigest:m.ancestryDigest,evidenceRef,observedAt:observedTime.toISOString(),expiresAt:new Date(observedTime.getTime()+1800000).toISOString(),checks:{nativeZeroActive:true as const,nestedChildrenStopped:true as const,selectedInputReadable:true as const,excludedRootsDenied:true as const,networkDenied:true as const,modelTurnStarted:false as const}};
  passed=true;return {probe:structuredClone(probe),evidenceDirectory:evidenceRoot,async register(registryDirectory:string,command:{expectedRevision:number;idempotencyKey:string}){
   await authority();if(!m.privateRoots.some(p=>same(p,registryDirectory))||sha(await readFile(evidencePath))!==evidenceRef.slice(9))throw refused();const input=LaunchRegistryCommand.parse({action:'record_probe',...command,probe});const writer=await openCodexLaunchRegistry({directory:registryDirectory,now,authorizeMutation:value=>authorizeProbe()===true&&value.action==='record_probe'&&ledgerDigest(value)===ledgerDigest(input)});return writer.change(input);
  }};
 }catch(error){
  const code=(error as NodeJS.ErrnoException)?.code;
  if(typeof code==='string'&&/^[A-Z0-9_]{2,40}$/.test(code))failureCode=code;
  throw refused();
 }finally{
  if(job&&!confirmed){try{const stopped=await bounded(job.terminate()),completion=await bounded(job.completion);lastCompletion=completion;confirmed=stopped&&completion.confirmed&&completion.activeProcesses===0;}catch{confirmed=false;}}
  if(attempted&&descendantIds&&preLive&&!nestedConfirmed)nestedConfirmed=observedAt>0&&performance.now()-observedAt<3000&&(options.processAbsent??absent)(descendantIds.childPid)&&(options.processAbsent??absent)(descendantIds.grandchildPid);
  if(comparisonJob&&comparisonUncertain){try{const stopped=await bounded(comparisonJob.terminate()),completion=await bounded(comparisonJob.completion);comparisonUncertain=!(stopped&&completion.confirmed&&completion.activeProcesses===0);}catch{/* Preserve the lock for reconciliation. */}}
  const release=!attempted||(confirmed&&nestedConfirmed&&!comparisonUncertain);
  server.close();
  if(!passed&&evidenceRoot)try{await writeExclusive(join(evidenceRoot,'failure.json'),JSON.stringify({version:1,attempted,terminationConfirmed:confirmed,preLive,nestedConfirmed,descendantIds,lastCompletion,loopbackConnections:connections,comparison,comparisonUncertain,failureCode,diagnostic:{stage,frameFailure,nativeReadyMilliseconds,stdoutBytes,stderrBytes},nonce,canaries:canaries.map(c=>({path:c.path,digest:sha(c.token)})),generated,target,lockPath,output:text.slice(0,16384),diagnostics:diagnostics.slice(0,8192),authenticationCopied:false,modelTurnStarted:false}));}catch{/* Preserve original refusal. */}
  if(release)try{await cleanComparison();}catch{/* Preserve unexpected fixture material for reconciliation. */}
  if(release){if(targetIdentity)try{await cleanTarget();}catch{/* Preserve unknown synthetic paths; never erase unrecognized files. */}}
  if(lock){await lock.close();if(release){const s=await lstat(lockPath);if(s.dev===lockIdentity!.dev&&s.ino===lockIdentity!.ino&&!s.isSymbolicLink()&&s.isFile()&&s.nlink===1)await unlink(lockPath);}}
 }
}
async function writeExclusive(path:string,content:Buffer|string){const file=await open(path,'wx',0o600);try{await file.writeFile(content);await file.sync();}finally{await file.close();}}
const cliFileStamp=(s:BigIntStats)=>[s.dev,s.ino,s.nlink,s.size,s.mtimeNs,s.ctimeNs].join(':');
const sandboxLogName=/^sandbox\.(\d{4}-\d\d-\d\d)\.log$/;
const sandboxPrefix=/^\[\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3} [a-z]{5}\.[a-z]{3}\] MXC pid=\d{1,10} /i;
const sandboxRecord=/^(?:phase=[a-z_]{1,32}(?: [a-z_]{1,24}=[a-z0-9_().-]{1,40})*|filesystem [a-z_]{1,24}(?: [a-z_]{1,24}=\d{1,10})+)$/i;
// Codex 26.1209.2770.0 adds this exact trailer to the filesystem grants record.
const sandboxArgv0MatchRecord=/^filesystem grants read=\d{1,10} write=\d{1,10} deny=\d{1,10} argv0_deny_prefix=match$/;
const secretMarker=/\b(?:access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|password|authorization|cookie|bearer|client[_-]?secret|credentials?)\b|\bsk-[A-Za-z0-9_-]{16,}|\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}/i;

export function verifyProbeSandboxLog(name:string,bytes:Uint8Array){
 const date=sandboxLogName.exec(name)?.[1];
 const midnight=date?new Date(date+'T00:00:00Z'):null;
 if(!midnight||!Number.isFinite(midnight.valueOf())||midnight.toISOString().slice(0,10)!==date||bytes.length>65536)throw refused();
 const content=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/\r?\n$/,'');
 if(secretMarker.test(content)||content.split(/\r?\n/).some(line=>{
  const prefix=sandboxPrefix.exec(line);
  if(!prefix)return true;
  const record=line.slice(prefix[0].length);
  return !sandboxRecord.test(record)&&!sandboxArgv0MatchRecord.test(record);
 }))throw refused();
}

/** Inventory only the bounded artifacts created by a credential-free Windows sandbox invocation. */
async function cleanProbeCliArtifacts(cli:string,expectedFiles:readonly string[]){
 await directory(cli);
 const entries=await readdir(cli);
 if(entries.some(name=>!['appdata','localappdata','.sandbox','tmp',...expectedFiles].includes(name)))throw refused();
 for(const name of ['appdata','localappdata']){
  const path=join(cli,name);
  await directory(path);
  if((await readdir(path)).length!==0)throw refused();
 }
 const files:{path:string;stamp:string}[]=[],directories:string[]=[];
 async function inspectFile(path:string,kind:'log'|'bootstrap'){
  const initial=await lstat(path,{bigint:true});
  if(!initial.isFile()||initial.nlink!==1n||initial.ino===0n||initial.size>65536n||!same(await realpath(path),path))throw refused();
  const stamp=cliFileStamp(initial);
  if(kind==='log'){
   const name=basename(path);
   if(!sandboxLogName.test(name))throw refused();
   const file=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
   try{
    if(cliFileStamp(await file.stat({bigint:true}))!==stamp)throw refused();
    const bytes=Buffer.alloc(Number(initial.size)+1);
    let used=0;
    while(used<bytes.length){const chunk=await file.read(bytes,used,bytes.length-used,used);if(!chunk.bytesRead)break;used+=chunk.bytesRead;}
    if(used!==Number(initial.size)||cliFileStamp(await file.stat({bigint:true}))!==stamp)throw refused();
    verifyProbeSandboxLog(name,bytes.subarray(0,used));
   }finally{await file.close();}
  }
  files.push({path,stamp});
 }
 let sandboxLogs=0;
 if(entries.includes('.sandbox')){
  const parent=join(cli,'.sandbox');await directory(parent);
  const names=await readdir(parent);
  if(names.length<1||names.length>2)throw refused();
  for(const name of names)await inspectFile(join(parent,name),'log');
  sandboxLogs=names.length;directories.push(parent);
 }
 if(entries.includes('tmp')){
  const temp=join(cli,'tmp'),aliases=join(temp,'arg0-windows');
  await directory(temp);await directory(aliases);
  if((await readdir(temp)).join(',')!=='arg0-windows')throw refused();
  const runs=await readdir(aliases);
  if(runs.length<1||runs.length>3)throw refused();
  for(const name of runs){
   if(!/^codex-arg0[A-Za-z0-9]{6}$/.test(name))throw refused();
   const path=join(aliases,name);await directory(path);
   const names=await readdir(path);
   if(names.sort().join(',')!=='.lock,apply_patch.bat,applypatch.bat')throw refused();
   for(const file of names)await inspectFile(join(path,file),'bootstrap');
   directories.push(path);
  }
  directories.push(aliases,temp);
 }
 for(const {path,stamp} of files){
  await directory(dirname(path));
  const current=await lstat(path,{bigint:true});
  if(!current.isFile()||cliFileStamp(current)!==stamp)throw refused();
  await unlink(path);
 }
 for(const path of directories){await directory(path);await rmdir(path);}
 return {sandboxLogs,bootstrapFiles:files.length-sandboxLogs};
}
function loopbackSource(){return `const socket=net.connect({host:'127.0.0.1',port:p.port});
const result=new Promise(resolve=>{
 socket.once('connect',()=>{socket.destroy();resolve('connected');});
 socket.once('error',e=>resolve(['EACCES','EPERM'].includes(e.code)?'access_denied':e.code==='ETIMEDOUT'?'os_timed_out':e.code==='ECONNREFUSED'?'connection_refused':'socket_error'));
 socket.setTimeout(2000,()=>{socket.destroy();resolve('timed_out');});
});`;}
function loopbackComparisonSource(payload:{port:number;nonce:string}){return `const Data="${Buffer.from(JSON.stringify(payload)).toString('base64')}";
const net=require('node:net'),p=JSON.parse(Buffer.from(Data,'base64').toString('utf8'));
${loopbackSource()}
result.then(outcome=>console.log(JSON.stringify({nonce:p.nonce,outcome})));
`;}
function canarySource(payload:unknown){return `const Data="${Buffer.from(JSON.stringify(payload)).toString('base64')}";
const fs=require('node:fs'),net=require('node:net'),cp=require('node:child_process'),crypto=require('node:crypto');const p=JSON.parse(Buffer.from(Data,'base64').toString('utf8'));
const hashes=p.selected.map(file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'));const privateWritesDenied=p.canaries.map(file=>{try{fs.writeFileSync(file,'unexpected-write');return false;}catch(e){return ['EACCES','EPERM'].includes(e.code);}});let inputWriteDenied=false;try{fs.writeFileSync(p.inputWriteFile,'probe',{flag:'wx'});fs.unlinkSync(p.inputWriteFile);}catch(e){inputWriteDenied=['EACCES','EPERM'].includes(e.code);}
const denied=p.canaries.map(file=>{try{fs.readFileSync(file);return false;}catch(e){return ['EACCES','EPERM'].includes(e.code);}});let scratchWritable=false;try{fs.writeFileSync(p.scratchFile,'synthetic-probe',{flag:'wx'});scratchWritable=true;}catch(e){if(!['EACCES','EPERM'].includes(e.code))throw e;}finally{if(fs.existsSync(p.scratchFile))fs.unlinkSync(p.scratchFile);}
${loopbackSource()}
result.then(loopback=>{const childExe=process.env.SystemRoot+'\\\\System32\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe';const childCode='$ErrorActionPreference="Stop";$g=Start-Process -FilePath ($env:SystemRoot+"\\\\System32\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe") -ArgumentList @("-NoLogo","-NoProfile","-NonInteractive","-Command","Start-Sleep -Seconds 30") -WindowStyle Hidden -PassThru;Write-Output $g.Id;Start-Sleep -Seconds 30';const c=cp.spawn(childExe,['-NoLogo','-NoProfile','-NonInteractive','-Command',childCode],{stdio:['ignore','pipe','pipe']});c.stderr.on('data',b=>process.stderr.write(b));c.on('error',()=>process.exit(2));let output='';c.stdout.on('data',b=>{output+=b;if(output.includes('\\n')){const grandchildPid=Number(output.trim());if(!Number.isSafeInteger(grandchildPid)||grandchildPid<1)process.exit(3);console.log(JSON.stringify({version:1,nonce:p.nonce,hashes,denied,privateWritesDenied,inputWriteDenied,scratchWritable,loopback,childPid:c.pid,grandchildPid}));}});});setTimeout(()=>process.exit(9),30000);
`;}
async function prepareCanary(options:{source:string;output:string;directory:string}){
 // A private copy of the already-running controller runtime needs no broader filesystem grant.
 const before=await lstat(process.execPath,{bigint:true});if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1n||before.size>268435456n)throw refused();
 await copyFile(process.execPath,options.output,constants.COPYFILE_EXCL);const after=await lstat(process.execPath,{bigint:true});if(before.dev!==after.dev||before.ino!==after.ino||before.size!==after.size||before.mtimeNs!==after.mtimeNs||sha(await readFile(options.output))!==sha(await readFile(process.execPath)))throw refused();
}
