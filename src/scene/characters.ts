import * as THREE from 'three';
import { AgentPriorityLevel, AgentVisualState, CharacterId } from './scene-types.ts';
import { PRIORITY_META } from './scene-priority.ts';
import {
  CHARACTER_STATIONS,
  WAYPOINT_GRAPH,
  findWaypointPath,
  getClosestWaypoint,
} from './pathing.ts';

import { advanceWalker, type CastleNavigation, type Walker } from './navigation.ts';

export interface CharacterRig extends Walker {
  navigation?: CastleNavigation;
  peers?: THREE.Vector3[];
  id: CharacterId;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  statusRing: THREE.Mesh;
  statusMat: THREE.MeshStandardMaterial;
  priorityAuraMesh: THREE.Mesh;
  priorityAuraMat: THREE.MeshBasicMaterial;
  priorityRingMesh: THREE.Mesh;
  priorityRingMat: THREE.MeshBasicMaterial;
  priorityLevel: AgentPriorityLevel;
  priorityColorTarget: THREE.Color;
  priorityOpacityTarget: number;
  propGlow?: THREE.Mesh;
  magicEye?: THREE.Mesh;
  hitProxy: THREE.Mesh;
  currentPos: THREE.Vector3;
  targetPath: string[];
  pathIndex: number;
  facingYaw: number;
  targetYaw: number | null;
  visualState: AgentVisualState;
  walkPhase: number;
  customGoalNode: string | null;
  isTransitioningRooms: boolean;
  trailColor: number;
  trailAccumulator: number;
}

export interface HedwigRig {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  envelope: THREE.Mesh;
  hitProxy: THREE.Mesh;
  isDelivering: boolean;
  progress: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  homePos: THREE.Vector3;
}

const STATE_COLOR: Record<AgentVisualState, number> = {
  idle: 0x9aa4b2,
  working: 0x34d399,
  busy: 0xf59e0b,
  handing_off: 0x60a5fa,
  waiting_for_approval: 0xfbbf24,
  error: 0xf87171,
  offline: 0x9ca3af,
};

const TRAIL_COLOR: Record<CharacterId, number> = {
  dumbledore: 0xfde68a,
  mcgonagall: 0xf59e0b,
  hermione: 0xfbbf24,
  harry: 0xf97316,
  ron: 0xfb7185,
  cedric: 0xfacc15,
  neville: 0xa3e635,
  snape: 0x34d399,
  pomfrey: 0x67e8f9,
  pince: 0xc084fc,
  flitwick: 0x60a5fa,
  moody: 0x38bdf8,
  luna: 0x93c5fd,
  hagrid: 0xfdba74,
  dobby: 0xfde047,
  ginny: 0xf43f5e,
  cho: 0x60a5fa,
  sprout: 0x84cc16,
  lupin: 0xfbbf24,
  arthur: 0xfb923c,
  molly: 0xf59e0b,
  bill: 0xf97316,
  charlie: 0xea580c,
  fred: 0xfef08a,
  george: 0x38bdf8,
  percy: 0xfde047,
  tonks: 0xf472b6,
  kreacher: 0x10b981,
  hedwig: 0xf8fafc,
  sorting_hat: 0xd97706,
};

const _dir = new THREE.Vector3();

