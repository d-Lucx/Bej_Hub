import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {startWindowsJob} from '../src/hogwarts/windows-job.ts';
import {buildCodexControllerConfig} from '../src/hogwarts/codex-controller.ts';

// No-model integration probe: containment must also stop nested MXC children,
// rather than merely prove the outer Job's own accounting reached zero.
const executable=process.argv[2];if(process.argv.length!==3||!executable)throw Error('Pass the canonical installed native codex.exe path.');
const root=resolve('data','diagnostics','codex-job-'+randomUUID());const inputs=join(root,'inputs'),scratch=join(root,'scratch'),home=join(root,'home'),control=join(root,'control');
for(const path of [inputs,scratch,home,control,join(home,'localappdata'),join(home,'appdata')])await mkdir(path,{recursive:true,mode:0o700});
const config=buildCodexControllerConfig({inputs,scratch,privateRoots:[home,control],runtimeRoots:[dirname(process.execPath)]});
await writeFile(join(home,'config.toml'),config,{flag:'wx',mode:0o600});
await writeFile(join(home,'native-auth-canary.txt'),'disposable canary only');await writeFile(join(control,'native-control-canary.txt'),'disposable canary only');
await writeFile(join(inputs,'grandchild.cjs'),"process.send({grandchildPid:process.pid});setInterval(()=>{},1000);setTimeout(()=>process.exit(0),20000);");
await writeFile(join(inputs,'child.cjs'),"const c=require('node:child_process').fork(require('node:path').join(__dirname,'grandchild.cjs'),[],{stdio:['ignore','ignore','ignore','ipc']});c.on('message',m=>process.send({childPid:process.pid,...m}));setInterval(()=>{},1000);setTimeout(()=>process.exit(0),20000);");
await writeFile(join(inputs,'probe.cjs'),`const fs=require('node:fs');function denied(p){try{fs.readFileSync(p);return false;}catch(e){return ['EACCES','EPERM'].includes(e.code);}}const privateRootsDenied=denied(${JSON.stringify(join(home,'native-auth-canary.txt'))})&&denied(${JSON.stringify(join(control,'native-control-canary.txt'))});const c=require('node:child_process').fork(require('node:path').join(__dirname,'child.cjs'),[],{stdio:['ignore','ignore','ignore','ipc']});c.on('message',m=>console.log(JSON.stringify({...m,privateRootsDenied})));setInterval(()=>{},1000);setTimeout(()=>process.exit(0),20000);`);
const args=['-c','windows.sandbox="mxc"','sandbox','--include-managed-config','--permission-profile','bej-worker','--cd',inputs,'--',process.execPath,'--preserve-symlinks','--preserve-symlinks-main',join(inputs,'probe.cjs')];
const hash=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');const executableSha256=hash(await readFile(executable));const systemRoot=process.env.SystemRoot??'C:\\Windows';
const job=await startWindowsJob({executable,executableSha256,args,cwd:inputs,environment:{SystemRoot:systemRoot,SystemDrive:systemRoot.slice(0,2),WINDIR:systemRoot,PATH:join(systemRoot,'System32'),USERPROFILE:home,LOCALAPPDATA:join(home,'localappdata'),APPDATA:join(home,'appdata'),CODEX_HOME:home,TEMP:scratch,TMP:scratch},controlDirectory:control,workerReadableRoots:[inputs,scratch,dirname(process.execPath)],timeoutMs:15000});
let output='',stderr='',observedAt:number|undefined;let ids:{childPid:number;grandchildPid:number;privateRootsDenied?:boolean}|undefined;
job.stderr.on('data',b=>{if(Buffer.byteLength(stderr)+b.length<=65536)stderr+=b;});
let settled=false;const children=new Promise<void>((resolve,reject)=>{
 const timer=setTimeout(()=>{settled=true;reject(Error('Nested MXC children not observed.'));},12000);
 job.stdout.on('data',b=>{if(settled)return;output+=b;if(Buffer.byteLength(output)>16384){clearTimeout(timer);settled=true;reject(Error('Probe output exceeded its bound.'));return;}const end=output.indexOf('\n');if(end<0)return;
  try{const value=JSON.parse(output.slice(0,end));if(!Number.isSafeInteger(value.childPid)||!Number.isSafeInteger(value.grandchildPid)||value.childPid<1||value.grandchildPid<1)throw Error();ids=value;observedAt=performance.now();clearTimeout(timer);settled=true;resolve();}catch{clearTimeout(timer);settled=true;reject(Error('Invalid nested probe observation.'));}
 });
});void children.catch(()=>{});
let started=false;try{await job.ready;await children;started=true;}catch{/* Preserve bounded private diagnostics below. */}
const confirmed=await job.terminate(),completion=await job.completion;await delay(250);
const absent=(pid:number)=>{try{process.kill(pid,0);return false;}catch(e){return (e as NodeJS.ErrnoException).code==='ESRCH';}};
const nestedChildrenStopped=!!ids&&observedAt!==undefined&&performance.now()-observedAt<3000&&absent(ids.childPid)&&absent(ids.grandchildPid);
const report={version:1,scope:'no-model-nested-mxc-job',at:new Date().toISOString(),executableSha256,configurationDigest:hash(config+JSON.stringify(args)),started,nativeJobZeroConfirmed:confirmed&&completion.confirmed,nestedChildrenStopped,privateRootsDenied:ids?.privateRootsDenied===true,completion,modelTurnStarted:false,liveDispatchAllowed:false};
await writeFile(join(root,'diagnostics.txt'),stderr,{flag:'wx',mode:0o600});await writeFile(join(root,'result.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify({evidenceDirectory:root,...report}));process.exitCode=report.started&&report.nativeJobZeroConfirmed&&report.nestedChildrenStopped&&report.privateRootsDenied?0:1;
