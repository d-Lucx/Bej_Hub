import * as THREE from 'three';

export interface CastleDecorPalette {
  wallMat: THREE.MeshStandardMaterial;
  pillarMat: THREE.MeshStandardMaterial;
  trimStoneMat: THREE.MeshStandardMaterial;
  marbleMat: THREE.MeshStandardMaterial;
  oakMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  silverMat: THREE.MeshStandardMaterial;
  ironMat: THREE.MeshStandardMaterial;
  parchmentMat: THREE.MeshStandardMaterial;
  stainedGlassMat: THREE.MeshStandardMaterial;
  sconceGlowMat: THREE.MeshBasicMaterial;
}

export function withTangents<T extends THREE.BufferGeometry>(geo: T): T {
  if (geo.index && geo.attributes.uv && geo.attributes.normal) {
    geo.computeTangents();
  }
  return geo;
}

/**
 * Multi-part Gothic pointed lancet window bay with carved stone mullions & leaded glass.
 */
export function buildGothicWindow(
  pal: CastleDecorPalette,
  opts: {
    width?: number;
    height?: number;
    glassMat?: THREE.Material;
    emissiveHex?: number;
  } = {},
): THREE.Group {
  const w = opts.width ?? 1.4;
  const h = opts.height ?? 2.6;
  const g = new THREE.Group();

  const frameThick = 0.14;
  const sill = new THREE.Mesh(withTangents(new THREE.BoxGeometry(w + 0.36, 0.16, 0.34)), pal.pillarMat);
  sill.position.y = 0.08;
  g.add(sill);

  [-1, 1].forEach((side) => {
    const jamb = new THREE.Mesh(
      withTangents(new THREE.BoxGeometry(frameThick, h, 0.24)),
      pal.pillarMat,
    );
    jamb.position.set(side * (w * 0.5 + frameThick * 0.4), h * 0.5 + 0.12, 0);
    g.add(jamb);
  });

  const archPeak = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.5 + frameThick * 0.7, w * 0.5 + frameThick * 0.7, 0.24, 14, 1, false, 0, Math.PI),
    pal.pillarMat,
  );
  archPeak.rotation.x = Math.PI / 2;
  archPeak.rotation.z = Math.PI / 2;
  archPeak.position.set(0, h + 0.12, 0);
  g.add(archPeak);

  const glassMat =
    opts.glassMat ??
    (opts.emissiveHex !== undefined
      ? new THREE.MeshStandardMaterial({
          color: opts.emissiveHex,
          emissive: opts.emissiveHex,
          emissiveIntensity: 0.45,
          roughness: 0.2,
          metalness: 0.15,
        })
      : pal.stainedGlassMat);

  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), glassMat);
  pane.position.set(0, h * 0.5 + 0.12, 0);
  g.add(pane);

  const archGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.46, w * 0.46, 0.09, 12, 1, false, 0, Math.PI),
    glassMat,
  );
  archGlass.rotation.x = Math.PI / 2;
  archGlass.rotation.z = Math.PI / 2;
  archGlass.position.set(0, h + 0.12, 0);
  g.add(archGlass);

  // Stone mullions
  const vMullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, h + 0.25, 0.12), pal.pillarMat);
  vMullion.position.set(0, h * 0.5 + 0.16, 0);
  const hMullion1 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.12), pal.pillarMat);
  hMullion1.position.set(0, h * 0.38 + 0.12, 0);
  const hMullion2 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.12), pal.pillarMat);
  hMullion2.position.set(0, h * 0.72 + 0.12, 0);
  g.add(vMullion, hMullion1, hMullion2);

  return g;
}

/**
 * Multi-part Hogwarts stone hearth fireplace with carved mantel, iron grate, logs & glowing fire.
 */
