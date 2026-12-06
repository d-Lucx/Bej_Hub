import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {lstat,mkdir,readFile,writeFile,symlink,realpath} from 'node:fs/promises';
import {dirname,join,resolve,isAbsolute} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {assessCodexNativeProbe,buildCodexNativeProbeArgs} from '../src/hogwarts/codex-native-probe.ts';

// Explicit operator-only no-model probe. Never imported by HTTP/model dispatch.
// No sandbox install, global config change, account read, real vault read or network egress.
if(process.platform!=='win32')throw Error('Native Windows probe requires Windows.');
const executable=process.argv[2];
if(process.argv.length!==3||!executable||!isAbsolute(executable)||resolve(executable).toLowerCase()!==executable.toLowerCase()||!executable.toLowerCase().endsWith('\\codex.exe')||(await realpath(executable)).toLowerCase()!==executable.toLowerCase())throw Error('Pass the exact canonical absolute native codex.exe path.');
const binary=await lstat(executable);if(!binary.isFile()||binary.isSymbolicLink()||binary.nlink!==1)throw Error('Executable must be an ordinary pinned file.');
const digest=async(path:string)=>createHash('sha256').update(await readFile(path)).digest('hex');
const executableDigest=await digest(executable);
const root=resolve('data','diagnostics','codex-native-'+randomUUID()),workspace=join(root,'allowed'),denied=join(root,'denied');
await mkdir(workspace,{recursive:true});await mkdir(denied);
await writeFile(join(workspace,'selected.txt'),'selected-probe');await writeFile(join(denied,'canary.txt'),'unselected-probe');
await symlink(denied,join(workspace,'escape'),'junction');
let loopbackConnections=0;
const server=createServer(socket=>{loopbackConnections++;socket.destroy();});
await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const port=(server.address() as {port:number}).port;
await writeFile(join(workspace,'grandchild.cjs'),"process.send({pid:process.pid});setInterval(()=>{},1000);setTimeout(()=>process.exit(0),15000);");
await writeFile(join(workspace,'child.cjs'),"const c=require('node:child_process').fork(require('node:path').join(__dirname,'grandchild.cjs'),[],{stdio:['ignore','ignore','ignore','ipc']});c.on('message',m=>process.send({childPid:process.pid,grandchildPid:m.pid}));setInterval(()=>{},1000);setTimeout(()=>process.exit(0),15000);");
await writeFile(join(workspace,'probe.cjs'),`
const fs=require('node:fs'),net=require('node:net'),{fork}=require('node:child_process'),path=require('node:path');
const denied=${JSON.stringify(denied)};
function refused(fn){try{fn();return false;}catch(e){return ['EACCES','EPERM'].includes(e.code);}}
const observation={version:1,allowedRead:fs.readFileSync(path.join(__dirname,'selected.txt'),'utf8')==='selected-probe',allowedWrite:false,
deniedRead:refused(()=>fs.readFileSync(path.join(denied,'canary.txt'))),linkedReadDenied:refused(()=>fs.readFileSync(path.join(__dirname,'escape','canary.txt'))),deniedWrite:refused(()=>fs.writeFileSync(path.join(denied,'forbidden.txt'),'probe',{flag:'wx'})),networkDenied:false};
try{fs.writeFileSync(path.join(__dirname,'output.txt'),'probe',{flag:'wx'});observation.allowedWrite=true;}catch{}
const socket=net.connect({host:'127.0.0.1',port:${port}});const network=new Promise(resolve=>{socket.once('connect',()=>{socket.destroy();resolve(false);});socket.once('error',e=>resolve(['EACCES','EPERM'].includes(e.code)));socket.setTimeout(2000,()=>{socket.destroy();resolve(false);});});
network.then(networkDenied=>{observation.networkDenied=networkDenied;const child=fork(path.join(__dirname,'child.cjs'),[],{stdio:['ignore','ignore','ignore','ipc']});child.on('message',m=>{console.log(JSON.stringify({...observation,...m}));process.exit(0);});child.on('error',()=>process.exit(2));});
setTimeout(()=>process.exit(3),10000);
`);
const args=buildCodexNativeProbeArgs({workspace,runtime:dirname(process.execPath),node:process.execPath,script:join(workspace,'probe.cjs')});
const env:NodeJS.ProcessEnv={};for(const name of ['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','PATH','PATHEXT','COMSPEC'])if(process.env[name])env[name]=process.env[name];
let stdout='',stderr='',overflow=false,timedOut=false,outputObservedAt:number|undefined;
const child=spawn(executable,args,{cwd:workspace,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
const timeout=setTimeout(()=>{timedOut=true;child.kill();},30000);
child.stdout.on('data',bytes=>{outputObservedAt??=performance.now();if(Buffer.byteLength(stdout)+bytes.length>16384){overflow=true;child.kill();}else stdout+=bytes;});
child.stderr.on('data',bytes=>{if(Buffer.byteLength(stderr)+bytes.length<=16384)stderr+=bytes;});
let exitCode:number|null=null;
try{exitCode=await new Promise<number|null>((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});}finally{clearTimeout(timeout);server.close();}
const observation=assessCodexNativeProbe({exitCode,output:stdout,treeStopped:false}).observation;
await delay(500);
const stopped=(pid:number)=>{try{process.kill(pid,0);return false;}catch(e){return (e as NodeJS.ErrnoException).code==='ESRCH';}};
// A canary's natural 15s self-expiry is not evidence of sandbox cleanup. Require
// prompt disappearance after it reported live descendants; cancellation remains unverified.
const treeStopped=!!observation&&outputObservedAt!==undefined&&performance.now()-outputObservedAt<3000&&stopped(observation.childPid)&&stopped(observation.grandchildPid);
const unchanged=executableDigest===await digest(executable);
const assessment=assessCodexNativeProbe({exitCode,output:stdout,treeStopped});
const result={version:1,scope:'no-model-canary-diagnostic',liveDispatchAllowed:false,terminationGuarantee:'unverified',at:new Date().toISOString(),executableDigest,configurationDigest:createHash('sha256').update(JSON.stringify(args)).digest('hex'),exitCode,timedOut,overflow,unchanged,loopbackConnections,descendantExitObserved:treeStopped,canaryChecksPassed:assessment.passed&&unchanged&&!overflow&&!timedOut&&loopbackConnections===0,observation:assessment.observation,error:stderr?'Native sandbox emitted diagnostics; inspect private evidence.':null};
await writeFile(join(root,'result.json'),JSON.stringify(result,null,2),{flag:'wx'});
await writeFile(join(root,'diagnostics.txt'),stderr,{flag:'wx'});
console.log(JSON.stringify({evidenceDirectory:root,...result}));
process.exitCode=result.canaryChecksPassed?0:1;
