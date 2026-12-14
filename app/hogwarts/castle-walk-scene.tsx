'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  castlePath, castleStops, castleTile, castleTiles, projectCastleTile,
  castleTileHalfWidth, castleTileHalfHeight, greatHallDais, greatHallHouseTables,
} from '../../src/hogwarts/castle-walk';
import { castleHandoffStepMs, castleHandoffWaypoints } from '../../src/hogwarts/castle-handoff';
import { castleAmbientCharacters, castleStationCharacters } from '../../src/hogwarts/castle-ambient';

const width = 1400;
const height = 1215;
const targets = [
  castleStops.shelf, castleStops.trophyCase, castleStops.restrictedThreshold,
  castleStops.transfigurationDesk, castleStops.charmsLectern, castleStops.defenseDisplay,
  castleStops.hospitalDesk, castleStops.chamberBasin, castleStops.requirementDoor,
  castleStops.headmasterThreshold, castleStops.gryffindorPortrait, castleStops.ravenclawDoor,
  castleStops.kitchenTable, castleStops.hufflepuffBarrels, castleStops.potionsBench,
  castleStops.slytherinWall, castleStops.landing,
];

type SceneProps = {
  tile: string;
  onChoose: (id: string, interactOnArrival?: boolean) => void;
  flight: number | null;
  working: boolean;
  live: boolean;
  motionPaused: boolean;
  onHandoffArrival: (revision: number) => void;
};

function position(id: string) {
  const { x, y } = projectCastleTile(castleTile(id)!);
  return new THREE.Vector3(x, height - y, y * 0.04);
}

