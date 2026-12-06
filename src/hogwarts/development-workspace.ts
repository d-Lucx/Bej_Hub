import {createHash,randomUUID} from 'node:crypto';
import {constants,type BigIntStats} from 'node:fs';
import {lstat,mkdir,open,opendir,readdir,realpath,rename,unlink} from 'node:fs/promises';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {z} from 'zod';
import {hostedOffice,liveCodexEnabled} from './connection.ts';
import {withDetachedStagingWorktree} from './isolated-worktree.ts';
import {isRestrictedVaultSegment} from '../lib/hogwarts/vault-reconcile.ts';
import type {DevelopmentReview} from './development-review.ts';
import type {ExecutionInputManifest} from './execution-input-contracts.ts';
import {ExecutionPolicyInput} from './execution-policy.ts';
import {readExecutionWorkspaceFile,verifyExecutionWorkspace,workspaceDirectory} from './execution-workspaces.ts';
import {ownerDirectory} from './local-owner.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy} from './windows-launch-privacy.ts';

const maxFile=2*1024*1024,maxTotal=16*1024*1024;
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const file=z.object({path:z.string().max(512),bytes:z.number().int().min(0).max(maxFile),beforeDigest:hash,digest:hash}).strict();
const key=z.string().regex(/^[A-Za-z0-9_-]{12,128}$/);
const PatchSource=z.object({
 runId:key,runDigest:hash,
 patches:z.array(z.object({requestId:key,patchRef:z.string().regex(/^patch:[a-f0-9]{64}$/)}).strict()).min(1).max(64)
}).strict();
export type DevelopmentPatchSource=z.infer<typeof PatchSource>;
const Binding=z.object({
 version:z.literal(1),projectId:z.string().regex(/^[a-f0-9]{24}$/),reviewDigest:hash,
 workspaceRef:z.string().regex(/^workspace:[a-f0-9]{64}$/),
 inputManifestRef:z.string().regex(/^manifest:[a-f0-9]{64}$/),
 files:z.array(file).min(1).max(64),patchSource:PatchSource.optional()
}).strict();
const Revision=Binding.extend({id:z.uuid()}).strict();
const Receipt=z.object({reference:z.string().regex(/^change-workspace:[a-f0-9]{64}$/),revision:Revision,filesDirectory:z.string()}).strict();
type Binding=z.infer<typeof Binding>;
type Receipt=z.infer<typeof Receipt>;
type Replacement={path:string;beforeDigest:string;content:Buffer};
type Options={
 /** Internal trusted controller/test roots. Never supply these from an HTTP or model request. */
 ownerRoot?:string;
 baselineDirectory?:string;
 /** Authenticate this exact reviewed input and every proposed replacement digest. */
 authorize:(binding:Binding)=>Promise<boolean>;
};
const refused=()=>Error('Development workspace refused. Verify the exact review, scope, authority and private storage.');
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const stamp=(s:BigIntStats)=>[s.dev,s.ino,s.size,s.nlink,s.ctimeNs,s.mtimeNs].join(':');
const reference=(revision:Receipt['revision'])=>'change-workspace:'+ledgerDigest(revision);

