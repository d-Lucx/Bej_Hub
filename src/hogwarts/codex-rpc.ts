import type {Readable,Writable} from 'node:stream';
import {StringDecoder} from 'node:string_decoder';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {RunnerFaultError} from '../lib/hogwarts/runner-failure.ts';
import type {RpcFramingSubtype} from './run-ledger-contracts.ts';

const methods=new Set(['initialize','account/read','model/list','permissionProfile/list','thread/start','turn/start','turn/interrupt']);
const identifier=z.string().min(1).max(200);
const ToolCall=z.object({threadId:identifier,turnId:identifier,callId:identifier,tool:z.literal('bej_hub_tool'),namespace:z.null().optional(),supportedResultFormat:z.literal('structuredContent').nullable().optional(),arguments:z.unknown()}).strict();
type Reply={success:boolean;text:string};
type RpcFailureCode='rpc_framing'|'rpc_transport'|'rpc_timeout';
type Options={/** Only reads may opt in. Repeated writes/checks retain cached delivery. */revalidateToolRetries?:boolean|((value:unknown)=>boolean);/** Unexpected server operations invalidate the session. */strictServerRequests?:boolean;input:Writable;output:Readable;onFailure:(error:Error,code:RpcFailureCode,subtype?:RpcFramingSubtype)=>void;authorizeTool:()=>Promise<boolean>;onTool:(arguments_:unknown,callId:string)=>Promise<Reply>;onNotification?:(method:string,params:unknown)=>void;maxOutputBytes?:number;requestTimeoutMs?:number};
const safeMessage='Codex control transport is closed or malformed; inspect private recovery evidence.';
const safeError=()=>Error(safeMessage);
class RpcFramingError extends Error {
 constructor(readonly subtype:RpcFramingSubtype){super(safeMessage);}
}

/** One controller-owned stdio channel to one contained, pinned CLI process. Not an HTTP API.
 * Transport trust does not replace current task/grant/broker authorization or durable receipts. */
