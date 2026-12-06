import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDevelopmentCheck,registerDevelopmentCheck,developmentCheckProposals} from '../src/hogwarts/development-checks.ts';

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