function contains(path:string,child:string){
 const rel=relative(path.toLowerCase(),child.toLowerCase());
 return rel===''||!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);
}
function paths(options:Options){
 const owner=options.ownerRoot??dirname(ownerDirectory());
 if(hostedOffice()||!isAbsolute(owner)||resolve(owner)!==owner||owner.startsWith('\\\\'))throw refused();
 const store=join(owner,'change-workspaces'),baseline=options.baselineDirectory??workspaceDirectory();
 if(!isAbsolute(baseline)||contains(store,baseline)||contains(baseline,store)||contains(process.cwd(),store))throw refused();
 return {owner,store};
}
async function authorize(options:Options,binding:Binding){
 if(await options.authorize(structuredClone(Binding.parse(binding)))!==true)throw refused();
}
async function exactDirectory(path:string){
 const info=await lstat(path);
 if(!info.isDirectory()||info.isSymbolicLink()||(await realpath(path)).toLowerCase()!==path.toLowerCase())throw refused();
}
async function writeNew(path:string,bytes:Buffer){
 const file=await open(path,'wx',0o600);
 try{await file.writeFile(bytes);await file.sync();}finally{await file.close();}
}
async function readBounded(path:string,size:number){
 const first=await lstat(path,{bigint:true});
 if(!first.isFile()||first.isSymbolicLink()||first.nlink!==1n||first.ino===0n||first.size!==BigInt(size))throw refused();
 const file=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{
  if(stamp(await file.stat({bigint:true}))!==stamp(first))throw refused();
  const buffer=Buffer.alloc(size);
  let offset=0;
  while(offset<size){
   const {bytesRead}=await file.read(buffer,offset,size-offset,offset);
   if(!bytesRead)throw refused();
   offset+=bytesRead;
  }
  if(stamp(await file.stat({bigint:true}))!==stamp(first)||stamp(await lstat(path,{bigint:true}))!==stamp(first))throw refused();
  return buffer;
 }finally{await file.close();}
}
function validateFiles(files:Binding['files']){
 ExecutionPolicyInput.parse({model:'layout-check',allowedPaths:files.map(item=>item.path),tools:['read_files'],maxMinutes:1,tokenBudget:1,maxCostUsd:0});
 if(files.some(item=>item.path.split('/').some(isRestrictedVaultSegment))||files.reduce((sum,item)=>sum+item.bytes,0)>maxTotal)throw refused();
}
async function inspect(path:string,revision:Receipt['revision']){
 await exactDirectory(path);
 if(JSON.stringify((await readdir(path)).sort())!==JSON.stringify(['files','revision.json']))throw refused();
 const serialized=Buffer.from(JSON.stringify(revision));
 if(!(await readBounded(join(path,'revision.json'),serialized.length)).equals(serialized))throw refused();

 const expected=new Map<string,Set<string>>([['',new Set()]]);
 for(const {path:relative} of revision.files){
  const parts=relative.split('/');
  for(let i=0;i<parts.length;i++){
   const parent=parts.slice(0,i).join('/');
   if(!expected.has(parent))expected.set(parent,new Set());
   expected.get(parent)!.add(parts[i]);
  }
 }
 const root=join(path,'files');
 const privatePaths=[path,join(path,'revision.json')];
 for(const [relative,children] of expected){
  const directory=relative?join(root,...relative.split('/')):root;
  await exactDirectory(directory);
  if(JSON.stringify((await readdir(directory)).sort())!==JSON.stringify([...children].sort()))throw refused();
  privatePaths.push(directory);
 }
 for(const entry of revision.files){
  const target=join(root,...entry.path.split('/'));
  if(sha(await readBounded(target,entry.bytes))!==entry.digest)throw refused();
  privatePaths.push(target);
 }
 for(let i=0;i<privatePaths.length;i+=16)await assertWindowsLaunchPrivacy(privatePaths.slice(i,i+16));
}

/** Publish a separate exact tree from approved bytes. A candidate revision never modifies the baseline. */
export async function stageDevelopmentWorkspace(request:{review:DevelopmentReview;input:ExecutionInputManifest;replacements:readonly Replacement[];patchSource?:DevelopmentPatchSource},options:Options){
 try{
  const {review,input}=structuredClone({review:request.review,input:request.input});
  const {digest,...body}=review;
  if(!hash.safeParse(digest).success||ledgerDigest(body)!==digest||review.kind!=='development_input_review'
   ||input.projectId!==review.projectId||review.baseline.inputManifestRef!=='manifest:'+input.digest
   ||input.files.length!==review.baseline.files.length||request.replacements.length>input.files.length)throw refused();
  const entries=new Map(input.files.map(entry=>[entry.path,entry]));
  const scope=new Map(review.baseline.files.map(entry=>[entry.path,entry]));
  if(entries.size!==input.files.length||scope.size!==entries.size)throw refused();
  const replacements=new Map<string,Buffer>();
  for(const {path,beforeDigest,content} of request.replacements){
   if(replacements.has(path)||scope.get(path)?.access!=='proposed-edit'||entries.get(path)?.digest!==beforeDigest
    ||!Buffer.isBuffer(content)||content.length>maxFile)throw refused();
   replacements.set(path,Buffer.from(content));
  }
  const files=input.files.map(entry=>{
   const scoped=scope.get(entry.path);
   if(!scoped||scoped.digest!==entry.digest||scoped.bytes!==entry.bytes)throw refused();
   const changed=replacements.get(entry.path);
   return {path:entry.path,bytes:changed?.length??entry.bytes,beforeDigest:entry.digest,digest:changed?sha(changed):entry.digest};
  });
  validateFiles(files);
  const {owner,store}=paths(options);
  const binding=Binding.parse({version:1,projectId:review.projectId,reviewDigest:digest,workspaceRef:review.baseline.workspaceRef,inputManifestRef:review.baseline.inputManifestRef,files,
   ...(request.patchSource?{patchSource:request.patchSource}:{})});
  await authorize(options,binding);
  const sealed={directory:options.baselineDirectory};
  await verifyExecutionWorkspace(binding.workspaceRef,input,sealed);
  const originals:Buffer[]=[];
  for(const entry of input.files)originals.push(await readExecutionWorkspaceFile(binding.workspaceRef,input,entry.path,sealed));
  await authorize(options,binding);

  await assertWindowsLaunchParent(owner);
  await assertWindowsLaunchPrivacy([owner]);
  try{await mkdir(store,{mode:0o700});}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  await exactDirectory(store);
  await assertWindowsLaunchPrivacy([store]);
  const revision=Revision.parse({...binding,id:randomUUID()});
  const pending=join(store,'staging-'+revision.id),target=join(store,'candidate-'+revision.id);
  await mkdir(pending,{mode:0o700});
  await assertWindowsLaunchPrivacy([pending]);
  const writeCandidate=async(entry:Binding['files'][number],content:Buffer)=>{
   const file=join(pending,'files',...entry.path.split('/'));
   await mkdir(dirname(file),{recursive:true,mode:0o700});
   await writeNew(file,content);
  };
  if(liveCodexEnabled()){
   await withDetachedStagingWorktree(pending,async worktree=>{
    const staged:{path:string;bytes:number;digest:string}[]=[];
    try{
     for(const [index,entry] of files.entries()){
      const path=join(worktree,...entry.path.split('/'));
      await mkdir(dirname(path),{recursive:true,mode:0o700});
      await writeNew(path,replacements.get(entry.path)??originals[index]);
      staged.push({...entry,path});
     }
     // Only the sealed byte projection is exposed to checks, never .git or the worktree root.
     for(const [index,entry] of files.entries()){
      const bytes=await readBounded(staged[index].path,entry.bytes);
      if(sha(bytes)!==entry.digest)throw refused();
      await writeCandidate(entry,bytes);
     }
    }finally{
     for(const {path,bytes,digest} of staged){
      if((await realpath(path)).toLowerCase()!==path.toLowerCase()||sha(await readBounded(path,bytes))!==digest)throw refused();
      await unlink(path);
     }
    }
   });
  }else{
   for(const [index,entry] of files.entries())await writeCandidate(entry,replacements.get(entry.path)??originals[index]);
  }
  await writeNew(join(pending,'revision.json'),Buffer.from(JSON.stringify(revision)));
  await inspect(pending,revision);
  await authorize(options,binding);
  await rename(pending,target);
  return await verifyDevelopmentWorkspace({reference:reference(revision),revision,filesDirectory:join(target,'files')},options);
 }catch{throw refused();}
}

