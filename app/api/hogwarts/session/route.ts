import { consumeOwnerBootstrap, endOwnerSession, trustedLocal } from '../../../../src/hogwarts/local-owner.ts';
import { hostedOffice } from '../../../../src/hogwarts/connection.ts';
import { privateResponse } from '../../../../src/hogwarts/access.ts';
export const runtime='nodejs';
export async function POST(request:Request) {
  if(hostedOffice()||!trustedLocal(request,true))return privateResponse({error:'Use the local owner connection screen.'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return privateResponse({error:'JSON required.'},415);
  let body:{code?:unknown};
  try { const raw=await request.text();if(raw.length>256)throw new Error();body=JSON.parse(raw); }catch{return privateResponse({error:'Enter the one-use owner code.'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.code!=='string')return privateResponse({error:'Enter the one-use owner code.'},400);
  const token=await consumeOwnerBootstrap(body.code);
  if(!token)return privateResponse({error:'This code is invalid, expired or already used. Generate a new one locally.'},401);
  const result=privateResponse({connected:true});
  result.headers.set('Set-Cookie',`bej_hogwarts=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);
  return result;
}
export async function DELETE(request:Request) {
  if(hostedOffice()||!trustedLocal(request,true))return privateResponse({error:'Use the local owner connection screen.'},403);
  await endOwnerSession(request);
  const result=privateResponse({connected:false});result.headers.set('Set-Cookie','bej_hogwarts=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return result;
}
