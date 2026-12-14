import { headers } from 'next/headers';
import { hogwartsAccess } from '../../src/hogwarts/access';
import HogwartsOffice from './today-client';
import CastleWalk from './castle-walk-client';
import GreatHallThreePreview from './great-hall-three-preview';
import {castleDestination} from '../../src/hogwarts/castle-walk';
import {castleRooms} from '../../src/lib/hogwarts/floor-map-layout';
import CastleOffice from './castle-office';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{castle?:string|string[];mode?:string|string[];room?:string|string[]}>}){
 const {castle,mode,room}=await searchParams;
 if(castle==='hall-3d'||castle==='hall-art') return <GreatHallThreePreview />;
 if(castle==='walk'){
  const live=mode==='live';
  const destination=castleDestination(room)?.id;
  return <CastleWalk key={JSON.stringify([live,destination])} live={live} destination={destination}/>;
 }
 const request = new Request('http://127.0.0.1:3000/hogwarts', { headers: await headers() });
 const canReadRecords = !(await hogwartsAccess(request));
 if(castle==='legacy') return <HogwartsOffice canReadRecords={canReadRecords}/>;
 const destination=castleRooms.find(item=>item.id===room||item.canonicalId===room);
 return <CastleOffice canReadRecords={canReadRecords} initialRoom={destination?.defaultEnabled ? destination.id : room === undefined ? 'great_hall' : 'overview'}/>;
}
