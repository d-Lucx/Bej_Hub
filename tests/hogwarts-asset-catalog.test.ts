import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getCharacterAtlas,
  listAssetSpecifications,
  SPRITE_STATES,
} from '../src/hogwarts/asset-catalog.ts';

test('asset catalog provides provenance, license, alt-text, and export specs with uniform lighting and scale', () => {
  const specs = listAssetSpecifications();
  assert.ok(specs.length >= 6);
  const seenIds = new Set<string>();

  for (const spec of specs) {
    assert.ok(!seenIds.has(spec.assetId), `Duplicate assetId ${spec.assetId}`);
    seenIds.add(spec.assetId);
    assert.ok(spec.provenance.length >= 8);
    assert.ok(spec.license.length >= 3);
    assert.ok(spec.altText.length >= 10);
    assert.equal(spec.lightingProfile, 'warm-candle-isometric-22deg');
    assert.equal(spec.exportSpec.pixelArt, true);
    assert.ok(spec.exportSpec.scaleFactor >= 1);
  }

  const hall = specs.find(s => s.assetId === 'great-hall-concept-v1');
  assert.ok(hall);
  assert.equal(hall.path, '/hogwarts/art/great-hall-concept-v1.png');
  assert.equal(hall.exportSpec.width, 1536);
  assert.equal(hall.exportSpec.height, 1024);
});

test('character atlas defines all required animation states, portrait specs, and layered coordinates', () => {
  for (const id of ['dumbledore', 'mcgonagall', 'hermione'] as const) {
    const atlas = getCharacterAtlas(id);
    assert.equal(atlas.characterId, id);
    assert.equal(atlas.frameWidth, 64);
    assert.equal(atlas.frameHeight, 96);
    assert.equal(atlas.layers.length >= 3, true);
    assert.ok(atlas.portrait.altText.length >= 8);
    for (const state of SPRITE_STATES) {
      const entry = atlas.states[state];
      assert.ok(entry, `Missing state ${state} for ${id}`);
      assert.ok(entry.frames >= 1);
      assert.ok(entry.fps >= 0);
      assert.equal(typeof entry.loop, 'boolean');
    }
  }
});
