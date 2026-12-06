import {randomUUID} from 'node:crypto';
import {constants,type BigIntStats} from 'node:fs';
import {link,lstat,mkdir,open,realpath,unlink} from 'node:fs/promises';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {hostedOffice} from './connection.ts';
import {prepareDevelopmentCheck,registerDevelopmentCheck} from './development-checks.ts';
import {ownerDirectory} from './local-owner.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy} from './windows-launch-privacy.ts';

type Options=Parameters<typeof registerDevelopmentCheck>[2]&{ownerRoot?:string};
type Registration=Awaited<ReturnType<typeof registerDevelopmentCheck>>;
const refused=()=>Error('Check registration unavailable. Verify the exact candidate, current approval and private receipt.');
const stamp=(s:BigIntStats)=>[s.dev,s.ino,s.nlink,s.size,s.ctimeNs,s.mtimeNs].join(':');
const missing=(error:unknown)=>(error as NodeJS.ErrnoException).code==='ENOENT';

async function storage(options:Options,create=false){
 const owner=options.ownerRoot??dirname(ownerDirectory());
 if(hostedOffice()||!isAbsolute(owner)||resolve(owner)!==owner||owner.startsWith('\\\\'))throw refused();
 const directory=join(owner,'check-registrations');
 const part=relative(process.cwd(),directory);
 if(!isAbsolute(part)&&part!=='..'&&!part.startsWith('..'+sep))throw refused();
 await assertWindowsLaunchParent(owner);
 await assertWindowsLaunchPrivacy([owner]);
 if(create){
  try{await mkdir(directory,{mode:0o700});}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
 }
 const info=await lstat(directory);
 if(!info.isDirectory()||info.isSymbolicLink()||(await realpath(directory)).toLowerCase()!==directory.toLowerCase())throw refused();
 await assertWindowsLaunchPrivacy([directory]);
 return directory;
}

async function verifyReceipt(path:string,expected:Buffer){
 const before=await lstat(path,{bigint:true});
 if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1n||before.ino===0n||before.size!==BigInt(expected.length))throw refused();
 await assertWindowsLaunchPrivacy([path]);
 const handle=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{
  if(stamp(await handle.stat({bigint:true}))!==stamp(before))throw refused();
  const bytes=Buffer.alloc(expected.length);
  let offset=0;
  while(offset<bytes.length){
   const {bytesRead}=await handle.read(bytes,offset,bytes.length-offset,offset);
   if(!bytesRead)throw refused();
   offset+=bytesRead;
  }
  if(!bytes.equals(expected)||stamp(await handle.stat({bigint:true}))!==stamp(before)||stamp(await lstat(path,{bigint:true}))!==stamp(before))throw refused();
 }finally{await handle.close();}
}

function serialize(record:Registration){
 const bytes=Buffer.from(JSON.stringify(record));
 if(bytes.length>65536)throw refused();
 return bytes;
}

/** Save only a revalidated controller receipt. An existing receipt is never overwritten. */
export async function persistDevelopmentCheckRegistration(input:unknown,reviewedDigest:string,options:Options){
 try{
  const selected=structuredClone(input);
  const record=await registerDevelopmentCheck(selected,reviewedDigest,options);
  const directory=await storage(options,true);
  const path=join(directory,record.review.digest+'.json'),bytes=serialize(record);
  try{await verifyReceipt(path,bytes);}catch(error){
   if(!missing(error))throw error;
   const stage=join(directory,'staging-'+randomUUID()+'.tmp');
   const file=await open(stage,'wx',0o600);
   try{await file.writeFile(bytes);await file.sync();}finally{await file.close();}
   try{
    await verifyReceipt(stage,bytes);
    if(await options.authorize(structuredClone(record.review))!==true)throw refused();
    try{await link(stage,path);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
   }finally{await unlink(stage);}
   await verifyReceipt(path,bytes);
  }
  if(await options.authorize(structuredClone(record.review))!==true)throw refused();
  return record;
 }catch{throw refused();}
}

/** Rebuild current pins and check the private receipt. Reading never mints a new registration. */
export async function readDevelopmentCheckRegistration(input:unknown,reference:string,options:Options){
 try{
  const review=await prepareDevelopmentCheck(input,options);
  if(reference!=='check-registration:'+review.digest||await options.authorize(structuredClone(review))!==true)throw refused();
  const record={review,reference,runnable:false as const};
  const directory=await storage(options);
  await verifyReceipt(join(directory,review.digest+'.json'),serialize(record));
  if(await options.authorize(structuredClone(review))!==true)throw refused();
  return record;
 }catch{throw refused();}
}
