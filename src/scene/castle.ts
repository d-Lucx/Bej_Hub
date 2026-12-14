import * as THREE from 'three';
import { RoomId } from './scene-types.ts';
import { ProceduralTextureSet } from './textures.ts';
import {
  buildArmchair,
  buildBotanicalPot,
  buildBrassCandelabra,
  buildCarvedBookcase,
  buildGothicWindow,
  buildHospitalCot,
  buildSerpentPillar,
  buildStoneHearth,
  buildVelvetStanchions,
  CastleDecorPalette,
} from './roomDecor.ts';
import {
  buildCurvedTowerWalls,
  buildStraightWallWithPortals,
  DynamicWallManager,
} from './roomWalls.ts';

export interface InteractivePropHandle {
  propId: string;
  label: string;
  roomId: RoomId;
  mesh: THREE.Object3D;
  pulseTimer: number;
}

export interface CastleSceneHandles {
  root: THREE.Group;
  clickables: THREE.Object3D[];
  props: Map<string, InteractivePropHandle>;
  orreryRings: THREE.Mesh[];
  candleInstanced: THREE.InstancedMesh;
  candleFlameInstanced: THREE.InstancedMesh;
  candleBasePositions: THREE.Vector3[];
  candleLights: THREE.PointLight[];
  cauldronLiquid: THREE.Mesh;
  cauldronBubbles: THREE.Mesh[];
  pensieveSurface: THREE.Mesh;
  sortingHat: THREE.Group;
  restrictedCrystal: THREE.Mesh;
  codexSlateScreen: THREE.Mesh;
  transfigArtifact: THREE.Mesh;
  charmsRings: THREE.Mesh[];
  hearthFlame: THREE.Mesh;
  rorCrystal: THREE.Mesh;
  chamberLock: THREE.Mesh;
  chamberLockMat: THREE.MeshStandardMaterial;
  selectionRing: THREE.Mesh;
  hoverRing: THREE.Mesh;
  candlesBright: boolean;
  update: (
    dt: number,
    elapsed: number,
    reducedMotion: boolean,
    cameraPos?: THREE.Vector3,
    cameraTarget?: THREE.Vector3,
  ) => void;
  setDynamicWallsEnabled: (enabled: boolean) => void;
  setCandlesBright: (bright: boolean) => void;
  setChamberUnlocked: (unlocked: boolean) => void;
  setStarVisibility: (scale: number) => void;
  triggerPropReaction: (propId: string) => void;
  triggerHandoffArc: (from: THREE.Vector3, to: THREE.Vector3) => void;
  highlightPosition: (pos: THREE.Vector3 | null) => void;
  highlightHover: (pos: THREE.Vector3 | null) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function withTangents<T extends THREE.BufferGeometry>(geo: T): T {
  if (geo.index && geo.attributes.uv && geo.attributes.normal) {
    geo.computeTangents();
  }
  return geo;
}

function addClickProxy(
  parent: THREE.Object3D,
  clickables: THREE.Object3D[],
  size: [number, number, number],
  localPos: [number, number, number],
  userData: Record<string, unknown>,
) {
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(size[0], size[1], size[2]),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxy.position.set(localPos[0], localPos[1], localPos[2]);
  proxy.layers.set(1);
  proxy.userData = userData;
  parent.add(proxy);
  clickables.push(proxy);
  return proxy;
}

function buildStairFlight(
  parent: THREE.Group,
  stepMat: THREE.Material,
  balustradeMat: THREE.Material,
  from: [number, number, number],
  to: [number, number, number],
  width = 2.0,
  steps = 10,
) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const horizLen = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const stepDepth = horizLen / steps;
  const stepRise = dy / steps;

  const group = new THREE.Group();
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const step = new THREE.Mesh(
      withTangents(new THREE.BoxGeometry(width, Math.abs(stepRise) + 0.26, stepDepth + 0.14)),
      stepMat,
    );
    step.position.set(from[0] + dx * t, from[1] + dy * t - 0.13, from[2] + dz * t);
    step.rotation.y = yaw;
    step.userData.walkSurface = true;
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  // Solid stone side balustrades & underside spine
  const slopeLen = Math.hypot(horizLen, dy);
  const pitch = Math.atan2(-dy, horizLen);
  const frameHolder = new THREE.Group();
  frameHolder.position.set(
    (from[0] + to[0]) * 0.5,
    (from[1] + to[1]) * 0.5,
    (from[2] + to[2]) * 0.5,
  );
  frameHolder.rotation.y = yaw;

  const spine = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.36, slopeLen + 0.15), balustradeMat);
  spine.position.y = -0.34;
  spine.userData.underFloor = true;
  spine.rotation.x = pitch;
  frameHolder.add(spine);

  [-1, 1].forEach((side) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, slopeLen + 0.25), balustradeMat);
    rail.position.set(side * (width * 0.5 + 0.09), 0.26, 0);
    rail.rotation.x = pitch;
    rail.castShadow = true;
    rail.receiveShadow = true;
    frameHolder.add(rail);
  });

  // Grounding stone pier beneath upper end of stair
  if (Math.max(from[1], to[1]) > 0.5) {
    const highEnd = from[1] > to[1] ? from : to;
    const pierH = highEnd[1] + 2.8;
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.36, pierH, 0.9),
      balustradeMat,
    );
    pier.position.set(highEnd[0], highEnd[1] - pierH * 0.5, highEnd[2]);
    pier.rotation.y = yaw;
    pier.userData.underFloor = true;
    group.add(pier);
  }

  group.add(frameHolder);
  parent.add(group);
}

function buildViaductCorridor(
  parent: THREE.Group,
  floorMat: THREE.Material,
  wallMat: THREE.Material,
  pillarMat: THREE.Material,
  brassMat: THREE.Material,
  sconceGlowMat: THREE.Material,
  from: [number, number, number],
  to: [number, number, number],
  width = 2.6,
  opts: {
    parapet?: boolean;
    viaductPiers?: boolean;
    archwayCount?: number;
    torches?: boolean;
    runnerColor?: number;
    wallManager?: DynamicWallManager;
    enclosedWalls?: boolean;
    cloisterWalls?: boolean;
  } = {},
) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;

  const yaw = Math.atan2(dx, dz);
  const mx = (from[0] + to[0]) * 0.5;
  const my = (from[1] + to[1]) * 0.5;
  const mz = (from[2] + to[2]) * 0.5;

  const group = new THREE.Group();
  group.position.set(mx, my, mz);
  group.rotation.y = yaw;

  // Main highland ashlar stone deck flush at y = my
  const deck = new THREE.Mesh(
    withTangents(new THREE.BoxGeometry(width, 0.38, len + 0.4)),
    floorMat,
  );
  deck.position.y = -0.19;
  deck.userData.walkSurface = true;
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);

  // Carved stone edge curbs
  [-1, 1].forEach((side) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, len + 0.3), pillarMat);
    curb.position.set(side * (width * 0.5 + 0.04), 0.05, 0);
    curb.receiveShadow = true;
    group.add(curb);
  });

  if (opts.runnerColor !== undefined) {
    const runner = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.42, 0.016, len + 0.1),
      new THREE.MeshStandardMaterial({
        color: opts.runnerColor,
        roughness: 0.78,
        metalness: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    runner.position.y = 0.01;
    runner.receiveShadow = true;
    group.add(runner);
  }

  // Enclosing dynamic cutaway corridor walls (solid dungeon stonework or open arched Hogwarts cloister bays)
  if (opts.enclosedWalls || opts.cloisterWalls) {
    const wallH = 2.85;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    [-1, 1].forEach((side) => {
      const sideGroup = new THREE.Group();
      const localX = side * (width * 0.5 + 0.12);
      sideGroup.position.set(localX, 0, 0);

      if (opts.enclosedWalls) {
        const solidWall = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(0.24, wallH, len + 0.05)),
          wallMat,
        );
        solidWall.position.y = wallH * 0.5;
        solidWall.castShadow = true;
        solidWall.receiveShadow = true;
        sideGroup.add(solidWall);
      } else {
        // Cloister gallery wall: knee parapet + carved Gothic arched piers + overhead entablature
        const dado = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(0.22, 0.72, len + 0.04)),
          wallMat,
        );
        dado.position.y = 0.36;
        dado.castShadow = true;
        const header = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(0.26, 0.44, len + 0.08)),
          pillarMat,
        );
        header.position.y = wallH - 0.22;
        header.userData.wallRim = true;
        sideGroup.add(dado, header);

        const bayCount = Math.max(2, Math.round(len / 2.2));
        for (let b = 0; b <= bayCount; b++) {
          const bz = -len * 0.46 + (b / bayCount) * (len * 0.92);
          const col = new THREE.Mesh(
            withTangents(new THREE.BoxGeometry(0.26, wallH - 0.7, 0.24)),
            pillarMat,
          );
          col.position.set(0, 0.7 + (wallH - 0.7) * 0.5, bz);
          col.castShadow = true;
          sideGroup.add(col);
        }
      }

      const coping = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, len + 0.12), pillarMat);
      coping.position.y = wallH + 0.05;
      coping.userData.wallRim = true;
      sideGroup.add(coping);

      group.add(sideGroup);

      if (opts.wallManager) {
        const wx = mx + localX * cosY;
        const wz = mz - localX * sinY;
        const nx = side * cosY;
        const nz = -side * sinY;
        opts.wallManager.registerPanel(sideGroup, [wx, my + wallH * 0.5, wz], [nx, 0, nz], {
          minOpacity: 0.13,
        });
      }
    });
  } else if (opts.parapet) {
    [-1, 1].forEach((side) => {
      const parapetWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, len + 0.1), wallMat);
      parapetWall.position.set(side * (width * 0.5 + 0.08), 0.26, 0);
      parapetWall.castShadow = true;
      parapetWall.receiveShadow = true;
      const coping = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, len + 0.18), pillarMat);
      coping.position.set(side * (width * 0.5 + 0.08), 0.54, 0);
      group.add(parapetWall, coping);
    });
  }

  // Grounded stone viaduct piers extending down to the highland rock beneath long spans
  if (opts.viaductPiers && len >= 4.2) {
    const pierHeight = Math.max(3.2, my + 3.4);
    const pierZOffsets = len > 7.5 ? [-len * 0.26, len * 0.26] : [0];
    pierZOffsets.forEach((pz) => {
      const pierBase = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.28, pierHeight, 0.85),
        wallMat,
      );
      pierBase.position.set(0, -0.38 - pierHeight * 0.5, pz);
      pierBase.receiveShadow = true;
      group.add(pierBase);
    });
  }

  const archCount = opts.archwayCount ?? 0;
  for (let a = 0; a < archCount; a++) {
    const zPos = archCount === 1 ? 0 : -len * 0.28 + (a / (archCount - 1)) * (len * 0.56);
    [-1, 1].forEach((side) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.85, 0.34), pillarMat);
      col.position.set(side * (width * 0.5 + 0.08), 1.425, zPos);
      col.castShadow = true;
      group.add(col);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.64, 0.38, 0.42), pillarMat);
    lintel.position.set(0, 2.94, zPos);
    lintel.castShadow = true;
    group.add(lintel);
  }

  if (opts.torches) {
    const torchZ = len > 6.5 ? [-len * 0.26, len * 0.26] : [0];
    torchZ.forEach((tz) => {
      [-1, 1].forEach((side) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.96, 0.18), pillarMat);
        post.position.set(side * (width * 0.5 + 0.08), 0.48, tz);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.045, 0.14, 8), brassMat);
        bowl.position.set(side * (width * 0.5 + 0.08), 1.02, tz);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, 6), sconceGlowMat);
        flame.position.set(side * (width * 0.5 + 0.08), 1.18, tz);
        group.add(post, bowl, flame);
      });
    });
  }

  parent.add(group);
}