function mountMap(host: HTMLDivElement, getProps: () => SceneProps) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x171421);
  const camera = new THREE.OrthographicCamera(0, width, height, 0, 1, 350);
  camera.position.z = 250;
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Map<number, THREE.MeshLambertMaterial>();
  function mesh(geometry: THREE.BufferGeometry, color: number) {
    geometries.add(geometry);
    let material = materials.get(color);
    if (!material) {
      material = new THREE.MeshLambertMaterial({ color });
      materials.set(color, material);
    }
    const node = new THREE.Mesh(geometry, material);
    scene.add(node);
    return node;
  }
  scene.add(new THREE.HemisphereLight(0xffecd7, 0x595174, 2.3));
  const light = new THREE.DirectionalLight(0xffdfae, 1.6);
  light.position.set(-100, 175, 250);
  scene.add(light);
  const diamond = new THREE.Shape();
  diamond.moveTo(-castleTileHalfWidth, 0);
  diamond.lineTo(0, -castleTileHalfHeight);
  diamond.lineTo(castleTileHalfWidth, 0);
  diamond.lineTo(0, castleTileHalfHeight);
  diamond.closePath();
  const ground = new THREE.ExtrudeGeometry(diamond, { depth: 3, bevelEnabled: false });
  const colors = [0x74636b, 0x726052, 0x596b74, 0x57635e, 0x625976];
  const rooms = [...new Set(castleTiles.map(tile => tile.room))];
  for (const tile of castleTiles) {
    mesh(ground, colors[rooms.indexOf(tile.room) % colors.length]).position.copy(position(tile.id)).setZ(0);
  }
  const fixtures = new THREE.BoxGeometry(23, 15, 8);
  for (const id of [...greatHallHouseTables, greatHallDais]) {
    const node = mesh(fixtures, 0x6f4837);
    node.position.copy(position(id)).add(new THREE.Vector3(0, 6, 4));
    node.rotation.z = Math.atan2(castleTileHalfHeight, castleTileHalfWidth);
  }
  const marker = new THREE.OctahedronGeometry(9);
  targets.forEach(id => {
    mesh(marker, id === castleStops.chamberBasin ? 0x9d5262 : 0xb99758)
      .position.copy(position(id)).add(new THREE.Vector3(0, 10, 6));
  });
  const body = new THREE.SphereGeometry(8, 12, 8);
  function figure(robe: number, trim: number) {
    const group = new THREE.Group();
    const coat = mesh(body, robe);
    coat.scale.y = 1.4;
    coat.position.y = 6;
    const head = mesh(body, trim);
    head.scale.setScalar(0.58);
    head.position.set(0, 17, 4);
    group.add(coat, head);
    scene.add(group);
    return group;
  }
  for (const person of castleStationCharacters) {
    figure(person.robe, person.trim).position.copy(position(person.tile)).add(new THREE.Vector3(person.offset, 0, 9));
  }
  const walkers = castleAmbientCharacters.map(person => ({
    actor: figure(person.robe, person.trim), route: person.route.map(position), scale: person.scale ?? 1,
  }));
  const player = figure(0x577db0, 0xffd88b);
  const scroll = mesh(new THREE.BoxGeometry(21, 9, 4), 0xffdf9e);
  const workLight = mesh(new THREE.SphereGeometry(12, 12, 8), 0xe4a853);
  const handoff = castleHandoffWaypoints.map(id => position(id).add(new THREE.Vector3(0, 30, 24)));
  workLight.position.copy(handoff.at(-1)!);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = renderer.domElement;
  host.append(canvas);
  function resize() {
    const scale = Math.min(host.clientWidth / width, host.clientHeight / height);
    renderer.setSize(Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale)));
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  function choose(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * width / rect.width;
    const y = (event.clientY - rect.top) * height / rect.height;
    const prop = targets.find(id => {
      const p = projectCastleTile(castleTile(id)!);
      return Math.abs(x - p.x) <= 14 && Math.abs(y - (p.y - 10)) <= 16;
    });
    if (prop) { getProps().onChoose(prop, true); return; }
    const tile = castleTiles.findLast(tile => {
      const p = projectCastleTile(tile);
      return Math.abs(x - p.x) / castleTileHalfWidth + Math.abs(y - p.y) / castleTileHalfHeight <= 1;
    });
    if (tile) getProps().onChoose(tile.id);
  }
  canvas.addEventListener('pointerdown', choose);

  let lastTile = getProps().tile, previousTime = 0, ambientTime = 0;
  let flight: number | null = null, flightAt = 0;
  let walkAt = 0, from = position(lastTile), to = from.clone();
  const offset = new THREE.Vector3(0, 0, 12);
  function frame(time: number) {
    const props = getProps();
    const paused = props.motionPaused || motion.matches;
    if (!paused && previousTime) ambientTime += Math.min(time - previousTime, 50);
    previousTime = time;
    walkers.forEach(({ actor, route, scale }, index) => {
      const step = Math.max(0, ambientTime - index * 125) / 970;
      const i = Math.floor(step) % route.length;
      actor.scale.setScalar(scale);
      actor.position.lerpVectors(route[i], route[(i + 1) % route.length], Math.max(0, (step % 1 - 0.45) / 0.55)).add(offset);
    });
    if (props.tile !== lastTile) {
      const adjacent = castlePath(lastTile, props.tile)?.length === 1;
      from = adjacent ? player.position.clone().sub(offset) : position(props.tile);
      to = position(props.tile);
      lastTile = props.tile;
      walkAt = time;
    }
    player.position.lerpVectors(from, to, paused ? 1 : Math.min(1, (time - walkAt) / 105)).add(offset);
    if (flight !== props.flight) { flight = props.flight; flightAt = time; }
    scroll.visible = flight !== null && !paused;
    if (flight !== null) {
      const step = (time - flightAt) / castleHandoffStepMs;
      const index = Math.floor(step);
      if (paused || index >= handoff.length - 1) {
        const arrived = flight;
        flight = null;
        scroll.visible = false;
        props.onHandoffArrival(arrived);
      } else {
        scroll.position.lerpVectors(handoff[index], handoff[index + 1], step % 1);
      }
    }
    workLight.visible = props.working;
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);
  return () => {
    renderer.setAnimationLoop(null);
    observer.disconnect();
    canvas.removeEventListener('pointerdown', choose);
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials.values()) material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
}

export default function CastleWalkScene(props: SceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef(props);
  const [failed, setFailed] = useState(false);
  current.current = props;
  useEffect(() => {
    if (!host.current) return;
    try { return mountMap(host.current, () => current.current); }
    catch { setFailed(true); }
  }, []);
  return <div className="hw-walk-map">
    <div ref={host} className="hw-walk-canvas" aria-hidden="true" />
    {failed && <p role="status">The 3D map could not start. You can still use the navigation controls.</p>}
    {props.working && <p role="status">{props.live ? 'Working' : 'Sample working'}</p>}
  </div>;
}
