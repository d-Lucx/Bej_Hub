import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdtemp,realpath,readdir,rm,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {planPrivateOwnerStorage,applyPrivateOwnerStorage} from '../src/hogwarts/owner-storage-setup.ts';
import {protectWindowsLaunchDirectory,assertWindowsLaunchPrivacy} from '../src/hogwarts/windows-launch-privacy.ts';
import {ownerDirectory} from '../src/hogwarts/local-owner.ts';

test('the plain pairing CLI uses the same production env file precedence as Hub',async()=>{
 const cwd=await mkdtemp(join(await realpath(tmpdir()),'bej-pair-env-'));
 const env:NodeJS.ProcessEnv={...process.env,NODE_ENV:'production'};
 delete env.BEJ_HOGWARTS_OWNER_DIRECTORY;
 const fallback=join(cwd,'data','hogwarts-owner'),configured=join(cwd,'configured-owner'),override=join(cwd,'production-owner');
 try{
  await writeFile(join(cwd,'.env'),`BEJ_HOGWARTS_OWNER_DIRECTORY='${configured}'\n`);
  await writeFile(join(cwd,'.env.production.local'),`BEJ_HOGWARTS_OWNER_DIRECTORY='${override}'\n`);
  const script=fileURLToPath(new URL('../scripts/hogwarts-pair.ts',import.meta.url));
  await promisify(execFile)(process.execPath,['--import',import.meta.resolve('tsx'),script],{cwd,env,timeout:10000});
  assert.equal(existsSync(join(override,'bootstrap.json')),true);
  assert.equal(existsSync(join(fallback,'bootstrap.json')),false);
  assert.equal(existsSync(join(configured,'bootstrap.json')),false);
 }finally{await rm(cwd,{recursive:true,force:true});}
});
test('private-owner setup is review-first, fresh-only and never configures environment or copies sessions',{skip:process.platform!=='win32'&&'requires Windows NTFS ACLs'},async()=>{
 const base=await mkdtemp(join(await realpath(tmpdir()),'bej-owner-setup-test-'));
 try{await protectWindowsLaunchDirectory(base);const root=join(base,'new-private-root'),plan=await planPrivateOwnerStorage(root);assert.equal(plan.existingRoot,false);assert.equal(existsSync(root),false);assert.deepEqual(await planPrivateOwnerStorage(root),plan);
 await assert.rejects(applyPrivateOwnerStorage('0'.repeat(64),root));assert.equal(existsSync(root),false);
 const result=await applyPrivateOwnerStorage(plan.digest,root);assert.equal(result.private,true);assert.equal(result.environmentChanged,false);assert.equal(result.sessionsCopied,false);assert.equal(result.serviceRestarted,false);
 await assertWindowsLaunchPrivacy([root,result.ownerDirectory]);assert.deepEqual(await readdir(result.ownerDirectory),[]);
 await assert.rejects(applyPrivateOwnerStorage(plan.digest,root));assert.equal((await planPrivateOwnerStorage(root)).existingRoot,true);
 }finally{await rm(base,{recursive:true,force:true});}
});
test('owner-directory override rejects relative and aliased paths while preserving the legacy default',()=>{
 const previous=process.env.BEJ_HOGWARTS_OWNER_DIRECTORY;
 try{delete process.env.BEJ_HOGWARTS_OWNER_DIRECTORY;assert.equal(ownerDirectory(),join(process.cwd(),'data','hogwarts-owner'));
 for(const value of ['relative-owner','C:\\unsafe\\..\\owner','\\\\server\\owner','C:\\owner:stream']){process.env.BEJ_HOGWARTS_OWNER_DIRECTORY=value;assert.throws(ownerDirectory);}
 process.env.BEJ_HOGWARTS_OWNER_DIRECTORY=join(dirname(tmpdir()),'BejHub-Hogwarts','owner');assert.equal(ownerDirectory(),process.env.BEJ_HOGWARTS_OWNER_DIRECTORY);
 }finally{if(previous===undefined)delete process.env.BEJ_HOGWARTS_OWNER_DIRECTORY;else process.env.BEJ_HOGWARTS_OWNER_DIRECTORY=previous;}
});
