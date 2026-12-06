import { ProjectCommand,ExecutionPreviewCommand, ProjectError, type ProjectMutation, type ProjectResult, type ProjectState } from './project-contracts.ts';
import { changeProjects, readProjects,previewProjectExecution } from './projects.ts';
import { localOwnerAccess, trustedLocal } from './local-owner.ts';
import { hostedOffice } from './connection.ts';
import { privateResponse } from './access.ts';

export function createProjectHandlers(deps:{localMode?:()=>boolean;authorize?:(r:Request)=>Promise<boolean>;read?:()=>Promise<ProjectState>;save?:(c:ProjectMutation)=>Promise<ProjectResult>;preview?:typeof previewProjectExecution}={}){
 async function access(r:Request,mutation:boolean){
  if(!(deps.localMode?.()??!hostedOffice())||!trustedLocal(r,mutation))return privateResponse({error:'Project workspaces are available in the local office only.'},403);
  if(!await (deps.authorize??localOwnerAccess)(r))return privateResponse({error:'Connect your local owner session.'},401);
  if(new URL(r.url).search)return privateResponse({error:'Project queries are not supported.'},400);
  return null;
 }
 function failure(e:unknown){return privateResponse({error:e instanceof ProjectError?e.message:'Project storage is unavailable. Reconnect before retrying.'},e instanceof ProjectError?e.status:503);}
 return {
  GET:async(r:Request)=>{const denial=await access(r,false);if(denial)return denial;try{return privateResponse({state:await (deps.read??readProjects)()});}catch(e){return failure(e);}},
  POST:async(r:Request)=>{
   const denial=await access(r,true);if(denial)return denial;
   if(r.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return privateResponse({error:'JSON required.'},415);
   const reader=r.body?.getReader();if(!reader)return privateResponse({error:'Project details required.'},400);
   let body:unknown;const chunks:Uint8Array[]=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();return privateResponse({error:'Project request is too large.'},413);}chunks.push(value);}body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}
   catch{return privateResponse({error:'Invalid project details.'},400);}finally{reader.releaseLock();}
   if(!body||typeof body!=='object'||Array.isArray(body))return privateResponse({error:'Project details required.'},400);
   if('action' in body&&body.action==='preview_execution'){
    const preview=ExecutionPreviewCommand.safeParse({...body,idempotencyKey:r.headers.get('idempotency-key')});
    if(!preview.success)return privateResponse({error:'Check the execution preview fields; roots and manifests are controller-owned.'},400);
    try{return privateResponse({preview:await (deps.preview??previewProjectExecution)(preview.data)});}catch(e){return failure(e);}
   }
   const parsed=ProjectCommand.safeParse({...body,idempotencyKey:r.headers.get('idempotency-key')});
   if(!parsed.success)return privateResponse({error:'Check the required project fields and their limits.'},400);
   try{return privateResponse(await (deps.save?deps.save(parsed.data):changeProjects(parsed.data,{authorize:()=> (deps.authorize??localOwnerAccess)(r)})));}catch(e){return failure(e);}
  },
 };
}
