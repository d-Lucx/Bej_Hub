import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCastleHandoffEvent, castleHandoffWaypoints, castleHandoffPreview,
  createCastleHandoff, finishCastleHandoff, syncCastleHandoff,
} from '../src/hogwarts/castle-handoff.ts';
import { castlePath } from '../src/hogwarts/castle-walk.ts';

const [handoff, working] = castleHandoffPreview;

test('the scroll follows adjacent authored tiles between the preview stations', () => {
  for (const [index, tile] of castleHandoffWaypoints.entries()) {
    if (index) assert.deepEqual(castlePath(castleHandoffWaypoints[index - 1], tile), [tile]);
  }
});

test('work received during flight appears after the visual arrival', () => {
  const flight = applyCastleHandoffEvent(createCastleHandoff(), handoff);
  const buffered = applyCastleHandoffEvent(flight, working);
  assert.equal(buffered.phase, 'in_flight');
  assert.equal(finishCastleHandoff(buffered, handoff.revision).phase, 'working');
});

test('arrival alone never implies work and updates for a different handoff are ignored', () => {
  const flight = applyCastleHandoffEvent(createCastleHandoff(), handoff);
  const delivered = finishCastleHandoff(flight, handoff.revision);
  assert.equal(delivered.phase, 'delivered');
  assert.equal(applyCastleHandoffEvent(delivered, { ...working, handoffRevision: 42 }), delivered);
  assert.equal(applyCastleHandoffEvent(delivered, working).phase, 'working');
  assert.equal(applyCastleHandoffEvent(flight, handoff), flight);
  assert.equal(finishCastleHandoff(flight, 42), flight);
});

test('verified snapshots baseline history, animate new receipts once, and clear stale work', () => {
  const idle = createCastleHandoff();
  const baseline = syncCastleHandoff(idle, { handoffRevision: 4, workingRevision: null }, false);
  assert.equal(baseline.phase, 'delivered');
  const active = { handoffRevision: 8, workingRevision: 10 };
  const flight = syncCastleHandoff(baseline, active, true);
  assert.equal(flight.phase, 'in_flight');
  assert.equal(syncCastleHandoff(flight, active, true), flight);
  const working = finishCastleHandoff(flight, 8);
  assert.equal(working.phase, 'working');
  assert.equal(syncCastleHandoff(working, { handoffRevision: 9, workingRevision: null }, true).phase, 'in_flight');
  const stopped = syncCastleHandoff(working, { ...active, workingRevision: null }, true);
  assert.equal(stopped.phase, 'delivered');
  assert.equal(stopped.revision, 10);
  assert.equal(syncCastleHandoff(stopped, { handoffRevision: null, workingRevision: null }, true).phase, 'idle');
});
