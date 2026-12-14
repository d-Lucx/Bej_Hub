import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {posix} from 'node:path';
import ts from 'typescript';
import {prepareDevelopmentCheck,registerDevelopmentCheck,developmentCheckProposals,vaultMemoryCheckSupportPaths} from '../src/hogwarts/development-checks.ts';

test('the vault-memory check bundle includes every runtime relative import of its sealed inputs',()=>{
 const sealed=['tests/hogwarts-vault-memory.test.ts','src/hogwarts/vault-memory-broker.ts','src/hogwarts/vault-run-memory.ts'];
 const allowed=new Set([...sealed,...vaultMemoryCheckSupportPaths]);
 const visited=new Set<string>();
 function visit(path:string){
  if(visited.has(path))return;
  visited.add(path);
  const source=readFileSync(path,'utf8');
  const emitted=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ESNext}}).outputText;
  for(const item of ts.preProcessFile(emitted,true,true).importedFiles){
   if(!item.fileName.startsWith('.'))continue;
   const target=posix.normalize(posix.join(posix.dirname(path),item.fileName));
   assert.ok(allowed.has(target),path+' requires missing check support '+target);
   visit(target);
  }
 }
 for(const path of sealed)visit(path);
 assert.ok(visited.has('src/hogwarts/agent-manifests.ts'));
});

const digest='1'.repeat(64);
const request={checkId:'attention-focused-tests',candidateRef:'change-workspace:'+digest,reviewDigest:digest};
const inventory={
 nodeDigest:'2'.repeat(64),dependencyRef:'check-dependencies:'+'3'.repeat(64),supportRef:'check-support:'+'4'.repeat(64),
 files:['package.json','pnpm-lock.yaml'].map(path=>({path,digest}))
};
test('the registry binds one fixed command to a verified candidate and exact support inventory',async()=>{
 const verify=async(selected:typeof request)=>{assert.deepEqual(selected,request);return inventory;};
 const draft=await prepareDevelopmentCheck(request,{verifyInputs:verify});
 assert.deepEqual(draft.command.args,['--preserve-symlinks','--preserve-symlinks-main','--experimental-transform-types','--experimental-sqlite','--test','--test-reporter=tap','--test-timeout=120000','tests/hogwarts-attention.test.ts']);
 assert.equal(draft.command.executable,'node');
 assert.equal(draft.boundary.network,'deny');
 assert.deepEqual(draft.environment.fixed,{NEXT_TELEMETRY_DISABLED:'1'});
 assert.equal(draft.boundary.maxScratchBytes,0);
 assert.equal(draft.runnable,false);
 assert.equal(draft.digest,(await prepareDevelopmentCheck(request,{verifyInputs:verify})).digest);
 const other=await prepareDevelopmentCheck(request,{verifyInputs:async()=>({...inventory,nodeDigest:'5'.repeat(64)})});
 assert.notEqual(draft.digest,other.digest);
 assert.equal(developmentCheckProposals().length,4);
});

test('command overrides, missing supporting inputs and stale registration cannot mint authority',async()=>{
 let calls=0;
 const deps={verifyInputs:async()=>{calls++;return inventory;},authorize:async()=>true};
 await assert.rejects(prepareDevelopmentCheck({...request,args:['--eval','anything']},deps));
 await assert.rejects(prepareDevelopmentCheck({...request,checkId:'arbitrary-command'},deps));
 assert.equal(calls,0);
 await assert.rejects(prepareDevelopmentCheck(request,{verifyInputs:async()=>({...inventory,files:[]})}));
 const plan=await prepareDevelopmentCheck(request,deps);
 await assert.rejects(registerDevelopmentCheck(request,plan.digest,{...deps,authorize:async()=>false}));
 await assert.rejects(registerDevelopmentCheck(request,plan.digest,{...deps,verifyInputs:async()=>({...inventory,nodeDigest:'5'.repeat(64)})}));
 let approvals=0;
 await assert.rejects(registerDevelopmentCheck(request,plan.digest,{...deps,authorize:async()=>++approvals===1}));
 const record=await registerDevelopmentCheck(request,plan.digest,deps);
 assert.equal(record.review.digest,plan.digest);
 assert.equal(record.runnable,false);
});

test('vault-memory check registers the fixed test, updated MXC pin and separate consent',async()=>{
 const selected={...request,checkId:'hogwarts-vault-memory'};
 const verifyInputs=async()=>inventory;
 const review=await prepareDevelopmentCheck(selected,{verifyInputs});
 assert.equal(review.command.args.at(-1),'tests/hogwarts-vault-memory.test.ts');
 assert.ok(review.command.args.includes('bej:private-check-scratch'));
 assert.deepEqual(review.launcher,{kind:'windows-mxc',digest:'1b282960b16ec4295ca060ea1dd3f7db6825f6d4c5f030c8e63fb78ab717c418'});
 assert.equal(review.boundary.network,'deny');
 assert.equal(review.boundary.source,'read-only');
 assert.equal(review.runnable,false);
 const legacy=await prepareDevelopmentCheck(request,{verifyInputs});
 await assert.rejects(registerDevelopmentCheck(selected,legacy.digest,{verifyInputs,authorize:async()=>true}));
 await assert.rejects(registerDevelopmentCheck(selected,review.digest,{verifyInputs,authorize:async()=>false}));
 assert.equal((await registerDevelopmentCheck(selected,review.digest,{verifyInputs,authorize:async()=>true})).review.digest,review.digest);
});
