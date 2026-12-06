import { randomBytes } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { bytes, safeDirectory, stat } from './execution-migration-state.ts';
import { projectDirectory, withProjectWriteLock } from './projects.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';
import { ProjectError } from './project-contracts.ts';

const Action = z.enum(['pause', 'resume']);
type Action = z.infer<typeof Action>;
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const cardId = z.string().regex(/^[a-f0-9]{32}$/);
const Decision = z.enum(['approve','deny']);
const Record = z.object({ version: z.literal(1), revision: z.number().int().positive().safe(), action: Action,
  previousDigest: hash.nullable(), requestDigest: hash, at: z.iso.datetime(),
  card: z.object({id:cardId,digest:hash,decision:Decision}).strict().optional() }).strict();
type Control = { revision: number; state: 'open' | 'paused'; digest: string | null };
const initial: Control = { revision: 0, state: 'open', digest: null };
const name = (sequence: number) => String(sequence).padStart(12, '0') + '.json';
const folder = (directory: string) => join(resolve(directory), 'worker-admission');
const cardsFolder = (directory:string)=>join(resolve(directory),'worker-admission-cards');
const Card = z.object({version:z.literal(1),id:cardId,action:Action,revision:z.number().int().nonnegative().safe(),
  payloadDigest:hash,digest:hash,expiresAt:z.iso.datetime(),ownerUrgent:z.boolean()}).strict();
type AdmissionCard=z.infer<typeof Card>;

function preview(control: Control, action: Action) {
  const next: Control['state'] = action === 'pause' ? 'paused' : 'open';
  if (control.state === next) throw Error(`Worker admission is already ${next}.`);
  const body = { version: 1 as const, action, expectedRevision: control.revision,
    previousDigest: control.digest, nextState: next };
  return { ...body, digest: ledgerDigest(body) };
}

function load(directory: string) {
  const store = folder(directory);
  let control = initial;
  const records: z.infer<typeof Record>[] = [];
  try {
    safeDirectory(store);
    if (!stat(store)) return { control, records };
    const names = readdirSync(store).filter(file => !/^pending-[a-f0-9]{24}\.tmp$/.test(file)).sort();
    for (const file of names) {
      const revision = control.revision + 1;
      if (file !== name(revision)) throw Error('Unexpected worker admission record.');
      const entry = Record.parse(JSON.parse(bytes(join(store, file), 4096).toString('utf8')));
      const reviewed = preview(control, entry.action);
      if (entry.revision !== revision || entry.previousDigest !== control.digest || entry.requestDigest !== reviewed.digest) {
        throw Error('Worker admission record does not match its predecessor.');
      }
      control = { revision, state: entry.card?.decision==='deny'?control.state:reviewed.nextState, digest: ledgerDigest(entry) };
      records.push(entry);
    }
  } catch {
    throw Error('Worker admission control is unavailable. Review the local control records.');
  }
  return { control, records };
}

export function readWorkerAdmission(directory = projectDirectory()) {
  if (hostedOffice()) throw Error('Worker admission control is available on the local laptop only.');
  return load(directory).control;
}

export function observeWorkerAdmission(directory = projectDirectory()) {
  try {
    const { state, revision } = readWorkerAdmission(directory);
    return { state, revision };
  } catch {
    return { state: 'unavailable', revision: null } as const;
  }
}

export function reviewWorkerAdmission(action: unknown, directory = projectDirectory()) {
  return preview(readWorkerAdmission(directory), Action.parse(action));
}

async function publish(store:string,target:string,value:unknown){
  await mkdir(store,{recursive:true,mode:0o700});
  safeDirectory(store);
  const temp=join(store,`pending-${randomBytes(12).toString('hex')}.tmp`);
  const file=await open(temp,'wx',0o600);
  try{
    try{await file.writeFile(JSON.stringify(value));await file.sync();}finally{await file.close();}
    await rename(temp,join(store,target));
  }finally{await unlink(temp).catch(()=>{});}
}

function loadCard(directory:string,id:string):AdmissionCard{
  const store=cardsFolder(directory);
  safeDirectory(store);
  const path=join(store,cardId.parse(id)+'.json');
  if(!stat(path))throw new ProjectError('Approval card was not found.',404);
  const card=Card.parse(JSON.parse(bytes(path,4096).toString('utf8')));
  const {digest,...body}=card;
  if(card.id!==id||digest!==ledgerDigest(body))throw new ProjectError('Approval card changed. Review it again.');
  return card;
}

