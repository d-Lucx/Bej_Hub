import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {CodexStdioRpc,reportedCodexTokens} from '../src/hogwarts/codex-rpc.ts';

function fixture(options:Record<string,unknown>={}){
 const input=new PassThrough(),output=new PassThrough();let writes='';input.on('data',b=>writes+=b.toString());let failed=0,calls=0;
 const rpc=new CodexStdioRpc({input,output,onFailure:()=>{failed++;},authorizeTool:async()=>true,onTool:async()=>{calls++;return {success:true,text:'selected input'};},...options} as any);
 return {rpc,output,send:(v:unknown)=>output.write(JSON.stringify(v)+'\n'),get sent(){return writes.trim().split('\n').filter(Boolean).map(s=>JSON.parse(s));},get failed(){return failed;},get calls(){return calls;}};
}
test('RPC correlates responses, rejects unrequested methods and denies permission requests',async()=>{
 const f=fixture();const promise=f.rpc.request('initialize',{clientInfo:{name:'bej-hub',version:'1'}});const sent=f.sent[0];f.send({id:sent.id,result:{serverInfo:'pinned'}});assert.deepEqual(await promise,{serverInfo:'pinned'});
 await assert.rejects(f.rpc.request('account/login/start' as any,{}),/method/i);
 f.send({id:'permission-1',method:'item/permissions/requestApproval',params:{}});await nextTurn();assert.equal(f.sent.at(-1).error.code,-32601);assert.equal(f.calls,0);f.rpc.close();
});
test('tool requests require the bound session, exact namespace and fresh authorization even on retry',async()=>{
 let allowed=true;const f=fixture({authorizeTool:async()=>allowed});f.rpc.bindSession('thread-one','turn-one');
 const call={id:'call-1',method:'item/tool/call',params:{threadId:'thread-one',turnId:'turn-one',callId:'tool-call-1',tool:'bej_hub_tool',arguments:{operation:'read_file'}}};
 f.send(call);await nextTurn();assert.equal(f.calls,1);assert.equal(f.sent.at(-1).result.success,true);
 allowed=false;f.send({...call,id:'call-2'});await nextTurn();assert.equal(f.calls,1);assert.equal(f.sent.at(-1).result.success,false);assert.doesNotMatch(JSON.stringify(f.sent.at(-1)),/selected input/);
 allowed=true;f.send({...call,id:'call-3',params:{...call.params,threadId:'forged'}});await nextTurn();assert.equal(f.calls,1);assert.equal(f.sent.at(-1).result.success,false);f.rpc.close();
});
test('malformed and excessive process output fails closed and rejects pending work',async()=>{
 const f=fixture({maxOutputBytes:100});const pending=assert.rejects(f.rpc.request('initialize',{}),/output|closed|malformed/i);f.send({message:'x'.repeat(101)});await pending;assert.equal(f.failed,1);assert.equal(f.calls,0);
 const bad=fixture();const rejected=assert.rejects(bad.rpc.request('initialize',{}),/malformed|closed/i);bad.send('not-an-envelope');await rejected;assert.equal(bad.failed,1);
});
test('CLI token observations use total once and reject missing, negative or regressing counters',()=>{
 assert.equal(reportedCodexTokens({total:{totalTokens:120,inputTokens:100,outputTokens:20,cachedInputTokens:40,reasoningOutputTokens:10}}),120);
 assert.equal(reportedCodexTokens({total:{totalTokens:120}},100),120);
 assert.throws(()=>reportedCodexTokens({total:{totalTokens:90}},100),/usage|counter/i);
 assert.throws(()=>reportedCodexTokens({total:{totalTokens:-1}}),/usage|counter/i);
 assert.throws(()=>reportedCodexTokens({}),/usage|counter/i);
});
test('revocation during a broker operation suppresses its private response',async()=>{
 let allowed=true;const f=fixture({authorizeTool:async()=>allowed,onTool:async()=>{allowed=false;return {success:true,text:'private after revoke'};}});f.rpc.bindSession('thread-one','turn-one');
 f.send({id:7,method:'item/tool/call',params:{threadId:'thread-one',turnId:'turn-one',callId:'call-final',tool:'bej_hub_tool',arguments:{}}});await nextTurn();
 assert.equal(f.sent.at(-1).result.success,false);assert.doesNotMatch(JSON.stringify(f.sent.at(-1)),/private after revoke/);f.rpc.close();
});
test('a completed tool operation is not repeated after revoked authority is restored',async()=>{
 let allowed=true,calls=0;const f=fixture({authorizeTool:async()=>allowed,onTool:async()=>{calls++;allowed=false;return {success:true,text:'persisted selected result'};}});f.rpc.bindSession('thread-one','turn-one');
 const call={id:1,method:'item/tool/call',params:{threadId:'thread-one',turnId:'turn-one',callId:'same-completed-call',tool:'bej_hub_tool',arguments:{operation:'read_file'}}};
 f.send(call);await nextTurn();assert.equal(f.sent.at(-1).result.success,false);allowed=true;f.send({...call,id:2});await nextTurn();assert.equal(calls,1);assert.equal(f.sent.at(-1).result.success,true);f.rpc.close();
});
test('conflicting tool call identifiers cannot repeat a broker side effect',async()=>{
 const f=fixture();f.rpc.bindSession('thread-one','turn-one');const params={threadId:'thread-one',turnId:'turn-one',callId:'same-call',tool:'bej_hub_tool',arguments:{file:'one'}};
 f.send({id:1,method:'item/tool/call',params});await nextTurn();f.send({id:2,method:'item/tool/call',params:{...params,arguments:{file:'two'}}});await nextTurn();
 assert.equal(f.calls,1);assert.equal(f.sent.at(-1).result.success,false);f.rpc.close();
});

