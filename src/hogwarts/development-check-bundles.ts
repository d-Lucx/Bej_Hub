import {createHash,randomUUID} from 'node:crypto';
import {constants,type BigIntStats} from 'node:fs';
import {lstat,mkdir,mkdtemp,open,readdir,realpath,rename} from 'node:fs/promises';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {z} from 'zod';
import {hostedOffice} from './connection.ts';
import {vaultMemoryCheckSupportPaths} from './development-checks.ts';
import {readDevelopmentCheckRegistration} from './development-check-registration.ts';
import {verifyDevelopmentWorkspace} from './development-workspace.ts';
import {ownerDirectory} from './local-owner.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy,protectWindowsLaunchDirectory} from './windows-launch-privacy.ts';

const maxFile=128*1024*1024,maxTotal=2*1024*1024*1024,maxManifest=8*1024*1024;
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const Bundle=z.object({
 version:z.literal(1),kind:z.enum(['check-support','check-dependencies']),
 files:z.array(z.object({path:z.string().min(1).max(512),bytes:z.number().int().min(0).max(maxFile),digest:hash}).strict()).min(1).max(32768)
}).strict();
type Bundle=z.infer<typeof Bundle>;
type FileEntry=Bundle['files'][number];
type BundleOptions={ownerRoot?:string};
type WorkspaceOptions=Parameters<typeof verifyDevelopmentWorkspace>[1];
type CheckInputs={candidate:unknown;supportRef:string;dependencyRef:string};
type CheckSelection={candidateRef:string;reviewDigest:string;checkId:string};
const rootConfigs=new Set(['package.json','pnpm-lock.yaml','tsconfig.json','tsconfig.web.json','next-env.d.ts','next.config.mjs','proxy.ts']);
const refused=()=>Error('Development check bundle refused. Verify the reviewed inventory, private roots and exact file hashes.');
const stamp=(s:BigIntStats)=>[s.dev,s.ino,s.nlink,s.size,s.ctimeNs,s.mtimeNs].join(':');
const ref=(manifest:Bundle)=>manifest.kind+':'+ledgerDigest(manifest);

