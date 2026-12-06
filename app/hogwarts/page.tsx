import HogwartsOffice from './today-client';
import CastleWalk from './castle-walk-client';
import GreatHallArtPreview from './great-hall-art-preview';
import GreatHallThreePreview from './great-hall-three-preview';
import {castleDestination} from '../../src/hogwarts/castle-walk';
import {castleRooms} from '../../src/lib/hogwarts/floor-map-layout';
import CastleOffice from './castle-office';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{castle?:string|string[];mode?:string|string[];room?:string|string[]}>}){
 const {castle,mode,room}=await searchParams;
 if(castle==='hall-3d') return <GreatHallThreePreview />;
 if(castle==='hall-art') return <GreatHallArtPreview />;
 if(castle==='walk'){
  const live=mode==='live';
  const destination=castleDestination(room)?.id;
  return <CastleWalk key={JSON.stringify([live,destination])} live={live} destination={destination}/>;
 }
 if(castle==='legacy') return <HogwartsOffice/>;
 const destination=castleRooms.find(item=>item.id===room||item.canonicalId===room);
 return <CastleOffice initialRoom={destination?.defaultEnabled?destination.id:'overview'}/>;
}
