import { execFile } from 'node:child_process';
import { constants, type BigIntStats } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import { dirname,join } from 'node:path';
import { promisify } from 'node:util';
import { RunStart } from './runtime-protocol.ts';
import { readWorkerHeartbeat } from './worker-heartbeat.ts';

const execute=promisify(execFile);
const maxLockBytes=1024;
const stamp=(info:BigIntStats)=>[info.dev,info.ino,info.size,info.mtimeNs,info.ctimeNs].join(':');

async function lockStat(path:string){
 try{
  const info=await lstat(path,{bigint:true});
  if(!info.isFile()||info.nlink!==1n||info.ino===0n||info.size>BigInt(maxLockBytes))throw Error();
  return info;
 }catch(error){
  if((error as NodeJS.ErrnoException).code==='ENOENT')return null;
  throw Error('The worker lock is unavailable or has an unsupported format.');
 }
}

async function windowsProcessStart(pid:number):Promise<number|null>{
 const root=process.env.SystemRoot??'C:\\Windows';
 if(process.platform!=='win32'||!/^[A-Za-z]:\\Windows$/i.test(root))throw Error();
 const system=join(root,'System32');
 const script=`$p=Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if(!$p){'null'}else{$p.StartTime.ToUniversalTime().ToString('o')}`;
 const {stdout}=await execute(join(system,'WindowsPowerShell','v1.0','powershell.exe'),
  ['-NoLogo','-NoProfile','-NonInteractive','-Command',script],
  {windowsHide:true,timeout:5000,maxBuffer:1024,env:{NODE_ENV:'production',SystemRoot:root,WINDIR:root,PATH:system}});
 const value=stdout.trim();
 if(value==='null')return null;
 const start=Date.parse(value);
 if(!Number.isFinite(start))throw Error();
 return start;
}

/** Observe a controller PID from the existing lock. This does not inspect its child process tree. */
export async function inspectWorkerLock(path:string,lookup=windowsProcessStart){
 const initial=await lockStat(path);
 if(initial===null)return {state:'no_lock'} as const;
 const identity=stamp(initial);
 const sameLock=async()=>{const current=await lockStat(path);return current!==null&&stamp(current)===identity;};
 let marker:unknown;
 try{
  const file=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
  try{
   if(stamp(await file.stat({bigint:true}))!==identity||!await sameLock())return {state:'lock_changed'} as const;
   const buffer=Buffer.alloc(maxLockBytes+1);
   const {bytesRead}=await file.read(buffer,0,buffer.length,0);
   if(BigInt(bytesRead)!==initial.size||stamp(await file.stat({bigint:true}))!==identity||!await sameLock())return {state:'lock_changed'} as const;
   marker=JSON.parse(buffer.toString('utf8',0,bytesRead));
  }finally{await file.close();}
 }catch{
  return {state:await sameLock()?'unbound_lock':'lock_changed'} as const;
 }
 const record=marker as {version?:unknown;pid?:unknown;startedAt?:unknown;runId?:unknown;heartbeatId?:unknown;stopProtocol?:unknown}|null;
 if((record?.version!==1&&record?.version!==2)||typeof record.pid!=='number'||!Number.isInteger(record.pid)||record.pid<1||record.pid>2147483647||
  typeof record.startedAt!=='string')return {state:'unbound_lock'} as const;
 const runId=record.version===2?RunStart.shape.runId.safeParse(record.runId):undefined;
 if(runId&&!runId.success)return {state:'unbound_lock'} as const;
 const leaseTime=Date.parse(record.startedAt);
 if(!Number.isFinite(leaseTime)||new Date(leaseTime).toISOString()!==record.startedAt)return {state:'unbound_lock'} as const;
 const processTime=await lookup(record.pid).catch(()=>undefined);
 const controllerHeartbeat=runId?.success&&typeof record.heartbeatId==='string'?
  await readWorkerHeartbeat(dirname(path),record.heartbeatId,leaseTime):undefined;
 if(!await sameLock())return {state:'lock_changed'} as const;
 const heartbeat=controllerHeartbeat?{controllerHeartbeat}:{};
 if(leaseTime>Date.now()||processTime===undefined)return {state:'query_unavailable',...heartbeat} as const;
 const state=processTime===null?'pid_not_observed':processTime>leaseTime?'pid_newer_than_lease':'pid_present_before_lease';
 return {state,pid:record.pid,leaseStartedAt:record.startedAt,processStartedAt:processTime===null?null:new Date(processTime).toISOString(),
  ...(runId?.success?{runId:runId.data}:{}),...(record.version===2&&record.stopProtocol===1?{stopProtocol:1 as const}:{}),...heartbeat} as const;
}
