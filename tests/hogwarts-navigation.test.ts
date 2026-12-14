import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { Texture, Vector3 } from 'three';
import { buildHogwartsCastle } from '../src/scene/castle.ts';
import { CastleNavigation, advanceWalker } from '../src/scene/navigation.ts';
import { CHARACTER_STATIONS, WAYPOINT_GRAPH } from '../src/scene/pathing.ts';
import type { ProceduralTextureSet } from '../src/scene/textures.ts';
import { createCharacterRig, setCharacterTargetState, updateCharacterRig } from '../src/scene/characters.ts';

const material = new Texture();
const textures = new Proxy({} as ProceduralTextureSet, {
  get: (_, key) => key === 'banners' ? new Proxy({}, {get:()=>material}) : material,
});
const nav = new CastleNavigation(buildHogwartsCastle(textures).root);
const point = (x:number,z:number) => new Vector3(x,0,z);

test('actual castle geometry blocks tables, pillars and walls while preserving portals and stairs', () => {
  for (const p of [point(-4.4,1.8),point(1.7,1.8),point(7.45,4.8),point(-7.88,4),point(0,-8.5)]) {
    assert.equal(nav.walkable(p),false);
  }
  const center=nav.nearest(point(0,1.5))!;
  for (const node of Object.values(WAYPOINT_GRAPH)) {
    const end=nav.nearest(new Vector3(...node.pos))!;
    assert.ok(end,node.id);
    if(center.equals(end))continue;
    const path=nav.route(center,end);
    assert.equal(path.length>0,node.id!=='restricted_vault',node.id);
    assert.ok(path.every(p=>nav.walkable(p)));
  }
  const detour=nav.route(center,point(-6,1.5));
  assert.ok(detour.some(p=>p.z < -2.8 || p.z > 6.4));
});

test('an occupied aisle reroutes walkers and swept separation prevents a large step through a peer', () => {
  const peer=point(0,1);
  const path=nav.route(point(0,3),point(0,-4),[peer]);
  assert.ok(path.length && path.every(p=>p.distanceTo(peer)>=.9));
  const walker={currentPos:point(0,3)};
  assert.equal(advanceWalker(walker,point(0,-4),[peer],10),false);
  assert.deepEqual(walker.currentPos,point(0,3));
});

test('the live rig follows a safe detour and pause preserves its position',()=>{
  const rig=createCharacterRig('hermione',material,'idle');
  rig.navigation=nav;
  rig.currentPos.copy(nav.nearest(point(0,1.5))!);
  setCharacterTargetState(rig,'idle','gh_west_arch');
  const start=rig.currentPos.clone();
  updateCharacterRig(rig,.05,0,true,1);
  assert.deepEqual(rig.currentPos,start);
  for(let frame=1;frame<=400;frame++){
    updateCharacterRig(rig,.05,frame*.05,false,1);
    assert.ok(nav.walkable(rig.currentPos));
  }
  assert.ok(rig.currentPos.x < -7);
});

test('HUD bounds scroll regions and uses one dark overlay header rule',()=>{
  const css=readFileSync('app/hogwarts/hogwarts-castle-office.css','utf8');
  assert.match(css,/\.h4-office \{[^}]*height: 100dvh;[^}]*overflow: hidden;/);
  assert.match(css,/\.h4-panel,\.h4-inspector,\.h4-dialog-body[^}]+overflow-y: auto/);
  assert.match(css,/\.h4-dialog,\.h4-pop\) > header,[^}]*rgba\(23,27,32,\.96\)/);
  assert.match(css,/\.h4-dialog,\.h4-pop\) > header h2,[^}]*#c9a45c/);
});

test('opposing traffic clears narrow doorways without overlapping or leaving the floor',()=>{
  const peers:Vector3[]=[];
  const ids=Object.keys(CHARACTER_STATIONS) as (keyof typeof CHARACTER_STATIONS)[];
  const rigs=ids.filter(id=>id!=='hedwig' && id!=='sorting_hat').map(id=>{
    const rig=createCharacterRig(id,material,'idle');
    rig.navigation=nav;
    rig.currentPos.copy(nav.nearest(rig.currentPos,peers)!);
    peers.push(rig.currentPos);
    return rig;
  });
  for(const rig of rigs){
    rig.peers=peers.filter(p=>p!==rig.currentPos);
    setCharacterTargetState(rig,'working');
  }
  for(let i=0;i<2400;i++){
    for(const rig of rigs){
      if(rig.pathIndex===rig.targetPath.length)continue;
      updateCharacterRig(rig,.05,i*.05,false,1);
      assert.ok(nav.walkable(rig.currentPos),rig.id);
      assert.ok(rig.peers!.every(p=>p.distanceTo(rig.currentPos)>=.8),rig.id);
    }
  }
  for(const rig of rigs)assert.equal(rig.pathIndex,rig.targetPath.length,rig.id);
});
