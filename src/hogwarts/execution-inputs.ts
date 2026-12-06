import { constants } from 'node:fs';
import { lstat,open,realpath } from 'node:fs/promises';
import type { BigIntStats } from 'node:fs';
import { isAbsolute,join,parse,relative,resolve,sep } from 'node:path';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { isRestrictedVaultSegment } from '../lib/hogwarts/vault-reconcile.ts';
import { canonicalExecutionPolicy,ExecutionPolicyInput,type ExecutionPolicy } from './execution-policy.ts';
import {ExecutionInputManifestSchema as Manifest,type ExecutionInputManifest} from './execution-input-contracts.ts';
export type {ExecutionInputManifest} from './execution-input-contracts.ts';

const hash=z.string().regex(/^[a-f0-9]{64}$/);
const entity=z.string().regex(/^[a-f0-9]{24}$/);
const MAX_FILE=2*1024*1024,MAX_TOTAL=16*1024*1024;
const privateRuntime=/^(?:data|node_modules|\.bej-local|\.agents|\.cache|\.idea|\.vscode)$/i;
const Context=z.object({projectId:entity,taskId:entity,taskRevision:hash,repository:z.string().min(1).max(4096),vaultRoots:z.array(z.string().min(1).max(4096)).min(1).max(16),policy:ExecutionPolicyInput}).strict();
export type ExecutionInputContext={projectId:string;taskId:string;taskRevision:string;repository:string;vaultRoots:string[];policy:ExecutionPolicy};
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const folded=(path:string)=>process.platform==='win32'?path.toLowerCase():path;
const samePath=(a:string,b:string)=>folded(a)===folded(b);
function contains(root:string,path:string){const rel=relative(folded(root),folded(path));return rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith(`..${sep}`));}
const identity=(stat:BigIntStats)=>digest(`${stat.dev}:${stat.ino}`);
const stamp=(stat:BigIntStats)=>`${stat.dev}:${stat.ino}:${stat.mode}:${stat.nlink}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;

/** Check every existing component, including repository ancestors and Windows junctions. */
async function directory(path:string){
 if(!isAbsolute(path))throw Error('Absolute controller-owned roots are required.');
 const absolute=resolve(path),root=parse(absolute).root;
 let current=root;
 for(const part of ['',...relative(root,absolute).split(sep).filter(Boolean)]){
  if(part)current=join(current,part);
  const stat=await lstat(current,{bigint:true});
  if(stat.isSymbolicLink()||!stat.isDirectory())throw Error('Linked or non-directory input roots are not supported.');
 }
 const canonical=await realpath(absolute);
 if(!samePath(canonical,absolute))throw Error('Input root aliases are not supported.');
 return {path:canonical,identity:identity(await lstat(canonical,{bigint:true}))};
}

async function inspectFile(repository:string,path:string,vaults:string[]){
 if(path.split('/').some(part=>privateRuntime.test(part)||isRestrictedVaultSegment(part)))throw Error('Private runtime input paths are not permitted.');
 const target=resolve(repository,...path.split('/'));
 if(!contains(repository,target)||vaults.some(vault=>contains(vault,target)))throw Error('Input path is outside the permitted project scope.');
 const parent=await directory(resolve(target,'..'));
 if(!contains(repository,parent.path))throw Error('Input parent is outside the permitted project scope.');
 const stat=await lstat(target,{bigint:true});
 if(stat.isSymbolicLink()||!stat.isFile()||stat.nlink!==1n||stat.ino===0n)throw Error('Only unlinked, regular project inputs with verifiable identity are permitted.');
 if(stat.size>BigInt(MAX_FILE))throw Error('Execution input size limit exceeded.');
 if(!samePath(await realpath(target),target))throw Error('Input aliases are not permitted.');
 return {target,stat};
}

/** Shared bounded handle reader. Capture is controller-only, never an execution grant. */
async function collectExecutionInputs(input:ExecutionInputContext,capture=false){
 try{
  const ctx=Context.parse(input);
  const repository=await directory(ctx.repository),vaults:string[]=[],vaultIdentities:string[]=[];
  for(const root of ctx.vaultRoots){const vault=await directory(root);if(contains(vault.path,repository.path)||contains(repository.path,vault.path))throw Error('Repository and personal vault roots must not overlap.');vaults.push(vault.path);vaultIdentities.push(vault.identity);}
  const files:z.infer<typeof Manifest>['files']=[],contents:{path:string;content:Buffer}[]=[],stamps=new Map<string,string>();let total=0;
  for(const path of [...ctx.policy.allowedPaths].sort()){
   const before=await inspectFile(repository.path,path,vaults);
   const file=await open(before.target,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
   try{
    const opened=await file.stat({bigint:true});
    if(stamp(opened)!==stamp(before.stat))throw Error('Execution input changed while opening.');
    if(total+Number(opened.size)>MAX_TOTAL)throw Error('Execution input total size limit exceeded.');
    const rechecked=await inspectFile(repository.path,path,vaults);
    if(stamp(rechecked.stat)!==stamp(opened))throw Error('Execution input changed before reading.');
    const hasher=createHash('sha256'),buffer=Buffer.alloc(65536),chunks:Buffer[]=[];let bytes=0;
    while(true){
     const result=await file.read(buffer,0,buffer.length,bytes);
     if(result.bytesRead===0)break;
     bytes+=result.bytesRead;
     if(bytes>MAX_FILE||total+bytes>MAX_TOTAL)throw Error('Execution input size limit exceeded.');
     hasher.update(buffer.subarray(0,result.bytesRead));
     if(capture)chunks.push(Buffer.from(buffer.subarray(0,result.bytesRead)));
    }
    const after=await file.stat({bigint:true}),current=await inspectFile(repository.path,path,vaults);
    if(stamp(after)!==stamp(opened)||stamp(current.stat)!==stamp(opened)||BigInt(bytes)!==opened.size)throw Error('Execution input changed while reading.');
    total+=bytes;stamps.set(path,stamp(opened));files.push({path,digest:hasher.digest('hex'),identity:identity(opened),bytes});
    if(capture)contents.push({path,content:Buffer.concat(chunks,bytes)});
   }finally{await file.close();}
  }
  // Recheck earlier files too: none may change while a later input is being hashed.
  for(const file of files)if(stamp((await inspectFile(repository.path,file.path,vaults)).stat)!==stamps.get(file.path))throw Error('Execution input changed after hashing.');
  // Recheck roots after all reads; root identity is private metadata, never a path export.
  if((await directory(ctx.repository)).identity!==repository.identity)throw Error('Repository identity changed.');
  for(let n=0;n<ctx.vaultRoots.length;n++){
   const current=await directory(ctx.vaultRoots[n]);
   if(!samePath(current.path,vaults[n])||current.identity!==vaultIdentities[n])throw Error('Vault root changed.');
  }
  const policy=canonicalExecutionPolicy(ctx.policy);
  const boundary=vaults.map((path,n)=>[folded(path),vaultIdentities[n]]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
  const body={version:1 as const,projectId:ctx.projectId,taskId:ctx.taskId,taskRevision:ctx.taskRevision,policyDigest:digest(JSON.stringify(policy)),vaultBoundaryDigest:digest(JSON.stringify(boundary)),repositoryIdentity:digest(JSON.stringify([folded(repository.path),repository.identity])),files};
  const manifest=Manifest.parse({...body,digest:digest(JSON.stringify(body))});
  return {manifest:Object.freeze({...manifest,files:Object.freeze(manifest.files.map(file=>Object.freeze(file)))}),files:contents};
 }catch{
  // No absolute paths, contents, native errors or private root names cross this boundary.
  throw Error('Execution input preparation refused: invalid, linked, private, changed or oversized input. Review the local scope and size limits.');
 }
}

/** Metadata-only preflight. This is NOT an OS sandbox or an execution/approval grant. */
export async function prepareExecutionInputs(input:ExecutionInputContext):Promise<ExecutionInputManifest>{return (await collectExecutionInputs(input)).manifest;}

/** Internal controller capture: return content only after the SAME handle reads match the approved manifest. */
export async function captureExecutionInputs(context:ExecutionInputContext,expected:ExecutionInputManifest){
 const parsed=checkedManifest(expected),actual=await collectExecutionInputs(context,true);
 if(actual.manifest.digest!==parsed.digest)throw Error('Approved execution inputs changed; no captured input was released.');
 return actual;
}

function checkedManifest(expected:ExecutionInputManifest){
 let parsed:z.infer<typeof Manifest>;
 try{parsed=Manifest.parse(expected);}catch{throw Error('The execution input manifest is invalid.');}
 const {digest:expectedDigest,...body}=parsed;
 if(digest(JSON.stringify(body))!==expectedDigest)throw Error('The execution input manifest changed or is invalid.');
 return parsed;
}

/** Rehash current permitted inputs; a successful check still does not authorize dispatch. */
export async function verifyExecutionInputs(context:ExecutionInputContext,expected:ExecutionInputManifest):Promise<true>{
 const expectedDigest=checkedManifest(expected).digest;
 const actual=await prepareExecutionInputs(context);
 if(actual.digest!==expectedDigest)throw Error('Execution inputs or their task/policy binding changed; prepare a fresh manifest.');
 return true;
}
