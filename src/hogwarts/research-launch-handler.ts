import {z} from 'zod';
import {trustedLocal} from './local-owner.ts';
import {hostedOffice} from './connection.ts';
import {privateLaunchOwnerAccess} from './codex-launch-operator.ts';
import {localResearchLaunchController,type ResearchStartSelection} from './research-launch-controller.ts';

const response=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const confirmation={previewId:z.string().regex(/^[a-f0-9]{48}$/),commandDigest:z.string().regex(/^[a-f0-9]{64}$/)};
const command=z.discriminatedUnion('action',[
 z.object({action:z.literal('approve_launch'),...confirmation,credentialStaging:z.literal(true)}).strict(),
 z.object({action:z.literal('approve_and_run'),...confirmation,credentialStaging:z.literal(true)}).strict(),
 z.object({action:z.literal('revoke_launch'),...confirmation}).strict(),
 z.object({action:z.literal('start_research'),projectId:z.string().regex(/^[a-f0-9]{24}$/),runId:z.string().regex(/^research-[a-f0-9]{32}$/),registrationId:z.string().regex(/^[a-f0-9]{48}$/)}).strict()
]);
const selection=z.object({projectId:z.string().regex(/^[a-f0-9]{24}$/),runId:z.string().regex(/^research-[a-f0-9]{32}$/).optional(),attempt:z.literal('next').optional()}).strict()
 .refine(value=>!value.runId||!value.attempt);
type Controller={preview:(request:Request,input:z.infer<typeof selection>)=>Promise<unknown>;approve:(request:Request,input:{previewId:string;commandDigest:string;credentialStaging:true})=>Promise<unknown>;approveAndRun?:(request:Request,input:{previewId:string;commandDigest:string;credentialStaging:true},confirmOwner:()=>Promise<boolean>)=>Promise<unknown>;revoke:(request:Request,input:{previewId:string;commandDigest:string})=>Promise<unknown>;start?:(request:Request,input:ResearchStartSelection,confirmOwner:()=>Promise<boolean>)=>Promise<unknown>};
async function boundedBody(request:Request){
 if(!/^application\/json(?:\s*;.*)?$/i.test(request.headers.get('content-type')??''))throw Error();
 const reader=request.body?.getReader();if(!reader)throw Error();let size=0;const chunks:Uint8Array[]=[];
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>4096)throw Error();chunks.push(part.value);}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
/** Lazy singleton retains previews and in-flight dispatch state between requests. */
export function createResearchLaunchHandlers(deps:{localMode?:()=>boolean;authorize?:(request:Request)=>Promise<boolean>;controller?:Controller}={}){
 let controller=deps.controller;const authorize=deps.authorize??privateLaunchOwnerAccess;
 const access=async(request:Request,mutation:boolean)=>{
  if(!(deps.localMode?.()??!hostedOffice())||!trustedLocal(request,mutation))return response({error:'Launch decisions require the local office and same origin.'},403);
  if(!await authorize(request))return response({error:'Reconnect a current owner session with verified private Windows storage.'},401);
  return null;
 };
 return {
  async GET(request:Request){
   if(request.method!=='GET')return response({error:'Use GET to review.'},405);
   try{
    const denied=await access(request,false);if(denied)return denied;
    const query=new URL(request.url).searchParams;if(new Set(query.keys()).size!==[...query.keys()].length)return response({error:'Select one project and optional existing run.'},400);
    const parsed=selection.safeParse(Object.fromEntries(query));if(!parsed.success)return response({error:'Select one project and optional existing run.'},400);
    const review=await (controller??=localResearchLaunchController()).preview(request,parsed.data);
    if(!await authorize(request))return response({error:'Owner session changed. Reconnect before reviewing.'},401);
    return response(review);
   }catch{return response({error:'Exact launch review unavailable. Verify local setup and a fresh candidate probe; existing registrations remain withdrawable by project or run.'},409);}
  },
  async POST(request:Request){
   if(request.method!=='POST')return response({error:'Use POST for an explicit decision.'},405);
   try{
    const denied=await access(request,true);if(denied)return denied;
    if(new URL(request.url).search)return response({error:'Confirm the exact preview without query overrides.'},400);
    let parsed:z.infer<typeof command>;try{parsed=command.parse(await boundedBody(request));}catch{return response({error:'Provide one exact preview confirmation and explicit staging consent for approval.'},400);}
    if(parsed.action==='approve_and_run'){
     const {action:_,...input}=parsed;
     const service=controller??=localResearchLaunchController();
     if(!service.approveAndRun)throw Error();
     return response(await service.approveAndRun(request,input,()=>authorize(request)));
    }
    if(parsed.action==='start_research'){
     const {action:_,...selection}=parsed;
     try{
      const service=controller??=localResearchLaunchController();
      if(!service.start)throw Error();
      return response(await service.start(request,selection,()=>authorize(request)));
     }catch{return response({error:'Research did not report completion. Refresh the launch review for saved run state before deciding what to do next.'},409);}
    }
    const {action,...input}=parsed,service=controller??=localResearchLaunchController();
    const result=action==='approve_launch'?await service.approve(request,input as Extract<z.infer<typeof command>,{action:'approve_launch'}>):await service.revoke(request,input);
    return response(result);
   }catch{return response({error:'Decision refused. Refresh the owner preview; source, session, registry revision or evidence may have changed.'},409);}
  }
 };
}