export function buildStoneHearth(
  pal: CastleDecorPalette,
  opts: {
    width?: number;
    height?: number;
    flameColor?: number;
    crestColor?: number;
    includeCandles?: boolean;
  } = {},
): { group: THREE.Group; flame: THREE.Mesh } {
  const w = opts.width ?? 2.1;
  const h = opts.height ?? 1.9;
  const flameCol = opts.flameColor ?? 0xf97316;
  const g = new THREE.Group();

  const plinth = new THREE.Mesh(withTangents(new THREE.BoxGeometry(w + 0.3, 0.14, 0.85)), pal.trimStoneMat);
  plinth.position.set(0, 0.07, 0.08);
  g.add(plinth);

  [-1, 1].forEach((side) => {
    const pillar = new THREE.Mesh(
      withTangents(new THREE.BoxGeometry(0.42, h * 0.68, 0.62)),
      pal.trimStoneMat,
    );
    pillar.position.set(side * (w * 0.5 - 0.22), h * 0.34 + 0.12, 0);
    g.add(pillar);
  });

  const backWall = new THREE.Mesh(
    withTangents(new THREE.BoxGeometry(w - 0.4, h * 0.72, 0.22)),
    pal.wallMat,
  );
  backWall.position.set(0, h * 0.36 + 0.12, -0.2);
  g.add(backWall);

  const fireboxDark = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.86, h * 0.48, 0.28),
    pal.ironMat,
  );
  fireboxDark.position.set(0, h * 0.25 + 0.12, -0.05);
  g.add(fireboxDark);

  const mantel = new THREE.Mesh(withTangents(new THREE.BoxGeometry(w + 0.28, 0.22, 0.74)), pal.pillarMat);
  mantel.position.set(0, h * 0.72 + 0.12, 0.03);
  const overmantel = new THREE.Mesh(withTangents(new THREE.BoxGeometry(w * 0.82, h * 0.32, 0.42)), pal.trimStoneMat);
  overmantel.position.set(0, h * 0.92 + 0.12, -0.08);
  g.add(mantel, overmantel);

  const crest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12),
    opts.crestColor !== undefined
      ? new THREE.MeshStandardMaterial({ color: opts.crestColor, metalness: 0.75, roughness: 0.28 })
      : pal.brassMat,
  );
  crest.rotation.x = Math.PI / 2;
  crest.position.set(0, h * 0.92 + 0.12, 0.15);
  g.add(crest);

  // Logs & embers
  [-0.22, 0.22].forEach((lx, i) => {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.72, 8), pal.oakMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i === 0 ? 1 : -1) * 0.25;
    log.position.set(lx * 0.4, 0.24, 0.08);
    g.add(log);
  });

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.65, 8),
    new THREE.MeshBasicMaterial({ color: flameCol }),
  );
  flame.position.set(0, 0.52, 0.1);
  g.add(flame);

  if (opts.includeCandles) {
    [-w * 0.38, w * 0.38].forEach((cx) => {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.26, 8), pal.brassMat);
      stick.position.set(cx, h * 0.72 + 0.36, 0.18);
      const glow = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 6), pal.sconceGlowMat);
      glow.position.set(cx, h * 0.72 + 0.54, 0.18);
      g.add(stick, glow);
    });
  }

  return { group: g, flame };
}

/**
 * Multi-part brass candelabra (base, turned stem, curved arms, 3 wax tapers + glowing flames).
 */
export function buildBrassCandelabra(pal: CastleDecorPalette, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 0.08, 10), pal.brassMat);
  base.position.y = 0.04;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.28, 8), pal.brassMat);
  stem.position.y = 0.22;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 0.028), pal.brassMat);
  cross.position.y = 0.34;
  g.add(base, stem, cross);

  const waxMat = new THREE.MeshStandardMaterial({ color: 0xf7eed7, roughness: 0.75 });
  [-0.12, 0, 0.12].forEach((cx, i) => {
    const cy = i === 1 ? 0.39 : 0.36;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.02, 0.04, 8), pal.brassMat);
    cup.position.set(cx, cy, 0);
    const taper = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.15, 8), waxMat);
    taper.position.set(cx, cy + 0.09, 0);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.075, 6), pal.sconceGlowMat);
    flame.position.set(cx, cy + 0.2, 0);
    g.add(cup, taper, flame);
  });

  g.scale.setScalar(scale);
  return g;
}

/**
 * Catenary velvet rope barrier between two brass stanchion posts (Trophy Room / Restricted Section).
 */
export function buildVelvetStanchions(
  pal: CastleDecorPalette,
  p1: [number, number, number],
  p2: [number, number, number],
  ropeColor = 0x7f1d1d,
): THREE.Group {
  const g = new THREE.Group();
  [p1, p2].forEach((p) => {
    const postBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.06, 12), pal.brassMat);
    postBase.position.set(p[0], p[1] + 0.03, p[2]);
    const postShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.85, 10), pal.brassMat);
    postShaft.position.set(p[0], p[1] + 0.45, p[2]);
    const postFinial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), pal.brassMat);
    postFinial.position.set(p[0], p[1] + 0.91, p[2]);
    g.add(postBase, postShaft, postFinial);
  });

  const v1 = new THREE.Vector3(p1[0], p1[1] + 0.78, p1[2]);
  const v2 = new THREE.Vector3(p2[0], p2[1] + 0.78, p2[2]);
  const mid = v1.clone().lerp(v2, 0.5);
  mid.y -= 0.18;
  const curve = new THREE.QuadraticBezierCurve3(v1, mid, v2);
  const rope = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 14, 0.028, 8, false),
    new THREE.MeshStandardMaterial({ color: ropeColor, roughness: 0.82, metalness: 0.08 }),
  );
  g.add(rope);
  return g;
}

