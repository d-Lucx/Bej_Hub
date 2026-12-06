import {buildPilotReview} from './pilot-review.ts';
import {privateLaunchOwnerAccess} from './codex-launch-operator.ts';
import {trustedLocal} from './local-owner.ts';
import {hostedOffice} from './connection.ts';
import {privateResponse} from './access.ts';
import type {PilotReview} from './pilot-review-contracts.ts';
export function createPilotReviewHandlers(deps:{localMode?:()=>boolean;authorize?:(request:Request)=>Promise<boolean>;build?:(options:{projectId?:string})=>Promise<PilotReview>}={}){
 const authorize=deps.authorize??privateLaunchOwnerAccess;
 return {GET:async(request:Request)=>{
  if(request.method!=='GET')return privateResponse({error:'Read-only review.'},405);
  if(!(deps.localMode?.()??!hostedOffice())||!trustedLocal(request,false))return privateResponse({error:'Pilot reviews are available in the local office only.'},403);
  const query=new URL(request.url).searchParams,keys=[...query.keys()];
  if(keys.some(key=>key!=='projectId')||keys.length>1||(query.has('projectId')&&!/^[a-f0-9]{24}$/.test(query.get('projectId')!)))return privateResponse({error:'Select one project; source paths and policy are controller-owned.'},400);
  try{
   if(!await authorize(request))return privateResponse({error:'Connect a current owner session with verified private Windows storage.'},401);
   const projectId=query.get('projectId')??undefined,review=await (deps.build??buildPilotReview)({projectId});
   if(!await authorize(request))return privateResponse({error:'Owner session changed. Reconnect before reviewing.'},401);
   return privateResponse({review});
  }catch{return privateResponse({error:'Pilot draft unavailable. Verify the saved Bej Hub project, selected source files and configured vault boundary before refreshing.'},503);}
 }};
}
