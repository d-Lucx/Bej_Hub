import {mkdir,writeFile} from 'node:fs/promises';
import {join,win32} from 'node:path';
import {buildCodexControllerConfig} from './codex-controller.ts';
import {focusedCheckLauncherDigest,vaultMemoryScratchPreload} from './development-checks.ts';
import {startWindowsJob,type WindowsJobHandle} from './windows-job.ts';

type SandboxPaths={inputs:string;home:string;control:string;scratch:string};

/** Private controller primitive. The caller supplies trusted paths and a fixed command. */
export async function prepareReadOnlyCheckSandbox(paths:SandboxPaths, scratchWritable=false){
 const {inputs,home,control,scratch}=paths;
 const config=buildCodexControllerConfig({inputs,scratch,privateRoots:[home,control],readOnlyScratch:!scratchWritable});
 for(const directory of [home,control,scratch])await mkdir(directory,{mode:0o700});
 await writeFile(join(home,'config.toml'),config,{flag:'wx',mode:0o600});
}

export function startReadOnlyCheckSandbox(paths:SandboxPaths,command:{
 launcher:string;node:string;args:readonly string[];timeoutMs:number;
}){
 const {inputs,home,control,scratch}=paths;
 // The pinned MXC launcher may reset TEMP for its child. Set it inside Node to the already-authorized scratch root.
 if(!win32.isAbsolute(scratch)||win32.resolve(scratch)!==scratch)throw Error('Exact check scratch path required.');
 // Keep the launcher's denied :tmpdir separate from the worker's explicitly writable scratch.
 const launcherTemp=command.args.includes(vaultMemoryScratchPreload)?home:scratch;
 const scratchSetup='process.env.TEMP = process.env.TMP = '+JSON.stringify(scratch)+';';
 const args=command.args.map(arg=>arg===vaultMemoryScratchPreload?'data:text/javascript;base64,'+Buffer.from(scratchSetup).toString('base64'):arg);
 const systemRoot=process.env.SystemRoot??'C:\\Windows';
 if(!/^[A-Za-z]:\\Windows$/i.test(systemRoot))throw Error('Exact Windows system root required.');
 return startWindowsJob({
  executable:command.launcher,executableSha256:focusedCheckLauncherDigest,
  args:['sandbox','--include-managed-config','--permission-profile','bej-worker',
   '--cd',inputs,'--',command.node,...args],
  cwd:inputs,controlDirectory:control,workerReadableRoots:[inputs,scratch],timeoutMs:command.timeoutMs,
  environment:{
   SystemRoot:systemRoot,SystemDrive:systemRoot.slice(0,2),WINDIR:systemRoot,PATH:join(systemRoot,'System32'),
   CODEX_HOME:home,TEMP:launcherTemp,TMP:launcherTemp,USERPROFILE:scratch,APPDATA:scratch,LOCALAPPDATA:scratch,
   NEXT_TELEMETRY_DISABLED:'1'
  }
 });
}

/** A check can only pass after supervisor-authenticated zero-active proof. */
export async function observeCheckJob(job:WindowsJobHandle,maxOutputBytes:number,signal?:AbortSignal){
 const output={stdout:[] as Buffer[],stderr:[] as Buffer[]};
 let bytes=0,limitExceeded=false;
 for(const name of ['stdout','stderr'] as const)job[name].on('data',(chunk:Buffer)=>{
  if(limitExceeded)return;
  if(bytes+chunk.length>maxOutputBytes){
   limitExceeded=true;
   void job.terminate();
   return;
  }
  bytes+=chunk.length;
  output[name].push(chunk);
 });
 const interrupt=()=>{void job.terminate();};
 signal?.addEventListener('abort',interrupt,{once:true});
 if(signal?.aborted)interrupt();
 job.stdin.on('error',interrupt);
 job.stdin.end();
 const completion=await job.completion.finally(()=>signal?.removeEventListener('abort',interrupt));
 const outcome=!completion.confirmed||completion.activeProcesses!==0?'unconfirmed':
  limitExceeded?'output_limit':completion.reason==='timeout'?'timeout':
  completion.reason!=='exit'?'interrupted':completion.exitCode===0?'passed':'failed';
 return {
  outcome,completion,limitExceeded,outputBytes:bytes,
  stdout:Buffer.concat(output.stdout),stderr:Buffer.concat(output.stderr)
 };
}