function contains(root:string,path:string){
 const rel=relative(root.toLowerCase(),path.toLowerCase());
 return rel===''||!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);
}
function roots(options:BundleOptions){
 const owner=options.ownerRoot??dirname(ownerDirectory()),store=join(owner,'check-bundles');
 if(hostedOffice()||!isAbsolute(owner)||resolve(owner)!==owner||owner.startsWith('\\\\')||contains(process.cwd(),store))throw refused();
 return {owner,store};
}
function validPath(kind:Bundle['kind'],path:string){
 const parts=path.split('/');
 if(parts.some(part=>!/^[@+a-zA-Z0-9_.-]+$/.test(part)||part.endsWith('.')
  ||/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part)
  ||part.startsWith('.')&&part!=='.pnpm'
  ||/^(auth\.json|credentials\.json)$/i.test(part)))return false;
 if(kind==='check-dependencies')return path==='runtime/node.exe'||parts[0]==='node_modules'&&parts.length>2;
 return rootConfigs.has(path)||['app','src','tests','public'].includes(parts[0])&&parts.length>1&&parts.every(part=>!part.startsWith('.'));
}
function checked(input:unknown){
 const value=Bundle.parse(input);
 value.files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 const keys=new Set<string>();
 let total=0;
 for(const file of value.files){
  const key=file.path.toLowerCase();
  if(keys.has(key)||!validPath(value.kind,file.path))throw refused();
  keys.add(key);total+=file.bytes;
 }
 for(const key of keys){
  const parts=key.split('/');
  for(let i=1;i<parts.length;i++)if(keys.has(parts.slice(0,i).join('/')))throw refused();
 }
 if(total>maxTotal||(value.kind==='check-dependencies'&&!value.files.some(file=>file.path==='runtime/node.exe'&&file.bytes>0))
  ||Buffer.byteLength(JSON.stringify(value))>maxManifest)throw refused();
 return value;
}
async function exactDirectory(path:string){
 const info=await lstat(path);
 if(!info.isDirectory()||info.isSymbolicLink()||(await realpath(path)).toLowerCase()!==path.toLowerCase())throw refused();
}
async function streamFile(path:string,expectedSize:number,sink?:(chunk:Buffer)=>Promise<void>){
 await exactDirectory(dirname(path));
 const before=await lstat(path,{bigint:true});
 if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1n||before.ino===0n||before.size!==BigInt(expectedSize))throw refused();
 const input=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{
  if(stamp(await input.stat({bigint:true}))!==stamp(before))throw refused();
  const buffer=Buffer.alloc(65536),hash=createHash('sha256');
  let offset=0;
  while(offset<expectedSize){
   const {bytesRead}=await input.read(buffer,0,Math.min(buffer.length,expectedSize-offset),offset);
   if(!bytesRead)throw refused();
   const bytes=buffer.subarray(0,bytesRead);
   hash.update(bytes);
   if(sink)await sink(bytes);
   offset+=bytesRead;
  }
  await exactDirectory(dirname(path));
  if(stamp(await input.stat({bigint:true}))!==stamp(before)||stamp(await lstat(path,{bigint:true}))!==stamp(before))throw refused();
  return {digest:hash.digest('hex'),stamp:stamp(before)};
 }finally{await input.close();}
}
async function writeNew(path:string,write:(sink:(bytes:Buffer)=>Promise<void>)=>Promise<void>){
 const output=await open(path,'wx',0o600);
 try{
  await write(async bytes=>{
   for(let offset=0;offset<bytes.length;){
    const {bytesWritten}=await output.write(bytes,offset,bytes.length-offset,null);
    if(!bytesWritten)throw refused();
    offset+=bytesWritten;
   }
  });
  await output.sync();
 }finally{await output.close();}
}
async function verifyTree(filesDirectory:string,entries:readonly FileEntry[]){
 const layout=new Map<string,Set<string>>([['',new Set()]]);
 for(const {path} of entries){
  const parts=path.split('/');
  for(let i=0;i<parts.length;i++){
   const parent=parts.slice(0,i).join('/');
   if(!layout.has(parent))layout.set(parent,new Set());
   layout.get(parent)!.add(parts[i]);
  }
 }
 const directories=new Map<string,string>(),files=new Map<string,string>();
 for(const [parent,names] of layout){
  const folder=parent?join(filesDirectory,...parent.split('/')):filesDirectory;
  await exactDirectory(folder);
  const before=stamp(await lstat(folder,{bigint:true}));
  if(JSON.stringify((await readdir(folder)).sort())!==JSON.stringify([...names].sort()))throw refused();
  directories.set(folder,before);
 }
 for(const file of entries){
  const path=join(filesDirectory,...file.path.split('/'));
  const verified=await streamFile(path,file.bytes);
  if(verified.digest!==file.digest)throw refused();
  files.set(path,verified.stamp);
 }
 for(const [path,before] of files){
  const info=await lstat(path,{bigint:true});
  if(!info.isFile()||info.isSymbolicLink()||stamp(info)!==before)throw refused();
 }
 for(const [path,before] of directories){
  await exactDirectory(path);
  if(stamp(await lstat(path,{bigint:true}))!==before)throw refused();
 }
}

async function inspect(directory:string,expectedRef:string){
 await exactDirectory(directory);
 if(JSON.stringify((await readdir(directory)).sort())!==JSON.stringify(['bundle.json','files']))throw refused();
 const before=stamp(await lstat(directory,{bigint:true}));
 const meta=join(directory,'bundle.json'),filesDirectory=join(directory,'files');
 await assertWindowsLaunchPrivacy([directory,meta,filesDirectory]);
 const size=(await lstat(meta)).size;
 if(size<1||size>maxManifest)throw refused();
 const chunks:Buffer[]=[];
 const metadata=await streamFile(meta,size,async bytes=>{chunks.push(Buffer.from(bytes));});
 const serialized=Buffer.concat(chunks);
 const manifest=checked(JSON.parse(serialized.toString('utf8')));
 if(ref(manifest)!==expectedRef||!serialized.equals(Buffer.from(JSON.stringify(manifest))))throw refused();
 await verifyTree(filesDirectory,manifest.files);
 await exactDirectory(directory);
 if(stamp(await lstat(directory,{bigint:true}))!==before||stamp(await lstat(meta,{bigint:true}))!==metadata.stamp
  ||JSON.stringify((await readdir(directory)).sort())!==JSON.stringify(['bundle.json','files']))throw refused();
 return {reference:expectedRef,manifest,filesDirectory};
}

