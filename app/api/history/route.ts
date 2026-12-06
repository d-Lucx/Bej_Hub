import { privateRoute } from '../../../src/http.ts';
import { readHistory, missionView } from '../../../src/history.ts';
import { readMission } from '../../../src/mission-store.ts';
import { z } from 'zod';
export const dynamic = 'force-dynamic';
export function GET(request: Request) {
  return privateRoute(request,false,async () => {
    const params = new URL(request.url).searchParams;
    if (params.has('id')) return Response.json(missionView(await readMission(z.uuid().parse(params.get('id')))));
    return Response.json(await readHistory(Object.fromEntries(params)));
  });
}
