import assert from 'node:assert/strict';
import { test } from 'node:test';
import { castlePath, castleStops, createCastleWalk, moveCastleWalk, interactCastleWalk, dismissCastlePanel, jumpCastleWalk, searchCastleDestinations, castleDestination } from '../src/hogwarts/castle-walk.ts';
import { castleTiles, castleTileHalfWidth, castleTileHalfHeight, projectCastleTile } from '../src/hogwarts/castle-walk.ts';
import { CASTLE_ROOMS } from '../src/hogwarts/castle-rooms.ts';
import { castleAmbientCharacters } from '../src/hogwarts/castle-ambient.ts';
import { greatHallDais, greatHallHouseTables } from '../src/hogwarts/castle-walk.ts';

test('the Great Hall arrival reaches all three exits around the house tables and dais', () => {
  const arrival = createCastleWalk('hall');
  for (const occupied of [...greatHallHouseTables, greatHallDais]) {
    assert.ok(castleTiles.some(tile => tile.id === occupied && tile.room === 'Great Hall'));
    assert.equal(castlePath(arrival.tile, occupied), null);
  }
  assert.equal(moveCastleWalk({ ...arrival, tile: '1,5' }, 'up').tile, '1,5');
  for (const [destination, threshold] of [
    [castleStops.trophyCase, castleStops.trophyGallery],
    [castleStops.landing, castleStops.stair],
    [castleStops.kitchenTable, castleStops.kitchenStair],
  ]) {
    const route = castlePath(arrival.tile, destination);
    assert.ok(route, destination);
    assert.ok(route.includes(threshold), threshold);
    assert.equal(route.reduce(moveCastleWalk, arrival).tile, destination);
  }
  for (const row of [4, 6]) {
    const wall = { ...arrival, tile: `-1,${row}` };
    assert.equal(moveCastleWalk(wall, 'left'), wall);
  }
});

test('ambient characters follow closed, reachable tile loops with unique visual IDs', () => {
  const ids = new Set<string>();
  for (const character of castleAmbientCharacters) {
    assert.ok(!ids.has(character.id), character.id);
    ids.add(character.id);
    const [start, ...stops] = character.route;
    assert.ok(castlePath(castleStops.hall, start), character.id);
    if (character.id === 'sorting-hat') {
      assert.deepEqual(stops, []);
      continue;
    }
    assert.ok(stops.length >= 2, character.id);
    assert.equal(stops.at(-1), start, character.id);
    let previous: string = start;
    for (const stop of stops) {
      assert.deepEqual(castlePath(previous, stop), [stop], character.id);
      previous = stop;
    }
  }
});

test('the playable route crosses the stair and reaches the Library shelf and Great Hall', () => {
  let state = createCastleWalk();
  assert.strictEqual(moveCastleWalk(state, 'left'), state);
  const route = castlePath(state.tile, castleStops.shelf);
  assert.ok(route);
  assert.ok(route.indexOf(castleStops.stair) < route.indexOf(castleStops.landing));
  assert.ok(route.includes(castleStops.stair));
  assert.ok(route.includes(castleStops.landing));
  for (const tile of route) state = moveCastleWalk(state, tile);
  assert.equal(state.tile, castleStops.shelf);
  const memory = interactCastleWalk(state);
  assert.equal(memory.panel, 'memory');
  assert.equal(dismissCastlePanel(memory).tile, castleStops.shelf);
  assert.equal(dismissCastlePanel(memory).panel, null);
  assert.ok(castlePath(memory.tile, castleStops.hall)?.includes(castleStops.stair));
});

test('castle search includes only destinations on the current map and every result is reachable', () => {
  assert.deepEqual(searchCastleDestinations('   ').map(item => item.id), ['hall', 'trophy-room', 'stair', 'landing', 'library', 'restricted-section', 'transfiguration', 'charms', 'dada', 'hospital-wing', 'chamber-entrance', 'seventh-floor-gallery', 'room-of-requirement', 'headmasters-office', 'gryffindor', 'ravenclaw', 'kitchens', 'hufflepuff', 'dungeon-landing', 'potions', 'slytherin']);
  assert.deepEqual(searchCastleDestinations('  TEACHING   LAND  ').map(item => item.id), ['landing']);
  assert.deepEqual(searchCastleDestinations('memory').map(item => item.id), ['library']);
  assert.deepEqual(searchCastleDestinations('restricted section').map(item => item.id), ['restricted-section']);
  for (const destination of searchCastleDestinations('')) {
    assert.ok(castlePath(castleStops.hall, destination.tile));
    assert.equal(createCastleWalk(destination.id).tile, destination.tile);
  }
  assert.equal(castleDestination(['library', 'hall']), undefined);
  assert.equal(castleDestination('chamber-of-secrets'), undefined);
  assert.equal(createCastleWalk().tile, castleStops.hall);
});

