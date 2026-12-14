import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {copyFile,lstat,mkdir,mkdtemp,open,readdir,realpath,rmdir,unlink} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,isAbsolute,join,relative,sep} from 'node:path';
import {hostedOffice} from '../src/hogwarts/connection.ts';
import {vaultMemoryCheckSupportPaths} from '../src/hogwarts/development-checks.ts';
import {publishDevelopmentCheckBundle} from '../src/hogwarts/development-check-bundles.ts';
import {ownerDirectory} from '../src/hogwarts/local-owner.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy} from '../src/hogwarts/windows-launch-privacy.ts';

// The focused test imports these modules in addition to its two candidate files.
const attentionSupportPaths=[
 'package.json','pnpm-lock.yaml','src/hogwarts/contracts.ts',
 'src/hogwarts/execution-input-contracts.ts','src/hogwarts/execution-policy.ts',
 'src/hogwarts/project-contracts.ts','src/hogwarts/project-coordination.ts','src/hogwarts/task-work.ts'
];
const maxFile=128*1024*1024,maxTotal=2*1024*1024*1024,maxFiles=32768;
const refused=()=>Error('Focused check inventory refused. Verify local files and the installed Windows toolchain.');
const within=(root:string,path:string)=>{
 const part=relative(root,path);
 return part!==''&&!isAbsolute(part)&&part!=='..'&&!part.startsWith('..'+sep);
};
const stamp=(stat:Awaited<ReturnType<typeof statFile>>)=>
 [stat.dev,stat.ino,stat.nlink,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');
function statFile(path:string){return lstat(path,{bigint:true});}

async function manifestFile(source:string,path:string,installedPackage=false){
 if((await realpath(source)).toLowerCase()!==source.toLowerCase())throw refused();
 const before=await statFile(source);
 // pnpm uses hard links for installed bytes. Review hashes them in place. Publication
 // will still require a verified independent copy, with a single link per staged file.
 if(!before.isFile()||before.isSymbolicLink()||(!installedPackage&&before.nlink!==1n)||before.ino===0n||before.size>BigInt(maxFile))throw refused();
 const handle=await open(source,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{
  if(stamp(await handle.stat({bigint:true}))!==stamp(before))throw refused();
  const hash=createHash('sha256'),buffer=Buffer.alloc(65536),size=Number(before.size);
  let offset=0;
  while(offset<size){
   const {bytesRead}=await handle.read(buffer,0,Math.min(buffer.length,size-offset),offset);
   if(!bytesRead)throw refused();
   hash.update(buffer.subarray(0,bytesRead));
   offset+=bytesRead;
  }
  if(stamp(await handle.stat({bigint:true}))!==stamp(before)||stamp(await statFile(source))!==stamp(before))throw refused();
  return {path,bytes:size,digest:hash.digest('hex'),source,stamp:stamp(before)};
 }finally{await handle.close();}
}

async function main(){
 const args=process.argv.slice(2);
 const vaultMemory=args[0]==='--vault-memory';
 if(vaultMemory)args.shift();
 const supportPaths=vaultMemory?vaultMemoryCheckSupportPaths:attentionSupportPaths;
 const reviewedDigest=args.length===2&&args[0]==='publish'&&/^[a-f0-9]{64}$/.test(args[1])?args[1]:null;
 if(process.platform!=='win32'||!['x64','arm64'].includes(process.arch)||hostedOffice()||(args.length&&!reviewedDigest))throw refused();
 const repository=await realpath(process.cwd());
 const modules=join(repository,'node_modules');
 if((await realpath(modules)).toLowerCase()!==modules.toLowerCase())throw refused();
 const requireFromRoot=createRequire(join(repository,'package.json'));
 const tsx=await realpath(requireFromRoot.resolve('tsx/package.json'));
 const esbuild=await realpath(createRequire(tsx).resolve('esbuild/package.json'));
 const platformPackage='@esbuild/win32-'+process.arch;
 const packages=[
  ['tsx',tsx],['esbuild',esbuild],
  [platformPackage,await realpath(createRequire(esbuild).resolve(platformPackage+'/package.json'))],
  ['zod',await realpath(requireFromRoot.resolve('zod/package.json'))]
 ];
 const support=[];
 for(const path of supportPaths)support.push(await manifestFile(join(repository,...path.split('/')),path));
 const dependencies=[await manifestFile(await realpath(process.execPath),'runtime/node.exe')];
 let bytes=dependencies[0].bytes;
 const directories=new Map<string,string>();
 async function collect(root:string,prefix:string){
  if((await realpath(root)).toLowerCase()!==root.toLowerCase())throw refused();
  const before=await statFile(root);
  if(!before.isDirectory()||before.isSymbolicLink())throw refused();
  directories.set(root,stamp(before));
  for(const item of await readdir(root,{withFileTypes:true})){
   // Package dependencies resolve through the four explicitly selected flat roots.
   if(item.name==='node_modules'&&item.isDirectory())continue;
   if(!/^[a-zA-Z0-9_@+.-]+$/.test(item.name)||item.name.startsWith('.')||item.name.endsWith('.')
    ||/^(con|prn|aux|nul|com[0-9]|lpt[0-9]|auth\.json|credentials\.json)(?:\.|$)/i.test(item.name)
    ||dependencies.length+directories.size>=maxFiles)throw refused();
   const source=join(root,item.name),path=prefix+'/'+item.name;
   if(item.isDirectory()){await collect(source,path);continue;}
   if(!item.isFile()||path.length>512)throw refused();
   const file=await manifestFile(source,path,true);
   bytes+=file.bytes;
   if(bytes>maxTotal)throw refused();
   dependencies.push(file);
  }
 }
 for(const [name,metadata] of packages){
  const root=dirname(metadata);
  if(!within(modules,root)||relative(modules,root).split(sep)[0]!=='.pnpm')throw refused();
  await collect(root,'node_modules/'+name);
 }
 for(const file of [...support,...dependencies]){
  if(stamp(await statFile(file.source))!==file.stamp)throw refused();
 }
 for(const [path,before] of directories)if(stamp(await statFile(path))!==before)throw refused();
 const inventory=(kind:'check-support'|'check-dependencies',entries:typeof dependencies)=>{
  const files=entries.map(({path,bytes,digest})=>({path,bytes,digest})).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  const body={version:1,kind,files};
  return {reference:kind+':'+ledgerDigest(body),files,totalBytes:files.reduce((sum,file)=>sum+file.bytes,0)};
 };
 const body={version:1,checkId:vaultMemory?'hogwarts-vault-memory':'attention-focused-tests',support:inventory('check-support',support),
  dependencies:inventory('check-dependencies',dependencies)};
 const digest=ledgerDigest(body);
 if(!reviewedDigest){
  console.log(JSON.stringify({...body,digest},null,2));
  return;
 }
 if(digest!==reviewedDigest)throw Error('Installed inventory changed. Review the current digest before publishing.');
 const ownerRoot=dirname(ownerDirectory());
 if(!isAbsolute(ownerRoot)||within(repository,ownerRoot)||repository===ownerRoot||ownerRoot.startsWith('\\\\'))throw refused();
 await assertWindowsLaunchParent(ownerRoot);
 await assertWindowsLaunchPrivacy([ownerRoot]);
 const staging=await mkdtemp(join(ownerRoot,vaultMemory?'vault-memory-check-incoming-':'attention-check-incoming-'));
 await assertWindowsLaunchPrivacy([staging]);
 const copied:string[]=[];
 const directoriesCreated=new Set<string>();
 async function publish(kind:'check-support'|'check-dependencies',entries:typeof dependencies,review:ReturnType<typeof inventory>){
  const source=join(staging,kind);
  await mkdir(source);
  directoriesCreated.add(source);
  for(const entry of entries){
   let parent=source;
   for(const segment of entry.path.split('/').slice(0,-1)){
    parent=join(parent,segment);
    if(!directoriesCreated.has(parent)){await mkdir(parent);directoriesCreated.add(parent);}
   }
   const destination=join(source,...entry.path.split('/'));
   if(!within(source,destination)||stamp(await statFile(entry.source))!==entry.stamp)throw refused();
   await copyFile(entry.source,destination,constants.COPYFILE_EXCL);
   copied.push(destination);
  }
  const result=await publishDevelopmentCheckBundle(source,{kind,files:review.files},{
   ownerRoot,authorize:async candidate=>candidate.reference===review.reference&&digest===reviewedDigest
  });
  return result.reference;
 }
 const supportRef=await publish('check-support',support,body.support);
 const dependencyRef=await publish('check-dependencies',dependencies,body.dependencies);
 for(const path of copied)await unlink(path);
 for(const path of [...directoriesCreated].reverse())await rmdir(path);
 await rmdir(staging);
 console.log(JSON.stringify({inventoryDigest:digest,supportRef,dependencyRef,registrationCreated:false,checkStarted:false}));
}

try{await main();}catch(error){console.error(error instanceof Error&&error.message.startsWith('Installed inventory changed')?error.message:refused().message);process.exitCode=1;}
