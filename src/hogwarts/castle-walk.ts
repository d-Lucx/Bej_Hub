export type CastleDirection = 'left' | 'right' | 'up' | 'down';
type WalkRoom = 'Great Hall' | 'Side gallery' | 'Trophy Room' | 'Central stair' | 'Teaching landing' | 'Library' |
  'Transfiguration Classroom' | 'Charms Classroom' | 'Defense Against the Dark Arts' | 'Upper landing' | 'Hospital Wing' | 'Washroom alcove' |
  'Seventh-floor gallery' | 'Room of Requirement threshold' | 'Headmaster’s Office threshold' |
  'Gryffindor Common Room' | 'Ravenclaw Common Room' | 'Kitchens' | 'Kitchen passage' | 'Hufflepuff Common Room' |
  'Dungeon landing' | 'Potions Classroom' | 'Slytherin Common Room';

export const castleStops = {
  hall: '-1,8',
  trophyGallery: '-1,5',
  trophyCase: '-4,5',
  stair: '5,5',
  landing: '7,5',
  shelf: '15,5',
  restrictedThreshold: '16,7',
  transfigurationDoor: '8,3',
  transfigurationDesk: '8,1',
  charmsPassage: '8,-1',
  charmsLectern: '7,-3',
  defenseEntrance: '8,6',
  defenseDisplay: '10,9',
  defenseReturn: '12,8',
  upperStair: '7,4',
  upperLanding: '5,3',
  hospitalDesk: '4,0',
  chamberBasin: '3,2',
  seventhFloorGallery: '-2,2',
  requirementDoor: '-4,1',
  headmasterStair: '-2,0',
  headmasterThreshold: '-2,-2',
  gryffindorStair: '0,0',
  gryffindorPortrait: '0,-3',
  ravenclawStair: '1,0',
  ravenclawDoor: '1,-3',
  kitchenStair: '2,9',
  kitchenTable: '3,11',
  barrelPassage: '1,11',
  hufflepuffBarrels: '0,11',
  dungeonStair: '4,13',
  dungeonLanding: '4,15',
  potionsBench: '3,17',
  slytherinWall: '7,16',
} as const;

export const greatHallHouseTables = ['1,4', '3,4', '1,7', '3,7'] as const;
export const greatHallDais = '4,3';
const greatHallFurniture = new Set<string>([...greatHallHouseTables, greatHallDais]);

