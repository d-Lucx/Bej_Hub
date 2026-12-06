import {constants} from 'node:fs';
import {lstat,mkdir,open,readdir,realpath,rename,unlink} from 'node:fs/promises';
import type {BigIntStats} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {isAbsolute,join,parse,relative,resolve,sep} from 'node:path';
import {z} from 'zod';
import {ExecutionPolicyInput} from './execution-policy.ts';
import {ExecutionInputManifestSchema,type ExecutionInputManifest} from './execution-input-contracts.ts';
import {captureExecutionInputs,type ExecutionInputContext} from './execution-inputs.ts';
import {isRestrictedVaultSegment} from '../lib/hogwarts/vault-reconcile.ts';

const Seal=z.object({version:z.literal(1),inputManifest:ExecutionInputManifestSchema}).strict();
const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const folded=(path:string)=>process.platform==='win32'?path.toLowerCase():path;
function contains(root:string,path:string){const part=relative(folded(root),folded(path));return part===''||(!isAbsolute(part)&&part!=='..'&&!part.startsWith(`..${sep}`));}
const stamp=(s:BigIntStats)=>`${s.dev}:${s.ino}:${s.mode}:${s.nlink}:${s.size}:${s.ctimeNs}:${s.mtimeNs}`;
export const workspaceDirectory=()=>join(process.cwd(),'data','hogwarts-execution','workspaces');
type Options={/** Internal controller/test configuration only. */directory?:string};

/** Check components, including junctions, before using a directory. Never traverse aliases. */
async function directory(path:string,create=false){
 if(!isAbsolute(path))throw Error();
 const absolute=resolve(path),root=parse(absolute).root;let current=root;
 for(const part of ['',...relative(root,absolute).split(sep).filter(Boolean)]){
  if(part)current=join(current,part);
  let info;
  try{info=await lstat(current,{bigint:true});}catch(error){if(!create||(error as NodeJS.ErrnoException).code!=='ENOENT')throw error;await mkdir(current,{mode:0o700});info=await lstat(current,{bigint:true});}
  if(info.isSymbolicLink()||!info.isDirectory())throw Error();
 }
 if(folded(await realpath(absolute))!==folded(absolute))throw Error();
 return absolute;
}

function expectedSeal(expected:ExecutionInputManifest){
 const manifest=ExecutionInputManifestSchema.parse(expected),{digest,...body}=manifest;
 if(sha(JSON.stringify(body))!==digest)throw Error();
 // Recheck exact relative path rules even when loading metadata without a source context.
 ExecutionPolicyInput.parse({model:'snapshot-validation',allowedPaths:manifest.files.map(file=>file.path),tools:['read_files'],maxMinutes:1,tokenBudget:1,maxCostUsd:0});
 if(manifest.files.some(file=>file.path.split('/').some(isRestrictedVaultSegment)))throw Error();
 if(manifest.files.reduce((total,file)=>total+file.bytes,0)>16777216)throw Error();
 const seal={version:1 as const,inputManifest:manifest},serialized=JSON.stringify(seal);
 if(Buffer.byteLength(serialized)>65536)throw Error();
 return {seal,serialized,key:sha(serialized)};
}

/** Bounded read, with handle/path identity and single-link checks before and after. */
async function readRegular(path:string,max:number){
 await directory(resolve(path,'..'));
 const before=await lstat(path,{bigint:true});
 if(before.isSymbolicLink()||!before.isFile()||before.nlink!==1n||before.ino===0n||before.size>BigInt(max))throw Error();
 const file=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{
  const opened=await file.stat({bigint:true});if(stamp(opened)!==stamp(before))throw Error();
  await directory(resolve(path,'..'));if(stamp(await lstat(path,{bigint:true}))!==stamp(opened))throw Error();
  const chunks:Buffer[]=[],buffer=Buffer.alloc(65536);let total=0;
  while(true){const {bytesRead}=await file.read(buffer,0,buffer.length,total);if(!bytesRead)break;total+=bytesRead;if(total>max)throw Error();chunks.push(Buffer.from(buffer.subarray(0,bytesRead)));}
  await directory(resolve(path,'..'));
  if(stamp(await file.stat({bigint:true}))!==stamp(opened)||stamp(await lstat(path,{bigint:true}))!==stamp(opened)||BigInt(total)!==opened.size)throw Error();
  return {content:Buffer.concat(chunks,total),stamp:stamp(opened)};
 }finally{await file.close();}
}