test('every registry room has a reachable map destination or a marked threshold', () => {
  const aliases: Record<string, string> = { 'great-hall': 'hall', 'chamber-of-secrets': 'chamber-entrance' };
  for (const { roomId } of CASTLE_ROOMS) {
    const destination = castleDestination(aliases[roomId] ?? roomId);
    assert.ok(destination && castlePath(castleStops.hall, destination.tile), roomId);
  }
});

test('the dungeon stair and landing connect Potions and Slytherin to the kitchens', () => {
  const potions = createCastleWalk('potions');
  const slytherin = createCastleWalk('slytherin');
  const route = castlePath(castleStops.kitchenTable, potions.tile);
  assert.ok(route?.includes(castleStops.dungeonStair));
  assert.ok(route?.includes(castleStops.dungeonLanding));
  assert.deepEqual(route!.reduce(moveCastleWalk, createCastleWalk('kitchens')), potions);
  assert.ok(castlePath(potions.tile, slytherin.tile)?.includes(castleStops.dungeonLanding));
  assert.equal(interactCastleWalk(potions).panel, 'potions');
  assert.equal(interactCastleWalk(slytherin).panel, 'slytherin');
  assert.equal(searchCastleDestinations('black lake')[0]?.id, 'slytherin');
});

test('the Great Hall stairs lead to the kitchens and Hufflepuff through the barrel passage', () => {
  const kitchens = createCastleWalk('kitchens');
  const hufflepuff = createCastleWalk('hufflepuff');
  assert.ok(castlePath(castleStops.hall, kitchens.tile)?.includes(castleStops.kitchenStair));
  assert.ok(castlePath(kitchens.tile, hufflepuff.tile)?.includes(castleStops.barrelPassage));
  assert.equal(interactCastleWalk(kitchens).panel, 'kitchens');
  assert.equal(interactCastleWalk(hufflepuff).panel, 'hufflepuff');
  assert.equal(searchCastleDestinations('barrel')[0]?.id, 'hufflepuff');
});

test('the house towers use distinct stairs and block travel through the dividing wall', () => {
  const gryffindor = createCastleWalk('gryffindor');
  const ravenclaw = createCastleWalk('ravenclaw');
  assert.ok(castlePath(castleStops.seventhFloorGallery, gryffindor.tile)?.includes(castleStops.gryffindorStair));
  assert.ok(castlePath(castleStops.seventhFloorGallery, ravenclaw.tile)?.includes(castleStops.ravenclawStair));
  assert.equal(moveCastleWalk(gryffindor, 'right'), gryffindor);
  assert.equal(moveCastleWalk(ravenclaw, 'left'), ravenclaw);
  assert.equal(interactCastleWalk(gryffindor).panel, 'gryffindor');
  assert.equal(interactCastleWalk(ravenclaw).panel, 'ravenclaw');
  assert.equal(searchCastleDestinations('fat lady')[0]?.id, 'gryffindor');
  assert.equal(searchCastleDestinations('eagle knocker')[0]?.id, 'ravenclaw');
});

test('the Headmaster’s tower stair leads to a guarded threshold from the gallery', () => {
  const office = createCastleWalk('headmasters-office');
  assert.equal(office.tile, castleStops.headmasterThreshold);
  const route = castlePath(castleStops.seventhFloorGallery, office.tile);
  assert.ok(route?.includes(castleStops.headmasterStair));
  const atDoor = { ...office, tile: '-2,-3' };
  assert.equal(moveCastleWalk(atDoor, 'up'), atDoor);
  const panel = interactCastleWalk(office);
  assert.equal(panel.panel, 'headmaster');
  assert.deepEqual(dismissCastlePanel(panel), office);
  assert.equal(searchCastleDestinations('gargoyle')[0]?.id, 'headmasters-office');
});

test('the seventh-floor gallery connects to the Room of Requirement threshold', () => {
  const gallery = createCastleWalk('seventh-floor-gallery');
  const doorway = createCastleWalk('room-of-requirement');
  assert.ok(castlePath(castleStops.upperLanding, doorway.tile)?.includes(gallery.tile));
  assert.equal(searchCastleDestinations('barnabas')[0]?.id, 'room-of-requirement');
  const panel = interactCastleWalk(doorway);
  assert.equal(panel.panel, 'requirement');
  assert.deepEqual(dismissCastlePanel(panel), doorway);
  assert.equal(moveCastleWalk(doorway, 'up'), doorway);
  assert.ok(castlePath(doorway.tile, castleStops.hall)?.includes(castleStops.upperLanding));
});

