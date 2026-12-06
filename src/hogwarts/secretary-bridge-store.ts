import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CommandReceipt, SecretaryCommand, SecretaryCommandFailure, type SecretaryCommandPayload, type SecretaryReceipt } from './command-contracts.ts';
import { manilaDay, type SecretarySnapshot } from './contracts.ts';
import { isQuietHoursManila } from './quiet-hours.ts';

type CommandStatus = 'sending'|'queued'|'complete'|'rejected'|'review';
type Failure = {error:string;status:number;code:string};
type CommandRow = {key:string;digest:string;body:string;state:CommandStatus;attempt:number;until:number;result:string|null};
type Connection = {last_contact:number|null;outage:number|null;epoch:number;count:number|null;summary_day:string|null;
  window_start:number|null;window_end:number|null};
const empty:Connection = {last_contact:null,outage:null,epoch:0,count:null,summary_day:null,window_start:null,window_end:null};
const iso = (value:number|null) => value===null?null:new Date(value).toISOString();
const hash = (value:string) => createHash('sha256').update(value).digest('hex');
const review = () => new SecretaryCommandFailure('Secretary needs owner review before retrying this command.',409);
// Keep reconnect reads bounded. Secretary retains the full reminder history.
const catchupDays = (start:number,end:number) => Array.from({length:7},(_,offset)=>manilaDay(new Date(end-offset*86_400_000)))
  .filter(day=>day>=manilaDay(new Date(start)));