const castleDestinations = [
  { id: 'hall', title: 'Great Hall', tile: castleStops.hall, keywords: 'ground floor' },
  { id: 'trophy-room', title: 'Trophy Room', tile: castleStops.trophyCase, keywords: 'ground floor side gallery display cases delivery history' },
  { id: 'stair', title: 'Central stair', tile: castleStops.stair, keywords: 'stairs between floors' },
  { id: 'landing', title: 'Teaching landing', tile: castleStops.landing, keywords: 'teaching floor mcgonagall' },
  { id: 'library', title: 'Library', tile: castleStops.shelf, keywords: 'teaching floor memory shelf' },
  { id: 'restricted-section', title: 'Restricted Section threshold', tile: castleStops.restrictedThreshold, keywords: 'library teaching floor rope gate' },
  { id: 'transfiguration', title: 'Transfiguration Classroom', tile: castleStops.transfigurationDesk, keywords: 'teaching floor classroom 1b mcgonagall demonstration desk' },
  { id: 'charms', title: 'Charms Classroom', tile: castleStops.charmsLectern, keywords: 'teaching floor classroom 2e flitwick feather lectern' },
  { id: 'dada', title: 'Defense Against the Dark Arts', tile: castleStops.defenseDisplay, keywords: 'teaching floor defence classroom 3c dragon exhibit' },
  { id: 'hospital-wing', title: 'Hospital Wing', tile: castleStops.hospitalDesk, keywords: 'upper floor upper landing infirmary ward recovery desk' },
  { id: 'chamber-entrance', title: 'Sealed Chamber entrance', tile: castleStops.chamberBasin, keywords: 'chamber of secrets washroom alcove basin myrtle upper floor' },
  { id: 'seventh-floor-gallery', title: 'Seventh-floor gallery', tile: castleStops.seventhFloorGallery, keywords: 'seventh floor upper stairs tower passage' },
  { id: 'room-of-requirement', title: 'Room of Requirement threshold', tile: castleStops.requirementDoor, keywords: 'seventh floor barnabas tapestry temporary teams' },
  { id: 'headmasters-office', title: 'Headmaster’s Office threshold', tile: castleStops.headmasterThreshold, keywords: 'headmaster headmasters office tower gargoyle griffin' },
  { id: 'gryffindor', title: 'Gryffindor Common Room', tile: castleStops.gryffindorPortrait, keywords: 'tower fat lady portrait' },
  { id: 'ravenclaw', title: 'Ravenclaw Common Room', tile: castleStops.ravenclawDoor, keywords: 'tower bronze eagle knocker research' },
  { id: 'kitchens', title: 'Kitchens', tile: castleStops.kitchenTable, keywords: 'lower floor fruit painting preparation tables' },
  { id: 'hufflepuff', title: 'Hufflepuff Common Room', tile: castleStops.hufflepuffBarrels, keywords: 'lower floor barrel round door' },
  { id: 'dungeon-landing', title: 'Dungeon landing', tile: castleStops.dungeonLanding, keywords: 'lower floor dungeon stairs' },
  { id: 'potions', title: 'Potions Classroom', tile: castleStops.potionsBench, keywords: 'dungeons workbench cauldron' },
  { id: 'slytherin', title: 'Slytherin Common Room', tile: castleStops.slytherinWall, keywords: 'dungeons black lake hidden wall green lamp' },
] as const;
export type CastleDestinationId = typeof castleDestinations[number]['id'];

export function castleDestination(value: unknown) {
  return castleDestinations.find(destination => destination.id === value);
}

export function searchCastleDestinations(query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  return castleDestinations.filter(({ title, keywords }) => {
    const searchable = (title + ' ' + keywords).toLowerCase();
    return terms.every(term => searchable.includes(term));
  });
}

function rectangle(room: WalkRoom, level: number, x: number, y: number, width: number, height: number) {
  return Array.from({ length: width * height }, (_, index) => {
    const column = x + index % width;
    const row = y + Math.floor(index / width);
    return { id: `${column},${row}`, x: column, y: row, room, level };
  });
}

