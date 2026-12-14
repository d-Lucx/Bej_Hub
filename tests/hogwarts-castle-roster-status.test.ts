import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCastleRosterStatusHandler, projectCastleDevelopmentActivity } from '../src/hogwarts/castle-roster-status.ts';
import type { LedgerState } from '../src/hogwarts/run-ledger-contracts.ts';
import { sceneRoster } from '../src/components/hogwarts/castle-office-data.ts';

test('active Development drives the Working cue without a saved task assignment and clears at settlement', async () => {
  const start = { runId: 'development-fixture', role: 'development', agentId: 'harry-development', projectId: 'project', taskId: 'task' };
  const sample = (state: string, activeRunId: string | null = start.runId) =>
    ({ activeRunId, runs: [{ start, state }] }) as Pick<LedgerState, 'activeRunId' | 'runs'>;
  let ledger = sample('reserved');
  const handler = createCastleRosterStatusHandler({ local: () => true, authorize: async () => true,
    read: async () => assert.fail('Activity must not query the roster'), readLedger: async () => ledger });
  const poll = () => handler(new Request('http://127.0.0.1:3000/api/hogwarts/castle-roster?view=development', { headers: { host: '127.0.0.1:3000' } }));
  for (const state of ['reserved', 'running']) {
    ledger = sample(state);
    const response = await poll();
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const { activity } = await response.json();
    assert.deepEqual(activity, { agentId: 'harry-development', projectId: 'project', taskId: 'task' });
    assert.equal(sceneRoster(null, [], activity).find(agent => agent.id === 'harry')?.visualState, 'working');
  }
  ledger = sample('completed', null);
  assert.deepEqual(await (await poll()).json(), { activity: null });
  assert.equal(sceneRoster(null, [], projectCastleDevelopmentActivity(ledger)).find(agent => agent.id === 'harry')?.visualState, 'idle');
  assert.equal(projectCastleDevelopmentActivity(sample('unknown')), null);
});

test('castle roster exposes only exact visual employee IDs to a verified local owner', async () => {
  let authorization = false;
  let reads = 0;
  const handler = createCastleRosterStatusHandler({
    local: () => true,
    authorize: async () => authorization,
    read: async () => {
      reads++;
      return { agents: [
        { agentId: 'hermione-granger', memoryScope: 'private' },
        { agentId: 'cedric-diggory', displayName: 'A custom display name' },
        { agentId: 'unmatched-id', displayName: 'Ron Weasley' },
      ] };
    },
  });
  const get = (host: string) => new Request('http://' + host + '/api/hogwarts/castle-roster', { headers: { host } });
  assert.equal((await handler(get('example.test'))).status, 403);
  assert.equal((await handler(get('127.0.0.1:3000'))).status, 401);
  assert.equal(reads, 0);
  authorization = true;
  const result = await handler(get('127.0.0.1:3000'));
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await result.json(), { employeeIds: ['hermione-granger', 'cedric-diggory'] });
});

test('castle roster withholds links if owner authorization is lost during the read', async () => {
  let authorized = true;
  const handler = createCastleRosterStatusHandler({
    local: () => true,
    authorize: async () => authorized,
    read: async () => {
      authorized = false;
      return { agents: [{ agentId: 'harry-potter' }] };
    },
  });
  const result = await handler(new Request('http://127.0.0.1:3000/api/hogwarts/castle-roster', {
    headers: { host: '127.0.0.1:3000' },
  }));
  assert.equal(result.status, 401);
  assert.doesNotMatch(await result.text(), /harry-potter/);
});