export class CodexStdioRpc {
 private nextId=0;private closed=false;private bytes=0;private buffer='';private decoder=new StringDecoder('utf8');
 private pending=new Map<number,{resolve:(value:unknown)=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
 private session:{threadId:string;turnId:string}|null=null;private tools:Promise<void>=Promise.resolve();
 private announced=false;
 private calls=new Map<string,{digest:string;reply:Reply}>();
 private data=(chunk:Buffer|string)=>{
  try{
   if(this.closed)return;const value=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);
   const remaining=(this.options.maxOutputBytes??2097152)-this.bytes;
   const accepted=value.subarray(0,remaining);this.bytes+=accepted.length;
   this.buffer+=this.decoder.write(accepted);
   let end:number;while(!this.closed&&(end=this.buffer.indexOf('\n'))>=0){
    const frame=this.buffer.slice(0,end);this.buffer=this.buffer.slice(end+1);
    if(Buffer.byteLength(frame)>262144)throw new RunnerFaultError('truncated');
    const line=frame.trim();
    if(!line)continue;
    let value:unknown;
    try{value=JSON.parse(line);}catch{throw new RpcFramingError('invalid_json_line');}
    this.receive(value);
   }
   if(accepted.length<value.length||Buffer.byteLength(this.buffer)>262144)throw new RunnerFaultError('truncated');
  }catch(error){
   if(error instanceof RunnerFaultError)this.fail(error,'rpc_framing');
   else this.fail(safeError(),'rpc_framing',error instanceof RpcFramingError?error.subtype:'frame_processing_failure');
  }
 };
 private ended=()=>this.fail(safeError());
 constructor(private options:Options){
  if(options.maxOutputBytes!==undefined&&(!Number.isSafeInteger(options.maxOutputBytes)||options.maxOutputBytes<1||options.maxOutputBytes>2097152))throw Error('Invalid bounded Codex output limit.');
  options.output.on('data',this.data);options.output.once('end',this.ended);options.output.once('error',this.ended);options.input.once('error',this.ended);
 }
 bindSession(threadId:string,turnId:string){
  if(this.closed||this.session)throw safeError();this.session={threadId:identifier.parse(threadId),turnId:identifier.parse(turnId)};
 }
 request(method:string,params:unknown):Promise<unknown>{
  if(!methods.has(method))return Promise.reject(Error('Unsupported Codex control method.'));
  if(this.closed||this.pending.size>=32)return Promise.reject(safeError());
  const id=++this.nextId;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{this.pending.delete(id);reject(safeError());this.fail(safeError(),'rpc_timeout');},this.options.requestTimeoutMs??20000);
   this.pending.set(id,{resolve,reject,timer});try{this.send({id,method,params});}catch{this.fail(safeError());}
  });
 }
 initialized(){if(this.closed||this.announced)throw safeError();this.announced=true;this.send({method:'initialized'});}
 private send(value:unknown){
  if(this.closed)throw safeError();const bytes=JSON.stringify(value)+'\n';if(Buffer.byteLength(bytes)>1048576)throw Error('Codex control input exceeds its bound.');
  this.options.input.write(bytes,error=>{if(error)this.fail(safeError());});
 }
 private receive(value:unknown){
  if(!value||typeof value!=='object'||Array.isArray(value))throw new RpcFramingError('malformed_envelope');
  const frame=value as Record<string,unknown>,hasId=Object.hasOwn(frame,'id');
  if(typeof frame.method==='string'){
   if(frame.method.length>200||Object.hasOwn(frame,'result')||Object.hasOwn(frame,'error'))throw new RpcFramingError('malformed_envelope');
   if(!hasId){this.options.onNotification?.(frame.method,frame.params);return;}
   if(!(typeof frame.id==='number'&&Number.isSafeInteger(frame.id)||typeof frame.id==='string'&&frame.id.length<=200))throw new RpcFramingError('invalid_request_id');
   if(frame.method!=='item/tool/call'){if(this.options.strictServerRequests)throw new RpcFramingError('unsupported_server_request');this.send({id:frame.id,error:{code:-32601,message:'This controller does not authorize that operation.'}});return;}
   this.tools=this.tools.then(()=>this.tool(frame.id,frame.params)).catch(error=>{
    this.fail(safeError(),'rpc_framing',error instanceof RpcFramingError?error.subtype:'tool_handler_failure');
   });return;
  }
  if(!hasId||typeof frame.id!=='number')throw new RpcFramingError('invalid_response_id');
  if(!this.pending.has(frame.id))throw new RpcFramingError('unmatched_response_id');
  if(Object.hasOwn(frame,'result')===Object.hasOwn(frame,'error'))throw new RpcFramingError('malformed_envelope');
  const pending=this.pending.get(frame.id)!;this.pending.delete(frame.id);clearTimeout(pending.timer);
  if(Object.hasOwn(frame,'error'))pending.reject(Error('Codex control request failed; inspect private diagnostics.'));else pending.resolve(frame.result);
 }
 private async tool(id:unknown,params:unknown){
  if(this.closed)return;let reply:Reply={success:false,text:'Tool request denied.'};
  const parsed=ToolCall.safeParse(params),session=this.session;
  if(this.options.strictServerRequests){
   if(!parsed.success)throw new RpcFramingError('invalid_tool_call');
   if(!session||parsed.data.threadId!==session.threadId||parsed.data.turnId!==session.turnId)throw new RpcFramingError('tool_session_mismatch');
  }
  if(parsed.success&&session&&parsed.data.threadId===session.threadId&&parsed.data.turnId===session.turnId&&await this.options.authorizeTool()){
   if(this.closed)return;
   const call=parsed.data,digest=createHash('sha256').update(JSON.stringify(call.arguments)).digest('hex'),previous=this.calls.get(call.callId);
   const revalidate=this.options.revalidateToolRetries;
   if((!previous&&this.calls.size<256)||(previous?.digest===digest&&(revalidate===true||(typeof revalidate==='function'&&revalidate(call.arguments))))){
    const result=await this.options.onTool(call.arguments,call.callId);
    if(typeof result.success!=='boolean'||typeof result.text!=='string'||Buffer.byteLength(result.text)>65536)throw new RpcFramingError('invalid_tool_reply');
    // A fresh authority check protects private output even after an awaited broker operation.
    this.calls.set(call.callId,{digest,reply:result});
    if(await this.options.authorizeTool())reply=result;
   }else if(previous?.digest===digest)reply=previous.reply;
  }
  if(!this.closed){
   try{this.send({id,result:{success:reply.success,contentItems:[{type:'inputText',text:reply.text}]}});}
   catch{throw new RpcFramingError('tool_reply_send_failure');}
  }
 }
 private fail(error:Error,code:RpcFailureCode='rpc_transport',subtype?:RpcFramingSubtype){if(this.closed)return;this.close();this.options.onFailure(error,code,subtype);}
 close(){
  if(this.closed)return;this.closed=true;this.session=null;this.calls.clear();
  this.options.output.off('data',this.data);this.options.output.off('end',this.ended);this.options.output.off('error',this.ended);this.options.input.off('error',this.ended);
  for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(safeError());}this.pending.clear();
 }
}

/** CLI-reported total already includes cached/reasoning components: never add them again. */
export function reportedCodexTokens(input:unknown,previous?:number):number{
 const parsed=z.object({total:z.object({totalTokens:z.number().int().nonnegative().safe()}).passthrough()}).passthrough().safeParse(input);
 if(!parsed.success||(previous!==undefined&&parsed.data.total.totalTokens<previous))throw Error('Codex usage counter is unavailable or regressed.');
 return parsed.data.total.totalTokens;
}