export function createCharacterRig(
  id: CharacterId,
  contactShadowTex: THREE.Texture,
  initialState: AgentVisualState,
  priorityAuraTex?: THREE.Texture,
  initialPriority: AgentPriorityLevel = 'none',
): CharacterRig {
  const root = new THREE.Group();
  root.name = `char_${id}`;

  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  const initPriorityMeta = PRIORITY_META[initialPriority];
  const priorityAuraMat = new THREE.MeshBasicMaterial({
    map: priorityAuraTex ?? null,
    color: initPriorityMeta.threeHex,
    transparent: true,
    opacity: initPriorityMeta.baseOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
  const priorityAuraMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.88), priorityAuraMat);
  priorityAuraMesh.rotation.x = -Math.PI / 2;
  priorityAuraMesh.position.y = 0.04;
  priorityAuraMesh.visible = initPriorityMeta.baseOpacity > 0.01;
  root.add(priorityAuraMesh);

  const priorityRingMat = new THREE.MeshBasicMaterial({
    color: initPriorityMeta.threeHex,
    transparent: true,
    opacity: initPriorityMeta.baseOpacity * 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
  const priorityRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.47, 0.58, 28), priorityRingMat);
  priorityRingMesh.rotation.x = -Math.PI / 2;
  priorityRingMesh.position.y = 0.045;
  priorityRingMesh.visible = initPriorityMeta.baseOpacity > 0.01;
  root.add(priorityRingMesh);

  const bodyGroup = new THREE.Group();
  const heightScale =
    id === 'flitwick'
      ? 0.72
      : id === 'dobby' || id === 'kreacher'
        ? 0.64
        : id === 'hagrid'
          ? 1.24
          : id === 'cedric' || id === 'dumbledore' || id === 'fred' || id === 'george' || id === 'bill'
            ? 1.04
            : id === 'sprout'
              ? 0.93
              : id === 'ginny' || id === 'cho'
                ? 0.97
                : 1.0;
  bodyGroup.scale.setScalar(heightScale);
  root.add(bodyGroup);

  const palette: Record<
    CharacterId,
    { robe: number; accent: number; skin: number; hair: number; metal: number }
  > = {
    dumbledore: { robe: 0x1b2b4b, accent: 0xc9a45c, skin: 0xf0d5be, hair: 0xe6eaf0, metal: 0xd9b360 },
    mcgonagall: { robe: 0x174836, accent: 0x9b2c2c, skin: 0xedcfb8, hair: 0x3b3532, metal: 0xc9a45c },
    hermione: { robe: 0x243b6b, accent: 0x9e2a2b, skin: 0xf2d4bc, hair: 0x5c3a21, metal: 0xc9a45c },
    harry: { robe: 0x6b1d24, accent: 0xd3a625, skin: 0xf0cfb6, hair: 0x181a1f, metal: 0x3b4252 },
    ron: { robe: 0x5f2424, accent: 0xd9a727, skin: 0xf4d2bc, hair: 0xc2410c, metal: 0xc9a45c },
    cedric: { robe: 0x2d2a24, accent: 0xd9a727, skin: 0xf0d2bc, hair: 0x5d432c, metal: 0xc9a45c },
    neville: { robe: 0x3c3424, accent: 0xeab308, skin: 0xf1d3bc, hair: 0x4b382a, metal: 0xc9a45c },
    snape: { robe: 0x13161c, accent: 0x1f4e3d, skin: 0xe2d4c8, hair: 0x141519, metal: 0x8c96a3 },
    pomfrey: { robe: 0x324f6c, accent: 0xf4ecd8, skin: 0xf0d5be, hair: 0x7c6858, metal: 0xb8c4cc },
    pince: { robe: 0x3c2c3e, accent: 0x7a6544, skin: 0xe8d0bc, hair: 0x423833, metal: 0xb89c5e },
    flitwick: { robe: 0x233863, accent: 0xc89b54, skin: 0xefd3bc, hair: 0xcacfd6, metal: 0xd4ad5a },
    moody: { robe: 0x3a3228, accent: 0x5d4a37, skin: 0xe0be9f, hair: 0x6b5c4d, metal: 0x475569 },
    luna: { robe: 0x355c8c, accent: 0x93c5fd, skin: 0xf5dcc8, hair: 0xece3b5, metal: 0xc9a45c },
    hagrid: { robe: 0x452b1c, accent: 0x92400e, skin: 0xe6b99c, hair: 0x291c14, metal: 0xd97706 },
    dobby: { robe: 0x9a8f7b, accent: 0xb91c1c, skin: 0xd9bfa5, hair: 0xd9bfa5, metal: 0xc9a45c },
    ginny: { robe: 0x741b24, accent: 0xf59e0b, skin: 0xf3d4be, hair: 0xd9480f, metal: 0xc9a45c },
    cho: { robe: 0x1e3a6d, accent: 0xcd9a5b, skin: 0xf1d6be, hair: 0x17181d, metal: 0x93c5fd },
    sprout: { robe: 0x4b3f26, accent: 0x65a30d, skin: 0xedd0b8, hair: 0x8a7968, metal: 0xb89c5e },
    lupin: { robe: 0x4a4238, accent: 0x9c7b4d, skin: 0xebd0ba, hair: 0x8b735b, metal: 0x94a3b8 },
    arthur: { robe: 0x4b362b, accent: 0xd97706, skin: 0xf2d3bc, hair: 0xb45309, metal: 0xd4ad5a },
    molly: { robe: 0x6b2737, accent: 0xf59e0b, skin: 0xf4d5be, hair: 0xc2410c, metal: 0xc9a45c },
    bill: { robe: 0x3b2a26, accent: 0x991b1b, skin: 0xf0cfb6, hair: 0xc2410c, metal: 0xe2e8f0 },
    charlie: { robe: 0x4a3525, accent: 0xd97706, skin: 0xedc8ac, hair: 0xb45309, metal: 0x94a3b8 },
    fred: { robe: 0x6e2026, accent: 0xfbbf24, skin: 0xf4d2bc, hair: 0xc84b14, metal: 0xc9a45c },
    george: { robe: 0x5c2330, accent: 0x38bdf8, skin: 0xf4d2bc, hair: 0xc84b14, metal: 0xc9a45c },
    percy: { robe: 0x262b38, accent: 0xb91c1c, skin: 0xf3d4be, hair: 0xc2410c, metal: 0xd4ad5a },
    tonks: { robe: 0x342d3e, accent: 0xec4899, skin: 0xf2d5c0, hair: 0xf43f8e, metal: 0x94a3b8 },
    kreacher: { robe: 0x494b45, accent: 0x10b981, skin: 0xb3a594, hair: 0xd4d4d8, metal: 0x94a3b8 },
    hedwig: { robe: 0xf1f5f9, accent: 0xf59e0b, skin: 0xf8fafc, hair: 0xf8fafc, metal: 0xc9a45c },
    sorting_hat: { robe: 0x4a321f, accent: 0xc9a45c, skin: 0x5c3e26, hair: 0x4a321f, metal: 0xc9a45c },
  };
  const pal = palette[id];

  const robeMat = new THREE.MeshStandardMaterial({ color: pal.robe, roughness: 0.78, metalness: 0.05 });
  const accentMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.52, metalness: 0.18 });
  const skinMat = new THREE.MeshStandardMaterial({ color: pal.skin, roughness: 0.65, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: pal.hair, roughness: 0.85, metalness: 0.04 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 0.55, metalness: 0.12 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5b371b, roughness: 0.6, metalness: 0.08 });
  const metalMat = new THREE.MeshStandardMaterial({ color: pal.metal, roughness: 0.25, metalness: 0.88 });

  // Footwear (Dobby mismatched red sock; Moody wooden peg right leg)
  const footGeo = new THREE.BoxGeometry(0.16, 0.12, 0.28);
  const leftFoot = new THREE.Mesh(footGeo, id === 'dobby' ? accentMat : bootMat);
  leftFoot.position.set(-0.14, 0.06, 0.04);
  leftFoot.castShadow = true;
  if (id === 'dobby') {
    const sockStripe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.04, 0.22), metalMat);
    sockStripe.position.y = 0.03;
    leftFoot.add(sockStripe);
  }

  const rightFoot = new THREE.Mesh(
    id === 'moody' ? new THREE.CylinderGeometry(0.055, 0.045, 0.2, 8) : footGeo,
    id === 'moody' ? woodMat : bootMat,
  );
  rightFoot.position.set(0.14, id === 'moody' ? 0.1 : 0.06, 0.04);
  rightFoot.castShadow = true;
  bodyGroup.add(leftFoot, rightFoot);

  // Robe Silhouette (Lathe)
  const robePoints = [
    new THREE.Vector2(0.01, 0.08),
    new THREE.Vector2(0.36, 0.08),
    new THREE.Vector2(0.31, 0.48),
    new THREE.Vector2(0.24, 0.88),
    new THREE.Vector2(0.27, 1.18),
    new THREE.Vector2(0.14, 1.24),
  ];
  const robeMesh = new THREE.Mesh(new THREE.LatheGeometry(robePoints, 14), robeMat);
  robeMesh.castShadow = true;
  robeMesh.receiveShadow = true;
  bodyGroup.add(robeMesh);

  // Waist Sash / Rope Cord
  const sash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.255, 0.285, id === 'dobby' ? 0.08 : 0.16, 14),
    id === 'dobby' ? woodMat : accentMat,
  );
  sash.position.y = 0.84;
  sash.castShadow = true;
  bodyGroup.add(sash);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 8, 16), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.2;
  bodyGroup.add(collar);

  // Character-specific Torso Details (Capes, Scarves, Badges, Aprons, High Collars)
  if (id === 'dumbledore' || id === 'harry' || id === 'snape' || id === 'moody') {
    const cape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.38, 1.06, 10, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      id === 'harry' ? bootMat : robeMat,
    );
    cape.position.set(0, 0.68, -0.05);
    cape.material.side = THREE.DoubleSide;
    bodyGroup.add(cape);
  }
  if (id === 'snape') {
    const batCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.2, 0.28, 12, 1, true, Math.PI * 0.55, Math.PI * 0.9),
      robeMat,
    );
    batCollar.position.set(0, 1.32, -0.03);
    batCollar.material.side = THREE.DoubleSide;
    bodyGroup.add(batCollar);
  } else if (id === 'dumbledore') {
    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.24, 14), accentMat);
    mantle.position.y = 1.15;
    bodyGroup.add(mantle);
  } else if (id === 'harry' || id === 'cedric' || id === 'ron') {
    const scarfHang = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.05), accentMat);
    scarfHang.position.set(-0.09, 0.98, 0.25);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 10), metalMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0.11, 1.05, 0.24);
    bodyGroup.add(scarfHang, badge);
  } else if (id === 'hagrid') {
    const moleskinTrim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.44), accentMat);
    moleskinTrim.position.set(0, 0.85, -0.02);
    const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.06), metalMat);
    beltBuckle.position.set(0, 0.84, 0.28);
    bodyGroup.add(moleskinTrim, beltBuckle);
  } else if (id === 'mcgonagall') {
    const tartanSash = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.52, 0.04), accentMat);
    tartanSash.position.set(0.06, 0.98, 0.24);
    tartanSash.rotation.z = -0.35;
    bodyGroup.add(tartanSash);
  } else if (id === 'pomfrey' || id === 'molly') {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.05), accentMat);
    apron.position.set(0, 0.68, 0.24);
    bodyGroup.add(apron);
  } else if (id === 'moody' || id === 'charlie' || id === 'bill') {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.54), bootMat);
    strap.position.y = 0.98;
    strap.rotation.z = 0.52;
    bodyGroup.add(strap);
  } else if (id === 'percy' || id === 'ginny' || id === 'cho' || id === 'fred' || id === 'george') {
    const scarfHang = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.05), accentMat);
    scarfHang.position.set(-0.08, 0.98, 0.25);
    bodyGroup.add(scarfHang);
  }

  // Arms & Sleeves
  const buildArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.29, 1.15, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 0.42, 10), robeMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.05, 10), accentMat);
    cuff.position.y = -0.39;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), skinMat);
    hand.position.y = -0.44;
    armGroup.add(sleeve, cuff, hand);
    return armGroup;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Character Signature Handheld Props + Glow Accents
  let propGlow: THREE.Mesh | undefined;
  if (id === 'dumbledore') {
    // Knotted Elder Wand
    const elderWand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.38, 8), parchmentMatFallback());
    elderWand.rotation.x = Math.PI / 2.4;
    elderWand.position.set(0, -0.44, 0.18);
    const wandTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.7 }),
    );
    wandTip.position.set(0, -0.38, 0.34);
    rightArm.add(elderWand, wandTip);
    propGlow = wandTip;
  } else if (id === 'mcgonagall') {
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.32, 8), woodMat);
    wand.rotation.x = Math.PI / 2.4;
    wand.position.set(0, -0.44, 0.15);
    rightArm.add(wand);
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.28), accentMat);
    ledger.position.set(0.02, -0.44, 0.14);
    leftArm.add(ledger);
  } else if (id === 'flitwick') {
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.32, 8), metalMat);
    wand.rotation.x = Math.PI / 2.4;
    wand.position.set(0, -0.44, 0.15);
    const charmOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85 }),
    );
    charmOrb.position.set(0, -0.32, 0.28);
    rightArm.add(wand, charmOrb);
    propGlow = charmOrb;
  } else if (id === 'hermione') {
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.3), accentMat);
    book.position.set(0, -0.44, 0.14);
    leftArm.add(book);
    const quill = new THREE.Mesh(
      new THREE.ConeGeometry(0.022, 0.24, 6),
      new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.5 }),
    );
    quill.rotation.x = Math.PI / 3;
    quill.position.set(0, -0.43, 0.14);
    rightArm.add(quill);
    // Golden Time-Turner pendant
    const timeTurner = new THREE.Mesh(
      new THREE.TorusGeometry(0.05, 0.012, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.75, metalness: 0.85, roughness: 0.2 }),
    );
    timeTurner.position.set(0, 1.03, 0.25);
    bodyGroup.add(timeTurner);
    propGlow = timeTurner;
  } else if (id === 'pince') {
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.28), accentMat);
    book.position.set(0, -0.44, 0.14);
    const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 14), metalMat);
    keyRing.position.set(0, -0.44, 0.16);
    leftArm.add(book);
    rightArm.add(keyRing);
  } else if (id === 'luna') {
    const quibbler = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.025, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.65 }),
    );
    quibbler.position.set(0, -0.44, 0.14);
    const quill = new THREE.Mesh(
      new THREE.ConeGeometry(0.02, 0.22, 6),
      new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.5 }),
    );
    quill.rotation.x = Math.PI / 3;
    quill.position.set(0, -0.43, 0.14);
    leftArm.add(quibbler);
    rightArm.add(quill);
  } else if (id === 'harry') {
    const slateMat = new THREE.MeshStandardMaterial({
      color: 0x0f1f2b,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.5,
    });
    const slate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.18), slateMat);
    slate.position.set(0, -0.42, 0.16);
    leftArm.add(slate);
    propGlow = slate;
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.3, 8), woodMat);
    wand.rotation.x = Math.PI / 2.6;
    wand.position.set(0, -0.44, 0.15);
    rightArm.add(wand);
  } else if (id === 'cedric') {
    const loupe = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 16), metalMat);
    loupe.position.set(0, -0.44, 0.16);
    rightArm.add(loupe);
    const checklist = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.02, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.8 }),
    );
    checklist.position.set(0, -0.44, 0.14);
    leftArm.add(checklist);
  } else if (id === 'snape') {
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.34, 8), bootMat);
    wand.rotation.x = Math.PI / 2.5;
    wand.position.set(0, -0.44, 0.16);
    const phial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.13, 8),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.65 }),
    );
    phial.position.set(0, -0.42, 0.13);
    rightArm.add(wand);
    leftArm.add(phial);
    propGlow = phial;
  } else if (id === 'pomfrey') {
    const phialMat = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: 0x10b981,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.1,
    });
    const phial = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 10), phialMat);
    phial.position.set(0, -0.42, 0.12);
    rightArm.add(phial);
    propGlow = phial;
  } else if (id === 'moody') {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 1.38, 8), woodMat);
    staff.position.set(0.04, -0.1, 0.16);
    const staffGlow = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 0),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 }),
    );
    staffGlow.position.set(0.04, 0.62, 0.16);
    rightArm.add(staff, staffGlow);
    propGlow = staffGlow;
  } else if (id === 'ron') {
    const chessKnight = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 6), metalMat);
    chessKnight.position.set(0, -0.4, 0.14);
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.3, 8), woodMat);
    wand.rotation.x = Math.PI / 2.5;
    wand.position.set(0, -0.44, 0.15);
    leftArm.add(chessKnight);
    rightArm.add(wand);
  } else if (id === 'neville') {
    const remembrall = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xfca5a5, emissive: 0xdc2626, emissiveIntensity: 0.7 }),
    );
    remembrall.position.set(0, -0.42, 0.14);
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.055, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 }),
    );
    pot.position.set(0, -0.42, 0.14);
    rightArm.add(remembrall);
    leftArm.add(pot);
    propGlow = remembrall;
  } else if (id === 'hagrid') {
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.9 }),
    );
    lantern.position.set(0, -0.5, 0.14);
    const pinkUmbrella = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.56, 8),
      new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.6 }),
    );
    pinkUmbrella.rotation.x = Math.PI / 2.6;
    pinkUmbrella.position.set(0, -0.44, 0.2);
    leftArm.add(lantern);
    rightArm.add(pinkUmbrella);
    propGlow = lantern;
  } else if (id === 'dobby') {
    const scroll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8),
      new THREE.MeshStandardMaterial({ color: 0xf4ecd8, emissive: 0xc9a45c, emissiveIntensity: 0.25, roughness: 0.8 }),
    );
    scroll.rotation.z = Math.PI / 2;
    scroll.position.set(0, -0.42, 0.14);
    leftArm.add(scroll);
    propGlow = scroll;
  } else if (id === 'kreacher') {
    const archiveKey = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 12), metalMat);
    archiveKey.position.set(0, -0.43, 0.15);
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.24), accentMat);
    ledger.position.set(0, -0.44, 0.14);
    rightArm.add(archiveKey);
    leftArm.add(ledger);
  } else if (id === 'fred' || id === 'george') {
    const sparkOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 0),
      new THREE.MeshStandardMaterial({
        color: id === 'fred' ? 0xfbbf24 : 0x38bdf8,
        emissive: id === 'fred' ? 0xd97706 : 0x0284c7,
        emissiveIntensity: 0.85,
      }),
    );
    sparkOrb.position.set(0, -0.4, 0.16);
    rightArm.add(sparkOrb);
    propGlow = sparkOrb;
  } else if (id === 'sprout') {
    const plantPot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.06, 0.13, 8),
      new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.7 }),
    );
    plantPot.position.set(0, -0.42, 0.15);
    leftArm.add(plantPot);
  } else if (id === 'arthur' || id === 'bill' || id === 'percy' || id === 'cho' || id === 'ginny') {
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.25), accentMat);
    ledger.position.set(0, -0.44, 0.14);
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.3, 8), woodMat);
    wand.rotation.x = Math.PI / 2.5;
    wand.position.set(0, -0.44, 0.15);
    leftArm.add(ledger);
    rightArm.add(wand);
  } else if (id === 'lupin' || id === 'tonks' || id === 'molly' || id === 'charlie') {
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.32, 8), woodMat);
    wand.rotation.x = Math.PI / 2.5;
    wand.position.set(0, -0.44, 0.15);
    rightArm.add(wand);
  }

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.44, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 14), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const eyeMat = new THREE.MeshBasicMaterial({ color: id === 'dobby' ? 0x10b981 : 0x15181e });
  const eyeRadius = id === 'dobby' ? 0.038 : 0.022;
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius, 8, 8), eyeMat);
  leftEye.position.set(-0.065, 0.02, 0.168);

  let magicEye: THREE.Mesh | undefined;
  const rightEye = new THREE.Mesh(
    new THREE.SphereGeometry(id === 'moody' ? 0.036 : eyeRadius, 8, 8),
    id === 'moody' ? new THREE.MeshBasicMaterial({ color: 0x38bdf8 }) : eyeMat,
  );
  rightEye.position.set(0.065, 0.02, 0.168);
  if (id === 'moody') {
    const eyeStrap = new THREE.Mesh(new THREE.TorusGeometry(0.194, 0.012, 6, 20), bootMat);
    eyeStrap.rotation.x = Math.PI / 2;
    eyeStrap.position.y = 0.025;
    headGroup.add(eyeStrap);
    magicEye = rightEye;
  }
  headGroup.add(leftEye, rightEye);

  // Lore-Accurate Headwear, Hair & Glasses
  if (id === 'dumbledore') {
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.48, 10), hairMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.24, 0.11);
    const moustache = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.06), hairMat);
    moustache.position.set(0, -0.04, 0.18);
    const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.36, 12), hairMat);
    backHair.position.set(0, -0.08, -0.05);
    const specL = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 6, 12), metalMat);
    specL.position.set(-0.065, 0.015, 0.185);
    const specR = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 6, 12), metalMat);
    specR.position.set(0.065, 0.015, 0.185);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 16), robeMat);
    hatBrim.position.y = 0.15;
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.18, 0.05, 14), accentMat);
    hatBand.position.y = 0.18;
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 14), robeMat);
    hatCone.position.set(0, 0.36, -0.02);
    hatCone.rotation.x = -0.14;
    headGroup.add(beard, moustache, backHair, specL, specR, hatBrim, hatBand, hatCone);
  } else if (id === 'mcgonagall' || id === 'pince') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), hairMat);
    bun.position.set(0, 0.03, -0.2);
    const specL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.012), metalMat);
    specL.position.set(-0.065, 0.02, 0.188);
    const specR = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.012), metalMat);
    specR.position.set(0.065, 0.02, 0.188);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 16), robeMat);
    hatBrim.position.y = 0.16;
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 14), robeMat);
    hatCone.position.y = 0.38;
    headGroup.add(hairCap, bun, specL, specR, hatBrim, hatCone);
  } else if (id === 'hermione') {
    const crownHair = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), hairMat);
    crownHair.position.set(0, 0.04, -0.04);
    const leftCurl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), hairMat);
    leftCurl.position.set(-0.16, -0.07, -0.04);
    const rightCurl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), hairMat);
    rightCurl.position.set(0.16, -0.07, -0.04);
    const backCurl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), hairMat);
    backCurl.position.set(0, -0.1, -0.13);
    headGroup.add(crownHair, leftCurl, rightCurl, backCurl);
  } else if (id === 'harry') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.position.set(0, 0.03, -0.02);
    // Spiky messy hair tufts
    [-0.08, 0, 0.09].forEach((hx, i) => {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 5), hairMat);
      tuft.position.set(hx, 0.21, 0.02 + (i % 2) * 0.04);
      tuft.rotation.z = -hx * 2.2;
      headGroup.add(tuft);
    });
    const scar = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.045, 0.01),
      new THREE.MeshBasicMaterial({ color: 0xb91c1c }),
    );
    scar.position.set(0.045, 0.1, 0.175);
    scar.rotation.z = 0.25;
    const specL = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14), metalMat);
    specL.position.set(-0.065, 0.02, 0.185);
    const specR = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14), metalMat);
    specR.position.set(0.065, 0.02, 0.185);
    headGroup.add(hairCap, scar, specL, specR);
  } else if (id === 'snape') {
    const lCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.18), hairMat);
    lCurtain.position.set(-0.16, -0.04, 0);
    const rCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.18), hairMat);
    rCurtain.position.set(0.16, -0.04, 0);
    const topHair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hairMat);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 6), skinMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, -0.01, 0.2);
    headGroup.add(lCurtain, rCurtain, topHair, nose);
  } else if (id === 'luna') {
    const longHair = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.48, 12), hairMat);
    longHair.position.set(0, -0.07, -0.05);
    // Colorful Star Spectrespecs
    const specL = new THREE.Mesh(
      new THREE.TorusGeometry(0.05, 0.012, 6, 12),
      new THREE.MeshBasicMaterial({ color: 0xec4899 }),
    );
    specL.position.set(-0.065, 0.02, 0.185);
    const specR = new THREE.Mesh(
      new THREE.TorusGeometry(0.05, 0.012, 6, 12),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    specR.position.set(0.065, 0.02, 0.185);
    // Radish earrings
    const radL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    radL.position.set(-0.2, -0.08, 0.02);
    const radR = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    radR.position.set(0.2, -0.08, 0.02);
    headGroup.add(longHair, specL, specR, radL, radR);
  } else if (id === 'flitwick') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hairCap.position.set(0, 0.035, -0.02);
    const walrusMoustache = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.05), hairMat);
    walrusMoustache.position.set(0, -0.045, 0.185);
    headGroup.add(hairCap, walrusMoustache);
  } else if (id === 'dobby' || id === 'kreacher') {
    const earGeo = new THREE.ConeGeometry(0.065, 0.28, 6);
    const earL = new THREE.Mesh(earGeo, skinMat);
    earL.rotation.z = Math.PI / 2.15;
    earL.position.set(-0.26, 0.02, 0);
    const earR = new THREE.Mesh(earGeo, skinMat);
    earR.rotation.z = -Math.PI / 2.15;
    earR.position.set(0.26, 0.02, 0);
    headGroup.add(earL, earR);
    if (id === 'kreacher') {
      const tuftL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), hairMat);
      tuftL.position.set(-0.18, 0.07, -0.02);
      const tuftR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), hairMat);
      tuftR.position.set(0.18, 0.07, -0.02);
      headGroup.add(tuftL, tuftR);
    }
  } else if (id === 'sprout') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.035, 14), robeMat);
    hatBrim.position.y = 0.15;
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.22, 12), accentMat);
    hatCrown.position.y = 0.27;
    headGroup.add(hairCap, hatBrim, hatCrown);
  } else if (id === 'tonks') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    hairCap.position.set(0, 0.03, -0.02);
    [-0.08, 0, 0.08].forEach((hx, i) => {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.15, 5), hairMat);
      spike.position.set(hx, 0.22, 0.01 + (i % 2) * 0.04);
      spike.rotation.z = -hx * 2.1;
      headGroup.add(spike);
    });
    headGroup.add(hairCap);
  } else if (id === 'ginny' || id === 'cho' || id === 'bill') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    const longBack = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.42, 10), hairMat);
    longBack.position.set(0, -0.08, -0.06);
    headGroup.add(hairCap, longBack);
  } else if (id === 'arthur' || id === 'percy') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
    const specL = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.007, 6, 12), metalMat);
    specL.position.set(-0.065, 0.02, 0.185);
    const specR = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.007, 6, 12), metalMat);
    specR.position.set(0.065, 0.02, 0.185);
    headGroup.add(hairCap, specL, specR);
  } else if (id === 'pomfrey' || id === 'molly') {
    if (id === 'pomfrey') {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.14, 12), accentMat);
      cap.position.set(0, 0.17, -0.01);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.03), accentMat);
      wingL.position.set(-0.2, 0.17, -0.02);
      wingL.rotation.z = 0.25;
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.03), accentMat);
      wingR.position.set(0.2, 0.17, -0.02);
      wingR.rotation.z = -0.25;
      headGroup.add(cap, wingL, wingR);
    } else {
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), hairMat);
      bun.position.set(0, 0.02, -0.2);
      headGroup.add(hairCap, bun);
    }
  } else if (id === 'hagrid') {
    const bushyBeard = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), hairMat);
    bushyBeard.scale.set(1.05, 1.35, 0.92);
    bushyBeard.position.set(0, -0.14, 0.06);
    const wildHair = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), hairMat);
    wildHair.position.set(0, 0.05, -0.05);
    headGroup.add(bushyBeard, wildHair);
  } else if (id === 'ron' || id === 'fred' || id === 'george' || id === 'charlie') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.position.set(0, 0.03, -0.02);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.14), hairMat);
    sideL.position.set(-0.17, -0.02, -0.01);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.14), hairMat);
    sideR.position.set(0.17, -0.02, -0.01);
    headGroup.add(hairCap, sideL, sideR);
  } else {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hairCap.position.set(0, 0.035, -0.02);
    headGroup.add(hairCap);
  }

  const statusMat = new THREE.MeshStandardMaterial({
    color: STATE_COLOR[initialState],
    emissive: STATE_COLOR[initialState],
    emissiveIntensity: 0.8,
    roughness: 0.3,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });
  const statusRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 24), statusMat);
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.y = 2.08 * heightScale;
  root.add(statusRing);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 2.2 * heightScale, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 1.1 * heightScale;
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'character', characterId: id };
  root.add(hitProxy);

  const stations = CHARACTER_STATIONS[id];
  const startNodeId =
    initialState === 'working' || initialState === 'busy'
      ? stations.workNode
      : initialState === 'waiting_for_approval'
        ? stations.waitNode
        : initialState === 'error' || initialState === 'offline'
          ? stations.errorNode
          : stations.idleNode;
  const startNode = WAYPOINT_GRAPH[startNodeId === 'restricted_vault' ? 'restricted_gate' : startNodeId];
  const startPos = new THREE.Vector3(...startNode.pos);
  root.position.copy(startPos);

  return {
    id,
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    statusRing,
    statusMat,
    priorityAuraMesh,
    priorityAuraMat,
    priorityRingMesh,
    priorityRingMat,
    priorityLevel: initialPriority,
    priorityColorTarget: new THREE.Color(initPriorityMeta.threeHex),
    priorityOpacityTarget: initPriorityMeta.baseOpacity,
    propGlow,
    magicEye,
    hitProxy,
    currentPos: startPos.clone(),
    targetPath: [],
    pathIndex: 0,
    facingYaw: 0,
    targetYaw: null,
    visualState: initialState,
    walkPhase: Math.random() * Math.PI * 2,
    customGoalNode: null,
    isTransitioningRooms: false,
    trailColor: TRAIL_COLOR[id],
    trailAccumulator: 0,
  };
}