/** Copy only the reviewed files from a private, prepared input directory. No package install. */
export async function publishDevelopmentCheckBundle(source:string,input:{kind:Bundle['kind'];files:Bundle['files']},options:BundleOptions&{
 authorize:(review:{reference:string;manifest:Bundle})=>Promise<boolean>;
}){
 try{
  const {owner,store}=roots(options),manifest=checked({...structuredClone(input),version:1}),reference=ref(manifest);
  if(!isAbsolute(source)||resolve(source)!==source||!contains(owner,source)||source===owner
   ||contains(store,source)||contains(source,store))throw refused();
  const authorize=async()=>{if(await options.authorize(structuredClone({reference,manifest}))!==true)throw refused();};
  await authorize();
  await assertWindowsLaunchParent(owner);
  await exactDirectory(source);
  await assertWindowsLaunchPrivacy([owner,source]);
  try{await mkdir(store,{mode:0o700});}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  await exactDirectory(store);
  await assertWindowsLaunchPrivacy([store]);
  const target=join(store,reference.replace(':','-'));
  let exists=false;
  try{await lstat(target);exists=true;}
  catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  if(exists){
   const existing=await inspect(target,reference);
   await authorize();
   return existing;
  }
  const pending=join(store,'staging-'+randomUUID());
  await mkdir(pending,{mode:0o700});
  await assertWindowsLaunchPrivacy([pending]);
  for(const entry of manifest.files){
   const parts=entry.path.split('/'),destination=join(pending,'files',...parts);
   await mkdir(dirname(destination),{recursive:true,mode:0o700});
   await writeNew(destination,async sink=>{
    if((await streamFile(join(source,...parts),entry.bytes,sink)).digest!==entry.digest)throw refused();
   });
  }
  await writeNew(join(pending,'bundle.json'),sink=>sink(Buffer.from(JSON.stringify(manifest))));
  await inspect(pending,reference);
  await authorize();
  await rename(pending,target);
  const saved=await inspect(target,reference);
  await authorize();
  return saved;
 }catch{throw refused();}
}

/** Supply actual verified bundle pins to the fixed check registry without running a tool. */
/** Verify a separately approved immutable support bundle before reviewing the launch. */
export async function verifyVaultMemoryCheckBundles(supportRef:string,dependencyRef:string,sealedPaths:readonly string[],options:BundleOptions){
 const {owner,store}=roots(options);
 if(!/^check-support:[a-f0-9]{64}$/.test(supportRef)||!/^check-dependencies:[a-f0-9]{64}$/.test(dependencyRef))throw refused();
 await exactDirectory(store);
 await assertWindowsLaunchPrivacy([owner,store]);
 const [{manifest},{manifest:dependencies}]=await Promise.all([
  inspect(join(store,supportRef.replace(':','-')),supportRef),
  inspect(join(store,dependencyRef.replace(':','-')),dependencyRef),
 ]);
 if(!['runtime/node.exe','node_modules/zod/index.js'].every(path=>dependencies.files.some(file=>file.path===path)))throw refused();
 const paths=new Set(manifest.files.map(file=>file.path.toLowerCase()));
 const sealed=sealedPaths.map(path=>path.toLowerCase());
 if(paths.size!==vaultMemoryCheckSupportPaths.length||!vaultMemoryCheckSupportPaths.every(path=>paths.has(path))||
  [...paths].some(path=>sealed.some(input=>path===input||path.startsWith(input+'/')||input.startsWith(path+'/'))))throw refused();
}

export function createDevelopmentCheckInputVerifier(input:CheckInputs,options:WorkspaceOptions){
 const snapshot=structuredClone(input);
 return async (selection:CheckSelection)=>{
  try{
   return (await resolveCheckInputs(snapshot,selection,options)).pins;
  }catch{throw refused();}
 };
}

