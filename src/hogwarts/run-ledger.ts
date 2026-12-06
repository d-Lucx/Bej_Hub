import {lstatSync,mkdirSync,openSync,closeSync,readdirSync} from 'node:fs';
import {dirname,join,parse,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {assertExecutionMigration} from './execution-migration-state.ts';
import {assertPatchProposalScope,applyRunLedgerCommand,checkedRunLedger,emptyRunLedger,ledgerDigest,RunLedgerCommand,RunLedgerError,type LedgerCommand,type LedgerState} from './run-ledger-contracts.ts';

type ReadOptions={directory?:string};
type ChangeOptions=ReadOptions&{authorize:(command:LedgerCommand,state:LedgerState)=>boolean;now?:()=>Date};
export const runLedgerDirectory=()=>join(process.cwd(),'data','hogwarts-execution','ledger');
const maxBytes=64*1024*1024;
const storageError=()=>new RunLedgerError('Run ledger storage is unavailable or inconsistent; explicit recovery is required.');
function stat(path:string){try{return lstatSync(path);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw error;}}
function directories(path:string){
 const root=parse(path).root;let cursor=root;
 for(const part of path.slice(root.length).split(/[\\/]/).filter(Boolean)){
  cursor=join(cursor,part);const s=stat(cursor);
  if(s&&(s.isSymbolicLink()||!s.isDirectory()))throw storageError();
 }
}
function files(directory:string){
 directories(directory);
 for(const name of ['ledger.sqlite','ledger.sqlite-wal','ledger.sqlite-shm','ledger.sqlite-journal']){
  const s=stat(join(directory,name));if(s&&(s.isSymbolicLink()||!s.isFile()||s.nlink!==1||s.ino===0||s.size>maxBytes))throw storageError();
 }
}
function legacy(directory:string){
 if(stat(join(dirname(directory),'migration.pending.json'))||stat(join(dirname(directory),'migration.active.json')))assertExecutionMigration(dirname(directory));
 const path=join(dirname(directory),'attempts'),s=stat(path);
 if(s&&(s.isSymbolicLink()||!s.isDirectory()||readdirSync(path).length))throw new RunLedgerError('Legacy attempt evidence requires explicit reconciliation before ledger mutations.');
}
function authorize(options:ChangeOptions,command:LedgerCommand,state:LedgerState){
 if(typeof options.authorize!=='function'||options.authorize(structuredClone(command),structuredClone(state))!==true)throw new RunLedgerError('Synchronous controller authorization is required for every ledger mutation.');
}
function configure(db:DatabaseSync,write:boolean){
 db.exec('PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF;');
 if(write)db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
 const mode=db.prepare('PRAGMA journal_mode').get() as {journal_mode:string};
 if(mode.journal_mode!=='wal')throw storageError();
 if(write&&(db.prepare('PRAGMA synchronous').get() as {synchronous:number}).synchronous!==2)throw storageError();
}
function schema(db:DatabaseSync){
 db.exec(`CREATE TABLE ledger_state (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL, digest TEXT NOT NULL);
 CREATE TABLE ledger_commands (key TEXT PRIMARY KEY, digest TEXT NOT NULL, revision INTEGER NOT NULL UNIQUE);
 CREATE TABLE ledger_events (id TEXT PRIMARY KEY, payload TEXT NOT NULL); PRAGMA user_version=1;`);
}
/** Migration only: initialize zero authority. No parent, approval or run is invented. */
export function initializeEmptyRunLedger(directory:string){
 files(resolve(directory));mkdirSync(directory,{recursive:true,mode:0o700});files(resolve(directory));
 const path=join(directory,'ledger.sqlite'),fd=openSync(path,'wx',0o600);closeSync(fd);
 const db=new DatabaseSync(path);
 try{configure(db,true);db.exec('BEGIN IMMEDIATE');schema(db);const state=emptyRunLedger();db.prepare('INSERT INTO ledger_state(id,payload,digest) VALUES(1,?,?)').run(JSON.stringify(state),ledgerDigest(state));readState(db);db.exec('COMMIT');db.exec('PRAGMA wal_checkpoint(TRUNCATE)');}finally{db.close();}
}
function readState(db:DatabaseSync):LedgerState{
 if((db.prepare('PRAGMA user_version').get() as {user_version:number}).user_version!==1)throw storageError();
 const rows=db.prepare('SELECT payload,digest FROM ledger_state').all() as {payload:string;digest:string}[];
 if(rows.length!==1||Buffer.byteLength(rows[0].payload)>maxBytes)throw storageError();
 const state=checkedRunLedger(JSON.parse(rows[0].payload));
 if(ledgerDigest(state)!==rows[0].digest)throw storageError();
 const commands=db.prepare('SELECT key,digest,revision FROM ledger_commands ORDER BY revision').all() as {key:string;digest:string;revision:number}[];
 if(commands.length!==state.revision||commands.some((r,i)=>r.revision!==i+1||!/^[A-Za-z0-9_-]{12,128}$/.test(r.key)||!/^[a-f0-9]{64}$/.test(r.digest)))throw storageError();
 const events=db.prepare('SELECT id,payload FROM ledger_events').all() as {id:string;payload:string}[];
 const expected=new Map(state.outbox.map(e=>[e.id,JSON.stringify(e)]));
 if(events.length!==expected.size||events.some(e=>expected.get(e.id)!==e.payload))throw storageError();
 return state;
}
/** Read-only recovery view. An existing directory with missing/corrupt storage never becomes an empty budget. */
export async function readRunLedger(options:ReadOptions={}):Promise<LedgerState>{
 let db:DatabaseSync|undefined;
 try{
  const directory=resolve(options.directory??runLedgerDirectory());files(directory);
  if(!stat(directory)){legacy(directory);return emptyRunLedger();}
  if(!stat(join(directory,'ledger.sqlite')))throw storageError();
  db=new DatabaseSync(join(directory,'ledger.sqlite'),{readOnly:true});configure(db,false);db.exec('BEGIN');const state=readState(db);db.exec('COMMIT');return state;
 }catch{throw storageError();}finally{db?.close();}
}
/** Controller-only transaction boundary. Caller holds worker → project locks; callbacks must not wait or perform external work. */
export async function changeRunLedger(input:unknown,options:ChangeOptions):Promise<{state:LedgerState;replayed:boolean}>{
 let db:DatabaseSync|undefined,transaction=false;
 try{
  const parsed=RunLedgerCommand.safeParse(input);if(!parsed.success)throw new RunLedgerError('Invalid run ledger command.');const command=parsed.data;
  const directory=resolve(options.directory??runLedgerDirectory());files(directory);legacy(directory);
  const fresh=!stat(directory),path=join(directory,'ledger.sqlite');
  if(fresh){
   authorize(options,command,emptyRunLedger());mkdirSync(directory,{recursive:true,mode:0o700});files(directory);
   // Exclusive creation avoids treating an existing or concurrently created database as a new budget.
   const fd=openSync(path,'wx',0o600);closeSync(fd);
  }else if(!stat(path))throw storageError();
  files(directory);db=new DatabaseSync(path);configure(db,true);db.exec('BEGIN IMMEDIATE');transaction=true;
  if(fresh){schema(db);const empty=emptyRunLedger();db.prepare('INSERT INTO ledger_state(id,payload,digest) VALUES(1,?,?)').run(JSON.stringify(empty),ledgerDigest(empty));}
  const previous=readState(db);authorize(options,command,previous);assertPatchProposalScope(previous,command);legacy(directory);files(directory);
  const digest=ledgerDigest(command),receipt=db.prepare('SELECT digest FROM ledger_commands WHERE key=?').get(command.idempotencyKey) as {digest:string}|undefined;
  if(receipt){
   if(receipt.digest!==digest)throw new RunLedgerError('This idempotency key was used for a different command.');
   db.exec('COMMIT');transaction=false;return {state:previous,replayed:true};
  }
  if(previous.revision>=16384)throw new RunLedgerError('Run ledger receipt capacity reached; explicit recovery is required.');
  const at=(options.now?.()??new Date()).toISOString(),result=applyRunLedgerCommand(previous,command,at);
  db.prepare('UPDATE ledger_state SET payload=?,digest=? WHERE id=1').run(JSON.stringify(result.state),ledgerDigest(result.state));
  db.prepare('INSERT INTO ledger_commands(key,digest,revision) VALUES(?,?,?)').run(command.idempotencyKey,digest,result.state.revision);
  if(result.event)db.prepare('INSERT INTO ledger_events(id,payload) VALUES(?,?)').run(result.event.id,JSON.stringify(result.event));
  if(command.action==='ack_event')db.prepare('UPDATE ledger_events SET payload=? WHERE id=?').run(JSON.stringify(result.state.outbox.find(e=>e.id===command.eventId)),command.eventId);
  readState(db);files(directory);legacy(directory);db.exec('COMMIT');transaction=false;
  return {state:result.state,replayed:false};
 }catch(error){
  if(transaction)try{db?.exec('ROLLBACK');}catch{/* Preserve the original safe failure. */}
  if(error instanceof RunLedgerError)throw error;throw storageError();
 }finally{db?.close();}
}