export function setCharacterPriority(rig: CharacterRig, level: AgentPriorityLevel) {
  rig.priorityLevel = level;
  const meta = PRIORITY_META[level];
  rig.priorityColorTarget.setHex(meta.threeHex);
  rig.priorityOpacityTarget = meta.baseOpacity;
  if (meta.baseOpacity > 0.01) {
    rig.priorityAuraMesh.visible = true;
    rig.priorityRingMesh.visible = true;
  }
}

export function disposeCharacterRig(rig: CharacterRig) {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  rig.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
        seenGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (m && !seenMats.has(m)) {
          seenMats.add(m);
          m.dispose();
        }
      });
    }
  });
}

function parchmentMatFallback() {
  return new THREE.MeshStandardMaterial({ color: 0xd9cbb0, roughness: 0.7 });
}

export function setCharacterTargetState(rig: CharacterRig, nextState: AgentVisualState, overrideNode?: string) {
  rig.visualState = nextState;
  const col = STATE_COLOR[nextState];
  rig.statusMat.color.setHex(col);
  rig.statusMat.emissive.setHex(col);

  const stations = CHARACTER_STATIONS[rig.id];
  const goalId =
    overrideNode ??
    (nextState === 'working' || nextState === 'busy'
      ? stations.workNode
      : nextState === 'waiting_for_approval'
        ? stations.waitNode
        : nextState === 'error' || nextState === 'offline'
          ? stations.errorNode
          : stations.idleNode);

  const startId = getClosestWaypoint(rig.currentPos);
  const path = findWaypointPath(startId, goalId === 'restricted_vault' ? 'restricted_gate' : goalId);
  const pathRooms = new Set(
    path.map((nodeId) => WAYPOINT_GRAPH[nodeId]?.room).filter(Boolean),
  );
  const crossesRooms =
    path.length > 1 && (pathRooms.has('corridor') || pathRooms.size > 1);

  rig.navigation?.release(rig.currentPos);
  rig.detour = undefined;
  rig.retryAt = 0;
  // The graph authorizes the destination. Let A* choose the physical doors
  // instead of forcing both directions of traffic through one corridor center.
  rig.targetPath = path.slice(-1);
  rig.pathIndex = 0;
  rig.customGoalNode = overrideNode ?? null;
  rig.isTransitioningRooms = crossesRooms;
  if (!crossesRooms) {
    rig.trailAccumulator = 0;
  }
}

