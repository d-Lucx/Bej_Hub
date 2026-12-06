import { localOwnerAccess } from './local-owner.ts';
import { hostedOffice } from './connection.ts';
import { officeAccess } from '../web-auth.ts';
export const privateResponse = (body:unknown,status=200) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function hogwartsAccess(request:Request):Promise<Response|null> {
  if (hostedOffice()) {
    const access=await officeAccess(request);
    return access.error??(access.email?null:privateResponse({error:'Remote owner authentication is not configured.'},503));
  }
  return await localOwnerAccess(request)?null:privateResponse({error:'Connect your local owner session.'},401);
}
