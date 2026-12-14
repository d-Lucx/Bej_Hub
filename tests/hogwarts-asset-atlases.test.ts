import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import * as catalog from '../src/hogwarts/asset-catalog.ts';

test('cataloged sprites contain six distinct states with a common planted foot row', () => {
  for (const id of ['dumbledore', 'mcgonagall', 'hermione'] as const) {
    const atlas = catalog.getCharacterAtlas(id);
    const manifestPath = new URL(`../public/hogwarts/atlases/${id}.json`, import.meta.url);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const png = readFileSync(new URL(manifest.image, manifestPath));
    assert.equal(createHash('sha256').update(png).digest('hex'), atlas.pngSha256);
    assert.equal(manifest.pngSha256, atlas.pngSha256);
    assert.deepEqual(manifest.anchor, { x: atlas.anchorX, y: atlas.anchorY });
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    assert.deepEqual([width, height], [384, 576]);
    const chunks: Buffer[] = [];
    for (let offset = 8; offset < png.length;) {
      const size = png.readUInt32BE(offset);
      if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') chunks.push(png.subarray(offset + 8, offset + 8 + size));
      offset += size + 12;
    }
    const pixels = inflateSync(Buffer.concat(chunks));
    const unique = new Set<string>();
    for (const [index, state] of catalog.SPRITE_STATES.entries()) {
      const cells = manifest.states[state].rects;
      assert.equal(cells.length, [4, 6, 6, 2, 2, 2][index]);
      for (const [column, { x, y, w, h }] of cells.entries()) {
        assert.deepEqual([x, y, w, h], [column * 64, index * 96, 64, 96]);
        const hash = createHash('sha256');
        let bottom = -1;
        for (let row = 0; row < h; row++) {
          const start = (y + row) * (width * 4 + 1) + 1 + x * 4;
          const rgba = pixels.subarray(start, start + w * 4);
          assert.equal(rgba[3], 0);
          assert.equal(rgba.at(-1), 0);
          if (rgba.some((value, i) => i % 4 === 3 && value > 0)) bottom = row;
          hash.update(rgba);
        }
        assert.equal(bottom, atlas.anchorY - 1);
        unique.add(hash.digest('hex'));
      }
    }
    assert.equal(unique.size, 22);
  }
});

test('sprite animation resets on state change and holds frame zero while paused', () => {
  const frame = catalog.createCharacterFrameClock(catalog.getCharacterAtlas('hermione'));
  assert.equal(frame('walk', 0, false), 0);
  assert.equal(frame('walk', 250, false), 2);
  assert.equal(frame('work', 260, false), 0);
  assert.equal(frame('work', 1000, true), 0);
  assert.equal(frame('work', 10000, false), 0);
  assert.equal(frame('error', 10001, false), 0);
  assert.equal(frame('error', 12000, false), 1);
});

test('connected agent states choose the corresponding animation and walking takes precedence', () => {
  const agentStates = ['idle', 'working', 'busy', 'handing_off', 'waiting_for_approval', 'offline', 'error'] as const;
  assert.deepEqual(agentStates.map(state => catalog.characterSpriteState(state, false)),
    ['idle', 'work', 'work', 'work', 'wait', 'blocked', 'error']);
  assert.equal(catalog.characterSpriteState('working', true), 'walk');
});
