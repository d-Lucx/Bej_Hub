import {closeSync,fsyncSync,mkdirSync,openSync,readdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {z} from 'zod';
import {initializeEmptyRunLedger} from './run-ledger.ts';
import {emptyRunLedger,ledgerDigest} from './run-ledger-contracts.ts';
import {assertExecutionMigration,bytes,fail,hash,legacyDigest,safeDirectory,stat} from './execution-migration-state.ts';
export {assertExecutionMigration} from './execution-migration-state.ts';

function publish(path:string,value:unknown){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,JSON.stringify(value));fsyncSync(fd);}finally{closeSync(fd);}}
const receipt=z.object({version:z.literal(1),approvalId:z.string().regex(/^[\w-]{12,128}$/),projectId:z.string().regex(/^[a-f0-9]{24}$/),taskId:z.string().regex(/^[a-f0-9]{24}$/),reservedAt:z.iso.datetime()}).strict();
type Entry={path:string;kind:'directory'|'file';digest:string;size:number};
function inventory(directory:string,ownLock=false){
 directory=resolve(directory);safeDirectory(directory);const entries:Entry[]=[];let total=0,attemptEntries=0;
 function walk(path:string,relative:string,depth:number){
  if(depth>4||entries.length>4096)throw fail();const s=stat(path);if(!s)return;
  if(s.isSymbolicLink())throw fail();
  if(s.isDirectory()){
   entries.push({path:relative,kind:'directory',digest:hash('directory'),size:0});
   for(const name of readdirSync(path).sort()){if(relative===''&&ownLock&&name==='worker.lock')continue;if(name==='worker.lock'&&relative==='')throw Error('The single worker is busy; migration must not stop it.');walk(join(path,name),relative?relative+'/'+name:name,depth+1);}
  }else{
   const data=bytes(path,64*1024*1024);total+=data.length;if(total>64*1024*1024)throw fail();
   if(relative.startsWith('attempts/')){try{if(!/^attempts\/[a-f0-9]{64}\.json$/.test(relative))throw fail();receipt.parse(JSON.parse(data.toString('utf8')));attemptEntries++;}catch{throw fail();}}
   entries.push({path:relative,kind:'file',digest:hash(data),size:data.length});
  }
 }
 walk(directory,'',0);
 // A missing root and an empty root are equivalent evidence. Root creation is not authority.
 const canonical=entries.filter(e=>e.path!=='');
 return {entries:canonical,digest:ledgerDigest(canonical),attemptEntries,totalBytes:total};
}
export function previewExecutionMigration(directory=join(process.cwd(),'data','hogwarts-execution')){
 const i=inventory(directory);return {version:1 as const,digest:i.digest,attemptEntries:i.attemptEntries,fileEntries:i.entries.filter(e=>e.kind==='file').length,totalBytes:i.totalBytes,activation:'empty-only; nonempty evidence requires offline reconciliation'};
}
/** Operator-only utility. Test checkpoint injection never comes from CLI/HTTP/model fields. */
export function applyExecutionMigration(options:{directory:string;reviewedDigest:string;checkpoint?:(stage:'backup_written'|'backup_verified'|'ledger_initialized')=>void}){
 const directory=resolve(options.directory);safeDirectory(directory);
 if(stat(join(directory,'migration.active.json'))){const active=assertExecutionMigration(directory);if(active.reviewedDigest!==options.reviewedDigest)throw Error('Reviewed inventory digest changed.');return {replayed:true,digest:active.reviewedDigest};}
 if(stat(join(directory,'migration.pending.json')))throw Error('Migration pending; explicit recovery is required.');
 const before=inventory(directory);if(before.digest!==options.reviewedDigest)throw Error('Reviewed inventory changed; preview and review again.');
 if(before.entries.some(e=>e.kind==='file')||before.entries.some(e=>!['attempts','ledger'].includes(e.path)))throw Error('Nonempty execution evidence requires offline reconciliation: preserve receipts and ledger bytes; map every consumed/unknown approval to its parent budget and trusted measured usage/policy; obtain a reviewed import plan. No activation or refund was performed.');
 mkdirSync(directory,{recursive:true,mode:0o700});safeDirectory(directory);const lock=join(directory,'worker.lock'),fd=openSync(lock,'wx',0o600);
 try{
  if(inventory(directory,true).digest!==before.digest)throw Error('Reviewed inventory changed; preview again.');
  publish(join(directory,'migration.pending.json'),{version:1,reviewedDigest:before.digest});
  const backupDirectory=join(directory,'migration-backup');mkdirSync(backupDirectory,{mode:0o700});safeDirectory(backupDirectory);
  const backup={version:1,entries:before.entries};publish(join(backupDirectory,'inventory.json'),backup);options.checkpoint?.('backup_written');
  const backupBytes=bytes(join(backupDirectory,'inventory.json'));if(!backupBytes.equals(Buffer.from(JSON.stringify(backup))))throw fail();options.checkpoint?.('backup_verified');
  initializeEmptyRunLedger(join(directory,'ledger'));options.checkpoint?.('ledger_initialized');
  publish(join(directory,'migration.active.json'),{version:1,state:'active',reviewedDigest:before.digest,legacyDigest:legacyDigest(directory),initialLedgerDigest:ledgerDigest(emptyRunLedger()),backupDigest:hash(backupBytes)});
  unlinkSync(join(directory,'migration.pending.json'));assertExecutionMigration(directory);return {replayed:false,digest:before.digest};
 }finally{closeSync(fd);unlinkSync(lock);}
}
