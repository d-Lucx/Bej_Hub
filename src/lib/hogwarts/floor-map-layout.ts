import { CASTLE_ROOMS } from '../../hogwarts/castle-rooms.ts';

type CameraPoint = readonly [number, number, number];

/** Gemini camera positions mapped onto the Hub room directory. */
const layout = [
  { id: 'great_hall', canonicalId: 'great-hall', floor: 'main', cameraPosition: [0, 15.5, 20.5], cameraTarget: [0, 1.4, -1.0] },
  { id: 'library', canonicalId: 'library', floor: 'main', cameraPosition: [-17.0, 9.2, 4.5], cameraTarget: [-23.0, 1.4, -3.5] },
  { id: 'restricted_section', canonicalId: 'library', floor: 'main', cameraPosition: [-16.8, 8.2, -8.5], cameraTarget: [-23.0, 1.3, -15.2] },
  { id: 'transfiguration', canonicalId: 'transfiguration', floor: 'main', cameraPosition: [-17.5, 8.2, -13.2], cameraTarget: [-12.5, 1.3, -20.2] },
  { id: 'charms', canonicalId: 'charms', floor: 'main', cameraPosition: [17.5, 8.2, -13.2], cameraTarget: [12.5, 1.3, -20.2] },
  { id: 'dada', canonicalId: 'dada', floor: 'main', cameraPosition: [28.2, 8.8, 8.2], cameraTarget: [22.0, 1.3, 1.5] },
  { id: 'hufflepuff_common', canonicalId: 'hufflepuff', floor: 'main', cameraPosition: [-16.5, 8.2, 16.2], cameraTarget: [-23.0, 1.2, 9.5] },
  { id: 'hospital_wing', canonicalId: 'hospital-wing', floor: 'main', cameraPosition: [28.2, 8.2, 19.5], cameraTarget: [22.0, 1.2, 13.0] },
  { id: 'trophy_room', canonicalId: 'trophy-room', floor: 'main', cameraPosition: [0, 8.8, 30.8], cameraTarget: [0, 1.4, 22.2] },
  { id: 'headmaster_office', canonicalId: 'headmasters-office', floor: 'upper', cameraPosition: [30.5, 11.8, -11.8], cameraTarget: [26.5, 5.2, -20.2] },
  { id: 'gryffindor_tower', canonicalId: 'gryffindor', floor: 'upper', cameraPosition: [-16.2, 11.8, 28.8], cameraTarget: [-23.0, 5.0, 22.0] },
  { id: 'ravenclaw_tower', canonicalId: 'ravenclaw', floor: 'upper', cameraPosition: [-28.0, 12.2, 4.2], cameraTarget: [-34.8, 5.0, -3.5] },
  { id: 'room_of_requirement', canonicalId: 'room-of-requirement', floor: 'upper', cameraPosition: [5.5, 11.4, -18.5], cameraTarget: [0, 4.8, -26.0] },
  { id: 'slytherin_dungeon', canonicalId: 'slytherin', floor: 'dungeon', cameraPosition: [25.5, 4.4, -2.0], cameraTarget: [21.5, -1.4, -9.5] },
  { id: 'potions_dungeon', canonicalId: 'potions', floor: 'dungeon', cameraPosition: [38.0, 4.4, -2.0], cameraTarget: [33.5, -1.4, -9.5] },
  { id: 'chamber_of_secrets', canonicalId: 'chamber-of-secrets', floor: 'dungeon', cameraPosition: [8.2, 4.4, 31.2], cameraTarget: [12.8, -1.4, 24.0] },
] as const satisfies readonly {
  id: string;
  canonicalId: string;
  floor: 'main' | 'upper' | 'dungeon';
  cameraPosition: CameraPoint;
  cameraTarget: CameraPoint;
}[];

export type RoomId = (typeof layout)[number]['id'];

export const castleRooms = layout.map(room => {
  const canonical = CASTLE_ROOMS.find(item => item.roomId === room.canonicalId);
  const restricted = room.id === 'restricted_section' || canonical?.wing === 'restricted';
  return {
    ...room,
    title: room.id === 'restricted_section' ? 'Restricted Section' : canonical?.title ?? room.id,
    route: canonical?.route ?? '/hogwarts?panel=rooms',
    defaultEnabled: canonical?.defaultEnabled ?? false,
    restricted,
  };
});
