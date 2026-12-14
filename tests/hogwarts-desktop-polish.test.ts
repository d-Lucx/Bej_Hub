import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readOfficeRecord, refreshedRecord } from '../app/hogwarts/office-record.ts';
import { staggerNameplates } from '../src/scene/nameplate-layout.ts';

test('Operator refresh retains prior controls only for transient failures', async t => {
  const snapshot = { revision: 5 };
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(snapshot));
  const read = (signal = new AbortController().signal) => readOfficeRecord<typeof snapshot>('operator', signal);
  assert.deepEqual(refreshedRecord(null, await read()), snapshot);
  fetch.mock.mockImplementation(async () => { throw new TypeError('offline'); });
  for (const [signal, status] of [
    [new AbortController().signal, 'unavailable'],
    [AbortSignal.abort(new DOMException('slow', 'TimeoutError')), 'timeout'],
  ] as const) {
    const result = await read(signal);
    assert.equal(result.status, status);
    assert.equal(refreshedRecord(snapshot, result), snapshot);
  }
  for (const code of [401, 403]) {
    fetch.mock.mockImplementation(async () => new Response(null, { status: code }));
    const result = await read();
    assert.equal(result.status, code === 401 ? 'expired' : 'denied');
    assert.equal(refreshedRecord(snapshot, result), null);
  }
});

test('High Table labels keep isolated anchors and stagger adjacent names within the viewport', () => {
  const labels = [100, 220, 450].map(x => ({id: String(x), x, y: 150, visible: true}));
  const layout = (height: number) => staggerNameplates(labels, height, () => 140).map(p => p.y);
  assert.deepEqual(layout(600), [150,182,150]);
  assert.deepEqual(layout(170), [150,118,150]);
  assert.deepEqual(labels.map(p => p.y), [150,150,150]);
});