export function updateCharacterRig(
  rig: CharacterRig,
  dt: number,
  elapsed: number,
  reducedMotion: boolean,
  speedMultiplier: number,
) {
  const effectiveDt = dt * speedMultiplier;
  let isWalking = false;

  if (!reducedMotion && effectiveDt > 0 && rig.pathIndex < rig.targetPath.length &&
      elapsed >= (rig.retryAt ?? 0) && rig.navigation) {
    const node = WAYPOINT_GRAPH[rig.targetPath[rig.pathIndex]];
    const peers = rig.peers ?? [];
    const goal = new THREE.Vector3(...node.pos);
    rig.detour ??= rig.navigation.plan(rig.currentPos, goal, peers);
    const next = rig.detour[0];
    if (next) {
      _dir.subVectors(next, rig.currentPos);
      if (advanceWalker(rig, next, peers, 2.65 * effectiveDt)) {
        isWalking = true;
        if (rig.currentPos.distanceToSquared(next) < 1e-8) rig.detour.shift();
        const moveYaw = Math.atan2(_dir.x, _dir.z);
        const diff = moveYaw - rig.facingYaw;
        rig.facingYaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-10 * effectiveDt));
        rig.targetYaw = null;
      } else {
        rig.detour = undefined;
        rig.navigation.release(rig.currentPos);
        rig.retryAt = elapsed + .35;
      }
    } else {
      const stop = rig.navigation.nearest(goal, peers);
      rig.detour = undefined;
      if (stop && (rig.currentPos.distanceToSquared(stop) < .01 || (rig.currentPos.distanceToSquared(stop)<2.25 && peers.some(p=>p.distanceToSquared(stop)<4)))) {
        rig.pathIndex++;
        if (rig.pathIndex === rig.targetPath.length && node.lookAt) {
          rig.targetYaw = Math.atan2(node.lookAt[0] - stop.x, node.lookAt[2] - stop.z);
        }
      } else {
        // Wait for a moving obstruction. Never snap across an unreachable wall.
        rig.retryAt = elapsed + 1;
      }
    }
  }
  if (rig.pathIndex >= rig.targetPath.length) {
    rig.isTransitioningRooms = false;
    rig.trailAccumulator = 0;
  }

  if (!isWalking && rig.targetYaw !== null) {
    let diff = rig.targetYaw - rig.facingYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    rig.facingYaw += diff * (1 - Math.exp(-8 * effectiveDt));
  }

  rig.root.position.copy(rig.currentPos);
  rig.root.rotation.y = rig.facingYaw;

  const pMeta = PRIORITY_META[rig.priorityLevel];
  const colorBlend = reducedMotion ? 1 : 1 - Math.exp(-7 * Math.max(0.001, dt));
  rig.priorityAuraMat.color.lerp(rig.priorityColorTarget, colorBlend);
  rig.priorityRingMat.color.copy(rig.priorityAuraMat.color);

  if (reducedMotion) {
    rig.priorityAuraMat.opacity = rig.priorityOpacityTarget;
    rig.priorityRingMat.opacity = rig.priorityOpacityTarget * 0.9;
    rig.priorityAuraMesh.scale.setScalar(1);
    rig.priorityRingMesh.scale.setScalar(1);
    const showAura = rig.priorityOpacityTarget > 0.01;
    rig.priorityAuraMesh.visible = showAura;
    rig.priorityRingMesh.visible = showAura;

    rig.bodyGroup.position.y = 0;
    rig.bodyGroup.rotation.x = 0;
    rig.leftArm.rotation.x = 0;
    rig.rightArm.rotation.x = 0;
    rig.rightArm.rotation.z = 0;
    rig.leftFoot.position.z = 0.04;
    rig.rightFoot.position.z = 0.04;
    rig.headGroup.rotation.x = 0;
    rig.headGroup.rotation.y = 0;
    rig.statusRing.scale.setScalar(1);
    return;
  }

  const pulseWave =
    pMeta.pulseSpeed > 0 ? Math.sin(elapsed * pMeta.pulseSpeed + rig.walkPhase) : 0;
  const targetAuraOpacity =
    rig.priorityOpacityTarget > 0.01
      ? Math.max(0.08, rig.priorityOpacityTarget + pulseWave * 0.14)
      : 0;
  rig.priorityAuraMat.opacity = THREE.MathUtils.damp(
    rig.priorityAuraMat.opacity,
    targetAuraOpacity,
    8,
    dt,
  );
  rig.priorityRingMat.opacity = THREE.MathUtils.damp(
    rig.priorityRingMat.opacity,
    targetAuraOpacity > 0.02 ? Math.min(0.95, targetAuraOpacity * 1.15) : 0,
    8,
    dt,
  );
  const auraScale =
    rig.priorityOpacityTarget > 0.01
      ? (rig.priorityLevel === 'critical' ? 1.08 : 1.0) + pulseWave * 0.075
      : 1.0;
  rig.priorityAuraMesh.scale.setScalar(auraScale);
  rig.priorityRingMesh.scale.setScalar(1 + pulseWave * 0.055);
  const auraVisible = rig.priorityAuraMat.opacity > 0.01 || rig.priorityOpacityTarget > 0.01;
  rig.priorityAuraMesh.visible = auraVisible;
  rig.priorityRingMesh.visible = auraVisible;

  if (rig.magicEye) {
    rig.magicEye.position.x = 0.065 + Math.sin(elapsed * 4.5) * 0.012;
    rig.magicEye.position.y = 0.02 + Math.cos(elapsed * 3.1) * 0.008;
  }

  if (isWalking) {
    rig.walkPhase += effectiveDt * 9.5;
    const swing = Math.sin(rig.walkPhase);
    rig.bodyGroup.position.y = Math.abs(Math.cos(rig.walkPhase)) * 0.055;
    rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 0.05, 8, effectiveDt);
    rig.leftArm.rotation.x = swing * 0.55;
    rig.rightArm.rotation.x = -swing * 0.55;
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 8, effectiveDt);
    rig.leftFoot.position.z = 0.04 - swing * 0.14;
    rig.rightFoot.position.z = 0.04 + swing * 0.14;
    rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, 0, 8, effectiveDt);
    rig.headGroup.rotation.y = Math.sin(rig.walkPhase * 0.5) * 0.06;
  } else {
    rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, 0, 10, effectiveDt);
    rig.leftFoot.position.z = THREE.MathUtils.damp(rig.leftFoot.position.z, 0.04, 10, effectiveDt);
    rig.rightFoot.position.z = THREE.MathUtils.damp(rig.rightFoot.position.z, 0.04, 10, effectiveDt);

    if (rig.visualState === 'working' || rig.visualState === 'busy') {
      const pace = rig.visualState === 'busy' ? 6.4 : 5.2;
      rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 0.06, 8, effectiveDt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.62, 10, effectiveDt);
      rig.rightArm.rotation.x = -0.68 + Math.sin(elapsed * pace + rig.walkPhase) * 0.18;
      rig.rightArm.rotation.z = Math.sin(elapsed * 3.1 + rig.walkPhase) * 0.08;
      rig.headGroup.rotation.x = 0.14 + Math.sin(elapsed * 1.9) * 0.03;
      rig.headGroup.rotation.y = Math.sin(elapsed * 1.1 + rig.walkPhase) * 0.12;
      if (rig.propGlow) {
        const mat = rig.propGlow.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0.6 + Math.sin(elapsed * 4.5) * 0.25;
      }
      rig.statusRing.scale.setScalar(1 + Math.sin(elapsed * (rig.visualState === 'busy' ? 4.2 : 3.0)) * 0.045);
    } else if (rig.visualState === 'waiting_for_approval') {
      rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 0, 8, effectiveDt);
      rig.leftArm.rotation.x = -0.32;
      rig.rightArm.rotation.x = -1.12 + Math.sin(elapsed * 2.4) * 0.1;
      rig.rightArm.rotation.z = 0.12;
      rig.headGroup.rotation.x = -0.05;
      rig.headGroup.rotation.y = Math.sin(elapsed * 0.95) * 0.24;
      rig.statusRing.scale.setScalar(1 + Math.sin(elapsed * 4.2) * 0.08);
    } else if (rig.visualState === 'handing_off') {
      rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 0.08, 8, effectiveDt);
      rig.leftArm.rotation.x = -0.82 + Math.sin(elapsed * 5) * 0.08;
      rig.rightArm.rotation.x = -1.05 + Math.sin(elapsed * 6.5) * 0.22;
      rig.rightArm.rotation.z = -0.18 + Math.cos(elapsed * 4.5) * 0.1;
      rig.headGroup.rotation.x = -0.04;
      rig.headGroup.rotation.y = Math.sin(elapsed * 2.0) * 0.14;
      rig.statusRing.scale.setScalar(1 + Math.sin(elapsed * 5.0) * 0.1);
    } else if (rig.visualState === 'error') {
      rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 0.14, 6, effectiveDt);
      rig.leftArm.rotation.x = -0.18;
      rig.rightArm.rotation.x = -0.18;
      rig.rightArm.rotation.z = 0;
      rig.headGroup.rotation.x = 0.28 + Math.sin(elapsed * 1.4) * 0.05;
      rig.headGroup.rotation.y = Math.sin(elapsed * 0.7) * 0.08;
      rig.statusRing.scale.setScalar(1 + Math.sin(elapsed * 6.0) * 0.09);
    } else if (rig.visualState === 'offline') {
      rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 0.04, 6, effectiveDt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 6, effectiveDt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, 0, 6, effectiveDt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 6, effectiveDt);
      rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, 0.18, 6, effectiveDt);
      rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, 0, 6, effectiveDt);
      rig.statusRing.scale.setScalar(0.88);
    } else {
      rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 0, 8, effectiveDt);
      rig.leftArm.rotation.x = Math.sin(elapsed * 1.5 + rig.walkPhase) * 0.06;
      rig.rightArm.rotation.x = -Math.sin(elapsed * 1.5 + rig.walkPhase) * 0.06;
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 8, effectiveDt);
      rig.headGroup.rotation.x = Math.sin(elapsed * 0.8) * 0.04;
      rig.headGroup.rotation.y = Math.sin(elapsed * 0.55 + rig.walkPhase) * 0.22;
      rig.statusRing.scale.setScalar(1);
    }
  }
}

