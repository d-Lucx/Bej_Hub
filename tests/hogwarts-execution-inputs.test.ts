import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,writeFile,readFile,rm,rename,link,symlink,open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareExecutionInputs,verifyExecutionInputs,type ExecutionInputContext } from '../src/hogwarts/execution-inputs.ts';

async function fixture(run:(ctx:ExecutionInputContext,base:string)=>Promise<void>){
 const base=await mkdtemp(join(tmpdir(),'hw-inputs-'));
 try{
  const repository=join(base,'repo'),vault=join(base,'vault');await mkdir(join(repository,'src'),{recursive:true});await mkdir(vault);
  await writeFile(join(repository,'src/a.ts'),'export const answer = 42;\n');
  await run({projectId:'1'.repeat(24),taskId:'2'.repeat(24),taskRevision:'3'.repeat(64),repository,vaultRoots:[vault],policy:{model:'configured-model',allowedPaths:['src/a.ts'],tools:['read_files'],maxMinutes:30,tokenBudget:100,maxCostUsd:0}},base);
 }finally{await rm(base,{recursive:true,force:true});}
}

test('input preparation binds stable exact metadata without contents or absolute paths',()=>fixture(async ctx=>{
 const first=await prepareExecutionInputs(ctx),second=await prepareExecutionInputs(ctx);
 assert.deepEqual(first,second);assert.equal(first.files.length,1);assert.equal(first.files[0].path,'src/a.ts');
 assert.equal(first.files[0].bytes,26);assert.match(first.digest,/^[a-f0-9]{64}$/);
 assert.doesNotMatch(JSON.stringify(first),/export const|answer|configured-model|hw-inputs-/);
 assert.equal(await verifyExecutionInputs(ctx,first),true);assert.equal(Object.isFrozen(first),true);assert.equal(Object.isFrozen(first.files[0]),true);
}));

test('changed bytes and same-byte file replacement invalidate prepared inputs',()=>fixture(async ctx=>{
 const first=await prepareExecutionInputs(ctx);await writeFile(join(ctx.repository,'src/a.ts'),'export const answer = 43;\n');
 await assert.rejects(verifyExecutionInputs(ctx,first),/changed|stale/i);
 const second=await prepareExecutionInputs(ctx),path=join(ctx.repository,'src/a.ts');const bytes=await readFile(path);
 await rename(path,join(ctx.repository,'src/old.ts'));await writeFile(path,bytes);
 await assert.rejects(verifyExecutionInputs(ctx,second),/changed|stale/i);
}));

test('policy, task/project/revision and manifest tampering cannot reuse a prepared manifest',()=>fixture(async ctx=>{
 const manifest=await prepareExecutionInputs(ctx);
 for(const change of [{projectId:'4'.repeat(24)},{taskId:'4'.repeat(24)},{taskRevision:'4'.repeat(64)},{policy:{...ctx.policy,model:'another-model'}},{policy:{...ctx.policy,tokenBudget:101}}])await assert.rejects(verifyExecutionInputs({...ctx,...change},manifest),/changed|stale/i);
 const tampered={...manifest,files:manifest.files.map(file=>({...file}))};tampered.files[0].digest='0'.repeat(64);await assert.rejects(verifyExecutionInputs(ctx,tampered),/manifest|stale|changed/i);
 await assert.rejects(verifyExecutionInputs(ctx,{...manifest,unexpected:'field'} as typeof manifest),/manifest/i);
}));

test('changing excluded vault roots or replacing the repository invalidates the prepared boundary',()=>fixture(async(ctx,base)=>{
 const manifest=await prepareExecutionInputs(ctx),otherVault=join(base,'other-vault');await mkdir(otherVault);
 await assert.rejects(verifyExecutionInputs({...ctx,vaultRoots:[otherVault]},manifest),/changed|stale/i);
 const bytes=await readFile(join(ctx.repository,'src/a.ts'));await rename(ctx.repository,join(base,'old-repo'));
 await mkdir(join(ctx.repository,'src'),{recursive:true});await writeFile(join(ctx.repository,'src/a.ts'),bytes);
 await assert.rejects(verifyExecutionInputs(ctx,manifest),/changed|stale/i);
}));

