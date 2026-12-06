import { officeAccess } from './web-auth.ts';
import { z } from 'zod';
export async function privateRoute(request: Request, mutation: boolean, handler: () => Promise<Response>) {
  const access = await officeAccess(request, mutation); if (access.error) return access.error;
  try { return access.finish!(await handler()); }
  catch(error) { return access.finish!(Response.json({ error: error instanceof z.ZodError ? 'Check the fields and try again.' : 'The request could not finish. Refresh and check the database migration and connection.' }, { status: error instanceof z.ZodError ? 400 : 503 })); }
}
export async function jsonBody(request: Request, limit = 24000) { const text = await request.text(); if (text.length > limit) throw new z.ZodError([]); try { return JSON.parse(text); } catch { throw new z.ZodError([]); } }
