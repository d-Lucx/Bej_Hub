import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CASTLE_ROOMS,
  findCastleRoom,
  listCastleRooms,
} from '../src/hogwarts/castle-rooms.ts';

test('castle room registry covers canonical Hogwarts rooms with safety boundaries and deep links', () => {
  const rooms = listCastleRooms();
  assert.ok(rooms.length >= 14);
  const chamber = findCastleRoom('chamber-of-secrets');
  assert.ok(chamber);
  assert.equal(chamber.defaultEnabled, false);
  assert.equal(chamber.status, 'planned');

  const greatHall = findCastleRoom('great-hall');
  assert.ok(greatHall);
  assert.equal(greatHall.status, 'active');
  assert.ok(greatHall.route.startsWith('/hogwarts'));

  assert.equal(new Set(CASTLE_ROOMS.map(r => r.roomId)).size, CASTLE_ROOMS.length);
});