export function createHedwigRig(homePos: THREE.Vector3): HedwigRig {
  const root = new THREE.Group();
  root.position.copy(homePos);

  const featherMat = new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.75, metalness: 0.04 });
  const fleckMat = new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.8 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.35, roughness: 0.3 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), featherMat);
  body.scale.set(0.9, 1.3, 0.95);
  body.castShadow = true;
  const tailFan = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 6), featherMat);
  tailFan.rotation.x = -Math.PI / 1.4;
  tailFan.position.set(0, -0.18, -0.14);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), featherMat);
  head.position.set(0, 0.24, 0.04);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 6), fleckMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.23, 0.17);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), amberMat);
  eyeL.position.set(-0.05, 0.26, 0.14);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), amberMat);
  eyeR.position.set(0.05, 0.26, 0.14);

  const leftWing = new THREE.Group();
  leftWing.position.set(-0.14, 0.08, 0);
  const lwMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.18), featherMat);
  lwMesh.position.x = -0.15;
  const lwTip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.032, 0.16), fleckMat);
  lwTip.position.x = -0.28;
  leftWing.add(lwMesh, lwTip);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.14, 0.08, 0);
  const rwMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.18), featherMat);
  rwMesh.position.x = 0.15;
  const rwTip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.032, 0.16), fleckMat);
  rwTip.position.x = 0.28;
  rightWing.add(rwMesh, rwTip);

  const envelope = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.022, 0.16),
    new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.7 }),
  );
  const waxSeal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.028, 8),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 }),
  );
  envelope.add(waxSeal);
  envelope.position.set(0, -0.18, 0.08);
  envelope.visible = false;

  const hitProxy = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.layers.set(1);
  hitProxy.userData = {
    kind: 'prop',
    propId: 'hedwig_owl',
    label: 'Hedwig · Notification Owl',
    roomId: 'headmaster_office',
  };

  root.add(body, tailFan, head, beak, eyeL, eyeR, leftWing, rightWing, envelope, hitProxy);

  return {
    root,
    leftWing,
    rightWing,
    envelope,
    hitProxy,
    isDelivering: false,
    progress: 0,
    fromPos: homePos.clone(),
    toPos: homePos.clone(),
    homePos: homePos.clone(),
  };
}