export function readAdmissionCards(directory=projectDirectory(),now=new Date()){
  const store=cardsFolder(directory);
  safeDirectory(store);
  const {control,records}=load(directory);
  if(!stat(store))return [];
  const names=readdirSync(store).filter(value=>/^[a-f0-9]{32}\.json$/.test(value));
  if(names.length>1024)throw new ProjectError('Admission approval history capacity reached.');
  const decisions=new Map(records.flatMap(record=>record.card?[[record.card.id,record.card.decision] as const]:[]));
  return names.map(name=>{
    const card=loadCard(directory,name.slice(0,-5));
    const status=decisions.get(card.id)??(card.revision!==control.revision?'stale':Date.parse(card.expiresAt)<=now.getTime()?'expired':'pending');
    return {...card,status} as const;
  }).sort((a,b)=>b.expiresAt.localeCompare(a.expiresAt));
}

export async function issueAdmissionCard(action:unknown,ownerUrgent:boolean,{directory=projectDirectory(),now=()=>new Date(),authorize}:{
  directory?:string;now?:()=>Date;authorize:()=>Promise<boolean>;
}){
  const operation=Action.parse(action);
  if(hostedOffice())throw new ProjectError('Worker admission approval is local only.',403);
  return withProjectWriteLock(directory,async()=>{
    if(!await authorize())throw new ProjectError('Reconnect your owner session.',403);
    const at=now();
    const reviewed=reviewWorkerAdmission(operation,directory);
    const existing=readAdmissionCards(directory,at);
    const same=existing.find(card=>card.status==='pending'&&card.payloadDigest===reviewed.digest&&card.ownerUrgent===ownerUrgent);
    if(same)return same;
    if(existing.length>=1024)throw new ProjectError('Admission approval history capacity reached.');
    const body={version:1 as const,id:randomBytes(16).toString('hex'),action:operation,revision:reviewed.expectedRevision,
      payloadDigest:reviewed.digest,expiresAt:new Date(at.getTime()+5*60_000).toISOString(),ownerUrgent};
    const card=Card.parse({...body,digest:ledgerDigest(body)});
    await publish(cardsFolder(directory),card.id+'.json',card);
    return {...card,status:'pending' as const};
  },2000);
}

export async function decideAdmissionCard(input:{id:string;digest?:string;decision:'approve'|'deny'},
  {directory=projectDirectory(),now=()=>new Date(),authorize}:{
    directory?:string;now?:()=>Date;authorize:()=>Promise<boolean>;
  }){
  if(hostedOffice())throw new ProjectError('Worker admission approval is local only.',403);
  const decision=Decision.parse(input.decision);
  return withProjectWriteLock(directory,async()=>{
    if(!await authorize())throw new ProjectError('Reconnect your owner session.',403);
    const card=loadCard(directory,input.id);
    const {control,records}=load(directory);
    const at=now();
    if((input.digest!==undefined&&input.digest!==card.digest)||records.some(record=>record.card?.id===card.id)||
      card.revision!==control.revision||Date.parse(card.expiresAt)<=at.getTime()){
      throw new ProjectError('This approval is stale, expired, or already consumed.');
    }
    const reviewed=preview(control,card.action);
    if(reviewed.digest!==card.payloadDigest)throw new ProjectError('The admission transition changed.');
    const revision=control.revision+1;
    const entry=Record.parse({version:1,revision,action:card.action,previousDigest:control.digest,requestDigest:reviewed.digest,
      at:at.toISOString(),card:{id:card.id,digest:card.digest,decision}});
    await publish(folder(directory),name(revision),entry);
    return {decision,revision,state:decision==='approve'?reviewed.nextState:control.state};
  },2000);
}

export async function applyWorkerAdmission(action: unknown, reviewedDigest: unknown,
  { directory = projectDirectory(), now = () => new Date() }: { directory?: string; now?: () => Date } = {}) {
  if (hostedOffice()) throw Error('Worker admission control is available on the local laptop only.');
  const operation = Action.parse(action);
  const digest = hash.parse(reviewedDigest);
  safeDirectory(folder(directory));
  return withProjectWriteLock(directory, async () => {
    const { control, records } = load(directory);
    if (records.some(entry => !entry.card&&entry.action === operation && entry.requestDigest === digest)) return { ...control, replayed: true };
    const reviewed = preview(control, operation);
    if (reviewed.digest !== digest) throw Error('Worker admission changed. Review the current transition.');
    const revision = control.revision + 1;
    const entry = Record.parse({ version: 1, revision, action: operation, previousDigest: control.digest,
      requestDigest: digest, at: now().toISOString() });
    await publish(folder(directory),name(revision),entry);
    return { ...load(directory).control, replayed: false };
  });
}