/** Validate the entire tree, including unexpected empty directories, without following links. */
async function inspect(root:string,expected:ReturnType<typeof expectedSeal>,capturePath?:string,all?:Map<string,Buffer>){
 await directory(root);
 const rootNames=(await readdir(root)).sort();if(JSON.stringify(rootNames)!==JSON.stringify(['inputs','seal.json']))throw Error();
 const sealPath=join(root,'seal.json'),serialized=await readRegular(sealPath,65536),seal=Seal.parse(JSON.parse(serialized.content.toString('utf8')));
 if(JSON.stringify(seal)!==expected.serialized)throw Error();
 const files=new Map(expected.seal.inputManifest.files.map(file=>[file.path,file])),dirs=new Set(['']);
 for(const path of files.keys()){const parts=path.split('/');for(let n=1;n<parts.length;n++)dirs.add(parts.slice(0,n).join('/'));}
 const seen=new Set<string>(),checked=new Map([[sealPath,serialized.stamp]]),directories=new Map<string,{names:string;stamp:string}>();let entries=0,captured:Buffer|undefined;
 directories.set(root,{names:JSON.stringify(rootNames),stamp:stamp(await lstat(root,{bigint:true}))});
 const walk=async(sub:string)=>{
  const here=join(root,'inputs',...sub.split('/').filter(Boolean));await directory(here);
  const names=(await readdir(here)).sort();directories.set(here,{names:JSON.stringify(names),stamp:stamp(await lstat(here,{bigint:true}))});
  for(const name of names){
   if(++entries>32768)throw Error();
   const path=sub?`${sub}/${name}`:name,stat=await lstat(join(here,name),{bigint:true});
   if(stat.isSymbolicLink())throw Error();
   if(stat.isDirectory()){if(!dirs.has(path))throw Error();await walk(path);}
   else{const file=files.get(path);if(!file)throw Error();const target=join(here,name),bytes=await readRegular(target,2097152);if(bytes.content.length!==file.bytes||sha(bytes.content)!==file.digest)throw Error();checked.set(target,bytes.stamp);seen.add(path);if(path===capturePath)captured=bytes.content;all?.set(path,bytes.content);}
  }
 };
 await walk('');if(seen.size!==files.size)throw Error();
 for(const [path,expectedStamp] of checked)if(stamp(await lstat(path,{bigint:true}))!==expectedStamp)throw Error();
 for(const [path,expectedDirectory] of directories){await directory(path);if(stamp(await lstat(path,{bigint:true}))!==expectedDirectory.stamp||JSON.stringify((await readdir(path)).sort())!==expectedDirectory.names)throw Error();}
 return captured;
}

/** Internal controller-only read: return only bytes captured by the successful full-tree verification. */
export async function readExecutionWorkspaceFile(reference:string,manifest:ExecutionInputManifest,path:string,options:Options={}){
 try{
  const expected=expectedSeal(manifest);
  if(reference!==`workspace:${expected.key}`||!expected.seal.inputManifest.files.some(file=>file.path===path))throw Error();
  const store=await directory(options.directory??workspaceDirectory()),content=await inspect(join(store,expected.key),expected,path);
  if(!content)throw Error();return content;
 }catch{throw Error('Execution workspace read refused: scope or snapshot integrity is unavailable.');}
}

/** Controller-only integrity check. No source access, approval or process activation. */
export async function verifyExecutionWorkspace(reference:string,manifest:ExecutionInputManifest,options:Options={}):Promise<true>{
 try{
  const expected=expectedSeal(manifest);if(reference!==`workspace:${expected.key}`)throw Error();
  const store=await directory(options.directory??workspaceDirectory());await inspect(join(store,expected.key),expected);return true;
 }catch{throw Error('Execution workspace verification refused: missing, changed, linked or unexpected input. Inspect private recovery evidence.');}
}

export function executionWorkspaceReference(manifest:ExecutionInputManifest){
 return `workspace:${expectedSeal(manifest).key}`;
}

async function openSealedSource(reference:string,options:Options,contents?:Map<string,Buffer>){
 if(!/^workspace:[a-f0-9]{64}$/.test(reference))throw Error('Invalid sealed source reference.');
 const store=await directory(options.directory??workspaceDirectory()),root=join(store,reference.slice(10));
 const bytes=await readRegular(join(root,'seal.json'),65536);
 const {inputManifest}=Seal.parse(JSON.parse(bytes.content.toString('utf8')));
 const expected=expectedSeal(inputManifest);
 if(`workspace:${expected.key}`!==reference||inputManifest.sealedSource||inputManifest.qaSource)throw Error('Invalid original seal.');
 await inspect(root,expected,undefined,contents);
 return inputManifest;
}

/** Read and revalidate a firsthand seal by its content-addressed reference. */
export function readOriginalExecutionSeal(reference:string,options:Options={}){
 return openSealedSource(reference,options);
}

async function checkOriginalSeal(manifest:ExecutionInputManifest,options:Options,contents?:Map<string,Buffer>){
 const source=manifest.sealedSource;
 if(!source)throw Error('Sealed input provenance is required.');
 const original=await openSealedSource(source.workspaceRef,options,contents);
 if(original.digest!==source.inputManifestDigest||original.projectId!==manifest.projectId||original.taskId===manifest.taskId||
  original.vaultBoundaryDigest!==manifest.vaultBoundaryDigest||original.repositoryIdentity!==manifest.repositoryIdentity||
  JSON.stringify(original.files)!==JSON.stringify(manifest.files))throw Error('The Development inputs differ from the original seal.');
}