async function resolveCheckInputs(snapshot:CheckInputs,selection:CheckSelection,options:WorkspaceOptions){
 const {owner,store}=roots(options);
 if(!/^check-support:[a-f0-9]{64}$/.test(snapshot.supportRef)||!/^check-dependencies:[a-f0-9]{64}$/.test(snapshot.dependencyRef))throw refused();
 const candidate=await verifyDevelopmentWorkspace(snapshot.candidate,options);
 if(candidate.reference!==selection.candidateRef||candidate.revision.reviewDigest!==selection.reviewDigest)throw refused();
 await exactDirectory(store);
 await assertWindowsLaunchPrivacy([owner,store]);
 const support=await inspect(join(store,snapshot.supportRef.replace(':','-')),snapshot.supportRef);
 const dependencies=await inspect(join(store,snapshot.dependencyRef.replace(':','-')),snapshot.dependencyRef);
 const checkEntries=new Map([
  ['attention-focused-tests','node_modules/zod/index.js'],
  ['hogwarts-vault-memory','node_modules/zod/index.js'],
  ['production-build','node_modules/next/dist/bin/next'],
  ['core-typecheck','node_modules/typescript/bin/tsc'],
  ['web-typecheck','node_modules/typescript/bin/tsc']
 ]);
 const checkEntry=checkEntries.get(selection.checkId);
 const node=dependencies.manifest.files.find(file=>file.path==='runtime/node.exe');
 if(!node||!checkEntry||!dependencies.manifest.files.some(file=>file.path===checkEntry))throw refused();
 if(selection.checkId==='hogwarts-vault-memory'&&
  (support.manifest.files.length!==vaultMemoryCheckSupportPaths.length||
   !vaultMemoryCheckSupportPaths.every(path=>support.manifest.files.some(file=>file.path===path))))throw refused();
 const occupied=new Set(candidate.revision.files.map(file=>file.path.toLowerCase()));
 if(support.manifest.files.some(file=>{
  const path=file.path.toLowerCase();
  return [...occupied].some(candidatePath=>path===candidatePath||path.startsWith(candidatePath+'/')||candidatePath.startsWith(path+'/'));
 }))throw refused();
 const files=support.manifest.files.filter(file=>rootConfigs.has(file.path)).map(({path,digest})=>({path,digest}));
 return {candidate,support,dependencies,pins:{nodeDigest:node.digest,dependencyRef:dependencies.reference,supportRef:support.reference,files}};
}

/** Stage fresh copies of the registered inputs. The result has no launch authority. */
export async function stageDevelopmentCheckRoot(request:CheckInputs&{selection:unknown;registrationRef:string},options:WorkspaceOptions&{
 authorizeCheck:Parameters<typeof readDevelopmentCheckRegistration>[2]['authorize'];
}){
 try{
  const {selection,registrationRef,...inputs}=structuredClone(request);
  const {owner}=roots(options);
  let resolved:Awaited<ReturnType<typeof resolveCheckInputs>>|undefined;
  const registrationOptions={ownerRoot:owner,authorize:options.authorizeCheck,
   verifyInputs:async (selected:CheckSelection)=>{
    resolved=await resolveCheckInputs(inputs,selected,options);
    return resolved.pins;
   }
  };
  const registration=await readDevelopmentCheckRegistration(selection,registrationRef,registrationOptions);
  if(!resolved)throw refused();
  const {candidate,support,dependencies}=resolved;
  if(candidate.revision.files.some(({path})=>/^(node_modules|runtime)(\/|$)/i.test(path)))throw refused();
  const inputsByRoot=[
   {root:candidate.filesDirectory,files:candidate.revision.files},
   {root:support.filesDirectory,files:support.manifest.files},
   {root:dependencies.filesDirectory,files:dependencies.manifest.files}
  ];
  const files=inputsByRoot.flatMap(input=>input.files.map(({path,bytes,digest})=>({path,bytes,digest})));
  const paths=new Map<string,string>();
  const leaves=new Set<string>();
  for(const {path} of files){
   const parts=path.split('/');
   const key=path.toLowerCase();
   if(leaves.has(key))throw refused();
   leaves.add(key);
   for(let length=1;length<=parts.length;length++){
    const prefix=parts.slice(0,length).join('/'),folded=prefix.toLowerCase(),seen=paths.get(folded);
    if(seen!==undefined&&seen!==prefix)throw refused();
    paths.set(folded,prefix);
   }
  }
  for(const path of leaves){
   const parts=path.split('/');
   for(let length=1;length<parts.length;length++)if(leaves.has(parts.slice(0,length).join('/')))throw refused();
  }
  const root=await mkdtemp(join(owner,'check-root-'));
  await exactDirectory(root);
  await protectWindowsLaunchDirectory(root);
  for(const input of inputsByRoot){
   for(const file of input.files){
    const parts=file.path.split('/'),destination=join(root,...parts);
    await mkdir(dirname(destination),{recursive:true,mode:0o700});
    await exactDirectory(dirname(destination));
    await writeNew(destination,async sink=>{
     if((await streamFile(join(input.root,...parts),file.bytes,sink)).digest!==file.digest)throw refused();
    });
   }
  }
  await readDevelopmentCheckRegistration(selection,registrationRef,registrationOptions);
  await verifyTree(root,files);
  await assertWindowsLaunchPrivacy([root]);
  if(await options.authorizeCheck(structuredClone(registration.review))!==true)throw refused();
  return {root,files,registrationRef:registration.reference,review:registration.review,runnable:false as const};
 }catch{throw refused();}
}
