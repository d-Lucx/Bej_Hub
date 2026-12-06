import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReconnectCatchupSummary,
  evaluateAlertDispatchPolicy,
  isQuietHoursManila,
} from '../src/hogwarts/quiet-hours.ts';

test('Manila quiet hours defer routine and agent-inferred alerts while honoring owner-marked urgency', () => {
  // 2026-11-25T15:00:00Z == 2026-11-25T23:00:00+08:00 (23:00 Manila, quiet hours)
  const quiet = new Date('2026-11-25T15:00:00Z');
  // 2026-11-26T02:00:00Z == 2026-11-26T10:00:00+08:00 (10:00 Manila, active daytime)
  const daytime = new Date('2026-11-26T02:00:00Z');

  assert.equal(isQuietHoursManila(quiet), true);
  assert.equal(isQuietHoursManila(daytime), false);

  const routineQuiet = evaluateAlertDispatchPolicy({
    now: quiet,
    ownerMarkedUrgent: false,
    agentSuggestedUrgent: true,
  });
  assert.equal(routineQuiet.decision, 'defer_until_quiet_hours_end');
  assert.equal(routineQuiet.agentUrgencyIgnored, true);

  const ownerUrgentQuiet = evaluateAlertDispatchPolicy({
    now: quiet,
    ownerMarkedUrgent: true,
    agentSuggestedUrgent: false,
  });
  assert.equal(ownerUrgentQuiet.decision, 'dispatch_now');
  assert.equal(ownerUrgentQuiet.bypassReason, 'owner_marked_urgent');

  const dayRoutine = evaluateAlertDispatchPolicy({
    now: daytime,
    ownerMarkedUrgent: false,
    agentSuggestedUrgent: false,
  });
  assert.equal(dayRoutine.decision, 'dispatch_now');
});

test('reconnect catch-up summary defers during quiet hours, drops obsolete/completed items, and emits at most once per reconnect key', () => {
  const quiet = new Date('2026-11-25T16:00:00Z'); // 00:00 Manila
  const daytime = new Date('2026-11-25T23:00:00Z'); // 07:00 Manila
  const tasks = [
    { id: 't1', title: 'Pending task', status: 'open' as const, obsolete: false },
    { id: 't2', title: 'Done task', status: 'completed' as const, obsolete: false },
    { id: 't3', title: 'Canceled task', status: 'cancelled' as const, obsolete: false },
    { id: 't4', title: 'Old draft', status: 'open' as const, obsolete: true },
  ];

  const deferred = buildReconnectCatchupSummary({
    reconnectEpochKey: 'reconnect-001',
    reconnectAt: quiet,
    tasks,
    deliveredEpochs: [],
  });
  assert.equal(deferred.status, 'deferred_quiet_hours');
  assert.equal(deferred.items.length, 0);

  const emitted = buildReconnectCatchupSummary({
    reconnectEpochKey: 'reconnect-001',
    reconnectAt: daytime,
    tasks,
    deliveredEpochs: [],
  });
  assert.equal(emitted.status, 'ready');
  assert.deepEqual(
    emitted.items.map(t => t.id),
    ['t1'],
  );

  const duplicate = buildReconnectCatchupSummary({
    reconnectEpochKey: 'reconnect-001',
    reconnectAt: daytime,
    tasks,
    deliveredEpochs: ['reconnect-001'],
  });
  assert.equal(duplicate.status, 'already_delivered');
});
