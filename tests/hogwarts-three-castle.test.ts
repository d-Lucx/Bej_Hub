import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { SCHEMATIC_ROOMS } from '../src/scene/floorMapLayout.ts';
import { WAYPOINT_GRAPH, findWaypointPath } from '../src/scene/pathing.ts';
import { DynamicWallManager } from '../src/scene/roomWalls.ts';
import { ROOM_DEFINITIONS, castleCast, castleNameplate } from '../src/scene/castle-cast.ts';

test('the castle roster gives each Weasley a distinct surname nameplate', () => {
  const labels = castleCast.filter(character => character.name.endsWith(' Weasley'))
    .map(character => castleNameplate(character.name)).sort();
  assert.deepEqual(labels, ['A.', 'B.', 'C.', 'F.', 'G.', 'Gi.', 'M.', 'P.', 'R.']
    .map(initial => `${initial} Weasley`).sort());
  assert.equal(new Set(labels).size, labels.length);
  assert.equal(castleNameplate('Albus Dumbledore'), 'Dumbledore');
  assert.equal(castleNameplate('Hagrid'), 'Hagrid');
});

test('the Three.js castle covers 16 rooms and uses connected stair paths on three floors', () => {
  assert.equal(SCHEMATIC_ROOMS.length, 16);
  assert.equal(new Set(SCHEMATIC_ROOMS.map(room => room.floor)).size, 3);
  const nodes = Object.values(WAYPOINT_GRAPH);
  for (const room of SCHEMATIC_ROOMS) {
    assert.ok(nodes.some(node => node.room === room.id && findWaypointPath('gh_center', node.id).length), room.id);
  }
  for (const node of nodes) {
    assert.ok(node.neighbors.every(id => Object.hasOwn(WAYPOINT_GRAPH, id)), node.id);
  }
  assert.deepEqual(findWaypointPath('gh_center', 'unknown-room'), []);
  assert.equal(ROOM_DEFINITIONS.find(room => room.id === 'chamber_of_secrets')?.disabledByDefault, true);
  assert.equal(castleCast.length, 30);
});

test('wall opacity cuts away in front of the camera, returns behind it and honors the toggle', () => {
  const walls = new DynamicWallManager();
  const group = new Group();
  const geometry = new BoxGeometry(5, 3, 1);
  const material = new MeshStandardMaterial();
  const mesh = new Mesh(geometry, material);
  group.add(mesh);
  const panel = walls.registerPanel(group, [0, 0, 0], [0, 0, 1]);
  try {
    const front = new Vector3(0, 2, 8);
    for (let i = 0; i < 22; i++) walls.update(front, .1);
    assert.ok(panel.opacity < .35);
    for (let i = 0; i < 22; i++) walls.update(new Vector3(0, 2, -8), .1);
    assert.ok(panel.opacity > .95);
    walls.update(front, .1, undefined, true);
    assert.ok(panel.opacity < .35, 'reduced motion snaps to the cutaway opacity');
    const cutaway = panel.opacity;
    walls.update(front, .1, undefined, true);
    assert.equal(panel.opacity, cutaway, 'a stationary camera produces no opacity drift');
    walls.setEnabled(false);
    for (let i = 0; i < 22; i++) walls.update(front, .1);
    assert.ok(panel.opacity > .95);
  } finally { geometry.dispose(); material.dispose(); mesh.material.dispose(); }
});
