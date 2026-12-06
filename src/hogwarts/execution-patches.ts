import {constants,type BigIntStats} from 'node:fs';
import {lstat,mkdir,open,realpath,link,unlink} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {isAbsolute,join,parse,relative,resolve,sep} from 'node:path';
import {z} from 'zod';
const hash=z.string().regex(/^[a-f0-9]{64}$/),id=z.string().regex(/^[a-f0-9]{24}$/);
export const ExecutionPatch=z.object({version:z.literal(1),projectId:id,taskId:id,runId:z.string().regex(/^[A-Za-z0-9_-]{12,128}$/),inputManifestDigest:hash,workspaceRef:z.string().regex(/^workspace:[a-f0-9]{64}$/),fileId:hash,beforeDigest:hash,afterDigest:hash,replacementBase64:z.string().max(2796204)}).strict();
export type ExecutionPatchEnvelope=z.infer<typeof ExecutionPatch>;
const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const maxObjectBytes=2800000;
const stamp=(s:BigIntStats)=>`${s.dev}:${s.ino}:${s.mode}:${s.nlink}:${s.size}:${s.ctimeNs}:${s.mtimeNs}`;
const folded=(s:string)=>process.platform==='win32'?s.toLowerCase():s;
export const executionPatchDirectory=()=>join(process.cwd(),'data','hogwarts-execution','patches');
type Options={/** Private controller/fixture configuration; never worker input. */directory?:string};
async function directory(path:string,create=false){
 if(!isAbsolute(path))throw Error();const absolute=resolve(path),root=parse(absolute).root;let current=root;
 for(const part of ['',...relative(root,absolute).split(sep).filter(Boolean)]){
  if(part)current=join(current,part);let s;
  try{s=await lstat(current,{bigint:true});}catch(error){if(!create||(error as NodeJS.ErrnoException).code!=='ENOENT')throw error;await mkdir(current,{mode:0o700});s=await lstat(current,{bigint:true});}
  if(s.isSymbolicLink()||!s.isDirectory())throw Error();
 }
 if(folded(await realpath(absolute))!==folded(absolute))throw Error();return absolute;
}
function canonical(input:unknown){
 const envelope=ExecutionPatch.parse(input),content=Buffer.from(envelope.replacementBase64,'base64');
 if(content.length>2097152||content.toString('base64')!==envelope.replacementBase64||sha(content)!==envelope.afterDigest)throw Error();
 const bytes=Buffer.from(JSON.stringify(envelope));if(bytes.length>maxObjectBytes)throw Error();
 return {envelope,bytes,reference:`patch:${sha(bytes)}`};
}
async function inspect(path:string,reference:string){
 await directory(resolve(path,'..'));const before=await lstat(path,{bigint:true});
 if(before.isSymbolicLink()||!before.isFile()||before.nlink!==1n||before.ino===0n||before.size>BigInt(maxObjectBytes))throw Error();
 const file=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{
  const opened=await file.stat({bigint:true});if(stamp(opened)!==stamp(before))throw Error();
  const chunks:Buffer[]=[],buffer=Buffer.alloc(65536);let total=0;
  while(true){const {bytesRead}=await file.read(buffer,0,buffer.length,total);if(!bytesRead)break;total+=bytesRead;if(total>maxObjectBytes)throw Error();chunks.push(Buffer.from(buffer.subarray(0,bytesRead)));}
  await directory(resolve(path,'..'));
  if(stamp(await file.stat({bigint:true}))!==stamp(opened)||stamp(await lstat(path,{bigint:true}))!==stamp(opened)||BigInt(total)!==opened.size)throw Error();
  const bytes=Buffer.concat(chunks,total),checked=canonical(JSON.parse(bytes.toString('utf8')));
  if(checked.reference!==reference||!bytes.equals(checked.bytes))throw Error();return checked.envelope;
 }finally{await file.close();}
}
/** Private integrity read only. A reference is neither authorization nor an applied change. */
export async function readExecutionPatch(reference:string,options:Options={}):Promise<ExecutionPatchEnvelope>{
 try{if(!/^patch:[a-f0-9]{64}$/.test(reference))throw Error();const store=await directory(options.directory??executionPatchDirectory());return await inspect(join(store,reference.slice(6)+'.json'),reference);}
 catch{throw Error('Execution patch read refused: unavailable or invalid private evidence.');}
}
/** Content-addressed proposal only. Failed staging/unknown evidence is retained; no source is edited. */
export async function publishExecutionPatch(input:unknown,options:Options={}):Promise<{reference:string}>{
 let lock:Awaited<ReturnType<typeof open>>|undefined,lockPath:string|undefined,lockStamp:string|undefined;
 try{
  const expected=canonical(input),store=await directory(options.directory??executionPatchDirectory(),true);lockPath=join(store,'publish.lock');lock=await open(lockPath,'wx',0o600);lockStamp=stamp(await lock.stat({bigint:true}));
  const target=join(store,expected.reference.slice(6)+'.json');let exists=false;
  try{await lstat(target);exists=true;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  if(exists)await inspect(target,expected.reference);
  else{
   const stage=join(store,`staging-${randomUUID()}`),output=await open(stage,'wx',0o600);
   try{await output.writeFile(expected.bytes);await output.sync();}finally{await output.close();}
   await inspect(stage,expected.reference);await directory(store);
   // link is exclusive: an unexpected existing target is never overwritten. The brief two-link
   // window fails closed on reads. After removing our validated staging name, validate again.
   await link(stage,target);await directory(store);await unlink(stage);await inspect(target,expected.reference);
  }
  return {reference:expected.reference};
 }catch{throw Error('Execution patch publication refused. Private staging/unknown evidence requires explicit recovery.');}
 finally{if(lock){try{await lock.close();if(!lockPath||stamp(await lstat(lockPath,{bigint:true}))!==lockStamp)throw Error();await directory(resolve(lockPath,'..'));await unlink(lockPath);}catch{throw Error('Execution patch lock ownership is unknown; evidence was retained.');}}}
}