export const castleTiles = [
  ...rectangle('Trophy Room', 0, -5, 4, 4, 3),
  ...rectangle('Side gallery', 0, -1, 5, 1, 1),
  ...rectangle('Great Hall', 0, 0, 3, 5, 6),
  ...rectangle('Great Hall', 0, -1, 3, 1, 2),
  ...rectangle('Great Hall', 0, -1, 6, 1, 3),
  ...rectangle('Great Hall', 0, 5, 6, 1, 3),
  ...rectangle('Central stair', 0.33, 5, 5, 1, 1),
  ...rectangle('Central stair', 0.67, 6, 5, 1, 1),
  ...rectangle('Teaching landing', 1, 7, 5, 5, 1),
  ...rectangle('Teaching landing', 1, 8, 3, 1, 2),
  ...rectangle('Transfiguration Classroom', 1, 6, 0, 4, 3),
  ...rectangle('Teaching landing', 1, 8, -1, 1, 1),
  ...rectangle('Charms Classroom', 1, 6, -4, 3, 3),
  ...rectangle('Library', 1, 12, 3, 5, 5),
  ...rectangle('Teaching landing', 1, 8, 6, 1, 3),
  ...rectangle('Defense Against the Dark Arts', 1, 9, 8, 3, 3),
  ...rectangle('Teaching landing', 1, 12, 8, 1, 1),
  ...rectangle('Central stair', 1.33, 7, 4, 1, 1),
  ...rectangle('Central stair', 1.67, 6, 4, 1, 1),
  ...rectangle('Upper landing', 2, 6, 3, 1, 1),
  ...rectangle('Upper landing', 2, 5, 2, 1, 2),
  ...rectangle('Hospital Wing', 2, 2, -1, 4, 2),
  ...rectangle('Upper landing', 2, 5, 1, 1, 1),
  ...rectangle('Washroom alcove', 2, 3, 2, 2, 1),
  ...rectangle('Upper landing', 2, 2, 1, 1, 2),
  ...rectangle('Central stair', 2.33, 1, 2, 1, 1),
  ...rectangle('Central stair', 2.67, 0, 2, 1, 1),
  ...rectangle('Seventh-floor gallery', 3, -2, 2, 2, 1),
  ...rectangle('Room of Requirement threshold', 3, -5, 1, 3, 3),
  ...rectangle('Seventh-floor gallery', 3, -2, 1, 1, 1),
  ...rectangle('Central stair', 3.33, -2, 0, 1, 1),
  ...rectangle('Central stair', 3.67, -2, -1, 1, 1),
  ...rectangle('Headmaster’s Office threshold', 4, -3, -3, 3, 2),
  ...rectangle('Seventh-floor gallery', 3, -1, 1, 3, 1),
  ...rectangle('Central stair', 3.33, 0, 0, 2, 1),
  ...rectangle('Central stair', 3.67, 0, -1, 2, 1),
  ...rectangle('Gryffindor Common Room', 4, 0, -3, 1, 2),
  ...rectangle('Ravenclaw Common Room', 4, 1, -3, 2, 2),
  ...rectangle('Central stair', -0.33, 2, 9, 1, 1),
  ...rectangle('Central stair', -0.67, 2, 10, 1, 1),
  ...rectangle('Kitchens', -1, 2, 11, 4, 2),
  ...rectangle('Kitchen passage', -1, 1, 11, 1, 1),
  ...rectangle('Hufflepuff Common Room', -1, -1, 11, 2, 3),
  ...rectangle('Central stair', -1.33, 4, 13, 1, 1),
  ...rectangle('Central stair', -1.67, 4, 14, 1, 1),
  ...rectangle('Dungeon landing', -2, 4, 15, 2, 1),
  ...rectangle('Potions Classroom', -2, 2, 16, 3, 3),
  ...rectangle('Slytherin Common Room', -2, 6, 15, 3, 3),
];

export const castleTileHalfWidth = 42;
export const castleTileHalfHeight = 21;

export function projectCastleTile({ x, y, level }: typeof castleTiles[number]) {
  return {
    x: 746 + (x - y) * castleTileHalfWidth,
    y: 477 + (x + y) * castleTileHalfHeight - level * 70,
  };
}

const tilesById = new Map(castleTiles.map(tile => [tile.id, tile]));
const blockedCastleEdges = new Set([
  '-1,4/-2,4', '-1,6/-2,6', '-1,4/-1,5', '-1,5/-1,6', // Trophy gallery walls.
  '5,5/5,6', // Teaching stair railing.
  '7,4/8,4', // Railing between the stair and teaching corridor.
  '2,2/3,2', // Washroom wall faces the gallery approach.
  '-2,1/-3,1', // Wall beside the Room of Requirement.
  '-1,-2/0,-2', '-1,-3/0,-3', '0,-2/1,-2', '0,-3/1,-3', // Tower walls.
  '0,0/1,0', '0,-1/1,-1', '-2,-1/-1,-1', // Separate stairs.
]);
const directions: Record<CastleDirection, readonly [number, number]> = {
  left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1],
};

export function castleTile(id: string) {
  return tilesById.get(id);
}

function neighbors(id: string): string[] {
  const tile = castleTile(id);
  if (!tile || greatHallFurniture.has(id)) return [];
  return Object.values(directions)
    .map(([dx, dy]) => `${tile.x + dx},${tile.y + dy}`)
    .filter(next => {
      const adjacent = castleTile(next);
      return adjacent && !greatHallFurniture.has(next) && Math.abs(adjacent.level - tile.level) <= 0.5 &&
        !blockedCastleEdges.has([id, next].sort().join('/'));
    });
}

