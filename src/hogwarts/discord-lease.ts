import { mkdir,open,readFile,unlink,stat,lstat,rename } from 'node:fs/promises';
import { readFileSync,unlinkSync,closeSync } from 'node:fs';
import { isAbsolute,join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execute=promisify(execFile);
const busy=()=>Error('The Discord gateway is busy or locked. Inspect the running process before recovery.');
const errorCode=(error:unknown)=>(error as NodeJS.ErrnoException).code;

export const gatewayDirectory=()=>join(process.cwd(),'data','discord-gateway');
export const gatewayOutboxDirectory=(directory=gatewayDirectory())=>join(directory,'outbox');
export async function legacyBotActive(path=join(process.cwd(),'data','bot-status.json'),now=Date.now()) {
  try {
    if((await stat(path)).size>4096)throw Error();
    const status=JSON.parse(await readFile(path,'utf8'));
    if(typeof status.online!=='boolean')throw Error();
    if(!status.online)return false;
    const at=Date.parse(status.updatedAt);
    if(!Number.isFinite(at)||at>now+5000)throw Error();
    return now-at<=15000;
  }catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return false;throw Error('Existing bot status cannot be verified. Inspect its local status before starting another gateway.');}
}

function isMissingPid(pid:number) {
  try{process.kill(pid,0);return false;}catch(error){return errorCode(error)==='ESRCH';}
}

async function confirmMissingPid(pid:number) {
  if(!isMissingPid(pid))return false;
  if(process.platform!=='win32')return true;

  const root=process.env.SystemRoot;
  if(!root||!isAbsolute(root))return false;
  const powershell=join(root,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const script=`$ErrorActionPreference='Stop'; try { [Diagnostics.Process]::GetProcessById(${pid}).Dispose() } catch [ArgumentException] { [Console]::Write('missing') }`;
  // The child gets a minimal Windows environment. Next's NODE_ENV typing describes the Hub process.
  const childEnv:Record<string,string|undefined>={SystemRoot:root,WINDIR:root,PATH:join(root,'System32')};
  const {stdout}=await execute(powershell,['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{
    windowsHide:true,timeout:5000,maxBuffer:1024,env:childEnv as NodeJS.ProcessEnv,
  });
  return stdout==='missing';
}

function readReaderPid(contents:string):number {
  const lock=JSON.parse(contents);
  const {version,pid,mode,createdAt,nonce}=lock;
  const timestamp=typeof createdAt==='string'?Date.parse(createdAt):NaN;
  if(Object.keys(lock).length!==5||version!==1||mode!=='hogwarts-readonly'||!Number.isInteger(pid)||pid<=0||pid>0x7fffffff||
    !Number.isFinite(timestamp)||new Date(timestamp).toISOString()!==createdAt||
    typeof nonce!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(nonce))throw busy();
  return pid;
}

async function recoverReaderLease(directory:string,path:string) {
  const original=await lstat(path);
  if(!original.isFile()||original.size>4096)throw busy();
  const contents=await readFile(path,'utf8');
  const pid=readReaderPid(contents);
  if(!isMissingPid(pid))throw busy();

  // Serialize recovery across readers. The OS releases SQLite's lock on exit.
  const {DatabaseSync}=await import('node:sqlite');
  const recoveryPath=join(directory,'worker-recovery.sqlite');
  const existing=await lstat(recoveryPath).catch(error=>{
    if(errorCode(error)!=='ENOENT')throw error;
  });
  if(existing&&!existing.isFile())throw busy();
  const recovery=new DatabaseSync(recoveryPath);
  try{
    recovery.exec('BEGIN IMMEDIATE');
    if(!await confirmMissingPid(pid))throw busy();

    const current=await lstat(path);
    if(!current.isFile()||current.dev!==original.dev||current.ino!==original.ino||
      current.size!==original.size||current.mtimeMs!==original.mtimeMs||
      contents!==await readFile(path,'utf8')||!isMissingPid(pid))throw busy();

    const timestamp=new Date().toISOString().replaceAll(':','-');
    const archive=join(directory,`worker.lock.orphaned-${pid}-${timestamp}-${randomUUID()}`);
    await rename(path,archive);
    return await open(path,'wx',0o600);
  }finally{recovery.close();}
}

/** Both launchers share the singleton. Only the reader may recover a confirmed orphan. */
export async function acquireGatewayLease(options:{directory?:string;statusPath?:string;mode:'studio'|'hogwarts-readonly'}={mode:'hogwarts-readonly'}) {
  if(await legacyBotActive(options.statusPath))throw Error('An existing bot is already active. Stop it before starting another gateway.');
  const directory=options.directory??gatewayDirectory();await mkdir(directory,{recursive:true,mode:0o700});
  const path=join(directory,'worker.lock');let file:Awaited<ReturnType<typeof open>>;
  try{file=await open(path,'wx',0o600);}catch(error){
    if(errorCode(error)!=='EEXIST'||options.mode!=='hogwarts-readonly')throw busy();
    try{file=await recoverReaderLease(directory,path);}catch{throw busy();}
  }
  const nonce=randomUUID();let released=false;
  async function release(){
    if(released)return;released=true;await file.close();
    const current=JSON.parse(await readFile(path,'utf8'));
    if(current.nonce!==nonce)throw Error('Discord lock ownership changed; the replacement lock was preserved.');
    await unlink(path);
  }
  function releaseSync(){
    if(released)return;released=true;
    try{closeSync(file.fd);}catch{}
    try{if(JSON.parse(readFileSync(path,'utf8')).nonce===nonce)unlinkSync(path);}catch{/* Fail closed: preserve an unknown lock. */}
  }
  try{
    await file.writeFile(JSON.stringify({version:1,pid:process.pid,mode:options.mode,createdAt:new Date().toISOString(),nonce}));await file.sync();
    if(await legacyBotActive(options.statusPath))throw Error('An existing bot became active during startup.');
  }catch(error){try{await release();}catch{}throw error;}
  return {release,releaseSync};
}
