import { privateRoute, jsonBody } from '../../../src/http.ts';
import { readPreferences, savePreferences } from '../../../src/preferences.ts';
export const dynamic = 'force-dynamic';
export function GET(request: Request) { return privateRoute(request,false,async () => Response.json(await readPreferences())); }
export function PUT(request: Request) { return privateRoute(request,true,async () => Response.json(await savePreferences(await jsonBody(request,60000)))); }
