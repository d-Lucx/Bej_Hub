import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCastleRosterStatusHandler } from '../src/hogwarts/castle-roster-status.ts';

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