test('room floors do not overlap in the isometric projection and cross-floor room edges stay blocked', () => {
  const rooms = castleTiles.filter(tile => tile.room !== 'Central stair');
  assert.equal(new Set(castleTiles.map(tile => tile.id)).size, castleTiles.length);
  for (const [index, tile] of rooms.entries()) {
    const position = projectCastleTile(tile);
    for (const neighbor of rooms.slice(index + 1)) {
      if (neighbor.room === tile.room) continue;
      const other = projectCastleTile(neighbor);
      const diamondDistance = Math.abs(position.x - other.x) / (2 * castleTileHalfWidth) +
        Math.abs(position.y - other.y) / (2 * castleTileHalfHeight);
      assert.ok(diamondDistance >= 1 - 1e-9, `${tile.room} ${tile.id} overlaps ${neighbor.room} ${neighbor.id}`);
      if (tile.level !== neighbor.level && Math.abs(tile.x - neighbor.x) + Math.abs(tile.y - neighbor.y) === 1) {
        const from = { ...createCastleWalk(), tile: tile.id };
        const back = { ...createCastleWalk(), tile: neighbor.id };
        assert.equal(moveCastleWalk(from, neighbor.id), from);
        assert.equal(moveCastleWalk(back, tile.id), back);
      }
    }
  }
});

test('the Chamber search stops at the sealed upper-floor entrance', () => {
  assert.equal(searchCastleDestinations('chamber of secrets')[0]?.id, 'chamber-entrance');
  const entrance = createCastleWalk('chamber-entrance');
  assert.equal(entrance.tile, castleStops.chamberBasin);
  const route = castlePath(castleStops.landing, entrance.tile);
  assert.ok(route?.includes(castleStops.upperLanding));
  assert.deepEqual(route!.reduce(moveCastleWalk, createCastleWalk('landing')), entrance);
  assert.equal(moveCastleWalk(entrance, 'down'), entrance);
  assert.equal(moveCastleWalk(entrance, 'left'), entrance);
  assert.equal(moveCastleWalk(entrance, 'up'), entrance);
  const panel = interactCastleWalk(entrance);
  assert.equal(panel.panel, 'chamber');
  assert.deepEqual(dismissCastlePanel(panel), entrance);
});

test('the washroom has a full tile of clearance from the ward and its own landing entrance', () => {
  const ward = castleTiles.filter(tile => tile.room === 'Hospital Wing');
  const washroom = castleTiles.filter(tile => tile.room === 'Washroom alcove');
  for (const alcove of washroom) for (const bed of ward) {
    const a = projectCastleTile(alcove);
    const b = projectCastleTile(bed);
    assert.ok(Math.abs(a.x - b.x) / (2 * castleTileHalfWidth) +
      Math.abs(a.y - b.y) / (2 * castleTileHalfHeight) >= 2);
  }
  const route = castlePath(castleStops.hospitalDesk, castleStops.chamberBasin);
  assert.ok(route?.includes('5,2'));
  assert.ok(route?.includes('4,2'));
});

test('the upper stair reaches the Hospital Wing and rejects a cross-floor shortcut', () => {
  const ward = createCastleWalk('hospital-wing');
  assert.equal(ward.tile, castleStops.hospitalDesk);
  const landing = createCastleWalk('landing');
  const route = castlePath(landing.tile, ward.tile);
  assert.ok(route?.includes(castleStops.upperStair));
  assert.ok(route?.includes(castleStops.upperLanding));
  assert.deepEqual(route!.reduce(moveCastleWalk, landing), ward);
  const nextToClassroom = { ...ward, tile: '5,0' };
  assert.equal(moveCastleWalk(nextToClassroom, 'right'), nextToClassroom);
  const opened = interactCastleWalk(ward);
  assert.equal(opened.panel, 'hospital');
  assert.deepEqual(dismissCastlePanel(opened), ward);
});

test('the Library and Classroom 3C each clear the Great Hall and Transfiguration by at least one tile', () => {
  const inner = castleTiles.filter(tile => tile.room === 'Great Hall' || tile.room === 'Transfiguration Classroom');
  const outer = castleTiles.filter(tile => tile.room === 'Library' || tile.room === 'Defense Against the Dark Arts');
  for (const roomTile of outer) for (const neighbor of inner) {
    const a = projectCastleTile(roomTile);
    const b = projectCastleTile(neighbor);
    assert.ok(Math.abs(a.x - b.x) / (2 * castleTileHalfWidth) +
      Math.abs(a.y - b.y) / (2 * castleTileHalfHeight) >= 2 - 1e-9, `${roomTile.room} near ${neighbor.room}`);
  }
});