export async function verifyReboundExecutionWorkspace(reference:string,manifest:ExecutionInputManifest,options:Options={}){
 await checkOriginalSeal(manifest,options);
 await verifyExecutionWorkspace(reference,manifest,options);
}

/** Copies only the current approved input bytes. */
export async function sealExecutionWorkspace(context:ExecutionInputContext,manifest:ExecutionInputManifest,options:Options={}){
 const store=resolve(options.directory??workspaceDirectory());
 if(!isAbsolute(options.directory??workspaceDirectory())||contains(store,resolve(context.repository))||
  context.vaultRoots.some(vault=>contains(store,resolve(vault))||contains(resolve(vault),store))||
  context.policy.allowedPaths.some(path=>contains(store,resolve(context.repository,...path.split('/')))))throw Error('Unsafe execution workspace storage.');
 const expected=expectedSeal(manifest),captured=await captureExecutionInputs(context,expected.seal.inputManifest);
 return publishExecutionSeal(store,expected,new Map(captured.files.map(file=>[file.path,file.content])));
}

/** Publish an independent seal from verified snapshot bytes under current owner authority. */
export async function sealReboundExecutionWorkspace(manifest:ExecutionInputManifest,authorize:()=>Promise<void>,options:Options={}){
 const expected=expectedSeal(manifest),contents=new Map<string,Buffer>();
 await authorize();
 await checkOriginalSeal(expected.seal.inputManifest,options,contents);
 return publishExecutionSeal(options.directory??workspaceDirectory(),expected,contents,authorize);
}

/** Only the QA controller supplies the already verified candidate bytes and current grant check. */
export async function sealQaExecutionWorkspace(manifest:ExecutionInputManifest,contents:ReadonlyMap<string,Buffer>,authorize:()=>Promise<void>,options:Options={}){
 const expected=expectedSeal(manifest),files=expected.seal.inputManifest.files;
 if(!manifest.qaSource||contents.size!==files.length)throw Error('Exact QA candidate bytes are required.');
 const captured=new Map<string,Buffer>();
 for(const file of files){
  const content=contents.get(file.path);
  if(!content||content.length!==file.bytes||sha(content)!==file.digest)throw Error('Exact QA candidate bytes are required.');
  captured.set(file.path,Buffer.from(content));
 }
 await authorize();
 return publishExecutionSeal(options.directory??workspaceDirectory(),expected,captured,authorize);
}

async function publishExecutionSeal(store:string,expected:ReturnType<typeof expectedSeal>,contents:Map<string,Buffer>,authorize?:()=>Promise<void>){
 let lock:Awaited<ReturnType<typeof open>>|undefined,lockPath:string|undefined,lockStamp:string|undefined;
 try{
  await authorize?.();
  await directory(store,true);lockPath=join(store,'publish.lock');lock=await open(lockPath,'wx',0o600);lockStamp=stamp(await lock.stat({bigint:true}));
  const root=join(store,expected.key);
  let exists=false;try{await lstat(root);exists=true;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  if(exists)await inspect(root,expected);
  else{
   const stage=join(store,`staging-${randomUUID()}`);await mkdir(stage,{mode:0o700});await mkdir(join(stage,'inputs'),{mode:0o700});
   for(const [path,content] of contents){
    const target=join(stage,'inputs',...path.split('/'));await directory(resolve(target,'..'),true);
    const output=await open(target,'wx',0o600);try{await output.writeFile(content);await output.sync();}finally{await output.close();}
   }
   const seal=await open(join(stage,'seal.json'),'wx',0o600);try{await seal.writeFile(expected.serialized);await seal.sync();}finally{await seal.close();}
   await inspect(stage,expected);await authorize?.();await directory(store);await rename(stage,root);await inspect(root,expected);
  }
  await authorize?.();
  return Object.freeze({reference:`workspace:${expected.key}`,inputManifestDigest:expected.seal.inputManifest.digest,fileCount:expected.seal.inputManifest.files.length,totalBytes:expected.seal.inputManifest.files.reduce((sum,file)=>sum+file.bytes,0)});
 }catch{throw Error('Execution workspace publication refused: stale input, unsafe storage, busy publication or invalid snapshot. Unpublished staging evidence is retained for explicit recovery.');}
 finally{
  if(lock){try{await lock.close();if(!lockPath||stamp(await lstat(lockPath,{bigint:true}))!==lockStamp)throw Error();await directory(resolve(lockPath,'..'));await unlink(lockPath);}catch{throw Error('Execution workspace publication lock needs explicit recovery; unknown lock ownership was preserved.');}}
 }
}
