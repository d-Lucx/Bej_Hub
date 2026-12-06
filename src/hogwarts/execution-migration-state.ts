import {closeSync,fstatSync,lstatSync,openSync,readdirSync,readSync} from 'node:fs';
import {dirname,join,parse,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {emptyRunLedger,ledgerDigest} from './run-ledger-contracts.ts';

export const fail=()=>Error('Execution migration inventory is unavailable or malformed; explicit recovery is required.');
export const hash=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
export function stat(path:string){try{return lstatSync(path);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw fail();}}
export function safeDirectory(path:string){const root=parse(path).root;let cursor=root;for(const part of path.slice(root.length).split(/[\\/]/).filter(Boolean)){cursor=join(cursor,part);const s=stat(cursor);if(s&&(!s.isDirectory()||s.isSymbolicLink()))throw fail();}}
export function bytes(path:string,max=1048576){
 safeDirectory(dirname(path));const before=stat(path);if(!before||!before.isFile()||before.isSymbolicLink()||before.nlink!==1||before.ino===0||before.size>max)throw fail();
 const fd=openSync(path,'r');try{const opened=fstatSync(fd);if(opened.dev!==before.dev||opened.ino!==before.ino||opened.size!==before.size)throw fail();const data=Buffer.alloc(before.size);let offset=0;while(offset<data.length){const n=readSync(fd,data,offset,data.length-offset,offset);if(!n)throw fail();offset+=n;}const after=fstatSync(fd),named=stat(path);if(!named||after.size!==before.size||after.mtimeMs!==before.mtimeMs||named.ino!==before.ino||named.dev!==before.dev)throw fail();return data;}finally{closeSync(fd);}
}

const manifest=z.object({version:z.literal(1),state:z.literal('active'),reviewedDigest:z.string().regex(/^[a-f0-9]{64}$/),legacyDigest:z.string().regex(/^[a-f0-9]{64}$/),initialLedgerDigest:z.string().regex(/^[a-f0-9]{64}$/),backupDigest:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
export function legacyDigest(directory:string){const path=join(directory,'attempts');safeDirectory(path);if(!stat(path))return ledgerDigest([]);const entries=readdirSync(path);if(entries.length)throw Error('Legacy receipt writes after migration require explicit recovery.');return ledgerDigest([]);}

/** Fail closed before admission; marker presence alone never authorizes a run. */
export function assertExecutionMigration(directory:string){
 try{directory=resolve(directory);safeDirectory(directory);if(stat(join(directory,'migration.pending.json')))throw fail();const active=manifest.parse(JSON.parse(bytes(join(directory,'migration.active.json'),4096).toString('utf8')));if(active.legacyDigest!==legacyDigest(directory)||active.initialLedgerDigest!==ledgerDigest(emptyRunLedger()))throw fail();const database=stat(join(directory,'ledger','ledger.sqlite'));safeDirectory(join(directory,'ledger'));if(!database||!database.isFile()||database.isSymbolicLink()||database.nlink!==1)throw fail();const backup=bytes(join(directory,'migration-backup','inventory.json'));if(hash(backup)!==active.backupDigest)throw fail();return active;}catch{throw Error('Execution migration is missing, pending or corrupt; explicit recovery is required.');}
}
