import {createHash,randomBytes} from 'node:crypto';
import {constants,closeSync,fstatSync,lstatSync,openSync,readSync,realpathSync,type Stats} from 'node:fs';
import {dirname,isAbsolute,join,resolve} from 'node:path';
import {z} from 'zod';
import {RunStart,type RunStartRecord} from './runtime-protocol.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import {LaunchRegistryCommand,openCodexLaunchRegistry} from './codex-launch-registry.ts';
import {ownerDirectory as defaultOwnerDirectory,trustedLocal} from './local-owner.ts';
import {type reviewCodexLaunch} from './codex-launch.ts';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy} from './windows-launch-privacy.ts';

type Review=Awaited<ReturnType<typeof reviewCodexLaunch>>;
type Command=z.infer<typeof LaunchRegistryCommand>;
type OwnerCommand=Exclude<Command,{action:'record_probe'}>;
const refused=()=>Error('Launch operator refused: current owner session, exact preview or current evidence is unavailable.');
const confirmation=z.object({previewId:z.string().regex(/^[a-f0-9]{48}$/),commandDigest:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
const approval=confirmation.extend({credentialStaging:z.literal(true)});
const stamp=(s:Stats)=>[s.dev,s.ino,s.nlink,s.size,s.mtimeMs,s.ctimeMs].join(':');

/** Local owner cookie authentication rechecked synchronously in the registry's transaction.
 * Read exactly the bounded regular hashed session file; neither token nor contents leave this seam. */
function owner(request:Request,directory:string,clock:number,mutation:boolean){
 if(!trustedLocal(request,mutation)||!isAbsolute(directory)||resolve(directory)!==directory||directory.startsWith('\\\\'))throw refused();
 const cookies=request.headers.get('cookie')?.split(';').map(s=>s.trim()).filter(s=>s.startsWith('bej_hogwarts='));
 if(cookies?.length!==1)throw refused();const token=cookies[0].slice(13);if(!/^[\w-]{43}$/.test(token))throw refused();
 const ancestry:string[]=[];let cursor=directory;for(;;){const s=lstatSync(cursor);if(!s.isDirectory()||s.isSymbolicLink())throw refused();ancestry.push([cursor,s.dev,s.ino].join(':'));const parent=dirname(cursor);if(parent===cursor)break;cursor=parent;}
 if(realpathSync(directory).toLowerCase()!==directory.toLowerCase())throw refused();
 const session=createHash('sha256').update(token).digest('hex'),path=join(directory,`session-${session}.json`),before=lstatSync(path);
 if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1||before.ino===0||before.size<1||before.size>1024)throw refused();
 const fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{
  if(stamp(fstatSync(fd))!==stamp(before))throw refused();const bytes=Buffer.alloc(before.size);let offset=0;
  while(offset<bytes.length){const n=readSync(fd,bytes,offset,bytes.length-offset,offset);if(!n)throw refused();offset+=n;}
  if(stamp(fstatSync(fd))!==stamp(before)||stamp(lstatSync(path))!==stamp(before))throw refused();
  const value=z.object({expires:z.number().finite()}).strict().parse(JSON.parse(bytes.toString('utf8')));if(value.expires<=clock)throw refused();
  return {session,path,expires:value.expires,identity:ledgerDigest({ancestry,path,file:stamp(before),content:createHash('sha256').update(bytes).digest('hex')})};
 }finally{closeSync(fd);}
}

async function privateOwner(request:Request,directory:string,clock:()=>number,mutation:boolean){
 const before=owner(request,directory,clock(),mutation);
 await assertWindowsLaunchParent(directory);
 await assertWindowsLaunchPrivacy([directory,before.path]);
 const after=owner(request,directory,clock(),mutation);if(after.identity!==before.identity)throw refused();return after;
}
/** Read-only local review authentication; never creates or migrates owner storage. */
export async function privateLaunchOwnerAccess(request:Request,options:{directory?:string;now?:()=>Date}={}){
 try{await privateOwner(request,options.directory??defaultOwnerDirectory(),()=>{const value=(options.now?.()??new Date()).getTime();if(!Number.isFinite(value))throw refused();return value;},false);return true;}catch{return false;}
}

export async function privateLaunchOwnerIdentity(request:Request,directory:string,now:()=>Date,mutation:boolean){
 return (await privateOwner(request,directory,()=>now().getTime(),mutation)).identity;
}

/** Controller-owned context only: no execution method, routes, probe recording or store creation.
 * Previews are private and short-lived. Restart discards them; create a fresh authenticated preview
 * from the persistent journal to review/revoke an existing registration after recovery.
 * Existing owner storage must already have private NTFS ACLs and trusted ancestry. This controller
 * verifies that live setup prerequisite; it never migrates owner storage or changes its permissions. */
export function createCodexLaunchOperator(options:{run:RunStartRecord;registryDirectory:string;review:()=>Promise<Review>;ownerDirectory?:string;now?:()=>Date}){
 const run=RunStart.parse(structuredClone(options.run)),directory=options.registryDirectory,ownerPath=options.ownerDirectory??defaultOwnerDirectory(),review=options.review,now=options.now??(()=>new Date());
 type Preview={session:string;expires:number;command:OwnerCommand;digest:string;review:Review};
 const previews=new Map<string,Preview>();
 const clock=()=>{const n=now().getTime();if(!Number.isFinite(n))throw refused();return n;};
 const authenticate=(request:Request,mutation:boolean)=>owner(request,ownerPath,clock(),mutation);
 const verifiedOwner=(request:Request,mutation:boolean)=>privateOwner(request,ownerPath,clock,mutation);
 const freshReview=async()=>{
  const current=structuredClone(await review());if(ledgerDigest(current.manifest)!==current.digest||current.manifest.runDigest!==ledgerDigest(run))throw refused();return current;
 };
 const prune=()=>{const time=clock();for(const [id,p] of previews)if(p.expires<=time)previews.delete(id);};
 const mutate=async(request:Request,input:unknown,action:OwnerCommand['action'])=>{try{
  const parsed=(action==='approve_launch'?approval:confirmation).parse(input),session=authenticate(request,true);prune();const p=previews.get(parsed.previewId);
  if(!p||p.session!==session.session||p.digest!==parsed.commandDigest||p.command.action!==action)throw refused();
  let proof:Awaited<ReturnType<typeof verifiedOwner>>|undefined;
  const registry=await openCodexLaunchRegistry({directory,now,authorizeMutation:command=>{
   try{const current=authenticate(request,true);return !!proof&&command.action===action&&ledgerDigest(command)===p.digest&&clock()<p.expires&&current.session===p.session&&current.identity===proof.identity;}catch{return false;}
  }});
  const stored=registry.read().approvals.find(a=>a.registrationId===p.command.registrationId);
  if(stored&&(ledgerDigest(stored.run)!==ledgerDigest(run)||stored.review.digest!==p.review.digest))throw refused();
  if(p.command.action==='revoke_launch'){
   // Withdrawal remains available after launch, source changes or expired probe evidence.
   if(!stored)throw refused();
  }else if(stored){
   // Exact journal retries report current status; they never stage credentials or regrant.
   if(stored.probeRef!==p.command.probeRef||stored.expiresAt!==p.command.expiresAt||ledgerDigest(stored.review)!==ledgerDigest(p.command.review))throw refused();
  }else{
   const current=await freshReview();if(current.digest!==p.review.digest)throw refused();
  }
  proof=await verifiedOwner(request,true);if(proof.identity!==session.identity)throw refused();
  // Registry enforces exact revision/probe binding and returns current state on exact retry.
  const result=registry.change(p.command),registration=result.state.approvals.find(a=>a.registrationId===p.command.registrationId);
  if(!registration||ledgerDigest(registration.run)!==ledgerDigest(run))throw refused();
  return structuredClone({replayed:result.replayed,revision:result.state.revision,registration});
 }catch{throw refused();}};
 return {
  async preview(request:Request){try{
   const session=authenticate(request,false),registry=await openCodexLaunchRegistry({directory,now}),state=registry.read();
   const existing=state.approvals.find(a=>a.run.runId===run.runId);
   if(existing&&ledgerDigest(existing.run)!==ledgerDigest(run))throw refused();
   const current=existing?structuredClone(existing.review):await freshReview(),time=clock();
   const after=await verifiedOwner(request,false);if(after.identity!==session.identity)throw refused();
   const probe=state.probes.filter(({probe:p})=>p.launchDigest===current.digest&&p.runDigest===ledgerDigest(run)&&p.executableDigest===current.manifest.executableDigest&&p.configurationDigest===current.manifest.configurationDigest&&p.profileRevision===run.profileRevision&&p.adapterDescriptorDigest===run.adapterDescriptorDigest&&p.ancestryDigest===current.manifest.ancestryDigest&&Date.parse(p.observedAt)<=time&&Date.parse(p.expiresAt)>time).at(-1);
   if(!existing&&!probe)throw refused();
   const command=LaunchRegistryCommand.parse(existing?{action:'revoke_launch',expectedRevision:state.revision,idempotencyKey:randomBytes(24).toString('hex'),registrationId:existing.registrationId}:{action:'approve_launch',expectedRevision:state.revision,idempotencyKey:randomBytes(24).toString('hex'),registrationId:randomBytes(24).toString('hex'),run,review:current,probeRef:probe!.reference,credentialStaging:true,expiresAt:new Date(Math.min(Date.parse(probe!.probe.expiresAt),time+1800000)).toISOString()}) as OwnerCommand;
   const expires=Math.min(time+60000,after.expires,existing?Infinity:Date.parse(probe!.probe.expiresAt));
   prune();if(previews.size>=64)throw refused();const previewId=randomBytes(24).toString('hex'),digest=ledgerDigest(command);
   previews.set(previewId,{session:session.session,expires,command:structuredClone(command),digest,review:current});
   return structuredClone({previewId,action:command.action,commandDigest:digest,command,review:current,expiresAt:new Date(expires).toISOString(),...(existing?{registration:existing}:{})});
  }catch{throw refused();}},
  approve:(request:Request,input:unknown)=>mutate(request,input,'approve_launch'),
  revoke:(request:Request,input:unknown)=>mutate(request,input,'revoke_launch')
 };
}
