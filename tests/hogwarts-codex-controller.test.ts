import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCodexControllerConfig,inspectCodexControlPlane} from '../src/hogwarts/codex-controller.ts';
import {createHash} from 'node:crypto';
import {inspectCodexAccountAndModel} from '../src/hogwarts/codex-controller.ts';

test('fresh controller config denies ambient access and escalation while naming only approved roots',()=>{
 const config=buildCodexControllerConfig({inputs:'C:\\run\\inputs',scratch:'C:\\run\\scratch'});
 for(const fragment of ['sandbox = "mxc"','":root" = "deny"','network]\nenabled = false','shell_tool = false','project_doc_max_bytes = 0','approval_policy = "never"','web_search = "disabled"','[plugins._default]\nenabled = false'])assert.ok(config.includes(fragment),fragment);
 assert.ok(config.includes('"C:\\\\run\\\\inputs" = "read"'));assert.ok(config.includes('"C:\\\\run\\\\scratch" = "write"'));
 assert.throws(()=>buildCodexControllerConfig({inputs:'C:\\run',scratch:'C:\\run\\scratch'}),/overlap/i);
});
test('readiness initializes only the local control plane and cannot start a thread/model turn',async()=>{
 const calls:string[]=[];const report=await inspectCodexControlPlane({request:async(method:string)=>{calls.push(method);return method==='initialize'?{userAgent:'codex-test'}:{data:[{id:'bej-worker',allowed:true}],nextCursor:null};},initialized:()=>calls.push('initialized')});
 assert.deepEqual(calls,['initialize','initialized','permissionProfile/list']);assert.equal(report.modelTurnStarted,false);assert.equal(report.liveDispatchAllowed,false);
});
test('control readiness rejects an absent or prohibited worker profile',async()=>{
 for(const data of [[],[{id:'bej-worker',allowed:false}],[{id:':danger-full-access',allowed:true}]])await assert.rejects(inspectCodexControlPlane({request:async method=>method==='initialize'?{}:{data,nextCursor:null},initialized:()=>{}}),/profile/i);
});
test('private controller and credential roots are explicitly denied',()=>{
 const config=buildCodexControllerConfig({inputs:'C:\\run\\inputs',scratch:'C:\\run\\scratch',privateRoots:['C:\\run\\home','C:\\run\\control']});
 assert.ok(config.includes('"C:\\\\run\\\\home" = "deny"'));assert.ok(config.includes('"C:\\\\run\\\\control" = "deny"'));
 assert.throws(()=>buildCodexControllerConfig({inputs:'C:\\run\\inputs',scratch:'C:\\run\\scratch',privateRoots:['C:\\run']}),/overlap/i);
});
test('registered runtime reads cannot reopen private controller or worker data',()=>{
 const options={inputs:'C:\\run\\inputs',scratch:'C:\\run\\scratch',privateRoots:['C:\\run\\home']};
 const config=buildCodexControllerConfig({...options,runtimeRoots:['C:\\tools\\node']});assert.ok(config.includes('"C:\\\\tools\\\\node" = "read"'));
 for(const runtime of ['C:\\run','C:\\run\\home','C:\\run\\inputs'])assert.throws(()=>buildCodexControllerConfig({...options,runtimeRoots:[runtime]}),/overlap/i);
});

const accountRef='account:'+createHash('sha256').update('selected-account').digest('hex');
test('authenticated discovery binds the ChatGPT account and exact model without refreshing or creating a thread',async()=>{
 const calls:{method:string;params:unknown}[]=[];const result=await inspectCodexAccountAndModel({request:async(method,params)=>{calls.push({method,params});return method==='account/read'?{account:{type:'chatgpt',email:'private@example.invalid'},requiresOpenaiAuth:true,workspaceRouting:{chatgptAccountId:'selected-account'}}:{data:[{id:'picker-id',model:'pinned-model',hidden:false}],nextCursor:null};}}, {accountRef,model:'pinned-model'});
 assert.deepEqual(calls.map(c=>c.method),['account/read','model/list']);assert.deepEqual(calls[0].params,{refreshToken:false});assert.equal(result.modelTurnStarted,false);assert.equal(JSON.stringify(result).includes('private@example.invalid'),false);assert.equal(result.accountRef,accountRef);
});
test('authenticated discovery refuses missing or changed account, unavailable model and repeated catalog cursors',async()=>{
 const account={account:{type:'chatgpt'},requiresOpenaiAuth:true,workspaceRouting:{chatgptAccountId:'selected-account'}};
 for(const reply of [{...account,account:null},{...account,account:{type:'apiKey'}},{...account,workspaceRouting:{chatgptAccountId:'other-account'}}])await assert.rejects(inspectCodexAccountAndModel({request:async()=>reply},{accountRef,model:'pinned-model'}),/account|model|discovery/i);
 for(const inventory of [{data:[],nextCursor:null},{data:[{id:'one',model:'pinned-model',hidden:false},{id:'two',model:'pinned-model',hidden:false}],nextCursor:null},{data:[{id:'alias',model:'other',hidden:false}],nextCursor:null},{data:[{id:'one',model:'pinned-model',hidden:true}],nextCursor:null},{data:[{id:'one',model:'pinned-model',hidden:false}],nextCursor:'repeat'}])await assert.rejects(inspectCodexAccountAndModel({request:async method=>method==='account/read'?account:inventory},{accountRef,model:'pinned-model'}),/account|model|discovery/i);
});