test('read-only retry opt-in rechecks the broker and fails closed on corrupt private receipt',async()=>{
 let calls=0;const f=fixture({revalidateToolRetries:true,onTool:async()=>{if(++calls===2)throw Error('corrupt private receipt');return {success:true,text:'private read'};}});f.rpc.bindSession('thread-one','turn-one');
 const params={threadId:'thread-one',turnId:'turn-one',callId:'same-read-call',tool:'bej_hub_tool',arguments:{file:'one'}};
 f.send({id:1,method:'item/tool/call',params});await nextTurn();assert.equal(f.sent.at(-1).result.success,true);
 f.send({id:2,method:'item/tool/call',params});await nextTurn();assert.equal(calls,2);assert.equal(f.failed,1);assert.equal(f.sent.length,1);f.rpc.close();
});

test('strict research transport cancels unsupported, wrong-tool and wrong-session server requests',async()=>{
 for(const value of [
  {id:1,method:'item/permissions/requestApproval',params:{}},
  {id:2,method:'item/tool/call',params:{threadId:'thread-one',turnId:'turn-one',callId:'bad-tool',tool:'shell',arguments:{}}},
  {id:3,method:'item/tool/call',params:{threadId:'other-thread',turnId:'turn-one',callId:'bad-session',tool:'bej_hub_tool',arguments:{}}},
 ]){const f=fixture({strictServerRequests:true});f.rpc.bindSession('thread-one','turn-one');f.send(value);await nextTurn();assert.equal(f.failed,1);assert.equal(f.calls,0);f.rpc.close();}
});

test('only an outstanding request emits a redacted RPC timeout',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});
 const codes:unknown[]=[];
 const f=fixture({requestTimeoutMs:20,onFailure:(_error:Error,code:unknown)=>codes.push(code)});
 const resumed=f.rpc.request('turn/start',{});
 f.send({id:f.sent[0].id,result:{turn:{id:'turn-one'}}});
 await resumed;
 context.mock.timers.tick(40);
 assert.deepEqual(codes,[]);
 const rejected=assert.rejects(f.rpc.request('account/read',{}),/closed|malformed/);
 context.mock.timers.tick(20);
 await rejected;
 assert.deepEqual(codes,['rpc_timeout']);
});

