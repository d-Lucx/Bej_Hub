import { headers } from 'next/headers';
import { hogwartsAccess } from '../../src/hogwarts/access';
import GreatHallThreePreview from './great-hall-three-preview';
import {castleRooms} from '../../src/lib/hogwarts/floor-map-layout';
import CastleOffice from './castle-office';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{castle?:string|string[];room?:string|string[]}>}){
 const {castle,room}=await searchParams;
 if(castle==='hall-3d') return <GreatHallThreePreview />;
 const request = new Request('http://127.0.0.1:3000/hogwarts', { headers: await headers() });
 const canReadRecords = !(await hogwartsAccess(request));
 const destination=castleRooms.find(item=>item.id===room||item.canonicalId===room);
 return <CastleOffice canReadRecords={canReadRecords} initialRoom={destination?.defaultEnabled ? destination.id : room === undefined ? 'great_hall' : 'overview'}/>;
}
