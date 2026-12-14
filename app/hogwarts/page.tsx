import { headers } from 'next/headers';
import { hogwartsAccess } from '../../src/hogwarts/access';
import GreatHallThreePreview from './great-hall-three-preview';
import {castleRooms} from '../../src/lib/hogwarts/floor-map-layout';
import CastleOffice from './castle-office';
import Rooms from './_rooms/workspace';
import Operator from './_operator/workspace';
import Research from './_research/workspace';

export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{panel?:string;castle?:string|string[];room?:string|string[]}>}){
 const {castle,room,panel}=await searchParams;
 if(castle==='hall-3d') return <GreatHallThreePreview />;
 const request = new Request('http://127.0.0.1:3000/hogwarts', { headers: await headers() });
 const canReadRecords = !(await hogwartsAccess(request));
 const destination=castleRooms.find(item=>item.id===room||item.canonicalId===room);
 const workspace = panel === 'operator' ? {title:'Operator console', content:<Operator/>}
   : panel === 'rooms' ? {title:'Castle rooms', content:<Rooms/>}
   : panel === 'research' ? {title:'Research launch', content:<Research/>} : undefined;
 return <CastleOffice workspace={workspace} canReadRecords={canReadRecords} initialRoom={destination?.defaultEnabled ? destination.id : room === undefined ? 'great_hall' : 'overview'}/>;
}