/**
 * Tufted upholstered Hogwarts common room armchair (squashy leather or velvet).
 */
export function buildArmchair(
  pal: CastleDecorPalette,
  fabricColor: number,
  trimColor?: number,
): THREE.Group {
  const g = new THREE.Group();
  const fabricMat = new THREE.MeshStandardMaterial({ color: fabricColor, roughness: 0.82, metalness: 0.06 });
  const cushionMat =
    trimColor !== undefined
      ? new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.8, metalness: 0.08 })
      : fabricMat;

  const base = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.76, 0.24, 0.72)), fabricMat);
  base.position.y = 0.18;
  const cushion = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.56, 0.14, 0.56)), cushionMat);
  cushion.position.set(0, 0.34, 0.04);
  const back = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.76, 0.64, 0.18)), fabricMat);
  back.position.set(0, 0.52, -0.27);
  back.rotation.x = -0.1;
  g.add(base, cushion, back);

  [-0.32, 0.32].forEach((ax) => {
    const arm = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.14, 0.36, 0.68)), fabricMat);
    arm.position.set(ax, 0.38, -0.01);
    const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.1, 6), pal.oakMat);
    legF.position.set(ax * 0.85, 0.05, 0.26);
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.1, 6), pal.oakMat);
    legB.position.set(ax * 0.85, 0.05, -0.26);
    g.add(arm, legF, legB);
  });

  return g;
}

/**
 * Multi-part carved oak Gothic bookcase filled with varied colored leather volumes.
 */
export function buildCarvedBookcase(
  pal: CastleDecorPalette,
  opts: {
    width?: number;
    height?: number;
    depth?: number;
    chained?: boolean;
  } = {},
): THREE.Group {
  const w = opts.width ?? 2.1;
  const h = opts.height ?? 3.1;
  const d = opts.depth ?? 0.52;
  const g = new THREE.Group();

  const back = new THREE.Mesh(withTangents(new THREE.BoxGeometry(w, h, 0.08)), pal.oakMat);
  back.position.set(0, h * 0.5, -d * 0.42);
  const crown = new THREE.Mesh(withTangents(new THREE.BoxGeometry(w + 0.16, 0.18, d + 0.1)), pal.oakMat);
  crown.position.set(0, h + 0.04, 0);
  const plinth = new THREE.Mesh(withTangents(new THREE.BoxGeometry(w + 0.1, 0.16, d + 0.06)), pal.oakMat);
  plinth.position.set(0, 0.08, 0);
  g.add(back, crown, plinth);

  [-w * 0.48, w * 0.48].forEach((sx) => {
    const stile = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.1, h, d)), pal.oakMat);
    stile.position.set(sx, h * 0.5, 0);
    g.add(stile);
  });

  const shelfLevels = [0.65, 1.38, 2.1, 2.75];
  const bookPalette = [0x7c2d12, 0x1e3a8a, 0x14532d, 0x713f12, 0x4c1d95, 0x831843];
  shelfLevels.forEach((sy, sIdx) => {
    const plank = new THREE.Mesh(withTangents(new THREE.BoxGeometry(w - 0.1, 0.06, d - 0.04)), pal.oakMat);
    plank.position.set(0, sy, 0);
    g.add(plank);

    if (sIdx < shelfLevels.length - 1) {
      for (let b = 0; b < 5; b++) {
        const bx = -w * 0.34 + b * (w * 0.17);
        const bh = 0.34 + ((b + sIdx) % 3) * 0.07;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, bh, 0.28),
          new THREE.MeshStandardMaterial({
            color: bookPalette[(b + sIdx * 2) % bookPalette.length],
            roughness: 0.72,
          }),
        );
        book.position.set(bx, sy + bh * 0.5 + 0.03, 0.06);
        book.rotation.z = b === 4 ? -0.14 : 0;
        g.add(book);
      }
    }
  });

  if (opts.chained) {
    [1.1, 2.0].forEach((cy) => {
      const chain = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.055, 0.06), pal.ironMat);
      chain.position.set(0, cy, d * 0.5 + 0.02);
      g.add(chain);
    });
    const padlock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.08), pal.brassMat);
    padlock.position.set(0, 1.55, d * 0.5 + 0.05);
    g.add(padlock);
  }

  return g;
}