test('vault overlap, unresolved vault roots and private/runtime inputs refuse without disclosing paths',()=>fixture(async(ctx,base)=>{
 const inside={...ctx,repository:ctx.vaultRoots[0]};
 await assert.rejects(prepareExecutionInputs(inside));
 await assert.rejects(prepareExecutionInputs({...ctx,vaultRoots:[base]}));
 await assert.rejects(prepareExecutionInputs({...ctx,vaultRoots:[join(base,'missing-vault')]}));
 await assert.rejects(prepareExecutionInputs({...ctx,vaultRoots:[]}));
 for(const path of ['.env','.git/config','.bej-local/config.json','data/owner.json','.agents/instructions.md','config/secrets.json']){
  await mkdir(join(ctx.repository,...path.split('/').slice(0,-1)),{recursive:true});
  await writeFile(join(ctx.repository,path),'synthetic private fixture');
  await assert.rejects(prepareExecutionInputs({...ctx,policy:{...ctx.policy,allowedPaths:[path]}}),error=>error instanceof Error&&!error.message.includes(base));
 }
}));

test('hard-linked files and linked parent/repository/vault directories are refused',()=>fixture(async(ctx,base)=>{
 await link(join(ctx.repository,'src/a.ts'),join(base,'linked.ts'));await assert.rejects(prepareExecutionInputs(ctx),/link|input/i);await rm(join(base,'linked.ts'));
 const alias=join(ctx.repository,'alias');await symlink(ctx.vaultRoots[0],alias,process.platform==='win32'?'junction':'dir');await writeFile(join(ctx.vaultRoots[0],'note.md'),'private vault content');
 await assert.rejects(prepareExecutionInputs({...ctx,policy:{...ctx.policy,allowedPaths:['alias/note.md']}}));
 await assert.rejects(prepareExecutionInputs({...ctx,policy:{...ctx.policy,allowedPaths:['alias']}}));
 const repoAlias=join(base,'repo-alias');await symlink(ctx.repository,repoAlias,process.platform==='win32'?'junction':'dir');await assert.rejects(prepareExecutionInputs({...ctx,repository:repoAlias}));
 const vaultAlias=join(base,'vault-alias');await symlink(ctx.vaultRoots[0],vaultAlias,process.platform==='win32'?'junction':'dir');await assert.rejects(prepareExecutionInputs({...ctx,vaultRoots:[vaultAlias]}));
}));

test('a file changed during its handle read cannot produce a prepared manifest',async testContext=>fixture(async ctx=>{
 const path=join(ctx.repository,'src/a.ts'),probe=await open(path,'r');const prototype=Object.getPrototypeOf(probe);await probe.close();
 const original=prototype.read;let changed=false;
 testContext.mock.method(prototype,'read',async function(this:unknown,...args:unknown[]){
  if(!changed){changed=true;await writeFile(path,'changed during preparation');}
  return Reflect.apply(original,this,args);
 });
 try{await assert.rejects(prepareExecutionInputs(ctx),/changed|input/i);assert.equal(changed,true);}finally{testContext.mock.restoreAll();}
}));

test('a previously hashed file changed while a later file is read invalidates the whole manifest',async testContext=>fixture(async ctx=>{
 const path=join(ctx.repository,'src/a.ts');await writeFile(join(ctx.repository,'src/b.ts'),'SECOND FILE');
 const probe=await open(path,'r');const prototype=Object.getPrototypeOf(probe);await probe.close();
 const original=prototype.read;let changed=false;
 testContext.mock.method(prototype,'read',async function(this:unknown,...args:unknown[]){
  const result=await Reflect.apply(original,this,args) as {bytesRead:number};
  if(!changed&&result.bytesRead>0&&(args[0] as Buffer).subarray(0,result.bytesRead).toString()==='SECOND FILE'){
   changed=true;await writeFile(path,'first file changed after hashing');
  }
  return result;
 });
 try{await assert.rejects(prepareExecutionInputs({...ctx,policy:{...ctx.policy,allowedPaths:['src/a.ts','src/b.ts']}}),/changed|input/i);assert.equal(changed,true);}finally{testContext.mock.restoreAll();}
}));