export function createSecretaryBridgeStore(directory = join(process.cwd(),'data','hogwarts-secretary-bridge'), now = Date.now) {
  const transaction = <T>(operation:(db:DatabaseSync)=>T) => {
    mkdirSync(directory,{recursive:true,mode:0o700});
    const db = new DatabaseSync(join(directory,'bridge.sqlite'));
    try {
      db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=1000; BEGIN IMMEDIATE;');
      db.exec(`CREATE TABLE IF NOT EXISTS commands(key TEXT PRIMARY KEY,digest TEXT NOT NULL,body TEXT NOT NULL,
        state TEXT NOT NULL,attempt INTEGER NOT NULL,until INTEGER NOT NULL,result TEXT);
        CREATE TABLE IF NOT EXISTS connection(id INTEGER PRIMARY KEY CHECK(id=1),last_contact INTEGER,outage INTEGER,
        epoch INTEGER NOT NULL,count INTEGER,summary_day TEXT,window_start INTEGER,window_end INTEGER)`);
      const result = operation(db);
      db.exec('COMMIT');
      return result;
    } finally { db.close(); }
  };
  const connection = (db:DatabaseSync) => (db.prepare('SELECT * FROM connection WHERE id=1').get() as Connection|undefined) ?? {...empty};
  function writeConnection(db:DatabaseSync,value:Connection) {
    db.prepare(`INSERT INTO connection VALUES(1,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET last_contact=excluded.last_contact,outage=excluded.outage,
      epoch=excluded.epoch,count=excluded.count,summary_day=excluded.summary_day,
      window_start=excluded.window_start,window_end=excluded.window_end`)
      .run(value.last_contact,value.outage,value.epoch,value.count,value.summary_day,value.window_start,value.window_end);
  }
  const lookup = (db:DatabaseSync,key:string) => db.prepare('SELECT * FROM commands WHERE key=?').get(key) as CommandRow|undefined;
  function status(db:DatabaseSync) {
    const state = connection(db);
    const pending = (db.prepare("SELECT key,body,state,until FROM commands WHERE state IN ('sending','queued','review') ORDER BY rowid LIMIT 32").all() as Pick<CommandRow,'key'|'body'|'state'|'until'>[])
      .map(row=>{
        const command=SecretaryCommand.parse(JSON.parse(row.body));
        return {key:row.key,action:command.action,date:command.date,channel:'channel' in command?command.channel:null,
          state:row.state==='review'?'review' as const:row.state==='sending'&&row.until>now()?'sending' as const:'queued' as const};
      });
    return {lastContact:iso(state.last_contact),outageSince:iso(state.outage),pending,
      catchup:state.epoch===0?null:state.summary_day && state.count!==null && state.count>0
        ? {id:`secretary-reconnect-${state.epoch}`,count:state.count,date:state.summary_day} : null,
      catchupDeferred:state.epoch>0&&state.count===null&&isQuietHoursManila(new Date(now()))};
  }

  async function command(payload:SecretaryCommandPayload|undefined,key:string,
    execute:(input:SecretaryCommandPayload,key:string)=>Promise<unknown>,authorize:()=>Promise<boolean>,
    gate?:(input:SecretaryCommandPayload)=>void):Promise<SecretaryReceipt> {
    const claim = transaction(db=>{
      const previous = lookup(db,key);
      const encoded = payload ? JSON.stringify(SecretaryCommand.parse(payload)) : undefined;
      if (previous && hash(previous.body)!==previous.digest) throw review();
      if (previous && encoded && previous.digest!==hash(encoded)) {
        throw new SecretaryCommandFailure('This request key belongs to a different command.',409,'KEY_CONFLICT');
      }
      if (!previous && !encoded) throw new SecretaryCommandFailure('The saved bridge command was not found.',404,'NOT_FOUND');
      if (previous?.state==='complete') return {receipt:{...CommandReceipt.parse(JSON.parse(previous.result!)),replayed:true}};
      if (previous?.state==='rejected') {
        const failure=JSON.parse(previous.result!) as Failure;
        throw new SecretaryCommandFailure(failure.error,failure.status,failure.code);
      }
      if (previous?.state==='review') throw review();
      const at=now();
      if (previous?.state==='sending'&&previous.until>at) throw new SecretaryCommandFailure('This command is already in progress.',409,'IN_PROGRESS');
      if (!previous) {
        const duplicate=db.prepare("SELECT key FROM commands WHERE digest=? AND state IN ('sending','queued','review')").get(hash(encoded!));
        if(duplicate) throw new SecretaryCommandFailure('Resume the existing command from the bridge outbox.',409,'RESUME_REQUIRED');
        const size=db.prepare("SELECT count(*) AS count FROM commands WHERE state IN ('sending','queued','review')").get();
        if(Number(size?.count)>=32) throw new SecretaryCommandFailure('Review the pending bridge commands before adding another.',409,'OUTBOX_FULL');
      }
      const body=previous?.body??encoded!;
      gate?.(SecretaryCommand.parse(JSON.parse(body)));
      const attempt=(previous?.attempt??0)+1;
      db.prepare(`INSERT INTO commands VALUES(?,?,?,'sending',?,?,NULL)
        ON CONFLICT(key) DO UPDATE SET state='sending',attempt=excluded.attempt,until=excluded.until`).run(key,hash(body),body,attempt,at+60_000);
      return {body,attempt};
    });
    if (claim.receipt) return claim.receipt;
    const save = (state:CommandStatus,result:SecretaryReceipt|Failure|null) => transaction(db=>{
      db.prepare('UPDATE commands SET state=?,result=?,until=0 WHERE key=? AND attempt=?')
        .run(state,result?JSON.stringify(result):null,key,claim.attempt);
    });
    try {
      if (!await authorize()) throw new SecretaryCommandFailure('Reconnect the local owner session to resume this command.',401,'OWNER_REQUIRED');
      const sent=SecretaryCommand.parse(JSON.parse(claim.body));
      const receipt=CommandReceipt.parse(await execute(sent,key));
      if (receipt.action!==sent.action || receipt.date!==(sent.action==='rebuild_plan'?sent.targetDate:sent.date) ||
        (sent.action!=='rebuild_plan'&&(!('channel' in receipt)||receipt.channel!==sent.channel||receipt.planId!==sent.planId))) throw review();
      save('complete',receipt);
      return receipt;
    } catch (error) {
      const failure=error instanceof SecretaryCommandFailure?error:review();
      if (failure.code==='TRANSPORT_RETRY' || failure.code==='OWNER_REQUIRED' || failure.code==='SCOPE_REQUIRED') {
        save('queued',null);
        throw failure;
      }
      if (failure.code==='COMMAND_UNCERTAIN') save('review',null);
      else save('rejected',{error:failure.message,status:failure.status,code:failure.code});
      throw failure;
    }
  }

  return {
    command,
    status:()=>transaction(status),
    disconnected:()=>transaction(db=>{
      const state=connection(db);
      if (state.outage===null) writeConnection(db,{...state,outage:now()});
      return status(db);
    }),
    catchupDates:()=>transaction(db=>{
      const state=connection(db),at=now();
      const pendingStart=state.count===null?state.window_start:null;
      const start=pendingStart??state.outage;
      const end=state.outage!==null?at:state.window_end;
      return start===null||end===null||isQuietHoursManila(new Date(at))?[]:catchupDays(start,end);
    }),
    contacted:(snapshot:SecretarySnapshot,extra:readonly SecretarySnapshot[]=[])=>transaction(db=>{
      const state=connection(db),at=now(),date=manilaDay(new Date(at));
      state.last_contact=at;
      if (state.outage!==null) {
        if (state.window_start===null || state.count!==null) {
          state.epoch++;
          state.window_start=state.outage;
        }
        state.window_end=at;
        state.outage=null;
        state.count=null;
        state.summary_day=null;
      }
      if (state.window_start!==null && state.window_end!==null && state.count===null && !isQuietHoursManila(new Date(at))) {
        const start=state.window_start,end=state.window_end;
        const days=catchupDays(start,end);
        const snapshots=new Map([snapshot,...extra].map(candidate=>[candidate.date,candidate]));
        const eligible=days.map(day=>{
          const candidate=snapshots.get(day);
          if (!candidate || candidate.secretaryInstanceId!==snapshot.secretaryInstanceId ||
              !candidate.vaultMatchesConfiguredOffice || !candidate.remindersReconciledThrough) return null;
          const reconciled=Date.parse(candidate.remindersReconciledThrough);
          if (!(reconciled>=end && reconciled<=Date.parse(candidate.observedAt))) return null;
          const current=new Map(candidate.plan?.tasks.filter(task=>task.placement==='scheduled').map(task=>[task.id,task]));
          const reminders=candidate.plan?.reminders.filter(reminder=>{
            const task=current.get(reminder.taskId);
            const due=Date.parse(`${day}T${reminder.start??''}:00+08:00`);
            return task&&task.start===reminder.start&&task.end===reminder.end&&due>=start&&due<=end;
          })??[];
          if (reminders.some(reminder=>reminder.state==='pending'||reminder.state==='sending')) return null;
          return new Set(reminders.filter(reminder=>reminder.state==='missed').map(reminder=>reminder.taskId)).size;
        });
        if (eligible.every(count=>count!==null)) {
          state.count=eligible.reduce((sum,count)=>sum+count,0);
          state.summary_day=date;
        }
      }
      writeConnection(db,state);
      return status(db);
    }),
  };
}