test('teaching rooms stay within eight walking steps of the central landing', () => {
  for (const destination of [castleStops.shelf, castleStops.defenseDisplay]) {
    const route = castlePath(castleStops.landing, destination);
    assert.ok(route && route.length <= 8, `Teaching route to ${destination} is too long`);
  }
});

test('Classroom 3C connects to both the Teaching Landing and the Library return passage', () => {
  assert.ok(castlePath(castleStops.landing, castleStops.defenseDisplay)?.includes(castleStops.defenseEntrance));
  const library = { ...createCastleWalk('library'), tile: '12,7' };
  const route = castlePath(library.tile, castleStops.defenseDisplay);
  assert.ok(route?.includes(castleStops.defenseReturn));
  const arrived = route!.reduce(moveCastleWalk, library);
  const display = interactCastleWalk(arrived);
  assert.equal(display.panel, 'dada');
  assert.deepEqual(dismissCastlePanel(display), createCastleWalk('dada'));
  assert.equal(searchCastleDestinations('defence 3c')[0]?.id, 'dada');
});

test('Charms connects through the classroom passage and the lectern retracts in place', () => {
  const room = createCastleWalk('charms');
  assert.equal(room.tile, castleStops.charmsLectern);
  const route = castlePath(castleStops.shelf, room.tile);
  assert.ok(route?.includes(castleStops.charmsPassage));
  const panel = interactCastleWalk(room);
  assert.equal(panel.panel, 'charms');
  assert.deepEqual(dismissCastlePanel(panel), room);
  assert.equal(searchCastleDestinations('classroom 2e')[0]?.id, 'charms');
});

test('the Transfiguration classroom connects through the teaching corridor', () => {
  const desk = createCastleWalk('transfiguration');
  assert.equal(desk.tile, castleStops.transfigurationDesk);
  const route = castlePath(castleStops.shelf, desk.tile);
  assert.ok(route?.includes(castleStops.transfigurationDoor));
  assert.equal(route!.reduce(moveCastleWalk, createCastleWalk('library')).tile, desk.tile);
  assert.equal(interactCastleWalk(desk).panel, 'transfiguration');
  assert.equal(searchCastleDestinations('classroom 1b')[0]?.id, 'transfiguration');
});

test('the Restricted Section deep link ends at its Library threshold', () => {
  const threshold = createCastleWalk('restricted-section');
  assert.equal(threshold.tile, castleStops.restrictedThreshold);
  assert.equal(castlePath(castleStops.shelf, threshold.tile)?.length, 3);
  assert.equal(castlePath(threshold.tile, '16,8'), null);
  assert.equal(moveCastleWalk(threshold, 'down'), threshold);
  const notice = interactCastleWalk(threshold);
  assert.equal(notice.panel, 'restricted');
  assert.equal(dismissCastlePanel(notice).tile, threshold.tile);
});

test('the Trophy Room connects only through its side gallery and its display closes in place', () => {
  const route = castlePath(castleStops.hall, castleStops.trophyCase);
  assert.ok(route?.includes(castleStops.trophyGallery));
  const arrived = route!.reduce(moveCastleWalk, createCastleWalk());
  const display = interactCastleWalk(arrived);
  assert.equal(display.panel, 'trophy');
  assert.equal(moveCastleWalk(display, 'left'), display);
  const closed = dismissCastlePanel(display);
  assert.equal(closed.panel, null);
  assert.equal(closed.tile, castleStops.trophyCase);
  assert.equal(jumpCastleWalk(display, 'hall').panel, null);
  assert.deepEqual(searchCastleDestinations('display cases').map(item => item.id), ['trophy-room']);
});

test('the landing encounter and shortcuts use presentation state only', () => {
  const hall = createCastleWalk();
  assert.strictEqual(interactCastleWalk(hall), hall);
  const landing = castlePath(hall.tile, castleStops.landing)?.reduce(moveCastleWalk, hall);
  assert.ok(landing);
  const greeting = interactCastleWalk(landing);
  assert.match(greeting.notice, /McGonagall/);
  assert.equal(greeting.panel, null);
  assert.equal(jumpCastleWalk(greeting, 'library').tile, castleStops.shelf);
  assert.equal(jumpCastleWalk(interactCastleWalk(jumpCastleWalk(greeting, 'library')), 'hall').panel, null);
  assert.equal(castlePath(hall.tile, '99,99'), null);
});