test('missing/non-file/oversized inputs and malformed controller context fail closed',()=>fixture(async ctx=>{
 for(const path of ['src/missing.ts','src'])await assert.rejects(prepareExecutionInputs({...ctx,policy:{...ctx.policy,allowedPaths:[path]}}));
 await writeFile(join(ctx.repository,'src/big.ts'),Buffer.alloc(2*1024*1024+1));await assert.rejects(prepareExecutionInputs({...ctx,policy:{...ctx.policy,allowedPaths:['src/big.ts']}}),/limit|large|input/i);
 for(const change of [{repository:'relative/path'},{taskRevision:'not-a-digest'},{projectId:'invalid'}])await assert.rejects(prepareExecutionInputs({...ctx,...change}));
}));

test('file ordering is canonical and total input size is bounded',()=>fixture(async ctx=>{
 await writeFile(join(ctx.repository,'src/b.ts'),'b');
 const ab=await prepareExecutionInputs({...ctx,policy:{...ctx.policy,allowedPaths:['src/a.ts','src/b.ts']}});
 const ba=await prepareExecutionInputs({...ctx,policy:{...ctx.policy,allowedPaths:['src/b.ts','src/a.ts']}});assert.deepEqual(ab,ba);
 const paths=[];for(let n=0;n<9;n++){const path=`src/large${n}.ts`;paths.push(path);await writeFile(join(ctx.repository,path),Buffer.alloc(2*1024*1024));}
 await assert.rejects(prepareExecutionInputs({...ctx,policy:{...ctx.policy,allowedPaths:paths}}),/limit|large|input/i);
}));
test('input manifests bind observational controls while preserving legacy policy digest bytes',()=>fixture(async ctx=>{
 const {policyBinding,bindingDigest}=await import('../src/hogwarts/execution-binding.ts');const strict=await prepareExecutionInputs(ctx);
 const old={model:ctx.policy.model,allowedPaths:[...ctx.policy.allowedPaths].sort(),tools:[...ctx.policy.tools].sort(),maxMinutes:ctx.policy.maxMinutes,tokenBudget:ctx.policy.tokenBudget,maxCostUsd:ctx.policy.maxCostUsd};assert.equal(policyBinding(ctx.policy),bindingDigest(old));assert.equal(strict.policyDigest,bindingDigest(old));
 const observed={...ctx,policy:{...ctx.policy,budgetControl:{mode:'observational' as const,hardStop:false}}};assert.notEqual(policyBinding(observed.policy),policyBinding(ctx.policy));await assert.rejects(verifyExecutionInputs(observed,strict),/changed|stale/);
 const manifest=await prepareExecutionInputs(observed);assert.equal(manifest.policyDigest,policyBinding(observed.policy));
 const unlimited={...observed,policy:{...observed.policy,budgetControl:{...observed.policy.budgetControl,limits:{time:false,tokens:false,cost:false}}}};const unlimitedManifest=await prepareExecutionInputs(unlimited);assert.equal(unlimitedManifest.policyDigest,policyBinding(unlimited.policy));for(const field of ['time','tokens','cost'] as const)await assert.rejects(verifyExecutionInputs({...unlimited,policy:{...unlimited.policy,budgetControl:{...unlimited.policy.budgetControl,limits:{...unlimited.policy.budgetControl.limits,[field]:true}}}},unlimitedManifest),/changed|stale/);
await assert.rejects(verifyExecutionInputs({...observed,policy:{...observed.policy,budgetControl:{mode:'observational',hardStop:true}}},manifest),/changed|stale/);
}));