test('RPC framing subtypes reject bad input without disclosing it',async()=>{
 const marker='https://invalid.example/private?token=fixture-secret';
 const tool={threadId:'thread-one',turnId:'turn-one',callId:'tool-call-one',tool:'bej_hub_tool',arguments:{secret:marker}};
 const brokenInput=new PassThrough();
 brokenInput.write=()=>{throw Error(marker);};
 const cases:{subtype:string;line:string;options?:Record<string,unknown>;pending?:boolean}[]=[
  {subtype:'invalid_json_line',line:marker+'\n'},
  {subtype:'malformed_envelope',line:JSON.stringify([marker])+'\n'},
  {subtype:'malformed_envelope',line:JSON.stringify({method:'event',result:marker})+'\n'},
  {subtype:'invalid_request_id',line:JSON.stringify({method:'request',id:{marker}})+'\n'},
  {subtype:'invalid_response_id',line:JSON.stringify({id:marker,result:marker})+'\n'},
  {subtype:'unmatched_response_id',line:JSON.stringify({id:999,result:marker})+'\n'},
  {subtype:'malformed_envelope',line:JSON.stringify({id:1,error:marker,result:marker})+'\n',pending:true},
  {subtype:'unsupported_server_request',line:JSON.stringify({id:8,method:marker,params:{marker}})+'\n'},
  {subtype:'invalid_tool_call',line:JSON.stringify({id:8,method:'item/tool/call',params:{...tool,namespace:marker}})+'\n'},
  {subtype:'tool_session_mismatch',line:JSON.stringify({id:8,method:'item/tool/call',params:{...tool,turnId:marker}})+'\n'},
  {subtype:'tool_handler_failure',line:JSON.stringify({id:8,method:'item/tool/call',params:tool})+'\n',options:{onTool:async()=>{throw Error(marker);}}},
  {subtype:'invalid_tool_reply',line:JSON.stringify({id:8,method:'item/tool/call',params:tool})+'\n',options:{onTool:async()=>({success:true,text:{marker}})}},
  {subtype:'tool_reply_send_failure',line:JSON.stringify({id:8,method:'item/tool/call',params:tool})+'\n',options:{input:brokenInput}},
  {subtype:'frame_processing_failure',line:JSON.stringify({method:'notification',params:{marker}})+'\n',options:{onNotification:()=>{throw Error(marker);}}},
 ];
 for(const {subtype,line,options,pending} of cases){
  const failures:unknown[]=[];
  const f=fixture({strictServerRequests:true,...options,onFailure:(error:Error,code:unknown,reason:unknown)=>failures.push({message:error.message,code,reason})});
  f.rpc.bindSession('thread-one','turn-one');
  const rejected=pending?assert.rejects(f.rpc.request('initialize',{}),/closed or malformed/):undefined;
  f.output.write(line);
  await nextTurn();
  await rejected;
  assert.deepEqual(failures,[{message:'Codex control transport is closed or malformed; inspect private recovery evidence.',code:'rpc_framing',reason:subtype}]);
  assert.equal(failures.some(failure=>JSON.stringify(failure).includes(marker)),false);
 }
});

test('fragmented CRLF JSON does not trigger a framing subtype',async()=>{
 const f=fixture();
 const response=f.rpc.request('initialize',{});
 const frame=Buffer.from(JSON.stringify({id:1,result:'é'})+'\r\n');
 const split=frame.indexOf(0xc3)+1;
 f.output.write(frame.subarray(0,split));
 assert.equal(f.failed,0);
 f.output.write(frame.subarray(split));
 assert.equal(await response,'é');
 assert.equal(f.failed,0);
 f.rpc.close();
});

test('strict tool requests accept the CLI result format capability and keep the existing reply',async()=>{
 const arguments_={operation:'read_file'};
 for(const capability of [{},{supportedResultFormat:undefined},{supportedResultFormat:null},{supportedResultFormat:'structuredContent'}]){
  let received:unknown;
  const f=fixture({strictServerRequests:true,onTool:async(value:unknown)=>{received=value;return {success:true,text:'approved result'};}});
  f.rpc.bindSession('thread-one','turn-one');
  f.send({id:8,method:'item/tool/call',params:{
   threadId:'thread-one',turnId:'turn-one',callId:'tool-call-one',tool:'bej_hub_tool',arguments:arguments_,...capability,
  }});
  await nextTurn();
  assert.equal(f.failed,0);
  assert.deepEqual(received,arguments_);
  assert.deepEqual(f.sent,[{id:8,result:{success:true,contentItems:[{type:'inputText',text:'approved result'}]}}]);
  f.rpc.close();
 }
});

test('strict tool requests reject invalid result formats and unknown metadata',async()=>{
 const cases=[...['unsupported',123,{},[],true].map(supportedResultFormat=>({supportedResultFormat})),
  {supportedResultFormat:'structuredContent',unknownKey:'unexpected'},
 ];
 for(const metadata of cases){
  const failures:unknown[]=[];
  const f=fixture({strictServerRequests:true,onFailure:(_error:Error,code:unknown,subtype:unknown)=>failures.push({code,subtype})});
  f.rpc.bindSession('thread-one','turn-one');
  f.send({id:8,method:'item/tool/call',params:{
   threadId:'thread-one',turnId:'turn-one',callId:'tool-call-one',tool:'bej_hub_tool',arguments:{operation:'read_file'},...metadata,
  }});
  await nextTurn();
  assert.deepEqual(failures,[{code:'rpc_framing',subtype:'invalid_tool_call'}]);
  assert.equal(f.calls,0);
  assert.deepEqual(f.sent,[]);
  f.rpc.close();
 }
});