/**
 * Multi-part Hospital Wing brass-and-oak cot with mattress, pillow, blanket & bedside locker.
 */
export function buildHospitalCot(
  pal: CastleDecorPalette,
  blanketColor = 0x1e40af,
): { group: THREE.Group; frame: THREE.Mesh } {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(withTangents(new THREE.BoxGeometry(1.1, 0.26, 2.05)), pal.oakMat);
  frame.position.set(0, 0.26, 0);
  const mattress = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.98, 0.16, 1.92)), pal.parchmentMat);
  mattress.position.set(0, 0.45, 0);
  const blanket = new THREE.Mesh(
    withTangents(new THREE.BoxGeometry(1.02, 0.09, 1.1)),
    new THREE.MeshStandardMaterial({ color: blanketColor, roughness: 0.84 }),
  );
  blanket.position.set(0, 0.51, 0.36);
  const pillow = new THREE.Mesh(
    withTangents(new THREE.BoxGeometry(0.68, 0.12, 0.34)),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }),
  );
  pillow.position.set(0, 0.58, -0.72);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.08), pal.brassMat);
  headboard.position.set(0, 0.62, -0.98);
  const footboard = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.44, 0.08), pal.brassMat);
  footboard.position.set(0, 0.48, 0.98);
  g.add(frame, mattress, blanket, pillow, headboard, footboard);
  return { group: g, frame };
}

/**
 * Multi-part terracotta botanical pot with broad fern fronds or Mandrake leaves (Hufflepuff).
 */
export function buildBotanicalPot(
  pal: CastleDecorPalette,
  opts: { scale?: number; flowerColor?: number; style?: 'fern' | 'mandrake' | 'cactus' } = {},
): THREE.Group {
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.82 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.68 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.32, 10), potMat);
  pot.position.y = 0.16;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 12), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.31;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 10), soilMat);
  soil.position.y = 0.3;
  g.add(pot, rim, soil);

  const style = opts.style ?? 'fern';
  if (style === 'cactus') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.48, 8), leafMat);
    trunk.position.y = 0.54;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 8), leafMat);
    arm.position.set(0.11, 0.58, 0);
    arm.rotation.z = -0.55;
    g.add(trunk, arm);
  } else {
    const count = style === 'mandrake' ? 6 : 7;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.38, 5), leafMat);
      frond.position.set(Math.cos(ang) * 0.12, 0.44, Math.sin(ang) * 0.12);
      frond.rotation.z = -Math.cos(ang) * 0.65;
      frond.rotation.x = Math.sin(ang) * 0.65;
      g.add(frond);
    }
    if (opts.flowerColor !== undefined) {
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 8, 8),
        new THREE.MeshStandardMaterial({
          color: opts.flowerColor,
          emissive: opts.flowerColor,
          emissiveIntensity: 0.3,
          roughness: 0.5,
        }),
      );
      bloom.position.y = 0.56;
      g.add(bloom);
    }
  }

  if (opts.scale) g.scale.setScalar(opts.scale);
  void pal;
  return g;
}

/**
 * Helical Serpent-entwined stone pillar (Chamber of Secrets).
 */
export function buildSerpentPillar(pal: CastleDecorPalette, height = 3.2): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.84, 0.28, 0.84)), pal.trimStoneMat);
  base.position.y = 0.14;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, height, 12), pal.trimStoneMat);
  col.position.y = height * 0.5 + 0.2;
  const cap = new THREE.Mesh(withTangents(new THREE.BoxGeometry(0.88, 0.26, 0.88)), pal.pillarMat);
  cap.position.y = height + 0.25;
  g.add(base, col, cap);

  // Coiling stone serpent wrapping column via TubeGeometry
  const pts: THREE.Vector3[] = [];
  const turns = 1.65;
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const ang = t * Math.PI * 2 * turns;
    const r = 0.36;
    pts.push(new THREE.Vector3(Math.cos(ang) * r, 0.45 + t * (height - 0.8), Math.sin(ang) * r));
  }
  const coilCurve = new THREE.CatmullRomCurve3(pts);
  const coil = new THREE.Mesh(
    new THREE.TubeGeometry(coilCurve, 24, 0.085, 7, false),
    pal.pillarMat,
  );
  g.add(coil);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 6), pal.pillarMat);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, height - 0.35, 0.44);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  [-0.07, 0.07].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eyeMat);
    eye.position.set(ex, height - 0.3, 0.52);
    g.add(eye);
  });
  g.add(head);

  return g;
}