export function buildHogwartsCastle(textures: ProceduralTextureSet): CastleSceneHandles {
  const root = new THREE.Group();
  const wallManager = new DynamicWallManager();
  const clickables: THREE.Object3D[] = [];
  const props = new Map<string, InteractivePropHandle>();

  const registerProp = (
    propId: string,
    label: string,
    roomId: RoomId,
    mesh: THREE.Object3D,
    hitSize: [number, number, number],
    hitOffset: [number, number, number] = [0, 0.6, 0],
  ) => {
    addClickProxy(mesh, clickables, hitSize, hitOffset, {
      kind: 'prop',
      propId,
      label,
      roomId,
    });
    props.set(propId, { propId, label, roomId, mesh, pulseTimer: 0 });
  };

  // ============================================================================
  // LORE-ACCURATE HIGH-FIDELITY PBR MATERIALS
  // ============================================================================
  // 1. Great Hall Ceremonial Checkered Flagstones
  const greatHallFloorMat = new THREE.MeshStandardMaterial({
    map: textures.stoneFloor,
    normalMap: textures.stoneFloorNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: textures.stoneFloorRoughness,
    roughness: 0.94,
    metalness: 0.08,
    envMapIntensity: 0.95,
  });

  // 2. Highland Ashlar Paving Slabs (Viaducts, Cloisters, Classrooms, DADA)
  const corridorFloorMat = new THREE.MeshStandardMaterial({
    map: textures.corridorStone,
    normalMap: textures.corridorStoneNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: textures.corridorStoneRoughness,
    roughness: 0.95,
    metalness: 0.06,
    envMapIntensity: 0.85,
  });

  // 3. Aged English Oak Herringbone Parquet (Library, Headmaster, Gryffindor, Hufflepuff)
  const parquetFloorMat = new THREE.MeshStandardMaterial({
    map: textures.woodParquet,
    normalMap: textures.woodParquetNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures.woodParquetRoughness,
    roughness: 0.92,
    metalness: 0.08,
    envMapIntensity: 1.0,
  });

  // 4. Damp Subterranean Basalt Flagstones (Slytherin, Potions, Chamber, Restricted)
  const dungeonFloorMat = new THREE.MeshStandardMaterial({
    map: textures.dungeonSlate,
    normalMap: textures.dungeonSlateNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: textures.dungeonSlateRoughness,
    roughness: 0.92,
    metalness: 0.1,
    envMapIntensity: 1.05,
  });

  // 5. Honed Scottish Marble Tiles (Trophy Room, Hospital Wing, Room of Requirement)
  const marbleFloorMat = new THREE.MeshStandardMaterial({
    map: textures.marbleTile,
    normalMap: textures.marbleTileNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.marbleTileRoughness,
    roughness: 0.88,
    metalness: 0.08,
    envMapIntensity: 1.0,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.stoneWall,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.06,
    roughness: 0.88,
    metalness: 0.05,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    map: textures.pillarStone,
    bumpMap: textures.pillarStoneBump,
    bumpScale: 0.055,
    roughness: 0.78,
    metalness: 0.08,
  });
  const trimStoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneWall,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.04,
    color: 0x9aa3b2,
    roughness: 0.82,
    metalness: 0.08,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xd9d5cc,
    roughness: 0.42,
    metalness: 0.06,
  });
  const oakMat = new THREE.MeshStandardMaterial({
    map: textures.darkOak,
    normalMap: textures.darkOakNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.darkOakRoughness,
    roughness: 0.95,
    metalness: 0.08,
    envMapIntensity: 0.95,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4ad5a,
    bumpMap: textures.carvedGoldBump,
    bumpScale: 0.02,
    roughness: 0.24,
    metalness: 0.9,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xcfd6e0,
    roughness: 0.22,
    metalness: 0.92,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1f242b,
    roughness: 0.45,
    metalness: 0.8,
  });
  const parchmentMat = new THREE.MeshStandardMaterial({
    map: textures.parchment,
    roughness: 0.82,
    metalness: 0.02,
  });
  const sconceGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc66d });

  const stainedGlassMat = new THREE.MeshStandardMaterial({
    map: textures.stainedGlass,
    emissive: 0x264b82,
    emissiveMap: textures.stainedGlass,
    emissiveIntensity: 0.65,
    roughness: 0.22,
  });

  const decorPalette: CastleDecorPalette = {
    wallMat,
    pillarMat,
    trimStoneMat,
    marbleMat,
    oakMat,
    brassMat,
    silverMat,
    ironMat,
    parchmentMat,
    stainedGlassMat,
    sconceGlowMat,
  };

  // Expansive Highland Cliff Plateau supporting all wings cleanly
  const cliffApron = new THREE.Mesh(
    new THREE.CylinderGeometry(48, 55, 4.4, 36),
    new THREE.MeshStandardMaterial({ color: 0x13161b, roughness: 0.96, metalness: 0.02 }),
  );
  cliffApron.position.set(0, -5.2, -1);
  root.add(cliffApron);

  const addRoomFloor = (
    roomId: RoomId,
    center: [number, number, number],
    size: [number, number],
    accentColor: number,
    roomFloorMat: THREE.Material,
    foundation?: 'tower_round' | 'keep_square' | 'ground_plinth' | 'dungeon_vault',
  ) => {
    const slab = new THREE.Mesh(
      withTangents(new THREE.BoxGeometry(size[0], 0.4, size[1])),
      roomFloorMat,
    );
    slab.position.set(center[0], center[1] - 0.2, center[2]);
    slab.userData.walkSurface = true;
    slab.receiveShadow = true;
    slab.castShadow = true;
    root.add(slab);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(size[0] + 0.18, 0.07, size[1] + 0.18),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        roughness: 0.65,
        metalness: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    trim.position.set(center[0], center[1] - 0.035, center[2]);
    trim.receiveShadow = true;
    trim.userData.underFloor = true;
    root.add(trim);

    // Architectural masonry foundation so upper towers & ground rooms sit naturally in stone keeps
    if (foundation === 'tower_round') {
      const towerRadius = Math.max(size[0], size[1]) * 0.52;
      const towerHeight = center[1] + 3.2;
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(towerRadius * 0.94, towerRadius * 1.04, towerHeight, 20),
        wallMat,
      );
      drum.position.set(center[0], center[1] - 0.4 - towerHeight * 0.5, center[2]);
      drum.receiveShadow = true;
      drum.castShadow = true;
      const belt = new THREE.Mesh(
        new THREE.CylinderGeometry(towerRadius * 0.98, towerRadius * 0.98, 0.35, 20),
        pillarMat,
      );
      belt.position.set(center[0], center[1] - 0.48, center[2]);
      drum.userData.underFloor = belt.userData.underFloor = true;
      root.add(drum, belt);
    } else if (foundation === 'keep_square') {
      const keepHeight = center[1] + 3.2;
      const keep = new THREE.Mesh(
        new THREE.BoxGeometry(size[0] - 0.3, keepHeight, size[1] - 0.3),
        wallMat,
      );
      keep.position.set(center[0], center[1] - 0.4 - keepHeight * 0.5, center[2]);
      keep.receiveShadow = true;
      keep.castShadow = true;
      root.add(keep);
    } else if (foundation === 'ground_plinth') {
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(size[0] - 0.25, 3.0, size[1] - 0.25),
        wallMat,
      );
      plinth.position.set(center[0], center[1] - 1.9, center[2]);
      plinth.receiveShadow = true;
      root.add(plinth);
    } else if (foundation === 'dungeon_vault') {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(size[0] + 0.3, 0.8, size[1] + 0.3),
        wallMat,
      );
      base.position.set(center[0], center[1] - 0.8, center[2]);
      root.add(base);
    }

    // Architectural exterior corner stone buttress pinnacles seated outside rectangular wall junctions
    if (
      roomId !== 'great_hall' &&
      roomId !== 'hufflepuff_common' &&
      foundation !== 'tower_round'
    ) {
      const hx = size[0] * 0.5 + 0.02;
      const hz = size[1] * 0.5 + 0.02;
      const turretGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.65, 10);
      const capGeo = new THREE.ConeGeometry(0.32, 0.48, 10);
      [
        [-hx, -hz],
        [hx, -hz],
        [-hx, hz],
        [hx, hz],
      ].forEach(([ox, oz]) => {
        const post = new THREE.Mesh(turretGeo, pillarMat);
        post.position.set(center[0] + ox, center[1] + 1.825, center[2] + oz);
        post.castShadow = true;
        const cap = new THREE.Mesh(capGeo, trimStoneMat);
        cap.position.set(center[0] + ox, center[1] + 3.88, center[2] + oz);
        root.add(post, cap);
      });
    }

    addClickProxy(
      root,
      clickables,
      [size[0], 0.22, size[1]],
      [center[0], center[1] - 0.1, center[2]],
      { kind: 'room', roomId },
    );
  };

  // ============================================================================
  // 1. GREAT HALL (Central Axis: [0, 0, 0], size 16 x 22, Open Enchanted Sky)
  // ============================================================================
  addRoomFloor('great_hall', [0, 0, 0], [16.0, 22.0], 0x5c4d32, greatHallFloorMat, 'ground_plinth');

  // Carved Stone Central Processional Inlay
  const aisleInlay = new THREE.Mesh(
    withTangents(new THREE.PlaneGeometry(1.6, 17.8)),
    new THREE.MeshStandardMaterial({
      color: 0x262a33,
      normalMap: textures.stoneFloorNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: textures.stoneFloorRoughness,
      roughness: 0.88,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  aisleInlay.rotation.x = -Math.PI / 2;
  aisleInlay.position.set(0, 0.012, 1.4);
  aisleInlay.receiveShadow = true;
  root.add(aisleInlay);

  // Brass-rimmed Hogwarts Compass Star Medallion inlaid in the Great Hall center aisle
  const ghCompassRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.82, 24), brassMat);
  ghCompassRing.rotation.x = -Math.PI / 2;
  ghCompassRing.position.set(0, 0.018, 1.5);
  const ghCompassInner = new THREE.Mesh(
    new THREE.CircleGeometry(0.64, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b2f1c, roughness: 0.65, metalness: 0.25 }),
  );
  ghCompassInner.rotation.x = -Math.PI / 2;
  ghCompassInner.position.set(0, 0.016, 1.5);
  root.add(ghCompassRing, ghCompassInner);

  const ghInsideBounds = {
    minX: -7.4,
    maxX: 7.4,
    minY: -0.5,
    maxY: 7.5,
    minZ: -10.4,
    maxZ: 10.4,
  };

  // North Gothic Wall at z = -10.85 with centered Grand Staircase Portal (x = 0), Stained Glass & Hogwarts Crest
  const ghNorthWallGroup = new THREE.Group();
  const northWallBays: Array<[number, number, number, number]> = [
    [-7.3, 3.4, 1.4, 6.8],
    [-3.7, 3.4, 5.2, 6.8],
    [3.7, 3.4, 5.2, 6.8],
    [7.3, 3.4, 1.4, 6.8],
    [0, 4.75, 2.4, 4.1], // Center North Portal lintel above y = 2.7
  ];
  northWallBays.forEach(([bx, by, bw, bh]) => {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.72), wallMat);
    seg.position.set(bx, by, -10.85);
    seg.receiveShadow = true;
    seg.castShadow = true;
    ghNorthWallGroup.add(seg);
  });
  const northDado = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 1.15, 0.14),
    new THREE.MeshStandardMaterial({ map: textures.wainscotWood, roughness: 0.78 }),
  );
  northDado.position.set(-4.55, 0.58, -10.44);
  const eastDado = northDado.clone();
  eastDado.position.x = 4.55;
  ghNorthWallGroup.add(eastDado);
  const northJambL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.7, 0.88), pillarMat);
  northJambL.position.set(-1.35, 1.35, -10.85);
  const northJambR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.7, 0.88), pillarMat);
  northJambR.position.set(1.35, 1.35, -10.85);
  const northArchHeader = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.34, 0.92), pillarMat);
  northArchHeader.position.set(0, 2.78, -10.85);
  const northCornice = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.36, 0.96), pillarMat);
  northCornice.position.set(0, 6.86, -10.8);
  northCornice.userData.wallRim = true;
  const crestPlaque = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 1.45, 0.12),
    new THREE.MeshStandardMaterial({ map: textures.hogwartsCrest, roughness: 0.52, metalness: 0.2 }),
  );
  crestPlaque.position.set(0, 3.8, -10.45);
  ghNorthWallGroup.add(northDado, northJambL, northJambR, northArchHeader, northCornice, crestPlaque);
  [-4.2, 0, 4.2].forEach((wx) => {
    const isCenter = wx === 0;
    const winY = isCenter ? 4.85 : 4.05;
    const frameH = isCenter ? 3.1 : 4.2;
    const paneH = isCenter ? 2.7 : 3.75;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.92, frameH, 0.24), pillarMat);
    frame.position.set(wx, winY, -10.46);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.48, paneH, 0.26), stainedGlassMat);
    pane.position.set(wx, winY, -10.43);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, paneH, 0.29), pillarMat);
    mullionV.position.set(wx, winY, -10.42);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.29), pillarMat);
    mullionH.position.set(wx, winY + 0.2, -10.42);
    const archPeak = new THREE.Mesh(
      new THREE.CylinderGeometry(0.96, 0.96, 0.26, 12, 1, false, 0, Math.PI),
      pillarMat,
    );
    archPeak.rotation.x = Math.PI / 2;
    archPeak.rotation.z = Math.PI / 2;
    archPeak.position.set(wx, winY + frameH * 0.5, -10.45);
    ghNorthWallGroup.add(frame, pane, mullionV, mullionH, archPeak);
  });

  // Grand North Gothic Rose Tracery Medallion crowning the High Table wall
  const roseRingOuter = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.11, 10, 24), pillarMat);
  roseRingOuter.position.set(0, 6.25, -10.42);
  const rosePane = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.14, 18), stainedGlassMat);
  rosePane.rotation.x = Math.PI / 2;
  rosePane.position.set(0, 6.25, -10.43);
  ghNorthWallGroup.add(roseRingOuter, rosePane);
  for (let s = 0; s < 4; s++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.18), brassMat);
    spoke.position.set(0, 6.25, -10.41);
    spoke.rotation.z = (s * Math.PI) / 4;
    ghNorthWallGroup.add(spoke);
  }
  root.add(ghNorthWallGroup);
  wallManager.registerPanel(ghNorthWallGroup, [0, 3.4, -10.85], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: ghInsideBounds,
  });

  // Enclosing Great Hall West Wall (x = -7.88) & East Wall (x = +7.88) with Arched Viaduct Portals & Lancets
  const ghWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-7.88, 0, 0],
    length: 21.8,
    height: 6.6,
    thickness: 0.38,
    outwardSign: -1,
    portals: [
      { offset: -1.5, width: 2.9, height: 3.1 },
      { offset: 8.5, width: 2.6, height: 2.9 },
    ],
    windows: [
      { offset: -6.9, width: 1.55, height: 3.25, sillY: 1.5 },
      { offset: 2.5, width: 1.55, height: 3.25, sillY: 1.5 },
      { offset: 5.2, width: 1.35, height: 2.9, sillY: 1.65 },
    ],
    wainscotTex: textures.wainscotWood,
    battlements: true,
  });
  root.add(ghWestWall);

  const ghEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [7.88, 0, 0],
    length: 21.8,
    height: 6.6,
    thickness: 0.38,
    outwardSign: 1,
    portals: [
      { offset: -9.5, width: 2.5, height: 2.9 },
      { offset: 1.5, width: 2.9, height: 3.1 },
      { offset: 10.2, width: 2.5, height: 2.9 },
    ],
    windows: [
      { offset: -5.4, width: 1.55, height: 3.25, sillY: 1.5 },
      { offset: -2.2, width: 1.45, height: 3.1, sillY: 1.55 },
      { offset: 6.8, width: 1.55, height: 3.25, sillY: 1.5 },
    ],
    wainscotTex: textures.wainscotWood,
    battlements: true,
  });
  root.add(ghEastWall);

  // Enclosing Great Hall South Entrance Wall (z = +10.85) with Center Grand Portal for Entrance Oak Doors
  const ghSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [0, 0, 10.85],
    length: 16.0,
    height: 5.5,
    thickness: 0.42,
    outwardSign: 1,
    portals: [{ offset: 0, width: 3.7, height: 4.55 }],
    windows: [
      { offset: -5.1, width: 1.4, height: 2.7, sillY: 1.3 },
      { offset: 5.1, width: 1.4, height: 2.7, sillY: 1.3 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-3.2, 3.2],
    battlements: true,
  });
  root.add(ghSouthWall);
  wallManager.registerPanel(ghSouthWall, [0, 2.75, 10.85], [0, 0, 1], {
    minOpacity: 0.13,
    insideBounds: ghInsideBounds,
  });

  // East & West Fluted Gothic Columns, Wrought-Iron Sconces & Open Perimeter Corbels (Zero Roof!)
  const pillarGeo = new THREE.CylinderGeometry(0.32, 0.4, 6.8, 12);
  const pillarPlinthGeo = new THREE.BoxGeometry(0.96, 0.34, 0.96);
  const corbelGeo = new THREE.BoxGeometry(1.05, 0.42, 0.38);
  [-7.45, 7.45].forEach((px) => {
    const sign = px < 0 ? 1 : -1;
    [-9.2, -4.6, 0.2, 4.8, 9.2].forEach((pz) => {
      if (px > 0 && pz === -9.2) return; // Keep the dungeon portal clear.
      const plinth = new THREE.Mesh(pillarPlinthGeo, trimStoneMat);
      plinth.position.set(px, 0.17, pz);
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 3.4, pz);
      pillar.castShadow = true;
      const capital = new THREE.Mesh(pillarPlinthGeo, pillarMat);
      capital.position.set(px, 6.65, pz);
      const corbel = new THREE.Mesh(corbelGeo, oakMat);
      corbel.position.set(px + sign * 0.45, 6.45, pz);

      const sconceArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), ironMat);
      sconceArm.position.set(px + sign * 0.44, 2.75, pz);
      const sconceBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.05, 0.18, 8), brassMat);
      sconceBowl.position.set(px + sign * 0.56, 2.86, pz);
      const sconceFlame = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 6), sconceGlowMat);
      sconceFlame.position.set(px + sign * 0.56, 3.04, pz);

      root.add(plinth, pillar, capital, corbel, sconceArm, sconceBowl, sconceFlame);
    });
  });

  // Soaring Open Gothic Hammerbeam Roof Arches framing the Enchanted Starry Sky
  const ghHammerbeamGroup = new THREE.Group();
  [-9.2, -4.6, 0.2, 4.8, 9.2].forEach((az) => {
    [-1, 1].forEach((side) => {
      const curvePts = [
        new THREE.Vector3(side * 7.35, 6.55, az),
        new THREE.Vector3(side * 5.65, 7.85, az),
        new THREE.Vector3(side * 3.1, 8.72, az),
        new THREE.Vector3(side * 0.24, 9.12, az),
      ];
      const ribCurve = new THREE.CatmullRomCurve3(curvePts);
      const rib = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 12, 0.11, 6, false), oakMat);
      rib.userData.wallRim = true;
      const hammerBrace = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.16, 0.18), oakMat);
      hammerBrace.position.set(side * 6.45, 6.82, az);
      hammerBrace.rotation.z = side * 0.28;
      hammerBrace.userData.wallRim = true;
      const pendantDrop = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.55, 6), brassMat);
      pendantDrop.position.set(side * 5.45, 6.72, az);
      pendantDrop.userData.wallRim = true;
      ghHammerbeamGroup.add(rib, hammerBrace, pendantDrop);
    });
    const apexBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), brassMat);
    apexBoss.position.set(0, 9.15, az);
    apexBoss.userData.wallRim = true;
    ghHammerbeamGroup.add(apexBoss);
  });
  root.add(ghHammerbeamGroup);
  wallManager.registerPanel(ghHammerbeamGroup, [0, 8.2, 0], [0, 0, 1], {
    minOpacity: 0.26,
    insideBounds: ghInsideBounds,
  });

  // South Grand Stone Archway Trim + Giant Double Oak Entrance Doors (Great Hall Entrance)
  const southCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.22, 12), brassMat);
  southCrest.rotation.x = Math.PI / 2;
  southCrest.position.set(0, 5.05, 10.55);
  root.add(southCrest);

  const entranceDoorsGroup = new THREE.Group();
  entranceDoorsGroup.position.set(0, 0, 10.75);
  [-1, 1].forEach((side) => {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.45, 4.4, 0.16), oakMat);
    leaf.position.set(side * 1.95, 2.2, 0.65);
    leaf.rotation.y = side * -0.95;
    leaf.castShadow = true;
    const strapTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.19), ironMat);
    strapTop.position.set(side * 1.95, 3.4, 0.65);
    strapTop.rotation.y = side * -0.95;
    const strapBot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.19), ironMat);
    strapBot.position.set(side * 1.95, 1.0, 0.65);
    strapBot.rotation.y = side * -0.95;
    const knockerRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 14), brassMat);
    knockerRing.position.set(side * 1.65, 2.15, 0.35);
    knockerRing.rotation.y = side * -0.95;
    entranceDoorsGroup.add(leaf, strapTop, strapBot, knockerRing);
  });
  root.add(entranceDoorsGroup);
  registerProp(
    'entrance_oak_doors',
    'Entrance Hall Double Oak Doors',
    'great_hall',
    entranceDoorsGroup,
    [4.8, 4.4, 1.6],
    [0, 2.2, 0.3],
  );

  // Heraldic House Banners mounted on East/West walls (turn translucent alongside their wall)
  const bannerSpecs: Array<{
    key: 'gryffindor' | 'ravenclaw' | 'hufflepuff' | 'slytherin';
    pos: [number, number, number];
    rotY: number;
    wall: THREE.Group;
  }> = [
    { key: 'gryffindor', pos: [-7.0, 4.7, -6.9], rotY: Math.PI / 2, wall: ghWestWall },
    { key: 'ravenclaw', pos: [-7.0, 4.7, 2.5], rotY: Math.PI / 2, wall: ghWestWall },
    { key: 'hufflepuff', pos: [7.0, 4.7, 2.5], rotY: -Math.PI / 2, wall: ghEastWall },
    { key: 'slytherin', pos: [7.0, 4.7, -6.9], rotY: -Math.PI / 2, wall: ghEastWall },
  ];
  bannerSpecs.forEach((b) => {
    const bGroup = new THREE.Group();
    const localPos = b.wall.worldToLocal(new THREE.Vector3(...b.pos));
    bGroup.position.copy(localPos);
    bGroup.rotation.y = b.rotY - b.wall.rotation.y;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 8), brassMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.y = 1.05;
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 2.1),
      new THREE.MeshStandardMaterial({
        map: textures.banners[b.key],
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    bGroup.add(rod, cloth);
    b.wall.add(bGroup);
  });
  wallManager.registerPanel(ghWestWall, [-7.88, 3.3, 0], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: ghInsideBounds,
  });
  wallManager.registerPanel(ghEastWall, [7.88, 3.3, 0], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: ghInsideBounds,
  });

  // High Staff Dais, Stepped Molding, Back Hearth, Owl Lectern & Framed House Hourglasses
  const dais = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.3, 3.2), trimStoneMat);
  dais.position.set(0, 0.15, -8.7);
  dais.userData.walkSurface = true;
  dais.receiveShadow = true;
  const daisStep = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.14, 3.55), pillarMat);
  daisStep.position.set(0, 0.07, -8.62);
  daisStep.receiveShadow = true;
  root.add(dais, daisStep);

  // Great Hall Stone Hearth on the East flank of the High Table Dais
  const { group: ghHearthGroup } = buildStoneHearth(decorPalette, {
    width: 2.2,
    height: 2.1,
    flameColor: 0xf97316,
    includeCandles: true,
  });
  ghHearthGroup.position.set(5.55, 0.3, -9.75);
  root.add(ghHearthGroup);

  const staffTable = new THREE.Mesh(withTangents(new THREE.BoxGeometry(7.8, 0.12, 1.2)), oakMat);
  staffTable.position.set(0, 0.96, -8.5);
  staffTable.castShadow = true;
  staffTable.receiveShadow = true;
  root.add(staffTable);

  const staffRunner = new THREE.Mesh(
    withTangents(new THREE.BoxGeometry(6.9, 0.02, 0.65)),
    new THREE.MeshStandardMaterial({
      color: 0x8b1c24,
      map: textures.velvetRunner,
      normalMap: textures.velvetRunnerNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.velvetRunnerRoughness,
      roughness: 0.95,
      metalness: 0.12,
    }),
  );
  staffRunner.position.set(0, 1.03, -8.5);
  root.add(staffRunner);

  [-3.2, 3.2].forEach((cx) => {
    const cand = buildBrassCandelabra(decorPalette, 1.08);
    cand.position.set(cx, 1.03, -8.5);
    root.add(cand);
  });

  const buildStaffChair = (x: number, isThrone: boolean) => {
    const cg = new THREE.Group();
    cg.position.set(x, 0.3, -9.35);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.56), oakMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(isThrone ? 0.72 : 0.56, isThrone ? 1.45 : 1.05, 0.12),
      isThrone ? brassMat : oakMat,
    );
    back.position.set(0, isThrone ? 1.18 : 0.98, -0.24);
    cg.add(seat, back);
    if (isThrone) {
      const cushion = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.08, 0.48),
        new THREE.MeshStandardMaterial({
          color: 0x7c1820,
          map: textures.velvetRunner,
          bumpMap: textures.velvetRunnerBump,
          bumpScale: 0.012,
          roughness: 0.76,
        }),
      );
      cushion.position.y = 0.56;
      const finialL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 6), brassMat);
      finialL.position.set(-0.34, 2.0, -0.24);
      const finialR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 6), brassMat);
      finialR.position.set(0.34, 2.0, -0.24);
      cg.add(cushion, finialL, finialR);
    }
    root.add(cg);
  };
  buildStaffChair(0, true);
  buildStaffChair(-1.6, false);
  buildStaffChair(1.6, false);
  buildStaffChair(-2.85, false);
  buildStaffChair(2.85, false);

  const lecternGroup = new THREE.Group();
  lecternGroup.position.set(0, 0.3, -7.55);
  const lecPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 10), brassMat);
  lecPlinth.position.y = 0.06;
  const lecStand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 0.88, 10), brassMat);
  lecStand.position.y = 0.52;
  // Dumbledore's Outspread Owl-Wing Golden Lectern (sculpted owl crest + spread wings)
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.06), brassMat);
    wing.position.set(side * 0.3, 0.88, 0.02);
    wing.rotation.z = side * 0.28;
    const featherTip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 5), brassMat);
    featherTip.position.set(side * 0.56, 0.96, 0.02);
    featherTip.rotation.z = side * -0.9;
    lecternGroup.add(wing, featherTip);
  });
  const owlBody = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), brassMat);
  owlBody.scale.set(0.95, 1.35, 0.85);
  owlBody.position.set(0, 0.84, 0.12);
  const owlHead = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), brassMat);
  owlHead.position.set(0, 0.98, 0.15);
  lecternGroup.add(owlBody, owlHead);
  const lecTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.48), oakMat);
  lecTop.position.set(0, 0.99, 0);
  lecTop.rotation.x = 0.35;
  const lecScroll = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.02, 0.34), parchmentMat);
  lecScroll.position.set(0, 1.03, 0.02);
  lecScroll.rotation.x = 0.35;
  lecternGroup.add(lecPlinth, lecStand, lecTop, lecScroll);
  root.add(lecternGroup);
  registerProp(
    'great_hall_lectern',
    'Daily Briefing Lectern (Secretary Plan)',
    'great_hall',
    lecternGroup,
    [0.9, 1.5, 0.9],
    [0, 0.75, 0],
  );

  // House Point Hourglasses (Ruby, Sapphire, Yellow Diamond, Emerald inside Brass Pillar Cages)
  const hourglassGroup = new THREE.Group();
  hourglassGroup.position.set(-5.6, 0.3, -8.6);
  const hgCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.1, 0.48), brassMat);
  hgCanopy.position.set(0.66, 1.38, 0);
  hourglassGroup.add(hgCanopy);
  [0xb91c1c, 0x1d4ed8, 0xd97706, 0x047857].forEach((col, i) => {
    const x = i * 0.44;
    const baseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.12, 8), brassMat);
    baseCap.position.set(x, 0.06, 0);
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.12, 8), brassMat);
    topCap.position.set(x, 1.24, 0);
    [-0.14, 0.14].forEach((px) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.18, 6), brassMat);
      rod.position.set(x + px, 0.65, 0.12);
      hourglassGroup.add(rod);
    });
    const gemMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.7,
      roughness: 0.18,
    });
    const lowerBulb = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.5, 10), gemMat);
    lowerBulb.position.set(x, 0.38, 0);
    const upperBulb = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.48, 10), gemMat);
    upperBulb.rotation.x = Math.PI;
    upperBulb.position.set(x, 0.92, 0);
    const waist = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 12), brassMat);
    waist.rotation.x = Math.PI / 2;
    waist.position.set(x, 0.65, 0);
    hourglassGroup.add(baseCap, topCap, lowerBulb, upperBulb, waist);
  });
  root.add(hourglassGroup);
  registerProp(
    'house_hourglasses',
    'Work-Area Progress Hourglasses',
    'great_hall',
    hourglassGroup,
    [2.0, 1.5, 0.8],
    [0.65, 0.7, 0],
  );

  // 4 Long House Tables with Woven Brocade Runners, Stretcher Beams, Plates & Instanced Goblets
  const gobletPositions: Array<[number, number, number]> = [];
  const platePositions: Array<[number, number, number]> = [];
  const houseTableSpecs: Array<{ x: number; runnerCol: number }> = [
    { x: -4.4, runnerCol: 0x8b1c24 },
    { x: -1.7, runnerCol: 0x1e3f73 },
    { x: 1.7, runnerCol: 0xd4a428 },
    { x: 4.4, runnerCol: 0x185c3d },
  ];
  const houseTableTopGeo = withTangents(new THREE.BoxGeometry(1.18, 0.1, 9.2));
  const houseTableApronGeo = withTangents(new THREE.BoxGeometry(1.02, 0.07, 8.8));
  const houseTableRunnerGeo = withTangents(new THREE.BoxGeometry(0.42, 0.016, 8.8));
  const houseTableStretcherGeo = withTangents(new THREE.BoxGeometry(0.14, 0.12, 8.0));
  const houseTableLegGeo = withTangents(new THREE.BoxGeometry(0.88, 0.76, 0.16));
  const houseTableBenchGeo = withTangents(new THREE.BoxGeometry(0.32, 0.08, 8.6));

  houseTableSpecs.forEach(({ x: tx, runnerCol }) => {
    const top = new THREE.Mesh(houseTableTopGeo, oakMat);
    top.position.set(tx, 0.78, 1.8);
    top.castShadow = true;
    top.receiveShadow = true;
    const apron = new THREE.Mesh(houseTableApronGeo, oakMat);
    apron.position.set(tx, 0.7, 1.8);
    apron.castShadow = true;
    apron.receiveShadow = true;
    const runner = new THREE.Mesh(
      houseTableRunnerGeo,
      new THREE.MeshStandardMaterial({
        color: runnerCol,
        map: textures.velvetRunner,
        normalMap: textures.velvetRunnerNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: textures.velvetRunnerRoughness,
        roughness: 0.95,
        metalness: 0.12,
      }),
    );
    runner.position.set(tx, 0.838, 1.8);
    runner.receiveShadow = true;
    const stretcher = new THREE.Mesh(houseTableStretcherGeo, oakMat);
    stretcher.position.set(tx, 0.24, 1.8);
    root.add(top, apron, runner, stretcher);
    [-2.2, 1.8, 5.6].forEach((lz) => {
      const tLeg = new THREE.Mesh(houseTableLegGeo, oakMat);
      tLeg.position.set(tx, 0.38, lz);
      tLeg.castShadow = true;
      tLeg.receiveShadow = true;
      root.add(tLeg);
    });
    [-0.85, 0.85].forEach((bx) => {
      const bench = new THREE.Mesh(houseTableBenchGeo, oakMat);
      bench.position.set(tx + bx, 0.42, 1.8);
      bench.castShadow = true;
      bench.receiveShadow = true;
      root.add(bench);
    });
    // Brass 3-branch table candelabra at center and ends of each House Table
    [-1.4, 2.2, 5.2].forEach((cz) => {
      const cand = buildBrassCandelabra(decorPalette, 0.85);
      cand.position.set(tx, 0.84, cz);
      root.add(cand);
    });
    for (let z = -1.8; z <= 5.4; z += 1.7) {
      gobletPositions.push([tx - 0.28, 0.89, z]);
      gobletPositions.push([tx + 0.28, 0.89, z + 0.5]);
      platePositions.push([tx - 0.36, 0.84, z + 0.3]);
      platePositions.push([tx + 0.36, 0.84, z + 0.2]);
    }
  });
  const gobletInstanced = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.06, 0.035, 0.14, 10),
    brassMat,
    gobletPositions.length,
  );
  gobletPositions.forEach((gp, idx) => {
    _dummy.position.set(gp[0], gp[1], gp[2]);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    gobletInstanced.setMatrixAt(idx, _dummy.matrix);
  });
  gobletInstanced.computeBoundingSphere();

  const plateInstanced = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.11, 0.02, 12),
    brassMat,
    platePositions.length,
  );
  platePositions.forEach((pp, idx) => {
    _dummy.position.set(pp[0], pp[1], pp[2]);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    plateInstanced.setMatrixAt(idx, _dummy.matrix);
  });
  plateInstanced.computeBoundingSphere();
  root.add(gobletInstanced, plateInstanced);

  // Marauder's Map Pedestal inside Great Hall South-East Entrance
  const maraudersGroup = new THREE.Group();
  maraudersGroup.position.set(5.2, 0, 8.2);
  const mapPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.86, 10), oakMat);
  mapPed.position.y = 0.43;
  const mapSheet = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.03, 0.56),
    new THREE.MeshStandardMaterial({ map: textures.maraudersMap, roughness: 0.72 }),
  );
  mapSheet.position.y = 0.89;
  mapSheet.rotation.x = 0.22;
  maraudersGroup.add(mapPed, mapSheet);
  root.add(maraudersGroup);
  registerProp(
    'marauders_map',
    'The Marauder’s Map (Castle Activity Tracker)',
    'great_hall',
    maraudersGroup,
    [1.0, 1.3, 1.0],
    [0, 0.65, 0],
  );

  // Wizard's Chess Table inside Great Hall South-West
  const chessGroup = new THREE.Group();
  chessGroup.position.set(-5.2, 0, 8.2);
  const chessPed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.76, 0.95), oakMat);
  chessPed.position.y = 0.38;
  const chessBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.04, 0.82),
    greatHallFloorMat,
  );
  chessBoard.position.y = 0.78;
  [-0.22, 0.22].forEach((px, idx) => {
    const piece = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.22, 6),
      idx === 0 ? marbleMat : ironMat,
    );
    piece.position.set(px, 0.91, idx === 0 ? -0.18 : 0.18);
    chessGroup.add(piece);
  });
  chessGroup.add(chessPed, chessBoard);
  root.add(chessGroup);
  registerProp(
    'wizards_chess',
    'Wizard’s Chess Board (Ron’s Scenario Table)',
    'great_hall',
    chessGroup,
    [1.1, 1.2, 1.1],
    [0, 0.6, 0],
  );

  // Floating Candles (72 staggered enchanted tapers beneath the starry Great Hall canopy)
  const candleCount = 72;
  const candleBasePositions: THREE.Vector3[] = [];
  for (let i = 0; i < candleCount; i++) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    candleBasePositions.push(
      new THREE.Vector3(
        -6.1 + col * 2.42 + ((row % 2) * 0.48 - 0.24),
        4.25 + ((i * 23) % 19) * 0.17,
        -8.6 + row * 1.56 + ((col % 2) * 0.36),
      ),
    );
  }
  const waxMat = new THREE.MeshStandardMaterial({ color: 0xf6eedb, roughness: 0.7 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd275 });
  const candleInstanced = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.042, 0.048, 0.44, 8),
    waxMat,
    candleCount,
  );
  const candleFlameInstanced = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.045, 0.15, 8),
    flameMat,
    candleCount,
  );
  candleInstanced.frustumCulled = false;
  candleFlameInstanced.frustumCulled = false;
  root.add(candleInstanced, candleFlameInstanced);

  const candleProxyAnchor = new THREE.Group();
  candleProxyAnchor.position.set(0, 4.8, 0);
  root.add(candleProxyAnchor);
  registerProp(
    'floating_candles',
    'Enchanted Floating Candles',
    'great_hall',
    candleProxyAnchor,
    [10, 1.5, 10],
    [0, 0, 0],
  );

  // ============================================================================
  // 2. NORTH GRAND STAIRCASE ATRIUM (y = 0) + ROOM OF REQUIREMENT (7th Floor y = 3.6)
  // ============================================================================
  const atriumSlab = new THREE.Mesh(
    withTangents(new THREE.BoxGeometry(5.6, 0.4, 5.0)),
    corridorFloorMat,
  );
  atriumSlab.position.set(0, -0.2, -15.5);
  atriumSlab.userData.walkSurface = true;
  atriumSlab.receiveShadow = true;
  atriumSlab.castShadow = true;
  root.add(atriumSlab);
  const atriumPlinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.0, 4.6), wallMat);
  atriumPlinth.position.set(0, -1.9, -15.5);
  root.add(atriumPlinth);

  // Enclosed Moving-Portrait Grand Staircase Atrium Walls (each wall fades cleanly by view angle)
  const atriumInside = { minX: -2.4, maxX: 2.4, minY: -0.5, maxY: 4.5, minZ: -17.6, maxZ: -13.3 };
  const atriumNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [0, 0, -17.85],
    length: 5.6,
    height: 3.6,
    outwardSign: -1,
    portals: [{ offset: 0, width: 2.8, height: 3.1 }],
    torchesAt: [-2.0, 2.0],
  });
  const atriumSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [0, 0, -13.15],
    length: 5.6,
    height: 3.6,
    outwardSign: 1,
    portals: [{ offset: 0, width: 3.2, height: 3.0 }],
  });
  const atriumWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-2.75, 0, -15.5],
    length: 5.0,
    height: 3.6,
    outwardSign: -1,
    portals: [{ offset: -1.8, width: 2.4, height: 2.7 }],
    wainscotTex: textures.wainscotWood,
  });
  const atriumEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [2.75, 0, -15.5],
    length: 5.0,
    height: 3.6,
    outwardSign: 1,
    portals: [{ offset: -1.8, width: 2.4, height: 2.7 }],
    wainscotTex: textures.wainscotWood,
  });

  // Mount gilded moving portraits onto the Atrium East/West walls so they fade seamlessly with their wall
  [
    { wall: atriumWestWall, sideIdx: 0, localZ: -0.22 },
    { wall: atriumEastWall, sideIdx: 1, localZ: 0.22 },
  ].forEach(({ wall, sideIdx, localZ }) => {
    [-0.1, 1.4].forEach((lx, rowIdx) => {
      const pFrame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.42, 0.12), brassMat);
      pFrame.position.set(lx, 1.85, localZ);
      const artTex =
        (sideIdx + rowIdx) % 2 === 0 ? textures.headmasterPortrait : textures.fatLadyPortrait;
      const pCanvas = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 1.14, 0.14),
        new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.68 }),
      );
      pCanvas.position.set(lx, 1.85, localZ);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.18), brassMat);
      lamp.position.set(lx, 2.6, localZ);
      wall.add(pFrame, pCanvas, lamp);
    });
  });

  root.add(atriumNorthWall, atriumSouthWall, atriumWestWall, atriumEastWall);
  wallManager.registerPanel(atriumNorthWall, [0, 1.8, -17.85], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: atriumInside,
  });
  wallManager.registerPanel(atriumSouthWall, [0, 1.8, -13.15], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: atriumInside,
  });
  wallManager.registerPanel(atriumWestWall, [-2.75, 1.8, -15.5], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: atriumInside,
  });
  wallManager.registerPanel(atriumEastWall, [2.75, 1.8, -15.5], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: atriumInside,
  });

  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [0, 0, -10.8],
    [0, 0, -13.2],
    3.2,
    { torches: true, runnerColor: 0x5c4d32, wallManager, enclosedWalls: true },
  );

  buildStairFlight(root, marbleFloorMat, pillarMat, [0, 0, -17.8], [0, 3.6, -22.8], 2.6, 10);
  addRoomFloor(
    'room_of_requirement',
    [0, 3.6, -26.0],
    [8.6, 6.4],
    0xf59e0b,
    marbleFloorMat,
    'keep_square',
  );

  // Dynamic Cutaway Perimeter Walls for Room of Requirement
  const rorInside = { minX: -3.9, maxX: 3.9, minY: 3.2, maxY: 7.8, minZ: -28.8, maxZ: -23.1 };
  const rorNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [0, 3.6, -29.1],
    length: 8.6,
    height: 3.6,
    outwardSign: -1,
    windows: [
      { offset: -2.6, width: 1.1, height: 1.9, sillY: 0.9 },
      { offset: 2.6, width: 1.1, height: 1.9, sillY: 0.9 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.1, 1.1],
    battlements: true,
  });
  const rorSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [0, 3.6, -22.9],
    length: 8.6,
    height: 3.6,
    outwardSign: 1,
    portals: [{ offset: 0, width: 2.8, height: 2.8 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-2.1, 2.1],
    battlements: true,
  });
  const rorWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-4.2, 3.6, -26.0],
    length: 6.4,
    height: 3.6,
    outwardSign: -1,
    windows: [{ offset: 0, width: 1.15, height: 2.0, sillY: 0.9 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.7, 1.7],
    battlements: true,
  });
  const rorEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [4.2, 3.6, -26.0],
    length: 6.4,
    height: 3.6,
    outwardSign: 1,
    windows: [{ offset: 0, width: 1.15, height: 2.0, sillY: 0.9 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.7, 1.7],
    battlements: true,
  });
  root.add(rorNorthWall, rorSouthWall, rorWestWall, rorEastWall);
  wallManager.registerPanel(rorNorthWall, [0, 5.4, -29.1], [0, 0, -1], { minOpacity: 0.14, insideBounds: rorInside });
  wallManager.registerPanel(rorSouthWall, [0, 5.4, -22.9], [0, 0, 1], { minOpacity: 0.14, insideBounds: rorInside });
  wallManager.registerPanel(rorWestWall, [-4.2, 5.4, -26.0], [-1, 0, 0], { minOpacity: 0.14, insideBounds: rorInside });
  wallManager.registerPanel(rorEastWall, [4.2, 5.4, -26.0], [1, 0, 0], { minOpacity: 0.14, insideBounds: rorInside });

  // Tapestry of Barnabas the Barmy teaching Trolls Ballet opposite the RoR portal
  const barnabasGroup = new THREE.Group();
  barnabasGroup.position.set(-2.95, 3.6, -23.5);
  const tapBacking = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.25, 0.14), oakMat);
  tapBacking.position.y = 1.15;
  const tapCloth = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 1.94, 0.16),
    new THREE.MeshStandardMaterial({ map: textures.barnabasTapestry, roughness: 0.85 }),
  );
  tapCloth.position.y = 1.15;
  const tapRod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.68, 8), brassMat);
  tapRod.rotation.z = Math.PI / 2;
  tapRod.position.y = 2.22;
  barnabasGroup.add(tapBacking, tapCloth, tapRod);
  root.add(barnabasGroup);
  registerProp(
    'barnabas_tapestry',
    'Tapestry of Barnabas the Barmy (Seventh-Floor Threshold)',
    'room_of_requirement',
    barnabasGroup,
    [1.6, 2.3, 0.6],
    [0, 1.1, 0],
  );

  const rorGroup = new THREE.Group();
  rorGroup.position.set(0, 3.6, -26.4);
  const rorPedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.52, 0.9, 10),
    trimStoneMat,
  );
  rorPedestal.position.y = 0.45;
  const rorCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.15,
    }),
  );
  rorCrystal.position.y = 1.35;

  // Ornate Mirror of Erised with Arched Pediment
  const erisedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.35, 0.18), brassMat);
  erisedFrame.position.set(-2.35, 1.18, -1.25);
  const erisedArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.61, 0.61, 0.2, 12, 1, false, 0, Math.PI),
    brassMat,
  );
  erisedArch.rotation.x = Math.PI / 2;
  erisedArch.rotation.z = Math.PI / 2;
  erisedArch.position.set(-2.35, 2.35, -1.25);
  const erisedGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 1.95, 0.2),
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x1e40af,
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.72,
    }),
  );
  erisedGlass.position.set(-2.35, 1.18, -1.25);

  // Ornate Paneled Vanishing Cabinet + D.A. Duelling Practice Dummy + Room of Hidden Things Trunks
  const vanishingCab = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.15, 0.78), oakMat);
  vanishingCab.position.set(2.45, 1.07, -1.25);
  const cabCrown = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 0.9), oakMat);
  cabCrown.position.set(2.45, 2.2, -1.25);
  const daDummyPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.14, 1.45, 8), oakMat);
  daDummyPost.position.set(1.15, 0.72, -1.55);
  const daDummyTorso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.2, 0.75, 10),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.88 }),
  );
  daDummyTorso.position.set(1.15, 1.12, -1.55);
  const daDummyArms = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.1), oakMat);
  daDummyArms.position.set(1.15, 1.28, -1.55);
  const rorShelf = buildCarvedBookcase(decorPalette, { width: 1.85, height: 2.55, depth: 0.48 });
  rorShelf.position.set(-0.6, 0, -2.05);

  // Room of Hidden Things: Stacked antique trunks & leaning gilt frame in NW/NE corners
  const trunkBottom = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.92, 0.46, 0.56)), oakMat);
  trunkBottom.position.set(-3.35, 0.23, -1.9);
  const trunkTop = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.72, 0.36, 0.44)), oakMat);
  trunkTop.position.set(-3.35, 0.64, -1.9);
  trunkTop.rotation.y = 0.25;
  const trunkClasp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.58), brassMat);
  trunkClasp.position.set(-3.35, 0.34, -1.9);
  const leaningFrame = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.08), brassMat);
  leaningFrame.position.set(3.45, 0.58, -1.8);
  leaningFrame.rotation.y = -0.5;
  leaningFrame.rotation.x = -0.14;

  rorGroup.add(
    rorPedestal,
    rorCrystal,
    erisedFrame,
    erisedArch,
    erisedGlass,
    vanishingCab,
    cabCrown,
    daDummyPost,
    daDummyTorso,
    daDummyArms,
    rorShelf,
    trunkBottom,
    trunkTop,
    trunkClasp,
    leaningFrame,
  );
  root.add(rorGroup);
  registerProp(
    'ror_crystal',
    'Room of Requirement · Temporary Workspace TTL',
    'room_of_requirement',
    rorGroup,
    [1.6, 2.0, 1.6],
    [0, 1.0, 0],
  );

  // ============================================================================
  // 3. NORTH-WEST & NORTH-EAST ACADEMIC WINGS: TRANSFIGURATION, CHARMS & HEADMASTER TOWER
  // ============================================================================
  // Atrium West Cloister -> Transfiguration
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [-2.7, 0, -17.3],
    [-8.9, 0, -17.3],
    2.4,
    { torches: true, runnerColor: 0x5b21b6, wallManager, cloisterWalls: true },
  );
  addRoomFloor(
    'transfiguration',
    [-12.5, 0, -20.0],
    [7.4, 6.4],
    0x7c3aed,
    corridorFloorMat,
    'ground_plinth',
  );
  const transInside = { minX: -15.8, maxX: -9.2, minY: -0.4, maxY: 4.3, minZ: -22.8, maxZ: -17.2 };
  const transNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [-12.5, 0, -23.15],
    length: 7.4,
    height: 3.6,
    outwardSign: -1,
    windows: [
      { offset: -2.3, width: 1.05, height: 2.05, sillY: 0.78, emissiveHex: 0x3b4d70 },
      { offset: 2.3, width: 1.05, height: 2.05, sillY: 0.78, emissiveHex: 0x3b4d70 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-3.2, 3.2],
    battlements: true,
  });
  // Mount McGonagall's Vera Verto Chalkboard & arched Gothic rib pilasters onto North Wall
  const transBoardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.48, 0.12), oakMat);
  transBoardFrame.position.set(0, 1.55, 0.24);
  const transSlate = new THREE.Mesh(
    new THREE.BoxGeometry(2.38, 1.22, 0.14),
    new THREE.MeshStandardMaterial({ map: textures.transfigChalkboard, roughness: 0.86 }),
  );
  transSlate.position.set(0, 1.55, 0.25);
  const transBoardLedge = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.08, 0.2), oakMat);
  transBoardLedge.position.set(0, 0.86, 0.3);
  [-1.48, 1.48].forEach((px) => {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.55, 0.28), pillarMat);
    pilaster.position.set(px, 1.78, 0.2);
    transNorthWall.add(pilaster);
  });
  transNorthWall.add(transBoardFrame, transSlate, transBoardLedge);

  const transSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [-12.5, 0, -16.85],
    length: 7.4,
    height: 3.6,
    outwardSign: 1,
    windows: [
      { offset: -1.85, width: 1.05, height: 1.95, sillY: 0.88, emissiveHex: 0x3b4d70 },
      { offset: 1.85, width: 1.05, height: 1.95, sillY: 0.88, emissiveHex: 0x3b4d70 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [0],
    battlements: true,
  });
  const transWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-16.15, 0, -20.0],
    length: 6.4,
    height: 3.6,
    outwardSign: -1,
    windows: [{ offset: 1.15, width: 1.1, height: 2.0, sillY: 0.88, emissiveHex: 0x3b4d70 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.8, 2.3],
    battlements: true,
  });
  const transEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-8.85, 0, -20.0],
    length: 6.4,
    height: 3.6,
    outwardSign: 1,
    portals: [{ offset: 2.7, width: 2.5, height: 2.8 }],
    windows: [{ offset: -1.35, width: 1.05, height: 1.95, sillY: 0.88, emissiveHex: 0x3b4d70 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [0.35],
    battlements: true,
  });
  root.add(transNorthWall, transSouthWall, transWestWall, transEastWall);
  wallManager.registerPanel(transNorthWall, [-12.5, 1.8, -23.15], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: transInside,
  });
  wallManager.registerPanel(transSouthWall, [-12.5, 1.8, -16.85], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: transInside,
  });
  wallManager.registerPanel(transWestWall, [-16.15, 1.8, -20.0], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: transInside,
  });
  wallManager.registerPanel(transEastWall, [-8.85, 1.8, -20.0], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: transInside,
  });

  const transfigGroup = new THREE.Group();
  transfigGroup.position.set(-12.5, 0, -20.4);
  const transBench = new THREE.Mesh(withTangents(new THREE.BoxGeometry(2.35, 0.82, 1.0)), oakMat);
  transBench.position.y = 0.41;
  const transfigArtifact = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: 0xc9a45c,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.7,
    }),
  );
  transfigArtifact.position.set(0, 1.28, 0);
  const transGoblet = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.24, 10), silverMat);
  transGoblet.position.set(-0.7, 0.94, 0.1);
  // Silver Mouse-to-Snuffbox Transformation Specimen + Inkwell on McGonagall's Desk
  const snuffBox = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.14), silverMat);
  snuffBox.position.set(-0.34, 0.88, 0.25);
  // Domed multi-ribbed brass birdcage with perched owl silhouette
  const birdCageBase = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.05, 10), brassMat);
  birdCageBase.position.set(0.74, 0.84, 0);
  const birdCage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.2, 0.36, 8, 1, true),
    brassMat,
  );
  birdCage.position.set(0.74, 1.04, 0);
  const birdCageDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0xd4ad5a, wireframe: true, roughness: 0.3, metalness: 0.8 }),
  );
  birdCageDome.position.set(0.74, 1.21, 0);
  const cagedBird = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.75 }),
  );
  cagedBird.position.set(0.74, 0.98, 0);

  const transShelf = buildCarvedBookcase(decorPalette, { width: 1.55, height: 2.3, depth: 0.44 });
  transShelf.position.set(-2.95, 0, -0.45);
  transShelf.rotation.y = Math.PI / 2;

  // Student pews/desks arranged along front-left/right clear of transfig_desk (-12.5,-18.8) & transfig_bench2 (-10.8,-20.8)
  [-2.1, 2.1].forEach((bx) => {
    const stuDesk = new THREE.Mesh(withTangents(new THREE.BoxGeometry(1.18, 0.62, 0.68)), oakMat);
    stuDesk.position.set(bx, 0.31, 2.2);
    const inkwell = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.06, 6), ironMat);
    inkwell.position.set(bx + 0.25, 0.65, 2.1);
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.24), parchmentMat);
    sheet.position.set(bx - 0.1, 0.63, 2.2);
    transfigGroup.add(stuDesk, inkwell, sheet);
  });

  transfigGroup.add(
    transBench,
    transfigArtifact,
    transGoblet,
    snuffBox,
    birdCageBase,
    birdCage,
    birdCageDome,
    cagedBird,
    transShelf,
  );
  root.add(transfigGroup);
  registerProp(
    'transfig_bench',
    'Transfiguration · Refactoring & Migrations',
    'transfiguration',
    transfigGroup,
    [2.4, 1.8, 1.3],
    [0, 0.9, 0],
  );

  // Atrium East Cloister -> Charms Classroom
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [2.7, 0, -17.3],
    [8.9, 0, -17.3],
    2.4,
    { torches: true, runnerColor: 0x0369a1, wallManager, cloisterWalls: true },
  );
  addRoomFloor(
    'charms',
    [12.5, 0, -20.0],
    [7.4, 6.4],
    0x0284c7,
    corridorFloorMat,
    'ground_plinth',
  );
  const charmsInside = { minX: 9.2, maxX: 15.8, minY: -0.4, maxY: 4.3, minZ: -22.8, maxZ: -17.2 };
  const charmsNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [12.5, 0, -23.15],
    length: 7.4,
    height: 3.6,
    outwardSign: -1,
    windows: [
      { offset: -2.25, width: 1.05, height: 2.1, sillY: 0.78 },
      { offset: 2.25, width: 1.05, height: 2.1, sillY: 0.78 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-3.15, 3.15],
    battlements: true,
  });
  const charmsSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [12.5, 0, -16.85],
    length: 7.4,
    height: 3.6,
    outwardSign: 1,
    windows: [
      { offset: -1.85, width: 1.05, height: 1.95, sillY: 0.88 },
      { offset: 1.85, width: 1.05, height: 1.95, sillY: 0.88 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [0],
    battlements: true,
  });
  const charmsWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [8.85, 0, -20.0],
    length: 6.4,
    height: 3.6,
    outwardSign: -1,
    portals: [{ offset: 2.7, width: 2.5, height: 2.8 }],
    windows: [{ offset: -1.35, width: 1.05, height: 1.95, sillY: 0.88 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [0.35],
    battlements: true,
  });
  const charmsEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [16.15, 0, -20.0],
    length: 6.4,
    height: 3.6,
    outwardSign: 1,
    portals: [{ offset: 0, width: 2.5, height: 2.8 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-2.0, 2.0],
    battlements: true,
  });
  root.add(charmsNorthWall, charmsSouthWall, charmsWestWall, charmsEastWall);
  wallManager.registerPanel(charmsNorthWall, [12.5, 1.8, -23.15], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: charmsInside,
  });
  wallManager.registerPanel(charmsSouthWall, [12.5, 1.8, -16.85], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: charmsInside,
  });
  wallManager.registerPanel(charmsWestWall, [8.85, 1.8, -20.0], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: charmsInside,
  });
  wallManager.registerPanel(charmsEastWall, [16.15, 1.8, -20.0], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: charmsInside,
  });

  const charmsGroup = new THREE.Group();
  charmsGroup.position.set(12.5, 0, -20.4);
  const charmsDesk = new THREE.Mesh(withTangents(new THREE.BoxGeometry(2.3, 0.78, 1.0)), oakMat);
  charmsDesk.position.y = 0.39;
  // Flitwick's Stepped Stack of Leather Spellbooks & Brass Candle Stand
  [0, 1, 2].forEach((b) => {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.46 - b * 0.04, 0.14, 0.36 - b * 0.03),
      new THREE.MeshStandardMaterial({
        color: b === 0 ? 0x1e3a8a : b === 1 ? 0x7c2d12 : 0x065f46,
        roughness: 0.72,
      }),
    );
    book.position.set(-0.75, 0.85 + b * 0.14, 0.12);
    book.rotation.y = (b - 1) * 0.14;
    charmsGroup.add(book);
  });
  const charmsCand = buildBrassCandelabra(decorPalette, 0.85);
  charmsCand.position.set(0.78, 0.78, -0.2);
  charmsGroup.add(charmsCand);

  // Canonical Charms tiered stair-like wooden desks & carved stone hearth against North Wall
  [-2.45, 2.45].forEach((sideX) => {
    [0, 1].forEach((tier) => {
      const riser = new THREE.Mesh(withTangents(new THREE.BoxGeometry(1.12, 0.32 * (tier + 1), 1.7)), oakMat);
      riser.position.set(sideX, 0.16 * (tier + 1), 0.85 + tier * 0.55);
      const tierDesk = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.92, 0.48, 0.52)), oakMat);
      tierDesk.position.set(sideX, 0.32 * (tier + 1) + 0.24, 0.85 + tier * 0.55);
      const openSpellbook = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.26), parchmentMat);
      openSpellbook.position.set(sideX, 0.32 * (tier + 1) + 0.5, 0.85 + tier * 0.55);
      charmsGroup.add(riser, tierDesk, openSpellbook);
    });
  });
  const { group: charmsHearth } = buildStoneHearth(decorPalette, {
    width: 2.0,
    height: 1.9,
    flameColor: 0xf59e0b,
    includeCandles: true,
  });
  charmsHearth.position.set(0, 0, -2.35);
  charmsGroup.add(charmsDesk, charmsHearth);
  const charmsRings: THREE.Mesh[] = [];
  [-0.55, 0, 0.55].forEach((cx) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.025, 8, 20),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.75,
      }),
    );
    ring.position.set(cx, 1.35, 0);
    charmsGroup.add(ring);
    charmsRings.push(ring);
  });
  root.add(charmsGroup);
  registerProp(
    'charms_station',
    'Charms · Skills & Automation Registry',
    'charms',
    charmsGroup,
    [2.4, 1.8, 1.3],
    [0, 0.9, 0],
  );

  const featherGroup = new THREE.Group();
  featherGroup.position.set(14.0, 0, -20.0);
  const featherPed = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.5), oakMat);
  featherPed.position.y = 0.36;
  const charmsFeather = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.42, 6),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.4,
      roughness: 0.4,
    }),
  );
  charmsFeather.rotation.z = 0.55;
  charmsFeather.position.y = 1.28;
  featherGroup.add(featherPed, charmsFeather);
  root.add(featherGroup);
  registerProp(
    'charms_feather',
    'Wingardium Leviosa Feather (Workflow Elevation)',
    'charms',
    featherGroup,
    [0.9, 1.6, 0.9],
    [0, 0.9, 0],
  );

  // Charms East Portal -> Stone Gargoyle Vestibule -> Ascending Tower Stair -> Headmaster's Office (y = 4.2)
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [16.0, 0, -20.0],
    [18.2, 0, -20.0],
    2.4,
    { torches: true, runnerColor: 0xc9a45c, wallManager, enclosedWalls: true },
  );
  const gargoyleGroup = new THREE.Group();
  gargoyleGroup.position.set(17.1, 0, -21.05);
  const garPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.7, 0.85), trimStoneMat);
  garPlinth.position.y = 0.35;
  const garBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.75, 8), trimStoneMat);
  garBody.position.y = 1.05;
  const garHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), trimStoneMat);
  garHead.position.set(0, 1.52, 0.08);
  const garWingL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.1), trimStoneMat);
  garWingL.position.set(-0.34, 1.25, -0.14);
  garWingL.rotation.z = 0.35;
  const garWingR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.1), trimStoneMat);
  garWingR.position.set(0.34, 1.25, -0.14);
  garWingR.rotation.z = -0.35;
  gargoyleGroup.add(garPlinth, garBody, garHead, garWingL, garWingR);
  root.add(gargoyleGroup);
  registerProp(
    'gargoyle_guardian',
    'Stone Gargoyle Guardian (Approval Gatekeeper)',
    'headmaster_office',
    gargoyleGroup,
    [1.1, 1.9, 1.1],
    [0, 0.9, 0],
  );

  buildStairFlight(root, corridorFloorMat, pillarMat, [18.0, 0, -20.0], [22.6, 4.2, -20.0], 2.1, 11);
  addRoomFloor(
    'headmaster_office',
    [26.5, 4.2, -20.0],
    [8.2, 8.2],
    0xc9a45c,
    parquetFloorMat,
    'tower_round',
  );
  const officeInside = {
    minX: 22.8,
    maxX: 30.2,
    minY: 3.8,
    maxY: 9.6,
    minZ: -23.8,
    maxZ: -16.2,
  };
  const officeFacets = buildCurvedTowerWalls(decorPalette, {
    center: [26.5, 4.2, -20.0],
    radius: 4.12,
    height: 4.9,
    segments: 8,
    portalAngles: [Math.PI * 1.5],
    windowAngles: [0, Math.PI * 0.5, Math.PI * 1.25],
    windowHeight: 2.35,
    wainscotTex: textures.wainscotWood,
    battlements: true,
  });
  // Mount gilded Past Headmaster Portraits onto solid tower facets (1=SE, 3=NE, 4=N, 7=SW)
  const officePortraitSegments = new Set([1, 3, 4, 7]);
  officeFacets.forEach((facet) => {
    if (officePortraitSegments.has(facet.segmentIndex)) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.55, 0.12), brassMat);
      frame.position.set(0, 2.55, -0.24);
      const canvas = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 1.28, 0.14),
        new THREE.MeshStandardMaterial({ map: textures.headmasterPortrait, roughness: 0.68 }),
      );
      canvas.position.set(0, 2.55, -0.25);
      canvas.rotation.y = Math.PI;
      const sconceL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.03, 0.14, 6), brassMat);
      sconceL.position.set(-0.85, 2.1, -0.26);
      const flameL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), sconceGlowMat);
      flameL.position.set(-0.85, 2.24, -0.26);
      facet.group.add(frame, canvas, sconceL, flameL);
    }
    if (facet.segmentIndex === 4) {
      const officeCrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.96, 0.96, 0.1),
        new THREE.MeshStandardMaterial({ map: textures.hogwartsCrest, roughness: 0.55 }),
      );
      officeCrest.position.set(0, 1.32, -0.24);
      officeCrest.rotation.y = Math.PI;
      facet.group.add(officeCrest);
    }
    root.add(facet.group);
    wallManager.registerPanel(facet.group, facet.worldCenter, facet.outwardNormal, {
      minOpacity: 0.14,
      insideBounds: officeInside,
    });
  });

  const officeGroup = new THREE.Group();
  officeGroup.position.set(26.5, 4.2, -20.0);
  root.add(officeGroup);

  const officeBookcase = buildCarvedBookcase(decorPalette, { width: 1.55, height: 2.35, depth: 0.44 });
  officeBookcase.position.set(2.45, 0, -2.25);
  officeBookcase.rotation.y = -Math.PI * 0.25;
  officeGroup.add(officeBookcase);

  // Claw-Footed Headmaster's Desk + Registry Book + Headmaster Chair
  const hmDesk = new THREE.Mesh(withTangents(new THREE.BoxGeometry(2.35, 0.82, 1.05)), oakMat);
  hmDesk.position.set(0, 0.41, -1.25);
  hmDesk.castShadow = true;
  const hmLedger = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.38), parchmentMat);
  hmLedger.position.set(-0.35, 0.85, -1.15);
  const hmChair = buildArmchair(decorPalette, 0x74161d, 0xb98e1d);
  hmChair.position.set(0, 0, -2.1);
  officeGroup.add(hmDesk, hmLedger, hmChair);

  // Spindly-Legged Tables with Whirring & Puffing Silver Instruments
  [
    [-2.3, 1.35],
    [2.45, 1.65],
  ].forEach(([tx, tz]) => {
    const legTop = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.06, 12), oakMat);
    legTop.position.set(tx, 0.94, tz);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 0.92, 8), brassMat);
    stem.position.set(tx, 0.46, tz);
    const silverGyro = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 18), silverMat);
    silverGyro.position.set(tx, 1.18, tz);
    const alembic = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), silverMat);
    alembic.position.set(tx, 1.18, tz);
    officeGroup.add(legTop, stem, silverGyro, alembic);
  });

  // Brass Orrery
  const orreryGroup = new THREE.Group();
  orreryGroup.position.set(-2.1, 0, -0.4);
  const orrBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.85, 10), oakMat);
  orrBase.position.y = 0.42;
  const orrSun = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.7,
    }),
  );
  orrSun.position.y = 1.25;
  const orreryRings: THREE.Mesh[] = [];
  [0.34, 0.48, 0.62].forEach((rad, idx) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.018, 8, 28), brassMat);
    ring.position.y = 1.25;
    ring.rotation.x = idx * 0.6;
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 8),
      idx === 1
        ? new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.6,
          })
        : brassMat,
    );
    planet.position.set(rad, 0, 0);
    ring.add(planet);
    orreryGroup.add(ring);
    orreryRings.push(ring);
  });
  orreryGroup.add(orrBase, orrSun);
  officeGroup.add(orreryGroup);
  registerProp(
    'orrery_instrument',
    'Brass Time & Schedule Orrery',
    'headmaster_office',
    orreryGroup,
    [1.3, 1.8, 1.3],
    [0, 0.9, 0],
  );

  const sortingHatGroup = new THREE.Group();
  sortingHatGroup.position.set(0.75, 0.84, -1.15);
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.03, 14), oakMat);
  const hatBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.19, 0.46, 12),
    new THREE.MeshStandardMaterial({ color: 0x4b3423, roughness: 0.92 }),
  );
  hatBody.position.y = 0.23;
  hatBody.rotation.z = 0.14;
  sortingHatGroup.add(hatBrim, hatBody);
  officeGroup.add(sortingHatGroup);
  registerProp(
    'sorting_hat',
    'The Sorting Hat (Role Advisor)',
    'headmaster_office',
    sortingHatGroup,
    [0.7, 0.7, 0.7],
    [0, 0.25, 0],
  );

  const pensieveGroup = new THREE.Group();
  pensieveGroup.position.set(2.05, 0, 0.55);
  const penCabinetBack = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.05, 0.24), oakMat);
  penCabinetBack.position.set(0.22, 1.02, -0.58);
  const penPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.75, 12), trimStoneMat);
  penPedestal.position.y = 0.37;
  const penRim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 10, 22), trimStoneMat);
  penRim.rotation.x = Math.PI / 2;
  penRim.position.y = 0.82;
  const pensieveSurface = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 22),
    new THREE.MeshStandardMaterial({
      map: textures.pensieveSwirl,
      emissive: 0x60a5fa,
      emissiveMap: textures.pensieveSwirl,
      emissiveIntensity: 0.85,
      roughness: 0.15,
    }),
  );
  pensieveSurface.rotation.x = -Math.PI / 2;
  pensieveSurface.position.y = 0.83;
  pensieveGroup.add(penCabinetBack, penPedestal, penRim, pensieveSurface);
  officeGroup.add(pensieveGroup);
  registerProp(
    'pensieve_basin',
    'Pensieve Approval & Audit Pool',
    'headmaster_office',
    pensieveGroup,
    [1.3, 1.2, 1.3],
    [0, 0.6, 0],
  );

  const fawkesGroup = new THREE.Group();
  fawkesGroup.position.set(2.1, 0, -1.25);
  const perchPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 1.35, 8), brassMat);
  perchPole.position.y = 0.68;
  const perchRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 8, 18), brassMat);
  perchRing.position.y = 1.48;
  const fawkesMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xea580c,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const fawkesBody = new THREE.Group();
  fawkesBody.position.y = 1.32;
  const fBodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), fawkesMat);
  fBodyMesh.scale.set(0.85, 1.25, 0.9);
  const fHead = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), fawkesMat);
  fHead.position.set(0, 0.2, 0.06);
  const fCrest = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 6), brassMat);
  fCrest.position.set(0, 0.33, 0.02);
  fCrest.rotation.x = -0.35;
  const fTail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.54, 6), brassMat);
  fTail.position.set(0, -0.28, -0.14);
  fTail.rotation.x = 0.45;
  [-1, 1].forEach((side) => {
    const fWing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.18), fawkesMat);
    fWing.position.set(side * 0.15, 0.02, -0.02);
    fWing.rotation.z = side * 0.25;
    fawkesBody.add(fWing);
  });
  fawkesBody.add(fBodyMesh, fHead, fCrest, fTail);
  fawkesGroup.add(perchPole, perchRing, fawkesBody);
  officeGroup.add(fawkesGroup);
  registerProp(
    'fawkes_perch',
    'Fawkes the Phoenix (Resilient Recovery Signal)',
    'headmaster_office',
    fawkesGroup,
    [0.9, 1.9, 0.9],
    [0, 1.0, 0],
  );

  const swordGroup = new THREE.Group();
  swordGroup.position.set(-2.1, 0, -2.0);
  const swordPed = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.92, 0.95), oakMat);
  swordPed.position.y = 0.46;
  const swordCase = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.42, 0.85),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.25,
      roughness: 0.1,
    }),
  );
  swordCase.position.y = 1.13;
  const swordBlade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.68), silverMat);
  swordBlade.position.set(0, 1.08, -0.05);
  const swordGuard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.05), brassMat);
  swordGuard.position.set(0, 1.08, 0.24);
  const swordRuby = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.7 }),
  );
  swordRuby.position.set(0, 1.08, 0.34);
  swordGroup.add(swordPed, swordCase, swordBlade, swordGuard, swordRuby);
  officeGroup.add(swordGroup);
  registerProp(
    'sword_case',
    'Sword of Gryffindor (Elevated Capability Guard)',
    'headmaster_office',
    swordGroup,
    [0.8, 1.5, 1.1],
    [0, 0.8, 0],
  );

  // ============================================================================
  // 4. WEST WING: LIBRARY, RESTRICTED SECTION, RAVENCLAW TOWER, HUFFLEPUFF & GRYFFINDOR TOWER
  // ============================================================================
  // Great Hall West Arch -> Library (11-unit West Stone Viaduct)
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [-7.9, 0, -1.5],
    [-19.1, 0, -1.5],
    2.8,
    { viaductPiers: true, torches: true, runnerColor: 0x1e3a8a, wallManager, cloisterWalls: true },
  );
  addRoomFloor(
    'library',
    [-23.0, 0, -3.5],
    [8.0, 9.0],
    0x2563eb,
    parquetFloorMat,
    'ground_plinth',
  );
  const libInside = { minX: -26.6, maxX: -19.4, minY: -0.4, maxY: 4.5, minZ: -7.6, maxZ: 0.6 };
  const libNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [-23.0, 0, -7.95],
    length: 8.0,
    height: 3.8,
    outwardSign: -1,
    portals: [{ offset: 0, width: 2.7, height: 3.0 }],
    windows: [
      { offset: -2.6, width: 1.05, height: 2.1, sillY: 0.9 },
      { offset: 2.6, width: 1.05, height: 2.1, sillY: 0.9 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.55, 1.55],
    battlements: true,
  });
  const libSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [-23.0, 0, 0.95],
    length: 8.0,
    height: 3.8,
    outwardSign: 1,
    portals: [{ offset: 0, width: 2.6, height: 2.95 }],
    windows: [
      { offset: -2.55, width: 1.05, height: 2.05, sillY: 0.9 },
      { offset: 2.55, width: 1.05, height: 2.05, sillY: 0.9 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.55, 1.55],
    battlements: true,
  });
  const libWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-26.95, 0, -3.5],
    length: 9.0,
    height: 3.8,
    outwardSign: -1,
    portals: [{ offset: 0, width: 2.4, height: 3.0 }],
    windows: [
      { offset: -2.75, width: 1.25, height: 2.4, sillY: 0.8 },
      { offset: 2.75, width: 1.25, height: 2.4, sillY: 0.8 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.45, 1.45],
    battlements: true,
  });
  const libEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-19.05, 0, -3.5],
    length: 9.0,
    height: 3.8,
    outwardSign: 1,
    portals: [{ offset: 2.0, width: 2.9, height: 3.1 }],
    windows: [{ offset: -2.2, width: 1.25, height: 2.35, sillY: 0.85 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-0.25, -3.75],
    battlements: true,
  });
  root.add(libNorthWall, libSouthWall, libWestWall, libEastWall);
  wallManager.registerPanel(libNorthWall, [-23.0, 1.9, -7.95], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: libInside,
  });
  wallManager.registerPanel(libSouthWall, [-23.0, 1.9, 0.95], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: libInside,
  });
  wallManager.registerPanel(libWestWall, [-26.95, 1.9, -3.5], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: libInside,
  });
  wallManager.registerPanel(libEastWall, [-19.05, 1.9, -3.5], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: libInside,
  });

  const libraryGroup = new THREE.Group();
  libraryGroup.position.set(-23.0, 0, -3.5);
  root.add(libraryGroup);

  // Inlaid Raven-Blue & Gold Carpet under the central Library Research Desk
  const libCarpet = new THREE.Mesh(
    withTangents(new THREE.BoxGeometry(3.4, 0.022, 2.5)),
    new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      map: textures.velvetRunner,
      normalMap: textures.velvetRunnerNormal,
      roughness: 0.9,
    }),
  );
  libCarpet.position.set(0.2, 0.012, -1.55);
  libCarpet.receiveShadow = true;
  const libCarpetBorder = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.06, 24), brassMat);
  libCarpetBorder.rotation.x = -Math.PI / 2;
  libCarpetBorder.position.set(0.2, 0.025, -1.55);
  libraryGroup.add(libCarpet, libCarpetBorder);

  // 4 Gothic Corner Vault Piers + Cross-Ribbed Groin-Vault Stone Arches overhead
  const libVaultGroup = new THREE.Group();
  libVaultGroup.position.set(-23.0, 0, -3.5);
  [
    [-3.55, -4.0],
    [3.55, -4.0],
    [-3.55, 4.0],
    [3.55, 4.0],
  ].forEach(([px, pz]) => {
    const base = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.58, 0.28, 0.58)), trimStoneMat);
    base.position.set(px, 0.14, pz);
    const pier = new THREE.Mesh(withTangents(new THREE.CylinderGeometry(0.19, 0.24, 3.65, 10)), pillarMat);
    pier.position.set(px, 1.98, pz);
    pier.castShadow = true;
    const cap = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.56, 0.22, 0.56)), pillarMat);
    cap.position.set(px, 3.82, pz);
    libraryGroup.add(base, pier, cap);
  });

  // Transverse & Diagonal Pointed Vault Ribs meeting at a Gilded Keystone Boss (y = 4.95)
  const libVaultRibCurves: THREE.Vector3[][] = [
    [new THREE.Vector3(-3.55, 3.85, -4.0), new THREE.Vector3(0, 4.95, 0), new THREE.Vector3(3.55, 3.85, 4.0)],
    [new THREE.Vector3(3.55, 3.85, -4.0), new THREE.Vector3(0, 4.95, 0), new THREE.Vector3(-3.55, 3.85, 4.0)],
    [new THREE.Vector3(-3.55, 3.85, -4.0), new THREE.Vector3(0, 4.72, -4.0), new THREE.Vector3(3.55, 3.85, -4.0)],
    [new THREE.Vector3(-3.55, 3.85, 4.0), new THREE.Vector3(0, 4.72, 4.0), new THREE.Vector3(3.55, 3.85, 4.0)],
    [new THREE.Vector3(-3.55, 3.85, -4.0), new THREE.Vector3(-3.55, 4.65, 0), new THREE.Vector3(-3.55, 3.85, 4.0)],
    [new THREE.Vector3(3.55, 3.85, -4.0), new THREE.Vector3(3.55, 4.65, 0), new THREE.Vector3(3.55, 3.85, 4.0)],
  ];
  libVaultRibCurves.forEach((pts) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const ribMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.1, 6, false), pillarMat);
    ribMesh.userData.wallRim = true;
    libVaultGroup.add(ribMesh);
  });
  const libKeystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), brassMat);
  libKeystone.position.set(0, 4.95, 0);
  libKeystone.userData.wallRim = true;
  libVaultGroup.add(libKeystone);
  root.add(libVaultGroup);
  wallManager.registerPanel(libVaultGroup, [-23.0, 4.4, -3.5], [0, 0, 1], {
    minOpacity: 0.24,
    insideBounds: libInside,
  });

  // Suspended Gilded Astrolabe / Ring Chandelier hanging from the Library Keystone Boss
  const libAstrolabe = new THREE.Group();
  libAstrolabe.position.set(0, 3.72, 0);
  const astroChain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), brassMat);
  astroChain.position.y = 0.68;
  const astroOuterRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 24), brassMat);
  astroOuterRing.rotation.x = Math.PI / 2;
  const astroInnerRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 8, 20), brassMat);
  astroInnerRing.rotation.y = Math.PI / 3;
  const astroCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    }),
  );
  libAstrolabe.add(astroChain, astroOuterRing, astroInnerRing, astroCore);
  [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].forEach((ang) => {
    const gx = Math.cos(ang) * 0.62;
    const gz = Math.sin(ang) * 0.62;
    const lanternOrb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), sconceGlowMat);
    lanternOrb.position.set(gx, 0.06, gz);
    libAstrolabe.add(lanternOrb);
  });
  libraryGroup.add(libAstrolabe);

  const shelfSpecs: Array<[number, number, number, number]> = [
    [-2.7, 0, -1.9, Math.PI / 2],
    [-2.7, 0, 1.7, Math.PI / 2],
  ];
  const bookColors = [0x7c2d12, 0x1e3a8a, 0x14532d, 0x713f12, 0x4c1d95, 0x831843];
  const booksInstanced = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.08, 0.34, 0.24),
    new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.08 }),
    shelfSpecs.length * 18,
  );
  let bookIdx = 0;
  shelfSpecs.forEach(([sx, sy, sz, rotY]) => {
    const shelf = new THREE.Mesh(withTangents(new THREE.BoxGeometry(2.6, 3.4, 0.55)), oakMat);
    shelf.position.set(sx, sy + 1.7, sz);
    shelf.rotation.y = rotY;
    shelf.castShadow = true;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.16, 0.66), oakMat);
    crown.position.set(sx, sy + 3.45, sz);
    crown.rotation.y = rotY;
    // Arched Gothic bookcase pediment crowning each stack
    const pedimentArch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 0.32, 12, 1, false, 0, Math.PI),
      oakMat,
    );
    pedimentArch.rotation.y = rotY;
    pedimentArch.rotation.x = Math.PI / 2;
    pedimentArch.rotation.z = Math.PI / 2;
    pedimentArch.position.set(sx, sy + 3.54, sz);
    libraryGroup.add(shelf, crown, pedimentArch);
    for (let b = 0; b < 18; b++) {
      const tier = Math.floor(b / 6);
      const col = b % 6;
      const lx = -0.85 + col * 0.34;
      const ly = 0.72 + tier * 0.92;
      const lz = 0.22;
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      _dummy.position.set(sx + lx * cos + lz * sin, ly, sz - lx * sin + lz * cos);
      _dummy.rotation.set(0, rotY, ((b % 3) - 1) * 0.05);
      _dummy.scale.set(1, 0.85 + (b % 4) * 0.1, 1);
      _dummy.updateMatrix();
      booksInstanced.setMatrixAt(bookIdx, _dummy.matrix);
      _color.setHex(bookColors[(bookIdx * 3) % bookColors.length]);
      booksInstanced.setColorAt(bookIdx, _color);
      bookIdx++;
    }
  });
  booksInstanced.computeBoundingSphere();
  libraryGroup.add(booksInstanced);

  // Additional Perimeter Carved Bookcases, SW Reading Nook, Rolling Oak Ladder & Madam Pince Check-Out Podium
  const northShelf = buildCarvedBookcase(decorPalette, { width: 2.3, height: 3.1, depth: 0.5 });
  northShelf.position.set(2.3, 0, -3.55);
  const swShelf = buildCarvedBookcase(decorPalette, { width: 2.0, height: 3.0, depth: 0.48 });
  swShelf.position.set(-2.35, 0, 3.72);
  swShelf.rotation.y = Math.PI;
  const pinceLectern = new THREE.Group();
  pinceLectern.position.set(-1.75, 0, -3.55);
  const pinceBase = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.75, 1.05, 0.52)), oakMat);
  pinceBase.position.y = 0.52;
  const pinceLedger = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.32), parchmentMat);
  pinceLedger.position.set(0, 1.07, 0.02);
  pinceLedger.rotation.x = 0.18;
  const pinceBell = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), brassMat);
  pinceBell.position.set(0.24, 1.09, -0.1);
  pinceLectern.add(pinceBase, pinceLedger, pinceBell);

  const ladderL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.15, 0.06), oakMat);
  ladderL.position.set(1.85, 1.54, -3.05);
  ladderL.rotation.x = -0.18;
  const ladderR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.15, 0.06), oakMat);
  ladderR.position.set(2.35, 1.54, -3.05);
  ladderR.rotation.x = -0.18;
  const studyTable = new THREE.Mesh(withTangents(new THREE.BoxGeometry(1.5, 0.76, 0.85)), oakMat);
  studyTable.position.set(2.4, 0.38, -2.3);
  const studyLampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 0.3, 8), brassMat);
  studyLampStem.position.set(2.8, 0.91, -2.4);
  const studyLampShade = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.1, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x065f46, emissive: 0x10b981, emissiveIntensity: 0.45 }),
  );
  studyLampShade.position.set(2.8, 1.07, -2.4);
  libraryGroup.add(
    northShelf,
    swShelf,
    pinceLectern,
    ladderL,
    ladderR,
    studyTable,
    studyLampStem,
    studyLampShade,
  );

  const resDesk = new THREE.Mesh(withTangents(new THREE.BoxGeometry(2.0, 0.78, 0.98)), oakMat);
  resDesk.position.set(0.2, 0.39, -1.6);
  resDesk.castShadow = true;
  const lampStand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.1, 0.36, 8), brassMat);
  lampStand.position.set(-0.45, 0.96, -1.75);
  const lampShade = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.12, 0.18),
    new THREE.MeshStandardMaterial({
      color: 0x065f46,
      emissive: 0x10b981,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    }),
  );
  lampShade.position.set(-0.45, 1.15, -1.75);
  const openLedger = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.34), parchmentMat);
  openLedger.position.set(0.3, 0.81, -1.55);
  const enchantedQuill = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.32, 6), parchmentMat);
  enchantedQuill.position.set(0.38, 1.04, -1.52);
  enchantedQuill.rotation.z = -0.35;
  libraryGroup.add(resDesk, lampStand, lampShade, openLedger, enchantedQuill);
  registerProp(
    'research_desk',
    'Obsidian Shared Brain & Citations Desk',
    'library',
    resDesk,
    [2.2, 1.4, 1.2],
    [0, 0.5, 0],
  );

  // Library North -> Restricted Section (4.3-unit Vaulted Iron-Barred Gallery)
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [-23.0, 0, -7.9],
    [-23.0, 0, -12.4],
    2.6,
    { torches: true, runnerColor: 0x7f1d1d, wallManager, enclosedWalls: true },
  );
  addRoomFloor(
    'restricted_section',
    [-23.0, 0, -15.5],
    [7.2, 6.4],
    0x991b1b,
    dungeonFloorMat,
    'ground_plinth',
  );
  const restInside = { minX: -26.2, maxX: -19.8, minY: -0.4, maxY: 4.3, minZ: -18.3, maxZ: -12.7 };
  const restNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [-23.0, 0, -18.65],
    length: 7.2,
    height: 3.6,
    outwardSign: -1,
    windows: [{ offset: 0, width: 1.05, height: 1.85, sillY: 1.05, emissiveHex: 0x7f1d1d }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-2.1, 2.1],
    battlements: true,
  });
  const restSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [-23.0, 0, -12.35],
    length: 7.2,
    height: 3.6,
    outwardSign: 1,
    portals: [{ offset: 0, width: 4.1, height: 3.05 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-2.6, 2.6],
    battlements: true,
  });
  const restWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-26.55, 0, -15.5],
    length: 6.4,
    height: 3.6,
    outwardSign: -1,
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.7, 1.7],
    battlements: true,
  });
  const restEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-19.45, 0, -15.5],
    length: 6.4,
    height: 3.6,
    outwardSign: 1,
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.7, 1.7],
    battlements: true,
  });
  root.add(restNorthWall, restSouthWall, restWestWall, restEastWall);
  wallManager.registerPanel(restNorthWall, [-23.0, 1.8, -18.65], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: restInside,
  });
  wallManager.registerPanel(restSouthWall, [-23.0, 1.8, -12.35], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: restInside,
  });
  wallManager.registerPanel(restWestWall, [-26.55, 1.8, -15.5], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: restInside,
  });
  wallManager.registerPanel(restEastWall, [-19.45, 1.8, -15.5], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: restInside,
  });

  const restrictedGroup = new THREE.Group();
  restrictedGroup.position.set(-23.0, 0, -12.5);
  root.add(restrictedGroup);
  for (let bx = -1.8; bx <= 1.8; bx += 0.45) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 8), ironMat);
    bar.position.set(bx, 1.25, 0);
    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), ironMat);
    spearTip.position.set(bx, 2.56, 0);
    restrictedGroup.add(bar, spearTip);
  }
  const gateRail = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.12, 0.14), ironMat);
  gateRail.position.y = 2.45;
  const gateLock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.18), brassMat);
  gateLock.position.set(0, 1.25, 0.08);
  const restrictedCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );
  restrictedCrystal.position.set(0, 2.85, 0);
  // Crimson velvet curfew barrier rope in front of the iron bars + Chained Dark Grimoire Bookcases
  const curfewRope = buildVelvetStanchions(decorPalette, [-1.95, 0, 0.42], [1.95, 0, 0.42], 0x7f1d1d);
  [-2.55, 2.55].forEach((sx) => {
    const chainedShelf = buildCarvedBookcase(decorPalette, {
      width: 2.1,
      height: 2.75,
      depth: 0.5,
      chained: true,
    });
    chainedShelf.position.set(sx, 0, -2.9);
    chainedShelf.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    restrictedGroup.add(chainedShelf);
  });
  const grimoireLectern = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.95, 8), ironMat);
  grimoireLectern.position.set(0, 0.47, -4.6);
  const grimoireStack = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.18, 0.52),
    new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.8 }),
  );
  grimoireStack.position.set(0, 1.0, -4.6);
  grimoireStack.rotation.x = 0.28;
  restrictedGroup.add(gateRail, gateLock, restrictedCrystal, curfewRope, grimoireLectern, grimoireStack);
  registerProp(
    'restricted_gate',
    'Restricted Section (Codex Data Boundary)',
    'restricted_section',
    restrictedGroup,
    [4.0, 3.0, 0.9],
    [0, 1.4, 0],
  );

  // Library West -> Ravenclaw Astronomy Tower (y = 4.0)
  buildStairFlight(
    root,
    corridorFloorMat,
    pillarMat,
    [-26.8, 0, -3.5],
    [-31.1, 4.0, -3.5],
    2.0,
    10,
  );
  addRoomFloor(
    'ravenclaw_tower',
    [-34.8, 4.0, -3.5],
    [7.6, 7.6],
    0x1d4ed8,
    corridorFloorMat,
    'tower_round',
  );
  const ravStarRug = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 24),
    new THREE.MeshStandardMaterial({
      map: textures.starryCeiling,
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  ravStarRug.rotation.x = -Math.PI / 2;
  ravStarRug.position.set(-34.6, 4.015, -3.5);
  root.add(ravStarRug);

  // Full 360° 8-sided Ravenclaw Tower Walls with Arched Windows, Blue-Bronze Silks & Astronomy Chart
  const ravInside = {
    minX: -38.3,
    maxX: -31.3,
    minY: 3.6,
    maxY: 8.6,
    minZ: -7.0,
    maxZ: 0.0,
  };
  const ravFacets = buildCurvedTowerWalls(decorPalette, {
    center: [-34.8, 4.0, -3.5],
    radius: 3.85,
    height: 3.9,
    segments: 8,
    portalAngles: [Math.PI * 0.5],
    windowAngles: [0, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75],
    windowHeight: 2.25,
    windowEmissiveHex: 0x1d4ed8,
    wainscotTex: textures.wainscotWood,
    battlements: true,
  });
  ravFacets.forEach((facet) => {
    if (facet.segmentIndex === 1 || facet.segmentIndex === 3) {
      const silkBanner = new THREE.Mesh(
        new THREE.PlaneGeometry(1.0, 2.05),
        new THREE.MeshStandardMaterial({
          map: textures.banners.ravenclaw,
          roughness: 0.78,
          side: THREE.DoubleSide,
        }),
      );
      silkBanner.position.set(0, 2.15, -0.24);
      silkBanner.rotation.y = Math.PI;
      facet.group.add(silkBanner);
    } else if (facet.segmentIndex === 4 || facet.segmentIndex === 6) {
      const chartFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.15, 0.1), brassMat);
      chartFrame.position.set(0, 2.15, -0.24);
      const chartMap = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 0.96, 0.12),
        new THREE.MeshStandardMaterial({ map: textures.astronomyChart, roughness: 0.65 }),
      );
      chartMap.position.set(0, 2.15, -0.25);
      chartMap.rotation.y = Math.PI;
      facet.group.add(chartFrame, chartMap);
    }
    root.add(facet.group);
    wallManager.registerPanel(facet.group, facet.worldCenter, facet.outwardNormal, {
      minOpacity: 0.14,
      insideBounds: ravInside,
    });
  });

  // Curved Ravenclaw Bookcase, Blue Velvet Armchairs & Celestial Brass Telescope
  const ravShelf = buildCarvedBookcase(decorPalette, { width: 1.9, height: 2.4, depth: 0.46 });
  ravShelf.position.set(-35.2, 4.0, -0.35);
  ravShelf.rotation.y = Math.PI;
  const ravChair1 = buildArmchair(decorPalette, 0x1e3a8a, 0x9d713b);
  ravChair1.position.set(-34.2, 4.0, -5.6);
  ravChair1.rotation.y = 0.45;
  const teleTripod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.34, 1.05, 6), oakMat);
  teleTripod.position.set(-36.3, 4.52, -1.2);
  const teleTube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 1.05, 10), brassMat);
  teleTube.position.set(-36.3, 5.2, -1.2);
  teleTube.rotation.z = 0.65;
  teleTube.rotation.y = -0.5;
  root.add(ravShelf, ravChair1, teleTripod, teleTube);

  const eagleDoorGroup = new THREE.Group();
  eagleDoorGroup.position.set(-31.2, 4.0, -3.5);
  const eaglePortalL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.5, 0.35), pillarMat);
  eaglePortalL.position.set(0, 1.25, -1.05);
  const eaglePortalR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.5, 0.35), pillarMat);
  eaglePortalR.position.set(0, 1.25, 1.05);
  const eaglePortalTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 2.42), pillarMat);
  eaglePortalTop.position.set(0, 2.58, 0);
  const eagleRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 8, 16), brassMat);
  eagleRing.position.set(0.14, 1.45, 0.88);
  const eagleWings = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.56), brassMat);
  eagleWings.position.set(0.16, 1.72, 0.88);
  eagleDoorGroup.add(eaglePortalL, eaglePortalR, eaglePortalTop, eagleRing, eagleWings);
  root.add(eagleDoorGroup);
  registerProp(
    'eagle_knocker',
    'Bronze Eagle Knocker (Ravenclaw Riddle Gate)',
    'ravenclaw_tower',
    eagleDoorGroup,
    [0.9, 2.5, 2.3],
    [0, 1.2, 0],
  );

  const ravGroup = new THREE.Group();
  ravGroup.position.set(-35.6, 4.0, -3.5);
  const ravDesk = new THREE.Mesh(withTangents(new THREE.BoxGeometry(1.4, 0.78, 2.3)), oakMat);
  ravDesk.position.y = 0.39;
  const ravGlobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.55,
      metalness: 0.3,
      roughness: 0.2,
    }),
  );
  ravGlobe.position.set(0, 1.12, 0);
  const ravMeridian = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.02, 8, 24), brassMat);
  ravMeridian.position.set(0, 1.12, 0);
  ravGroup.add(ravDesk, ravGlobe, ravMeridian);
  root.add(ravGroup);
  registerProp(
    'ravenclaw_desk',
    'Ravenclaw · Architecture & Hypotheses',
    'ravenclaw_tower',
    ravGroup,
    [2.0, 1.6, 2.4],
    [0, 0.8, 0],
  );

  // Full White Marble Statue of Rowena Ravenclaw Wearing the Lost Sapphire Diadem
  const diademGroup = new THREE.Group();
  diademGroup.position.set(-36.8, 4.0, -5.6);
  const bustPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.65, 12), marbleMat);
  bustPed.position.y = 0.32;
  const statueRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.85, 12), marbleMat);
  statueRobe.position.y = 1.05;
  const bustShoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.28, 10), marbleMat);
  bustShoulders.position.y = 1.54;
  const bustHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), marbleMat);
  bustHead.position.y = 1.78;
  const diademCrown = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.025, 8, 18),
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x2563eb,
      emissiveIntensity: 0.85,
      metalness: 0.85,
      roughness: 0.2,
    }),
  );
  diademCrown.rotation.x = Math.PI / 2;
  diademCrown.position.y = 1.9;
  diademGroup.add(bustPed, statueRobe, bustShoulders, bustHead, diademCrown);
  root.add(diademGroup);
  registerProp(
    'ravenclaw_diadem',
    'Lost Diadem of Ravenclaw (Hypothesis Integrity)',
    'ravenclaw_tower',
    diademGroup,
    [0.9, 1.9, 0.9],
    [0, 1.0, 0],
  );

  // Library South Cloister & Great Hall SW Kitchens Corridor -> Hufflepuff Common Room
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [-23.0, 0, 0.9],
    [-23.0, 0, 6.0],
    2.4,
    { viaductPiers: true, torches: true, wallManager, cloisterWalls: true },
  );
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [-7.9, 0, 8.5],
    [-19.3, 0, 8.5],
    2.5,
    { viaductPiers: true, torches: true, runnerColor: 0xb45309, wallManager, cloisterWalls: true },
  );
  addRoomFloor(
    'hufflepuff_common',
    [-23.0, 0, 9.5],
    [7.8, 7.8],
    0xd9a727,
    parquetFloorMat,
    'ground_plinth',
  );
  const huffInside = {
    minX: -26.4,
    maxX: -19.6,
    minY: -0.4,
    maxY: 3.9,
    minZ: 6.0,
    maxZ: 13.0,
  };
  const huffFacets = buildCurvedTowerWalls(decorPalette, {
    center: [-23.0, 0, 9.5],
    radius: 3.75,
    height: 3.25,
    segments: 8,
    portalAngles: [0, Math.PI * 0.5, Math.PI],
    windowAngles: [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75],
    windowEmissiveHex: 0xd97706,
    roundWindows: true,
    wainscotTex: textures.wainscotWood,
  });
  huffFacets.forEach((facet) => {
    if (facet.segmentIndex === 6) {
      // Hufflepuff Badger Banner mounted beside the West hearth
      const hTap = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 1.75),
        new THREE.MeshStandardMaterial({
          map: textures.banners.hufflepuff,
          roughness: 0.82,
          side: THREE.DoubleSide,
        }),
      );
      hTap.position.set(0, 2.0, -0.24);
      hTap.rotation.y = Math.PI;
      facet.group.add(hTap);
    }
    root.add(facet.group);
    wallManager.registerPanel(facet.group, facet.worldCenter, facet.outwardNormal, {
      minOpacity: 0.14,
      insideBounds: huffInside,
    });
  });

  // Stacked Wooden Barrel Entrance Portal (Kitchens Basement Sett)
  const barrelEntranceGroup = new THREE.Group();
  barrelEntranceGroup.position.set(-19.5, 0, 8.5);
  [-0.95, 0.95].forEach((bz) => {
    const bLow = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.9, 12), oakMat);
    bLow.position.set(0, 0.45, bz);
    const bHigh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.78, 12), oakMat);
    bHigh.position.set(0, 1.28, bz);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.025, 6, 14), brassMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(0, 0.68, bz);
    barrelEntranceGroup.add(bLow, bHigh, hoop);
  });
  const settArch = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.14, 8, 16, Math.PI),
    oakMat,
  );
  settArch.rotation.y = Math.PI / 2;
  settArch.position.set(0, 1.45, 0);
  barrelEntranceGroup.add(settArch);
  root.add(barrelEntranceGroup);
  registerProp(
    'barrel_entrance',
    'Hufflepuff Barrel Stack Entrance (Kitchens Corridor)',
    'hufflepuff_common',
    barrelEntranceGroup,
    [1.1, 2.2, 2.6],
    [0, 1.1, 0],
  );

  // Hufflepuff Badger-Sett Hearth, Patchwork Honey Rug, Overstuffed Chairs & Botanical Plants
  const huffRug = new THREE.Mesh(
    new THREE.CircleGeometry(2.35, 24),
    new THREE.MeshStandardMaterial({
      map: textures.hufflepuffRug,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  huffRug.rotation.x = -Math.PI / 2;
  huffRug.position.set(-24.2, 0.015, 9.6);
  root.add(huffRug);

  const huffGroup = new THREE.Group();
  huffGroup.position.set(-24.6, 0, 8.6);
  const huffTable = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.76, 14), oakMat);
  huffTable.position.y = 0.38;
  const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), brassMat);
  kettle.position.set(0.35, 0.9, 0.22);
  const centerFern = buildBotanicalPot(decorPalette, { scale: 0.95, flowerColor: 0xfacc15, style: 'fern' });
  centerFern.position.set(-0.18, 0.76, -0.1);
  huffGroup.add(huffTable, kettle, centerFern);

  // Cozy Badger-Sett Fireplace along west perimeter + Yellow & Black Sofas + Botanical Corner
  const { group: huffFireplace } = buildStoneHearth(decorPalette, {
    width: 1.9,
    height: 1.75,
    flameColor: 0xf59e0b,
    crestColor: 0xd9a727,
  });
  huffFireplace.position.set(-1.7, 0, 0.9);
  huffFireplace.rotation.y = Math.PI / 2;
  const huffChair = buildArmchair(decorPalette, 0xb8841b, 0x1e1b18);
  huffChair.position.set(-0.2, 0, 2.95);
  huffChair.rotation.y = Math.PI;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 12), oakMat);
  barrel.position.set(2.25, 0.5, 2.45);
  const barrelTop = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.8, 12), oakMat);
  barrelTop.position.set(2.25, 1.38, 2.45);
  const copperLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.78,
    }),
  );
  copperLamp.position.set(0, 2.25, 0.6);

  const mandrakePot = buildBotanicalPot(decorPalette, { scale: 1.15, style: 'mandrake' });
  mandrakePot.position.set(-1.15, 0, -1.35);
  const cactusPot = buildBotanicalPot(decorPalette, { scale: 1.1, style: 'cactus' });
  cactusPot.position.set(0.85, 0, -1.45);
  const flutterPot = buildBotanicalPot(decorPalette, { scale: 1.05, flowerColor: 0xfbbf24, style: 'fern' });
  flutterPot.position.set(-1.1, 0, 2.65);

  huffGroup.add(
    huffFireplace,
    huffChair,
    barrel,
    barrelTop,
    copperLamp,
    mandrakePot,
    cactusPot,
    flutterPot,
  );
  root.add(huffGroup);
  registerProp(
    'hufflepuff_hearth',
    'Hufflepuff · Planning & Follow-Through Lounge',
    'hufflepuff_common',
    huffGroup,
    [2.6, 1.8, 2.6],
    [0, 0.8, 0],
  );

  // Hufflepuff South Landing -> Gryffindor Tower (y = 4.0)
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [-23.0, 0, 13.0],
    [-23.0, 0, 14.5],
    2.4,
    { torches: true, wallManager, enclosedWalls: true },
  );
  buildStairFlight(
    root,
    corridorFloorMat,
    pillarMat,
    [-23.0, 0, 14.4],
    [-23.0, 4.0, 18.5],
    2.2,
    10,
  );
  addRoomFloor(
    'gryffindor_tower',
    [-23.0, 4.0, 22.0],
    [8.0, 7.2],
    0x991b1b,
    parquetFloorMat,
    'tower_round',
  );

  // Full 360° 8-sided Gryffindor Tower Walls with Fat Lady Threshold, Unicorn Tapestries & Noticeboard
  const gryffInside = {
    minX: -26.6,
    maxX: -19.4,
    minY: 3.6,
    maxY: 8.3,
    minZ: 18.4,
    maxZ: 25.6,
  };
  const gryffFacets = buildCurvedTowerWalls(decorPalette, {
    center: [-23.0, 4.0, 22.0],
    radius: 3.95,
    height: 3.7,
    segments: 8,
    portalAngles: [Math.PI],
    windowAngles: [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75],
    windowHeight: 2.15,
    windowEmissiveHex: 0xb91c1c,
    wainscotTex: textures.wainscotWood,
    battlements: true,
  });
  gryffFacets.forEach((facet) => {
    if (facet.segmentIndex === 0 || facet.segmentIndex === 2) {
      // Scarlet Lady and the Unicorn Tapestry / Gryffindor Crest Banner
      const tapFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.08, 0.08), oakMat);
      tapFrame.position.set(0, 1.98, -0.22);
      const tapCloth = new THREE.Mesh(
        new THREE.BoxGeometry(1.24, 1.88, 0.1),
        new THREE.MeshStandardMaterial({
          map: facet.segmentIndex === 0 ? textures.gryffindorUnicornTapestry : textures.banners.gryffindor,
          roughness: 0.84,
        }),
      );
      tapCloth.position.set(0, 1.98, -0.23);
      tapCloth.rotation.y = Math.PI;
      facet.group.add(tapFrame, tapCloth);
    } else if (facet.segmentIndex === 6) {
      // Gryffindor Common Room Oak Noticeboard with Pinned Parchment Announcements
      const nbFrame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.05, 0.1), oakMat);
      nbFrame.position.set(0, 2.0, -0.24);
      const nbCork = new THREE.Mesh(
        new THREE.BoxGeometry(1.26, 0.86, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.9 }),
      );
      nbCork.position.set(0, 2.0, -0.25);
      facet.group.add(nbFrame, nbCork);
      [-0.36, 0.06, 0.36].forEach((nx, ni) => {
        const flyer = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.03), parchmentMat);
        flyer.position.set(nx, 2.05 + (ni % 2 === 0 ? 0.1 : -0.1), -0.31);
        flyer.rotation.z = (ni - 1) * 0.08;
        facet.group.add(flyer);
      });
    }
    root.add(facet.group);
    wallManager.registerPanel(facet.group, facet.worldCenter, facet.outwardNormal, {
      minOpacity: 0.14,
      insideBounds: gryffInside,
    });
  });

  // The Fat Lady Portrait Guarding the Gryffindor Tower Threshold
  const fatLadyGroup = new THREE.Group();
  fatLadyGroup.position.set(-21.3, 4.0, 18.6);
  const flFrame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.9, 0.14), brassMat);
  flFrame.position.y = 1.15;
  const flCanvas = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 1.62, 0.16),
    new THREE.MeshStandardMaterial({ map: textures.fatLadyPortrait, roughness: 0.7 }),
  );
  flCanvas.position.y = 1.15;
  fatLadyGroup.add(flFrame, flCanvas);
  root.add(fatLadyGroup);
  registerProp(
    'fat_lady_portrait',
    'The Fat Lady Portrait (Gryffindor Password Gate)',
    'gryffindor_tower',
    fatLadyGroup,
    [1.3, 1.9, 0.5],
    [0, 1.1, 0],
  );

  const gryffGroup = new THREE.Group();
  gryffGroup.position.set(-23.0, 4.0, 22.0);
  root.add(gryffGroup);

  const gryffRug = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.02, 2.9),
    new THREE.MeshStandardMaterial({
      map: textures.gryffindorRug,
      roughness: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  gryffRug.position.set(0.7, 0.015, 0.6);
  gryffGroup.add(gryffRug);
  [-0.45, 1.85].forEach((cx) => {
    const squashy = buildArmchair(decorPalette, 0x881b22, 0xc89828);
    squashy.position.set(cx, 0, 1.0);
    gryffGroup.add(squashy);
  });

  const { group: hearth, flame: hearthFlame } = buildStoneHearth(decorPalette, {
    width: 2.1,
    height: 1.95,
    flameColor: 0xf97316,
    crestColor: 0xd4ad5a,
    includeCandles: true,
  });
  hearth.position.set(0.7, 0, 2.75);
  hearth.rotation.y = Math.PI;
  gryffGroup.add(hearth);
  registerProp(
    'gryffindor_hearth',
    'Gryffindor Hearth · Delivery Team',
    'gryffindor_tower',
    hearth,
    [2.2, 2.0, 1.0],
    [0, 0.9, 0],
  );

  const codexDesk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.8, 2.3), oakMat);
  codexDesk.position.set(-2.3, 0.4, -0.8);
  codexDesk.castShadow = true;
  const codexSlateScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.72, 1.15),
    new THREE.MeshStandardMaterial({
      map: textures.codeSlate,
      emissive: 0x38bdf8,
      emissiveMap: textures.codeSlate,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    }),
  );
  codexSlateScreen.position.set(-2.48, 1.22, -0.8);
  codexSlateScreen.rotation.z = -0.15;
  const briefStack = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.45), parchmentMat);
  briefStack.position.set(-2.2, 0.87, 0.0);
  gryffGroup.add(codexDesk, codexSlateScreen, briefStack);
  registerProp(
    'codex_workbench',
    'Codex CLI Development Workbench (1-Worker Limit)',
    'gryffindor_tower',
    codexDesk,
    [1.4, 1.6, 2.4],
    [0, 0.7, 0],
  );

  // ============================================================================
  // 5. SOUTH AXIS: TROPHY ROOM & CHAMBER OF SECRETS
  // ============================================================================
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [0, 0, 10.9],
    [0, 0, 18.6],
    3.4,
    { viaductPiers: true, torches: true, runnerColor: 0x5c4d32, wallManager, cloisterWalls: true },
  );
  addRoomFloor(
    'trophy_room',
    [0, 0, 22.0],
    [10.5, 7.0],
    0xd4ad5a,
    marbleFloorMat,
    'ground_plinth',
  );
  const trophyInside = { minX: -4.8, maxX: 4.8, minY: -0.4, maxY: 4.5, minZ: 18.9, maxZ: 25.1 };
  const trophyNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [0, 0, 18.55],
    length: 10.5,
    height: 3.8,
    outwardSign: -1,
    portals: [{ offset: 0, width: 3.5, height: 3.1 }],
    windows: [
      { offset: -3.2, width: 1.15, height: 2.15, sillY: 0.9 },
      { offset: 3.2, width: 1.15, height: 2.15, sillY: 0.9 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-2.05, 2.05],
    battlements: true,
  });
  const trophySouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [0, 0, 25.45],
    length: 10.5,
    height: 3.8,
    outwardSign: 1,
    windows: [
      { offset: -2.4, width: 1.15, height: 2.15, sillY: 0.9 },
      { offset: 2.4, width: 1.15, height: 2.15, sillY: 0.9 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-4.1, 4.1],
    battlements: true,
  });
  // Mount Quidditch & House Award Shields Plaque onto Trophy South Wall
  const trophyShieldFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 0.1), oakMat);
  trophyShieldFrame.position.set(0, 2.15, -0.24);
  const trophyShields = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 1.12, 0.12),
    new THREE.MeshStandardMaterial({ map: textures.quidditchShields, roughness: 0.55, metalness: 0.2 }),
  );
  trophyShields.position.set(0, 2.15, -0.25);
  trophySouthWall.add(trophyShieldFrame, trophyShields);

  const trophyWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [-5.2, 0, 22.0],
    length: 7.0,
    height: 3.8,
    outwardSign: -1,
    windows: [
      { offset: -1.7, width: 1.1, height: 2.05, sillY: 0.9 },
      { offset: 1.7, width: 1.1, height: 2.05, sillY: 0.9 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [0],
    battlements: true,
  });
  const trophyEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [5.2, 0, 22.0],
    length: 7.0,
    height: 3.8,
    outwardSign: 1,
    portals: [{ offset: 2.0, width: 2.4, height: 2.95 }],
    windows: [{ offset: -1.5, width: 1.15, height: 2.1, sillY: 0.9 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [0.25],
    battlements: true,
  });
  root.add(trophyNorthWall, trophySouthWall, trophyWestWall, trophyEastWall);
  wallManager.registerPanel(trophyNorthWall, [0, 1.9, 18.55], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: trophyInside,
  });
  wallManager.registerPanel(trophySouthWall, [0, 1.9, 25.45], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: trophyInside,
  });
  wallManager.registerPanel(trophyWestWall, [-5.2, 1.9, 22.0], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: trophyInside,
  });
  wallManager.registerPanel(trophyEastWall, [5.2, 1.9, 22.0], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: trophyInside,
  });

  const trophyGroup = new THREE.Group();
  trophyGroup.position.set(0, 0, 23.8);
  [-3.0, -1.2, 1.2, 3.0].forEach((tx, idx) => {
    const ped = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.84, 1.05, 0.84)), oakMat);
    ped.position.set(tx, 0.52, 0);
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.04), brassMat);
    plaque.position.set(tx, 0.72, -0.43);
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.12, 0.48, 12),
      idx % 2 === 0 ? brassMat : silverMat,
    );
    cup.position.set(tx, 1.3, 0);
    const dome = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.78, 0.68),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.2,
        roughness: 0.1,
      }),
    );
    dome.position.set(tx, 1.44, 0);
    trophyGroup.add(ped, plaque, cup, dome);
  });
  // Crimson velvet rope stanchions guarding the trophy cabinets + Twin Hogwarts Suits of Armor
  trophyGroup.add(
    buildVelvetStanchions(decorPalette, [-3.4, 0, -0.78], [-0.9, 0, -0.78], 0x7f1d1d),
    buildVelvetStanchions(decorPalette, [0.9, 0, -0.78], [3.4, 0, -0.78], 0x7f1d1d),
  );
  [-4.35, 4.35].forEach((ax) => {
    const kBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.25, 0.62), trimStoneMat);
    kBase.position.set(ax, 0.12, -3.5);
    const kTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.95, 10), silverMat);
    kTorso.position.set(ax, 0.72, -3.5);
    const kHelm = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), silverMat);
    kHelm.position.set(ax, 1.32, -3.5);
    const kPlume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 6), brassMat);
    kPlume.position.set(ax, 1.54, -3.5);
    trophyGroup.add(kBase, kTorso, kHelm, kPlume);
  });
  root.add(trophyGroup);
  registerProp(
    'trophy_display',
    'Trophy Room · Verified Deliverables',
    'trophy_room',
    trophyGroup,
    [6.6, 1.8, 1.4],
    [0, 0.9, 0],
  );

  const triwizardGroup = new THREE.Group();
  triwizardGroup.position.set(0, 0, 22.2);
  const triPed = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 1.05, 12), marbleMat);
  triPed.position.y = 0.52;
  const triCupMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.8,
    roughness: 0.14,
    metalness: 0.65,
  });
  const triBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.12, 0.56, 14), triCupMat);
  triBowl.position.y = 1.35;
  [-0.28, 0.28].forEach((hx) => {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 12), silverMat);
    handle.position.set(hx, 1.4, 0);
    triwizardGroup.add(handle);
  });
  const triFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.38, 10),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc }),
  );
  triFlame.position.y = 1.78;
  triwizardGroup.add(triPed, triBowl, triFlame);
  root.add(triwizardGroup);
  registerProp(
    'trophy_triwizard',
    'The Triwizard Cup (Milestone Sign-Off)',
    'trophy_room',
    triwizardGroup,
    [1.1, 2.2, 1.1],
    [0, 1.0, 0],
  );

  // Trophy Room East Descent -> Chamber of Secrets (y = -2.8)
  buildStairFlight(
    root,
    dungeonFloorMat,
    pillarMat,
    [5.15, 0, 24.0],
    [9.3, -2.8, 24.0],
    2.0,
    9,
  );
  addRoomFloor(
    'chamber_of_secrets',
    [12.8, -2.8, 24.0],
    [7.2, 6.4],
    0x14532d,
    dungeonFloorMat,
    'dungeon_vault',
  );
  const chamberInside = { minX: 9.6, maxX: 16.0, minY: -3.2, maxY: 1.5, minZ: 21.2, maxZ: 26.8 };
  const chamberNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [12.8, -2.8, 20.85],
    length: 7.2,
    height: 3.9,
    outwardSign: -1,
    torchesAt: [-2.1, 0, 2.1],
  });
  const chamberSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [12.8, -2.8, 27.15],
    length: 7.2,
    height: 3.9,
    outwardSign: 1,
    torchesAt: [-2.1, 0, 2.1],
  });
  const chamberWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [9.25, -2.8, 24.0],
    length: 6.4,
    height: 3.9,
    outwardSign: -1,
    portals: [{ offset: 0, width: 2.4, height: 3.0 }],
    torchesAt: [-1.95, 1.95],
  });
  const chamberEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [16.35, -2.8, 24.0],
    length: 6.4,
    height: 3.9,
    outwardSign: 1,
    torchesAt: [-1.85, 1.85],
  });
  root.add(chamberNorthWall, chamberSouthWall, chamberWestWall, chamberEastWall);
  wallManager.registerPanel(chamberNorthWall, [12.8, -0.85, 20.85], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: chamberInside,
  });
  wallManager.registerPanel(chamberSouthWall, [12.8, -0.85, 27.15], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: chamberInside,
  });
  wallManager.registerPanel(chamberWestWall, [9.25, -0.85, 24.0], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: chamberInside,
  });
  wallManager.registerPanel(chamberEastWall, [16.35, -0.85, 24.0], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: chamberInside,
  });

  const chamberGroup = new THREE.Group();
  chamberGroup.position.set(14.2, -2.8, 24.0);
  chamberGroup.rotation.y = -Math.PI / 2;
  const archL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.6, 0.5), trimStoneMat);
  archL.position.set(-1.1, 1.3, 0);
  const archR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.6, 0.5), trimStoneMat);
  archR.position.set(1.1, 1.3, 0);
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.5, 0.6), trimStoneMat);
  archTop.position.set(0, 2.6, 0);

  // Towering Helical Serpent Pillar Colonnade + Wet Basalt Channels + Monumental Statue of Salazar Slytherin
  [-1.95, 1.95].forEach((px) => {
    [1.45, 3.35].forEach((pz) => {
      const sPillar = buildSerpentPillar(decorPalette, 2.95);
      sPillar.position.set(px, 0, pz);
      chamberGroup.add(sPillar);
    });
    const waterChannel = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.04, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.12, metalness: 0.35 }),
    );
    waterChannel.position.set(px, 0.02, 2.2);
    chamberGroup.add(waterChannel);
  });
  // Colossal Salazar Slytherin Statue behind the circular vault gate
  const salazarPlinth = new THREE.Mesh(withTangents(new THREE.BoxGeometry(2.3, 0.9, 1.2)), trimStoneMat);
  salazarPlinth.position.set(0, 0.45, -1.35);
  const salazarBeard = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.6, 8), pillarMat);
  salazarBeard.rotation.x = Math.PI;
  salazarBeard.position.set(0, 1.85, -1.2);
  const salazarHead = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 1.25, 10), pillarMat);
  salazarHead.position.set(0, 2.95, -1.35);
  [-0.22, 0.22].forEach((ex) => {
    const sEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    );
    sEye.position.set(ex, 3.1, -0.82);
    chamberGroup.add(sEye);
  });
  chamberGroup.add(salazarPlinth, salazarBeard, salazarHead);

  [-1.1, 1.1].forEach((sx) => {
    const snakeHead = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 6), trimStoneMat);
    snakeHead.rotation.x = Math.PI / 2;
    snakeHead.position.set(sx, 1.75, 0.42);
    const snakeEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    );
    snakeEye.position.set(sx, 1.82, 0.62);
    chamberGroup.add(snakeHead, snakeEye);
  });
  const chamberLockMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0x991b1b,
    emissiveIntensity: 0.85,
  });
  const chamberLock = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 10, 20), chamberLockMat);
  chamberLock.position.set(0, 1.35, 0);
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2;
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), silverMat);
    node.position.set(Math.cos(ang) * 0.45, 1.35 + Math.sin(ang) * 0.45, 0.08);
    chamberGroup.add(node);
  }
  chamberGroup.add(archL, archR, archTop, chamberLock);
  root.add(chamberGroup);
  registerProp(
    'chamber_gate',
    'Chamber of Secrets (Disabled Adversarial Sandbox)',
    'chamber_of_secrets',
    chamberGroup,
    [2.8, 2.8, 1.0],
    [0, 1.4, 0],
  );

  // ============================================================================
  // 6. EAST WING: DADA, HOSPITAL WING, SLYTHERIN & POTIONS DUNGEONS
  // ============================================================================
  // Great Hall East Viaduct -> DADA
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [7.9, 0, 1.5],
    [18.3, 0, 1.5],
    2.8,
    { viaductPiers: true, torches: true, runnerColor: 0x334155, wallManager, cloisterWalls: true },
  );
  addRoomFloor(
    'dada',
    [22.0, 0, 1.5],
    [7.6, 7.2],
    0x475569,
    corridorFloorMat,
    'ground_plinth',
  );
  const dadaInside = { minX: 18.6, maxX: 25.4, minY: -0.4, maxY: 4.5, minZ: -1.7, maxZ: 4.7 };
  const dadaNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [22.0, 0, -2.05],
    length: 7.6,
    height: 3.8,
    outwardSign: -1,
    windows: [
      { offset: -2.45, width: 1.05, height: 2.05, sillY: 0.9 },
      { offset: 2.45, width: 1.05, height: 2.05, sillY: 0.9 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-3.25, 3.25],
    battlements: true,
  });
  // Mount DADA Counter-Curse Chalkboard onto North Wall
  const dadaBoardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.45, 0.12), oakMat);
  dadaBoardFrame.position.set(0, 1.68, 0.24);
  const dadaSlate = new THREE.Mesh(
    new THREE.BoxGeometry(2.34, 1.18, 0.14),
    new THREE.MeshStandardMaterial({ map: textures.dadaBlackboard, roughness: 0.86 }),
  );
  dadaSlate.position.set(0, 1.68, 0.25);
  dadaNorthWall.add(dadaBoardFrame, dadaSlate);

  const dadaSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [22.0, 0, 5.05],
    length: 7.6,
    height: 3.8,
    outwardSign: 1,
    portals: [{ offset: 0, width: 2.6, height: 2.95 }],
    windows: [
      { offset: -2.35, width: 1.05, height: 1.95, sillY: 0.92 },
      { offset: 2.35, width: 1.05, height: 1.95, sillY: 0.92 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-1.45, 1.45],
    battlements: true,
  });
  const dadaWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [18.25, 0, 1.5],
    length: 7.2,
    height: 3.8,
    outwardSign: -1,
    portals: [{ offset: 0, width: 3.0, height: 3.05 }],
    windows: [{ offset: -2.25, width: 1.05, height: 2.0, sillY: 0.92 }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [2.1],
    battlements: true,
  });
  const dadaEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [25.75, 0, 1.5],
    length: 7.2,
    height: 3.8,
    outwardSign: 1,
    windows: [
      { offset: -1.85, width: 1.1, height: 2.1, sillY: 0.9 },
      { offset: 1.85, width: 1.1, height: 2.1, sillY: 0.9 },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [0],
    battlements: true,
  });
  root.add(dadaNorthWall, dadaSouthWall, dadaWestWall, dadaEastWall);
  wallManager.registerPanel(dadaNorthWall, [22.0, 1.9, -2.05], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: dadaInside,
  });
  wallManager.registerPanel(dadaSouthWall, [22.0, 1.9, 5.05], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: dadaInside,
  });
  wallManager.registerPanel(dadaWestWall, [18.25, 1.9, 1.5], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: dadaInside,
  });
  wallManager.registerPanel(dadaEastWall, [25.75, 1.9, 1.5], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: dadaInside,
  });

  const dadaGroup = new THREE.Group();
  dadaGroup.position.set(22.4, 0, 1.5);
  // Wrought-iron medieval DADA chandelier
  const dadaChandRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.04, 8, 20), ironMat);
  dadaChandRing.rotation.x = Math.PI / 2;
  dadaChandRing.position.set(-0.2, 3.15, 1.35);
  for (let c = 0; c < 6; c++) {
    const ang = (c / 6) * Math.PI * 2;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 6), brassMat);
    cup.position.set(-0.2 + Math.cos(ang) * 0.68, 3.24, 1.35 + Math.sin(ang) * 0.68);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 6), sconceGlowMat);
    fl.position.set(-0.2 + Math.cos(ang) * 0.68, 3.35, 1.35 + Math.sin(ang) * 0.68);
    dadaGroup.add(cup, fl);
  }
  dadaGroup.add(dadaChandRing);
  const dadaWard = new THREE.Mesh(
    new THREE.RingGeometry(1.2, 1.4, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
  );
  dadaWard.rotation.x = -Math.PI / 2;
  dadaWard.position.y = 0.03;
  const dadaDummy = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 1.5, 10), ironMat);
  dadaDummy.position.set(1.2, 0.75, 0);
  const dummyCrest = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 6, 14), brassMat);
  dummyCrest.position.set(1.2, 1.1, -0.28);
  const sneakStand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.88, 8), oakMat);
  sneakStand.position.set(-1.3, 0.44, -1.2);
  const sneakoscope = new THREE.Mesh(
    new THREE.ConeGeometry(0.15, 0.28, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.6,
      metalness: 0.85,
      roughness: 0.2,
    }),
  );
  sneakoscope.position.set(-1.3, 1.06, -1.2);

  // Hanging Hebridean Black Dragon Skeleton Overhead + Lupin's Brass Gramophone + Boggart Wardrobe
  const dragonSkeleton = new THREE.Group();
  dragonSkeleton.position.set(-0.2, 3.65, -0.35);
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe7e2d4, roughness: 0.65 });
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 2.8, 8), boneMat);
  spine.rotation.z = Math.PI / 2;
  const dSkull = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 6), boneMat);
  dSkull.rotation.z = Math.PI / 2;
  dSkull.position.set(-1.55, -0.05, 0);
  dragonSkeleton.add(spine, dSkull);
  for (let r = 0; r < 5; r++) {
    const rx = -0.85 + r * 0.4;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.32 - r * 0.025, 0.024, 6, 12, Math.PI * 1.4), boneMat);
    rib.position.set(rx, -0.15, 0);
    rib.rotation.y = Math.PI / 2;
    rib.rotation.z = -0.5;
    dragonSkeleton.add(rib);
  }
  [-1, 1].forEach((side) => {
    const wingArm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.2), boneMat);
    wingArm.position.set(-0.35, 0.1, side * 0.72);
    wingArm.rotation.y = side * 0.3;
    dragonSkeleton.add(wingArm);
  });

  const gramTable = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.78, 0.7), oakMat);
  gramTable.position.set(-1.6, 0.39, -2.0);
  const gramHorn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 10, 1, true), brassMat);
  gramHorn.position.set(-1.6, 1.06, -2.0);
  gramHorn.rotation.z = -0.65;

  const boggartWardrobe = new THREE.Group();
  boggartWardrobe.position.set(2.45, 0, 2.1);
  const wardBody = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.95, 2.25, 0.65)), oakMat);
  wardBody.position.y = 1.12;
  const wardMirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 1.65, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.18, metalness: 0.6 }),
  );
  wardMirror.position.y = 1.18;
  boggartWardrobe.add(wardBody, wardMirror);

  // Hanging Iron Cornish Pixie Cage & Dark-Arts Bookshelf
  const pixieCage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.44, 8, 1, true),
    ironMat,
  );
  pixieCage.position.set(0, 2.35, 0);
  const pixieCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 }),
  );
  pixieCore.position.set(0, 2.35, 0);
  const dadaShelf = buildCarvedBookcase(decorPalette, { width: 2.0, height: 2.5, depth: 0.48 });
  dadaShelf.position.set(-2.35, 0, 1.6);
  dadaShelf.rotation.y = Math.PI / 2;

  dadaGroup.add(
    dadaWard,
    dadaDummy,
    dummyCrest,
    sneakStand,
    sneakoscope,
    dragonSkeleton,
    gramTable,
    gramHorn,
    boggartWardrobe,
    pixieCage,
    pixieCore,
    dadaShelf,
  );
  root.add(dadaGroup);
  registerProp(
    'dada_ward',
    'DADA · Security Review & Threat Guard',
    'dada',
    dadaGroup,
    [2.8, 1.8, 2.8],
    [0, 0.8, 0],
  );

  const foeGroup = new THREE.Group();
  foeGroup.position.set(24.6, 0, 0.2);
  const foeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 1.15), ironMat);
  foeFrame.position.y = 1.1;
  const foeGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 1.85, 0.86),
    new THREE.MeshStandardMaterial({
      map: textures.foeGlass,
      emissive: 0x38bdf8,
      emissiveMap: textures.foeGlass,
      emissiveIntensity: 0.42,
      roughness: 0.15,
      metalness: 0.45,
    }),
  );
  foeGlass.position.y = 1.1;
  foeGroup.add(foeFrame, foeGlass);
  root.add(foeGroup);
  registerProp(
    'dada_foeglass',
    'Moody’s Foe-Glass (Untrusted Input Radar)',
    'dada',
    foeGroup,
    [0.9, 2.3, 1.3],
    [0, 1.1, 0],
  );

  // DADA South Cloister & Great Hall SE Cloister -> Hospital Wing
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [22.0, 0, 5.0],
    [22.0, 0, 9.7],
    2.4,
    { viaductPiers: true, torches: true, wallManager, cloisterWalls: true },
  );
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [7.9, 0, 10.2],
    [18.2, 0, 10.2],
    2.4,
    { viaductPiers: true, torches: true, runnerColor: 0x047857, wallManager, cloisterWalls: true },
  );
  addRoomFloor(
    'hospital_wing',
    [22.0, 0, 13.0],
    [7.8, 6.8],
    0x10b981,
    marbleFloorMat,
    'ground_plinth',
  );
  const hospInside = { minX: 18.5, maxX: 25.5, minY: -0.4, maxY: 4.5, minZ: 10.0, maxZ: 16.0 };
  const hospNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [22.0, 0, 9.65],
    length: 7.8,
    height: 3.8,
    outwardSign: -1,
    portals: [{ offset: 0, width: 2.6, height: 2.95 }],
    windows: [
      { offset: -2.4, width: 1.05, height: 2.15, sillY: 0.85, emissiveHex: 0xbae6fd },
      { offset: 2.4, width: 1.05, height: 2.15, sillY: 0.85, emissiveHex: 0xbae6fd },
    ],
    wainscotTex: textures.wainscotWood,
    battlements: true,
  });
  const hospSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [22.0, 0, 16.35],
    length: 7.8,
    height: 3.8,
    outwardSign: 1,
    windows: [
      { offset: -2.15, width: 1.25, height: 2.35, sillY: 0.78, emissiveHex: 0xbae6fd },
      { offset: 2.15, width: 1.25, height: 2.35, sillY: 0.78, emissiveHex: 0xbae6fd },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [0],
    battlements: true,
  });
  const hospWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [18.15, 0, 13.0],
    length: 6.8,
    height: 3.8,
    outwardSign: -1,
    portals: [{ offset: -2.8, width: 2.6, height: 2.95 }],
    windows: [{ offset: 1.45, width: 1.15, height: 2.2, sillY: 0.85, emissiveHex: 0xbae6fd }],
    wainscotTex: textures.wainscotWood,
    torchesAt: [-0.45],
    battlements: true,
  });
  const hospEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [25.85, 0, 13.0],
    length: 6.8,
    height: 3.8,
    outwardSign: 1,
    windows: [
      { offset: -1.5, width: 1.25, height: 2.45, sillY: 0.72, emissiveHex: 0xbae6fd },
      { offset: 1.5, width: 1.25, height: 2.45, sillY: 0.72, emissiveHex: 0xbae6fd },
    ],
    wainscotTex: textures.wainscotWood,
    torchesAt: [0],
    battlements: true,
  });
  root.add(hospNorthWall, hospSouthWall, hospWestWall, hospEastWall);
  wallManager.registerPanel(hospNorthWall, [22.0, 1.9, 9.65], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: hospInside,
  });
  wallManager.registerPanel(hospSouthWall, [22.0, 1.9, 16.35], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: hospInside,
  });
  wallManager.registerPanel(hospWestWall, [18.15, 1.9, 13.0], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: hospInside,
  });
  wallManager.registerPanel(hospEastWall, [25.85, 1.9, 13.0], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: hospInside,
  });

  const hospGroup = new THREE.Group();
  hospGroup.position.set(22.2, 0, 13.0);
  // Symmetrical Hospital Wing brass-and-oak beds + Bedside Potion Lockers (clear of hosp_entry [20.6,12.2] & hosp_station [22.2,13.8])
  let primaryCotFrame: THREE.Mesh | null = null;
  [-1.6, 0.25, 2.0].forEach((bx, idx) => {
    const cot = buildHospitalCot(decorPalette, idx === 1 ? 0x991b1b : 0x1e40af);
    cot.group.position.set(bx, 0, -1.9);
    const nightstand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.42), oakMat);
    nightstand.position.set(bx + 0.78, 0.31, -2.55);
    const waterPitcher = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 8), silverMat);
    waterPitcher.position.set(bx + 0.78, 0.73, -2.55);
    hospGroup.add(cot.group, nightstand, waterPitcher);
    if (idx === 1) primaryCotFrame = cot.frame;
  });
  // 3-panel folding linen privacy screen + Madam Pomfrey Linen Cart
  [
    [-0.25, -0.35],
    [0.2, 0],
    [0.65, 0.35],
  ].forEach(([pz, ry], pi) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.65, 0.65), parchmentMat);
    panel.position.set(2.55 - (pi === 1 ? 0.08 : 0), 0.82, -1.7 + pz);
    panel.rotation.y = ry;
    hospGroup.add(panel);
  });
  const medCabinet = new THREE.Mesh(withTangents(new THREE.BoxGeometry(1.6, 2.2, 0.55)), oakMat);
  medCabinet.position.set(-0.6, 1.1, 2.2);
  const linenCart = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.9, 0.72, 0.55)), oakMat);
  linenCart.position.set(1.25, 0.36, 2.15);
  const foldedLinen = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.42), parchmentMat);
  foldedLinen.position.set(1.25, 0.82, 2.15);
  hospGroup.add(linenCart, foldedLinen);
  [-1.05, -0.6, -0.15].forEach((px, idx) => {
    const col = idx === 1 ? 0x10b981 : 0xf59e0b;
    const phial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8),
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.65,
        roughness: 0.2,
      }),
    );
    phial.position.set(px, 2.32, 2.2);
    hospGroup.add(phial);
  });
  hospGroup.add(medCabinet);
  root.add(hospGroup);
  registerProp(
    'hospital_station',
    'Hospital Wing · Recovery & Diagnostics',
    'hospital_wing',
    primaryCotFrame ?? hospGroup,
    [2.6, 1.2, 2.4],
    [0, 0.4, 0],
  );

  // Great Hall NE Dungeon Landing -> Slytherin Dungeon (y = -2.6)
  buildViaductCorridor(
    root,
    corridorFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [7.9, 0, -9.5],
    [11.4, 0, -9.5],
    2.4,
    { torches: true, runnerColor: 0x065f46, wallManager, enclosedWalls: true },
  );
  buildStairFlight(
    root,
    dungeonFloorMat,
    pillarMat,
    [11.3, 0, -9.5],
    [17.8, -2.6, -9.5],
    2.2,
    10,
  );
  addRoomFloor(
    'slytherin_dungeon',
    [21.5, -2.6, -9.5],
    [7.6, 6.6],
    0x065f46,
    dungeonFloorMat,
    'dungeon_vault',
  );
  const lakeWindowMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x064e3b,
    emissiveIntensity: 0.85,
    roughness: 0.15,
  });
  const slythInside = { minX: 18.1, maxX: 24.9, minY: -3.0, maxY: 1.7, minZ: -12.4, maxZ: -6.6 };
  const slythNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [21.5, -2.6, -12.75],
    length: 7.6,
    height: 3.8,
    outwardSign: -1,
    windows: [{ offset: 1.45, width: 2.35, height: 2.15, sillY: 0.72, glassMat: lakeWindowMat }],
    torchesAt: [-2.6, 3.1],
  });
  const slythSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [21.5, -2.6, -6.25],
    length: 7.6,
    height: 3.8,
    outwardSign: 1,
    torchesAt: [-2.35, 2.35],
  });
  // Mount Slytherin Medieval Tapestry onto South Dungeon Wall
  const slythTapFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.95, 0.1), silverMat);
  slythTapFrame.position.set(0, 1.85, -0.24);
  const slythTapCloth = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.7, 0.12),
    new THREE.MeshStandardMaterial({ map: textures.slytherinTapestry, roughness: 0.84 }),
  );
  slythTapCloth.position.set(0, 1.85, -0.25);
  slythSouthWall.add(slythTapFrame, slythTapCloth);

  const slythWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [17.75, -2.6, -9.5],
    length: 6.6,
    height: 3.8,
    outwardSign: -1,
    portals: [{ offset: 0, width: 2.5, height: 3.0 }],
    torchesAt: [-2.1, 2.1],
  });
  const slythEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [25.25, -2.6, -9.5],
    length: 6.6,
    height: 3.8,
    outwardSign: 1,
    portals: [{ offset: 0, width: 2.8, height: 2.95 }],
    torchesAt: [-2.1, 2.1],
  });
  root.add(slythNorthWall, slythSouthWall, slythWestWall, slythEastWall);
  wallManager.registerPanel(slythNorthWall, [21.5, -0.7, -12.75], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: slythInside,
  });
  wallManager.registerPanel(slythSouthWall, [21.5, -0.7, -6.25], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: slythInside,
  });
  wallManager.registerPanel(slythWestWall, [17.75, -0.7, -9.5], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: slythInside,
  });
  wallManager.registerPanel(slythEastWall, [25.25, -0.7, -9.5], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: slythInside,
  });

  const slythGroup = new THREE.Group();
  slythGroup.position.set(22.2, -2.6, -9.5);
  const slythTable = new THREE.Mesh(withTangents(new THREE.BoxGeometry(1.6, 0.78, 2.4)), oakMat);
  slythTable.position.y = 0.39;
  // Silver Chalice & Skull-Crested Candlestick on Slytherin Table
  const slythChalice = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 0.2, 10), silverMat);
  slythChalice.position.set(-0.25, 0.88, -0.4);
  const slythSkull = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), marbleMat);
  slythSkull.position.set(0.28, 0.87, 0.45);

  // Carved Slytherin Stone Hearth + Chesterfield Leather Lounge Chairs + Suspended Emerald Lamps
  const { group: slythHearth } = buildStoneHearth(decorPalette, {
    width: 2.1,
    height: 2.0,
    flameColor: 0x34d399,
    crestColor: 0xcbd5e1,
    includeCandles: true,
  });
  slythHearth.position.set(-1.35, 0, -2.7);
  const slythChair = buildArmchair(decorPalette, 0x181b1e, 0x144b32);
  slythChair.position.set(-1.95, 0, 2.05);
  slythChair.rotation.y = Math.PI * 0.78;
  [-1.2, 1.2].forEach((lz) => {
    const lampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.85, 6), silverMat);
    lampCord.position.set(0, 2.75, lz);
    const lanternShade = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.8 }),
    );
    lanternShade.position.set(0, 2.3, lz);
    slythGroup.add(lampCord, lanternShade);
  });
  const brazierStem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.95, 8), silverMat);
  brazierStem.position.set(-2.55, 0.48, -1.9);
  const brazierFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.38, 8),
    new THREE.MeshBasicMaterial({ color: 0x34d399 }),
  );
  brazierFlame.position.set(-2.55, 1.12, -1.9);
  slythGroup.add(slythTable, slythChalice, slythSkull, slythHearth, slythChair, brazierStem, brazierFlame);
  root.add(slythGroup);
  registerProp(
    'slytherin_window',
    'Slytherin · Strategy & Operations',
    'slytherin_dungeon',
    slythGroup,
    [2.8, 2.0, 3.2],
    [0, 0.9, 0],
  );

  // Slytherin East Dungeon Corridor -> Potions Classroom (y = -2.6)
  buildViaductCorridor(
    root,
    dungeonFloorMat,
    wallMat,
    pillarMat,
    brassMat,
    sconceGlowMat,
    [25.2, -2.6, -9.5],
    [29.8, -2.6, -9.5],
    2.6,
    { torches: true, runnerColor: 0x065f46, wallManager, enclosedWalls: true },
  );
  addRoomFloor(
    'potions_dungeon',
    [33.5, -2.6, -9.5],
    [7.6, 7.0],
    0x059669,
    dungeonFloorMat,
    'dungeon_vault',
  );
  const potInside = { minX: 30.1, maxX: 36.9, minY: -3.0, maxY: 1.7, minZ: -12.6, maxZ: -6.4 };
  const potNorthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [33.5, -2.6, -12.95],
    length: 7.6,
    height: 3.8,
    outwardSign: -1,
    torchesAt: [-2.45, 2.45],
  });
  // Mount Snape's Potions Blackboard directly onto North Dungeon Wall
  const potBoardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.4, 0.12), oakMat);
  potBoardFrame.position.set(0.35, 1.55, 0.24);
  const potSlate = new THREE.Mesh(
    new THREE.BoxGeometry(2.42, 1.14, 0.14),
    new THREE.MeshStandardMaterial({ map: textures.potionsBlackboard, roughness: 0.86 }),
  );
  potSlate.position.set(0.35, 1.55, 0.25);
  potNorthWall.add(potBoardFrame, potSlate);

  const potSouthWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'x_span',
    center: [33.5, -2.6, -6.05],
    length: 7.6,
    height: 3.8,
    outwardSign: 1,
    torchesAt: [-2.1, 2.1],
  });
  const potWestWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [29.75, -2.6, -9.5],
    length: 7.0,
    height: 3.8,
    outwardSign: -1,
    portals: [{ offset: 0, width: 2.8, height: 2.95 }],
    torchesAt: [-2.15, 2.15],
  });
  const potEastWall = buildStraightWallWithPortals(decorPalette, {
    axis: 'z_span',
    center: [37.25, -2.6, -9.5],
    length: 7.0,
    height: 3.8,
    outwardSign: 1,
    torchesAt: [-2.0, 2.0],
  });
  root.add(potNorthWall, potSouthWall, potWestWall, potEastWall);
  wallManager.registerPanel(potNorthWall, [33.5, -0.7, -12.95], [0, 0, -1], {
    minOpacity: 0.14,
    insideBounds: potInside,
  });
  wallManager.registerPanel(potSouthWall, [33.5, -0.7, -6.05], [0, 0, 1], {
    minOpacity: 0.14,
    insideBounds: potInside,
  });
  wallManager.registerPanel(potWestWall, [29.75, -0.7, -9.5], [-1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: potInside,
  });
  wallManager.registerPanel(potEastWall, [37.25, -0.7, -9.5], [1, 0, 0], {
    minOpacity: 0.14,
    insideBounds: potInside,
  });

  const qaGroup = new THREE.Group();
  qaGroup.position.set(34.2, -2.6, -9.5);
  root.add(qaGroup);
  const cauldronBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 16, 12, 0, Math.PI * 2, 0.35, Math.PI * 0.75),
    ironMat,
  );
  cauldronBody.position.y = 0.65;
  const cauldronRim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 8, 18), ironMat);
  cauldronRim.rotation.x = Math.PI / 2;
  cauldronRim.position.y = 0.98;
  const cauldronEmbers = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.48, 0.1, 12),
    new THREE.MeshBasicMaterial({ color: 0xea580c }),
  );
  cauldronEmbers.position.y = 0.06;
  const cauldronLiquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 18),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );
  cauldronLiquid.rotation.x = -Math.PI / 2;
  cauldronLiquid.position.y = 0.94;
  qaGroup.add(cauldronBody, cauldronRim, cauldronEmbers, cauldronLiquid);

  // Corner Stone Gargoyle Washing Basin + Two-Pan Brass Scales
  const washBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.42, 0.78, 10), trimStoneMat);
  washBasin.position.set(-2.45, 0.39, -2.15);
  const basinSpout = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 6), trimStoneMat);
  basinSpout.rotation.x = Math.PI / 2;
  basinSpout.position.set(-2.45, 0.92, -2.42);
  const stuBench = new THREE.Mesh(withTangents(new THREE.BoxGeometry(1.45, 0.74, 0.85)), oakMat);
  stuBench.position.set(-1.6, 0.37, 2.0);
  const brassScalePost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.07, 0.34, 8), brassMat);
  brassScalePost.position.set(-1.6, 0.91, 2.0);
  const brassScaleBeam = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.04), brassMat);
  brassScaleBeam.position.set(-1.6, 1.07, 2.0);
  [-1.82, -1.38].forEach((px) => {
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.03, 10), brassMat);
    pan.position.set(px, 0.94, 2.0);
    qaGroup.add(pan);
  });
  qaGroup.add(washBasin, basinSpout, stuBench, brassScalePost, brassScaleBeam);

  // Pickled Specimen & Luminous Elixir Apothecary Shelving
  const apothRack = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.52, 2.5, 2.6)), oakMat);
  apothRack.position.set(2.15, 1.25, 0);
  qaGroup.add(apothRack);
  const jarColors = [0xfbbf24, 0x34d399, 0xf472b6, 0x38bdf8, 0xa855f7, 0xef4444, 0x10b981, 0xfacc15];
  jarColors.forEach((col, i) => {
    const tier = Math.floor(i / 4);
    const slot = i % 4;
    const vial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.26, 8),
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      }),
    );
    vial.position.set(1.92, 1.28 + tier * 0.62, -0.78 + slot * 0.5);
    const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.06, 6), oakMat);
    stopper.position.set(1.92, 1.43 + tier * 0.62, -0.78 + slot * 0.5);
    qaGroup.add(vial, stopper);
  });

  const cauldronBubbles: THREE.Mesh[] = [];
  const bubbleMat = new THREE.MeshStandardMaterial({
    color: 0xa7f3d0,
    emissive: 0x10b981,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.75,
  });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), bubbleMat);
    b.position.set(Math.cos(i) * 0.18, 1.0 + i * 0.14, Math.sin(i) * 0.18);
    qaGroup.add(b);
    cauldronBubbles.push(b);
  }
  registerProp(
    'qa_cauldron',
    'Potions · QA Verification & Evaluation Cauldron',
    'potions_dungeon',
    qaGroup,
    [1.5, 1.5, 1.5],
    [0, 0.7, 0],
  );

  // ============================================================================
  // SELECTION RINGS, SPELL ARC, ENCHANTED SKY STARS & LIGHTING
  // ============================================================================
  const selectionRingMat = new THREE.MeshBasicMaterial({
    color: 0xc9a45c,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.54, 0.72, 32),
    selectionRingMat,
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.04;
  selectionRing.visible = false;
  root.add(selectionRing);

  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.58, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf4ecd8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    }),
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.position.y = 0.035;
  hoverRing.visible = false;
  root.add(hoverRing);

  const arcSegments = 32;
  const arcGeo = new THREE.BufferGeometry();
  const arcPositions = new Float32Array((arcSegments + 1) * 3);
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
  const arcMat = new THREE.LineBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0,
  });
  const handoffArcLine = new THREE.Line(arcGeo, arcMat);
  handoffArcLine.visible = false;
  handoffArcLine.frustumCulled = false;
  root.add(handoffArcLine);

  const handoffMotes: THREE.Mesh[] = [];
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0,
  });
  for (let i = 0; i < 5; i++) {
    const mote = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), moteMat);
    mote.visible = false;
    root.add(mote);
    handoffMotes.push(mote);
  }
  const handoffState = {
    active: false,
    timer: 0,
    duration: 2.6,
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
  };

  const skyStarCount = 200;
  const skyStarPos = new Float32Array(skyStarCount * 3);
  const skyStarCol = new Float32Array(skyStarCount * 3);
  for (let i = 0; i < skyStarCount; i++) {
    const ang = i * 2.39996;
    const rad = 5.0 + ((i * 29) % 44);
    skyStarPos[i * 3] = Math.cos(ang) * rad;
    skyStarPos[i * 3 + 1] = 16.0 + ((i * 13) % 20);
    skyStarPos[i * 3 + 2] = Math.sin(ang) * rad;
    if (i % 4 === 0) {
      skyStarCol[i * 3] = 1.0;
      skyStarCol[i * 3 + 1] = 0.9;
      skyStarCol[i * 3 + 2] = 0.65;
    } else {
      skyStarCol[i * 3] = 0.78;
      skyStarCol[i * 3 + 1] = 0.88;
      skyStarCol[i * 3 + 2] = 1.0;
    }
  }
  const skyStarGeo = new THREE.BufferGeometry();
  skyStarGeo.setAttribute('position', new THREE.BufferAttribute(skyStarPos, 3));
  skyStarGeo.setAttribute('color', new THREE.BufferAttribute(skyStarCol, 3));
  const skyStarMat = new THREE.PointsMaterial({
    size: 0.24,
    vertexColors: true,
    transparent: true,
    opacity: 0.84,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const enchantedSkyStars = new THREE.Points(skyStarGeo, skyStarMat);
  let starVisibilityScale = 1.0;
  root.add(enchantedSkyStars);

  const moteCount = 68;
  const ambientPos = new Float32Array(moteCount * 3);
  const ambientBase = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const x = Math.sin(i * 12.9898) * 26;
    const y = 1.4 + ((i * 7) % 15) * 0.45;
    const z = Math.cos(i * 78.233) * 22;
    ambientPos[i * 3] = x;
    ambientPos[i * 3 + 1] = y;
    ambientPos[i * 3 + 2] = z;
    ambientBase[i * 3] = x;
    ambientBase[i * 3 + 1] = y;
    ambientBase[i * 3 + 2] = z;
  }
  const ambientGeo = new THREE.BufferGeometry();
  ambientGeo.setAttribute('position', new THREE.BufferAttribute(ambientPos, 3));
  const ambientMat = new THREE.PointsMaterial({
    color: 0xfde68a,
    size: 0.14,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ambientPoints = new THREE.Points(ambientGeo, ambientMat);
  root.add(ambientPoints);

  const candleLights: THREE.PointLight[] = [];
  const lightPositions: Array<[number, number, number, number]> = [
    [0, 5.2, -3.5, 0xffb347],
    [0, 5.2, 4.5, 0xffb347],
    [26.5, 7.6, -20.0, 0xffc66d],
    [-23.0, 3.8, -3.5, 0xfcd38d],
    [-23.0, 7.5, 22.0, 0xfb923c],
    [33.5, 0.8, -9.5, 0x34d399],
  ];
  lightPositions.forEach(([lx, ly, lz, col]) => {
    const pt = new THREE.PointLight(col, 16, 28, 1.4);
    pt.position.set(lx, ly, lz);
    root.add(pt);
    candleLights.push(pt);
  });

  const handles: CastleSceneHandles = {
    root,
    clickables,
    props,
    orreryRings,
    candleInstanced,
    candleFlameInstanced,
    candleBasePositions,
    candleLights,
    cauldronLiquid,
    cauldronBubbles,
    pensieveSurface,
    sortingHat: sortingHatGroup,
    restrictedCrystal,
    codexSlateScreen,
    transfigArtifact,
    charmsRings,
    hearthFlame,
    rorCrystal,
    chamberLock,
    chamberLockMat,
    selectionRing,
    hoverRing,
    candlesBright: true,
    setCandlesBright: (bright: boolean) => {
      handles.candlesBright = bright;
      flameMat.color.setHex(bright ? 0xffd275 : 0x5c4726);
      candleLights.forEach((l, idx) => {
        l.intensity = bright ? (idx < 2 ? 16 : 12) : 4.5;
      });
    },
    setChamberUnlocked: (unlocked: boolean) => {
      chamberLockMat.color.setHex(unlocked ? 0x34d399 : 0xf87171);
      chamberLockMat.emissive.setHex(unlocked ? 0x059669 : 0x991b1b);
    },
    setStarVisibility: (scale: number) => {
      starVisibilityScale = THREE.MathUtils.clamp(scale, 0.08, 1);
      skyStarMat.opacity = 0.84 * starVisibilityScale;
    },
    triggerPropReaction: (propId: string) => {
      const p = props.get(propId);
      if (p) p.pulseTimer = 1.8;
    },
    triggerHandoffArc: (from: THREE.Vector3, to: THREE.Vector3) => {
      handoffState.active = true;
      handoffState.timer = 0;
      handoffState.from.copy(from).add(new THREE.Vector3(0, 1.5, 0));
      handoffState.to.copy(to).add(new THREE.Vector3(0, 1.5, 0));
      const posAttr = arcGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i <= arcSegments; i++) {
        const t = i / arcSegments;
        const x = THREE.MathUtils.lerp(handoffState.from.x, handoffState.to.x, t);
        const y =
          THREE.MathUtils.lerp(handoffState.from.y, handoffState.to.y, t) +
          Math.sin(t * Math.PI) * 3.8;
        const z = THREE.MathUtils.lerp(handoffState.from.z, handoffState.to.z, t);
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
      handoffArcLine.visible = true;
      handoffMotes.forEach((m) => {
        m.visible = true;
      });
    },
    highlightPosition: (pos: THREE.Vector3 | null) => {
      if (!pos) {
        selectionRing.visible = false;
      } else {
        selectionRing.visible = true;
        selectionRing.position.set(pos.x, pos.y + 0.04, pos.z);
      }
    },
    highlightHover: (pos: THREE.Vector3 | null) => {
      if (!pos) {
        hoverRing.visible = false;
      } else {
        hoverRing.visible = true;
        hoverRing.position.set(pos.x, pos.y + 0.035, pos.z);
      }
    },
    setDynamicWallsEnabled: (enabled: boolean) => {
      wallManager.setEnabled(enabled);
    },
    dispose: () => {
      wallManager.dispose();
    },
    update: (
      dt: number,
      elapsed: number,
      reducedMotion: boolean,
      cameraPos?: THREE.Vector3,
      cameraTarget?: THREE.Vector3,
    ) => {
      wallManager.update(cameraPos, dt, cameraTarget, reducedMotion);
      for (let i = 0; i < candleCount; i++) {
        const base = candleBasePositions[i];
        const bob = reducedMotion ? 0 : Math.sin(elapsed * 1.4 + i * 0.7) * 0.16;
        _dummy.position.set(base.x, base.y + bob, base.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        candleInstanced.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(base.x, base.y + bob + 0.28, base.z);
        const flicker = reducedMotion ? 1 : 0.88 + Math.sin(elapsed * 9.5 + i * 2.1) * 0.16;
        _dummy.scale.set(1, handles.candlesBright ? flicker : 0.4, 1);
        _dummy.updateMatrix();
        candleFlameInstanced.setMatrixAt(i, _dummy.matrix);
      }
      candleInstanced.instanceMatrix.needsUpdate = true;
      candleFlameInstanced.instanceMatrix.needsUpdate = true;

      props.forEach((p) => {
        if (p.pulseTimer > 0) p.pulseTimer = Math.max(0, p.pulseTimer - dt);
      });

      if (handoffState.active) {
        handoffState.timer = reducedMotion ? handoffState.duration : handoffState.timer + dt;
        const progress = Math.min(1, handoffState.timer / handoffState.duration);
        const fade =
          progress < 0.15 ? progress / 0.15 : progress > 0.75 ? (1 - progress) / 0.25 : 1;
        arcMat.opacity = Math.max(0, fade * 0.85);
        moteMat.opacity = Math.max(0, fade);
        handoffMotes.forEach((mote, idx) => {
          const mt = (progress * 1.15 - idx * 0.06 + 1) % 1;
          mote.position.lerpVectors(handoffState.from, handoffState.to, mt);
          mote.position.y += Math.sin(mt * Math.PI) * 3.8;
        });
        if (progress >= 1) {
          handoffState.active = false;
          handoffArcLine.visible = false;
          handoffMotes.forEach((m) => {
            m.visible = false;
          });
        }
      }

      if (reducedMotion) return;

      enchantedSkyStars.rotation.y += dt * 0.015;
      skyStarMat.opacity = (0.72 + Math.sin(elapsed * 1.1) * 0.14) * starVisibilityScale;

      const ambAttr = ambientGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        ambAttr.setY(i, ambientBase[i * 3 + 1] + Math.sin(elapsed * 0.65 + i) * 0.35);
      }
      ambAttr.needsUpdate = true;

      if (selectionRing.visible) {
        selectionRing.scale.setScalar(1 + Math.sin(elapsed * 3.2) * 0.06);
      }

      const orrPulse = props.get('orrery_instrument')?.pulseTimer ?? 0;
      const orrBoost = 1 + orrPulse * 2.5;
      orreryRings[0].rotation.y += dt * 0.5 * orrBoost;
      orreryRings[1].rotation.z += dt * 0.38 * orrBoost;
      orreryRings[2].rotation.x += dt * 0.26 * orrBoost;

      const penPulse = props.get('pensieve_basin')?.pulseTimer ?? 0;
      pensieveSurface.rotation.z += dt * (0.4 + penPulse * 1.8);

      const hatPulse = props.get('sorting_hat')?.pulseTimer ?? 0;
      sortingHatGroup.rotation.z = hatPulse > 0 ? Math.sin(elapsed * 12) * 0.18 : 0;
      sortingHatGroup.position.y = 0.84 + (hatPulse > 0 ? Math.abs(Math.sin(elapsed * 8)) * 0.08 : 0);

      const fawkesPulse = props.get('fawkes_perch')?.pulseTimer ?? 0;
      fawkesBody.position.y = 1.32 + Math.sin(elapsed * 2.4) * 0.04 + fawkesPulse * 0.08;
      fawkesBody.rotation.y = Math.sin(elapsed * 0.9) * 0.22 + fawkesPulse * 0.5;

      const restPulse = props.get('restricted_gate')?.pulseTimer ?? 0;
      restrictedCrystal.rotation.y += dt * (0.8 + restPulse * 3.0);
      restrictedCrystal.position.y = 2.85 + Math.sin(elapsed * 2.1) * 0.06 + restPulse * 0.1;

      const resPulse = props.get('research_desk')?.pulseTimer ?? 0;
      enchantedQuill.position.y = 1.04 + Math.sin(elapsed * 3.2) * 0.05 + resPulse * 0.08;
      enchantedQuill.rotation.z = -0.35 + Math.sin(elapsed * 5.0) * 0.12;
      libAstrolabe.rotation.y += dt * (0.28 + resPulse * 1.4);
      astroInnerRing.rotation.z += dt * (0.42 + resPulse * 1.6);

      const transPulse = props.get('transfig_bench')?.pulseTimer ?? 0;
      transfigArtifact.rotation.y += dt * (0.9 + transPulse * 2.6);
      transfigArtifact.rotation.x += dt * (0.4 + transPulse * 1.2);
      transfigArtifact.position.y = 1.28 + transPulse * 0.12;

      const charmPulse = props.get('charms_station')?.pulseTimer ?? 0;
      charmsRings.forEach((ring, idx) => {
        ring.position.y = 1.35 + Math.sin(elapsed * 2.3 + idx * 1.1) * 0.15 + charmPulse * 0.12;
        ring.rotation.y += dt * (1.1 + charmPulse * 2.8);
      });

      const featherPulse = props.get('charms_feather')?.pulseTimer ?? 0;
      charmsFeather.position.y = 1.28 + Math.sin(elapsed * 1.9) * 0.16 + featherPulse * 0.25;
      charmsFeather.rotation.y += dt * (0.6 + featherPulse * 2.2);

      const dadaPulse = props.get('dada_ward')?.pulseTimer ?? 0;
      dadaWard.scale.setScalar(1 + Math.sin(elapsed * 2.2) * 0.03 + dadaPulse * 0.12);
      sneakoscope.rotation.y += dt * (2.4 + dadaPulse * 5.0);
      dragonSkeleton.rotation.z = Math.sin(elapsed * 0.75) * 0.03;
      boggartWardrobe.rotation.z =
        Math.sin(elapsed * 14) * (Math.max(0, Math.sin(elapsed * 0.9)) > 0.75 ? 0.035 : 0.004);
      flutterPot.rotation.z = Math.sin(elapsed * 2.1) * 0.035;

      const codexPulse = props.get('codex_workbench')?.pulseTimer ?? 0;
      const codexMat = codexSlateScreen.material as THREE.MeshStandardMaterial;
      codexMat.emissiveIntensity = 0.72 + Math.sin(elapsed * 3.0) * 0.12 + codexPulse * 0.45;

      const ravPulse = props.get('ravenclaw_desk')?.pulseTimer ?? 0;
      ravGlobe.rotation.y += dt * (0.4 + ravPulse * 3.2);

      const diademPulse = props.get('ravenclaw_diadem')?.pulseTimer ?? 0;
      diademCrown.rotation.z += dt * (0.5 + diademPulse * 2.5);

      const triPulse = props.get('trophy_triwizard')?.pulseTimer ?? 0;
      triFlame.scale.set(
        1 + triPulse * 0.18,
        0.92 + Math.sin(elapsed * 7.5) * 0.15 + triPulse * 0.25,
        1 + triPulse * 0.18,
      );

      const hearthPulse = props.get('gryffindor_hearth')?.pulseTimer ?? 0;
      hearthFlame.scale.set(
        1 + hearthPulse * 0.12,
        0.88 + Math.sin(elapsed * 11) * 0.18 + hearthPulse * 0.2,
        1 + hearthPulse * 0.12,
      );

      const rorPulse = props.get('ror_crystal')?.pulseTimer ?? 0;
      rorCrystal.rotation.y += dt * (0.7 + rorPulse * 2.6);
      rorCrystal.position.y = 1.35 + Math.sin(elapsed * 1.8) * 0.08 + rorPulse * 0.12;

      const chambPulse = props.get('chamber_gate')?.pulseTimer ?? 0;
      chamberLock.rotation.z += dt * (0.25 + chambPulse * 2.4);

      const caulPulse = props.get('qa_cauldron')?.pulseTimer ?? 0;
      cauldronBubbles.forEach((b, idx) => {
        const speed = 0.65 + caulPulse * 1.4;
        const h = ((elapsed * speed + idx * 0.22) % 1.0) * 0.85;
        b.position.y = 0.96 + h;
        b.scale.setScalar(Math.max(0.25, 1.0 - h * 0.5));
      });
    },
  };

  return handles;
}