/** Recheck a published candidate before another controller operation uses it. */
export async function verifyDevelopmentWorkspace(input:unknown,options:Options):Promise<Receipt>{
 try{
  const receipt=Receipt.parse(input);
  const {revision}=receipt,{id,...binding}=revision;
  validateFiles(binding.files);
  await authorize(options,binding);
  const {owner,store}=paths(options),target=join(store,'candidate-'+id);
  if(receipt.reference!==reference(revision)||receipt.filesDirectory!==join(target,'files'))throw refused();
  await assertWindowsLaunchParent(owner);
  await assertWindowsLaunchPrivacy([owner,store]);
  await inspect(target,revision);
  await authorize(options,binding);
  return receipt;
 }catch{throw refused();}
}

/** Locate an immutable candidate by its content reference without trusting a caller-supplied path. */
export async function readDevelopmentWorkspaceByReference(ref:string,options:Options):Promise<Receipt>{
 try{
  if(!/^change-workspace:[a-f0-9]{64}$/.test(ref))throw refused();
  const {owner,store}=paths(options);
  await assertWindowsLaunchParent(owner);
  await assertWindowsLaunchPrivacy([owner,store]);
  await exactDirectory(store);
  let receipt:Receipt|undefined,count=0;
  for await(const entry of await opendir(store)){
   if(++count>1024)throw refused();
   const id=entry.name.slice('candidate-'.length);
   if(!entry.isDirectory()||!entry.name.startsWith('candidate-')||!z.uuid().safeParse(id).success)continue;
   const target=join(store,entry.name),record=join(target,'revision.json');
   await exactDirectory(target);
   const {size}=await lstat(record);
   if(size<1||size>65536)continue;
   const bytes=await readBounded(record,size);
   if('change-workspace:'+sha(bytes)!==ref)continue;
   const revision=Revision.parse(JSON.parse(bytes.toString('utf8')));
   if(receipt||revision.id!==id)throw refused();
   receipt={reference:ref,revision,filesDirectory:join(target,'files')};
  }
  if(!receipt)throw refused();
  return await verifyDevelopmentWorkspace(receipt,options);
 }catch{throw refused();}
}

/** Private capture of already selected, verified candidate files for a separate QA seal. */
export async function captureDevelopmentWorkspace(receipt:Receipt,options:Options){
 const current=await verifyDevelopmentWorkspace(receipt,options);
 const captured=new Map<string,Buffer>();
 for(const file of current.revision.files){
  const bytes=await readBounded(join(current.filesDirectory,...file.path.split('/')),file.bytes);
  if(sha(bytes)!==file.digest)throw refused();
  captured.set(file.path,bytes);
 }
 const {id:_id,...binding}=current.revision;
 await authorize(options,binding);
 return captured;
}
