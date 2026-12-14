import { z } from 'zod';
import { privateResponse } from './access.ts';
import { hostedOffice } from './connection.ts';
import { localOwnerAccess, trustedLocal } from './local-owner.ts';
import { ProjectError } from './project-contracts.ts';
import { consumeAdmissionCardApproval, previewAdmissionCardApproval } from './admission-action-approval.ts';
import { issueAdmissionCard, observeWorkerAdmission, readAdmissionCards } from './worker-admission.ts';

const Input=z.discriminatedUnion('operation',[
  z.object({operation:z.literal('request_admission'),action:z.enum(['pause','resume']),ownerUrgent:z.boolean().default(false)}).strict(),
  z.object({operation:z.literal('decide_admission'),id:z.string().regex(/^[a-f0-9]{32}$/),digest:z.string().regex(/^[a-f0-9]{64}$/),
    decision:z.enum(['approve','deny']),approvalDigest:z.string().regex(/^[a-f0-9]{64}$/).optional()}).strict(),
]);

function withApprovalDigests(card: ReturnType<typeof readAdmissionCards>[number]) {
  if(card.status!=='pending')return card;
  return {...card,approvalDigests:{
    approve:previewAdmissionCardApproval(card,'approve','hub').digest,
    deny:previewAdmissionCardApproval(card,'deny','hub').digest,
  }};
}

async function boundedBody(request:Request){
  const reader=request.body?.getReader();
  if(!reader)throw Error();
  const chunks:Uint8Array[]=[];
  let size=0;
  try{
    for(;;){
      const part=await reader.read();
      if(part.done)break;
      size+=part.value.byteLength;
      if(size>4096)throw Error();
      chunks.push(part.value);
    }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))) as unknown;
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}

export function createDiscordCommandHandlers({directory,authorize=localOwnerAccess}:{
  directory?:string;authorize?:(request:Request)=>Promise<boolean>;
}={}){
  const access=async(request:Request,mutation:boolean)=>{
    if(hostedOffice()||!trustedLocal(request,mutation)||!await authorize(request)){
      console.warn('Discord approval route denied a request.');
      return privateResponse({error:'Use a paired local owner session.'},403);
    }
    if(new URL(request.url).search)return privateResponse({error:'Query parameters are unavailable.'},400);
    return null;
  };
  return {
    GET:async(request:Request)=>{
      const denial=await access(request,false);if(denial)return denial;
      try{
        const cards=readAdmissionCards(directory).sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')).slice(0,24);
        if(!await authorize(request))return privateResponse({error:'Reconnect the local owner session.'},403);
        return privateResponse({cards:cards.map(withApprovalDigests),control:observeWorkerAdmission(directory)});
      }catch{return privateResponse({error:'Approval records are unavailable.'},503);}
    },
    POST:async(request:Request)=>{
      const denial=await access(request,true);if(denial)return denial;
      if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return privateResponse({error:'JSON required.'},415);
      let action;
      try{action=Input.parse(await boundedBody(request));}
      catch{return privateResponse({error:'Supply exact admission approval fields.'},400);}
      const options={directory,authorize:()=>authorize(request)};
      try{
        const decision=action.operation==='request_admission'
          ? withApprovalDigests(await issueAdmissionCard(action.action,action.ownerUrgent,options))
          : await consumeAdmissionCardApproval(action,{...options,actorSource:'hub'});
        return privateResponse(decision);
      }catch(error){return error instanceof ProjectError?privateResponse({error:error.message},error.status)
        : privateResponse({error:'The operation could not be confirmed. Refresh the approval record.'},409);}
    },
  };
}
