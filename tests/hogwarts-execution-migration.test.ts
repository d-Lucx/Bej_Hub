import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile,readdir,symlink,link} from 'node:fs/promises';
import {writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {previewExecutionMigration,applyExecutionMigration,assertExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {changeRunLedger,readRunLedger} from '../src/hogwarts/run-ledger.ts';
async function fixture(fn:(directory:string)=>Promise<void>){const base=await mkdtemp(join(tmpdir(),'hw-migration-'));try{await fn(join(base,'execution'));}finally{await rm(base,{recursive:true,force:true});}}
test('preview is read-only; reviewed empty activation creates no fabricated budgets and replays safely',()=>fixture(async directory=>{
 const preview=previewExecutionMigration(directory);assert.equal(preview.attemptEntries,0);
 await assert.rejects(readdir(directory),/ENOENT/);
 applyExecutionMigration({directory,reviewedDigest:preview.digest});assertExecutionMigration(directory);
 assert.deepEqual((await readRunLedger({directory:join(directory,'ledger')})).parents,[]);
 assert.equal(applyExecutionMigration({directory,reviewedDigest:preview.digest}).replayed,true);
}));
test('inventory drift, nonempty receipts and busy worker refuse without discarding evidence',()=>fixture(async directory=>{
 const before=previewExecutionMigration(directory);await mkdir(join(directory,'attempts'),{recursive:true});
 await writeFile(join(directory,'attempts','a'.repeat(64)+'.json'),JSON.stringify({version:1,approvalId:'legacy-allocation',projectId:'1'.repeat(24),taskId:'2'.repeat(24),reservedAt:new Date().toISOString()}));
 assert.throws(()=>applyExecutionMigration({directory,reviewedDigest:before.digest}),/changed/);
 assert.throws(()=>applyExecutionMigration({directory,reviewedDigest:previewExecutionMigration(directory).digest}),/reconcil/i);
 await writeFile(join(directory,'worker.lock'),'busy');assert.throws(()=>previewExecutionMigration(directory),/worker/i);
 assert.equal((await readdir(join(directory,'attempts'))).length,1);
}));
test('backup failures and interrupted activation fail closed',()=>fixture(async directory=>{
 const preview=previewExecutionMigration(directory);
 assert.throws(()=>applyExecutionMigration({directory,reviewedDigest:preview.digest,checkpoint:stage=>{if(stage==='backup_verified')throw Error('synthetic backup failure');}}),/failure/);
 assert.throws(()=>assertExecutionMigration(directory),/migration/i);
 assert.throws(()=>applyExecutionMigration({directory,reviewedDigest:preview.digest}),/pending|recovery|changed/i);
}));
test('malformed legacy receipt cannot be activated',()=>fixture(async directory=>{
 await mkdir(join(directory,'attempts'),{recursive:true});await writeFile(join(directory,'attempts','bad.json'),'secret malformed bytes');
 assert.throws(()=>previewExecutionMigration(directory),/inventory|malformed|recovery/i);
}));
test('a changed byte backup fails verification before ledger activation',()=>fixture(async directory=>{
 const preview=previewExecutionMigration(directory);
 assert.throws(()=>applyExecutionMigration({directory,reviewedDigest:preview.digest,checkpoint:stage=>{if(stage==='backup_written')writeFileSync(join(directory,'migration-backup','inventory.json'),'corrupt');}}),/inventory|recovery/i);
 assert.equal(existsSync(join(directory,'migration.active.json')),false);assert.equal(existsSync(join(directory,'migration.pending.json')),true);
}));
test('a crash after ledger initialization leaves pending evidence and blocks activation/replay',()=>fixture(async directory=>{
 const preview=previewExecutionMigration(directory);
 assert.throws(()=>applyExecutionMigration({directory,reviewedDigest:preview.digest,checkpoint:stage=>{if(stage==='ledger_initialized')throw Error('synthetic crash');}}),/crash/);
 assert.throws(()=>assertExecutionMigration(directory),/pending/);assert.throws(()=>applyExecutionMigration({directory,reviewedDigest:preview.digest}),/changed|recovery|pending/);
}));
test('linked execution roots and linked receipt bytes cannot be inventoried',()=>fixture(async directory=>{
 const target=join(directory,'..','outside');await mkdir(target);await symlink(target,directory,'junction');assert.throws(()=>previewExecutionMigration(directory),/inventory|recovery/);
 await rm(directory);await mkdir(join(directory,'attempts'),{recursive:true});const source=join(target,'receipt.json');await writeFile(source,'{}');await link(source,join(directory,'attempts','a'.repeat(64)+'.json'));assert.throws(()=>previewExecutionMigration(directory),/inventory|recovery/);
}));
test('cutover detects any new legacy receipt and never resets the migrated ledger',()=>fixture(async directory=>{
 const preview=previewExecutionMigration(directory);applyExecutionMigration({directory,reviewedDigest:preview.digest});await mkdir(join(directory,'attempts'));await writeFile(join(directory,'attempts','new.json'),'{}');assert.throws(()=>assertExecutionMigration(directory),/migration|recovery/);
}));
test('ledger mutations still require valid migration evidence after cutover',()=>fixture(async directory=>{
 const preview=previewExecutionMigration(directory);
 applyExecutionMigration({directory,reviewedDigest:preview.digest});
 const ledger=join(directory,'ledger'),before=await readRunLedger({directory:ledger});
 const command={action:'register_parent',projectId:'1'.repeat(24),taskId:'2'.repeat(24),authorizationDigest:'a'.repeat(64),
  limits:{milliseconds:1000,tokens:100,costMicrousd:0},expectedRevision:before.revision,idempotencyKey:'migration-guard-test'};
 const marker=join(directory,'migration-backup','inventory.json');
 await writeFile(marker,'corrupt');
 let authorizationCalls=0;
 await assert.rejects(changeRunLedger(command,{directory:ledger,authorize:()=>{authorizationCalls++;return true;}}),/recovery/);
 assert.equal(authorizationCalls,0);
 assert.deepEqual(await readRunLedger({directory:ledger}),before);
}));
test('active migration cannot reset a deleted ledger or accept a linked backup directory',()=>fixture(async directory=>{
 const preview=previewExecutionMigration(directory);applyExecutionMigration({directory,reviewedDigest:preview.digest});
 await rm(join(directory,'ledger'),{recursive:true});assert.throws(()=>assertExecutionMigration(directory),/migration|recovery/);
}));
test('active migration refuses backup parent junctions even when bytes are identical',()=>fixture(async directory=>{
 const preview=previewExecutionMigration(directory);applyExecutionMigration({directory,reviewedDigest:preview.digest});
 const outside=join(directory,'..','backup');await mkdir(outside);await writeFile(join(outside,'inventory.json'),JSON.stringify({version:1,entries:[]}));
 await rm(join(directory,'migration-backup'),{recursive:true});await symlink(outside,join(directory,'migration-backup'),'junction');
 assert.throws(()=>assertExecutionMigration(directory),/migration|recovery/);
}));