export function castlePath(from: string, to: string): string[] | null {
  if (!castleTile(from) || !castleTile(to) || greatHallFurniture.has(from) || greatHallFurniture.has(to)) return null;
  const previous = new Map<string, string | null>([[from, null]]);
  const queue = [from];
  for (const tile of queue) {
    if (tile === to) {
      const path: string[] = [];
      for (let step = to; step !== from; step = previous.get(step)!) path.push(step);
      return path.reverse();
    }
    for (const next of neighbors(tile)) {
      if (previous.has(next)) continue;
      previous.set(next, tile);
      queue.push(next);
    }
  }
  return null;
}

export interface CastleWalkState {
  tile: string;
  panel: 'memory' | 'trophy' | 'restricted' | 'transfiguration' | 'charms' | 'dada' | 'hospital' | 'chamber' | 'requirement' | 'headmaster' |
    'gryffindor' | 'ravenclaw' | 'kitchens' | 'hufflepuff' | 'potions' | 'slytherin' | null;
  notice: string;
}

export function createCastleWalk(destination?: CastleDestinationId): CastleWalkState {
  return { tile: castleDestination(destination)?.tile ?? castleStops.hall, panel: null, notice: '' };
}

export function moveCastleWalk(state: CastleWalkState, input: string): CastleWalkState {
  const current = castleTile(state.tile);
  if (!current || state.panel) return state;
  const vector = directions[input as CastleDirection];
  const next = vector ? `${current.x + vector[0]},${current.y + vector[1]}` : input;
  if (!neighbors(state.tile).includes(next)) return state;
  return {
    ...state,
    tile: next,
    notice: next === castleStops.landing ? 'Professor McGonagall is waiting at the landing.' : '',
  };
}

export function interactCastleWalk(state: CastleWalkState): CastleWalkState {
  if (state.panel) return state;
  if (state.tile === castleStops.shelf) return { ...state, panel: 'memory', notice: '' };
  if (state.tile === castleStops.trophyCase) return { ...state, panel: 'trophy', notice: '' };
  if (state.tile === castleStops.restrictedThreshold) return { ...state, panel: 'restricted', notice: '' };
  if (state.tile === castleStops.transfigurationDesk) return { ...state, panel: 'transfiguration', notice: '' };
  if (state.tile === castleStops.charmsLectern) return { ...state, panel: 'charms', notice: '' };
  if (state.tile === castleStops.defenseDisplay) return { ...state, panel: 'dada', notice: '' };
  if (state.tile === castleStops.hospitalDesk) return { ...state, panel: 'hospital', notice: '' };
  if (state.tile === castleStops.chamberBasin) return { ...state, panel: 'chamber', notice: '' };
  if (state.tile === castleStops.requirementDoor) return { ...state, panel: 'requirement', notice: '' };
  if (state.tile === castleStops.headmasterThreshold) return { ...state, panel: 'headmaster', notice: '' };
  if (state.tile === castleStops.gryffindorPortrait) return { ...state, panel: 'gryffindor', notice: '' };
  if (state.tile === castleStops.ravenclawDoor) return { ...state, panel: 'ravenclaw', notice: '' };
  if (state.tile === castleStops.kitchenTable) return { ...state, panel: 'kitchens', notice: '' };
  if (state.tile === castleStops.hufflepuffBarrels) return { ...state, panel: 'hufflepuff', notice: '' };
  if (state.tile === castleStops.potionsBench) return { ...state, panel: 'potions', notice: '' };
  if (state.tile === castleStops.slytherinWall) return { ...state, panel: 'slytherin', notice: '' };
  if (state.tile === castleStops.landing) {
    return { ...state, notice: 'Professor McGonagall: The Library is just along the teaching corridor.' };
  }
  return state;
}

export function dismissCastlePanel(state: CastleWalkState): CastleWalkState {
  return { ...state, panel: null };
}

export function jumpCastleWalk(state: CastleWalkState, room: CastleDestinationId): CastleWalkState {
  return { ...state, ...createCastleWalk(room) };
}
