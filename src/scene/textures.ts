import * as THREE from 'three';

export interface ProceduralTextureSet {
  stoneFloor: THREE.CanvasTexture;
  stoneFloorNormal: THREE.CanvasTexture;
  stoneFloorBump: THREE.CanvasTexture;
  stoneFloorRoughness: THREE.CanvasTexture;
  corridorStone: THREE.CanvasTexture;
  corridorStoneNormal: THREE.CanvasTexture;
  corridorStoneRoughness: THREE.CanvasTexture;
  woodParquet: THREE.CanvasTexture;
  woodParquetNormal: THREE.CanvasTexture;
  woodParquetRoughness: THREE.CanvasTexture;
  dungeonSlate: THREE.CanvasTexture;
  dungeonSlateNormal: THREE.CanvasTexture;
  dungeonSlateRoughness: THREE.CanvasTexture;
  marbleTile: THREE.CanvasTexture;
  marbleTileNormal: THREE.CanvasTexture;
  marbleTileRoughness: THREE.CanvasTexture;
  stoneWall: THREE.CanvasTexture;
  stoneWallBump: THREE.CanvasTexture;
  pillarStone: THREE.CanvasTexture;
  pillarStoneBump: THREE.CanvasTexture;
  darkOak: THREE.CanvasTexture;
  darkOakNormal: THREE.CanvasTexture;
  darkOakBump: THREE.CanvasTexture;
  darkOakRoughness: THREE.CanvasTexture;
  velvetRunner: THREE.CanvasTexture;
  velvetRunnerNormal: THREE.CanvasTexture;
  velvetRunnerBump: THREE.CanvasTexture;
  velvetRunnerRoughness: THREE.CanvasTexture;
  carvedGoldBump: THREE.CanvasTexture;
  parchment: THREE.CanvasTexture;
  starryCeiling: THREE.CanvasTexture;
  enchantedSkyDome: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  priorityAura: THREE.CanvasTexture;
  pensieveSwirl: THREE.CanvasTexture;
  codeSlate: THREE.CanvasTexture;
  stainedGlass: THREE.CanvasTexture;
  maraudersMap: THREE.CanvasTexture;
  barnabasTapestry: THREE.CanvasTexture;
  fatLadyPortrait: THREE.CanvasTexture;
  headmasterPortrait: THREE.CanvasTexture;
  transfigChalkboard: THREE.CanvasTexture;
  potionsBlackboard: THREE.CanvasTexture;
  foeGlass: THREE.CanvasTexture;
  gryffindorRug: THREE.CanvasTexture;
  hufflepuffRug: THREE.CanvasTexture;
  wainscotWood: THREE.CanvasTexture;
  hogwartsCrest: THREE.CanvasTexture;
  slytherinTapestry: THREE.CanvasTexture;
  gryffindorUnicornTapestry: THREE.CanvasTexture;
  dadaBlackboard: THREE.CanvasTexture;
  astronomyChart: THREE.CanvasTexture;
  quidditchShields: THREE.CanvasTexture;
  banners: Record<'gryffindor' | 'ravenclaw' | 'hufflepuff' | 'slytherin', THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function seededNoise(x: number, y: number, seed = 1): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      // 3x3 Sobel gradients in OpenGL Tangent Space (+X right, +Y up in UV)
      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. High-Detail Checkered Great Hall Flagstone Albedo, Bump & Roughness Maps
  const [floorC, floorCtx] = makeCanvas(512, 512);
  const [floorBumpC, floorBumpCtx] = makeCanvas(512, 512);
  const [floorRoughC, floorRoughCtx] = makeCanvas(512, 512);

  // Dark recessed mortar bed
  floorCtx.fillStyle = '#15181E';
  floorCtx.fillRect(0, 0, 512, 512);
  floorBumpCtx.fillStyle = 'rgb(28, 28, 28)';
  floorBumpCtx.fillRect(0, 0, 512, 512);
  floorRoughCtx.fillStyle = 'rgb(235, 235, 235)';
  floorRoughCtx.fillRect(0, 0, 512, 512);

  const tile = 64;
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const dark = (tx + ty) % 2 === 0;
      const base = dark ? [34, 38, 46] : [58, 63, 72];
      const jitter = ((tx * 17 + ty * 31) % 11) - 5;
      const px = tx * tile;
      const py = ty * tile;

      // Stone slab body
      floorCtx.fillStyle = `rgb(${base[0] + jitter}, ${base[1] + jitter}, ${base[2] + jitter + 2})`;
      floorCtx.fillRect(px + 2, py + 2, tile - 4, tile - 4);

      const bumpBase = 175 + (((tx * 19 + ty * 7) % 30) - 15);
      floorBumpCtx.fillStyle = `rgb(${bumpBase}, ${bumpBase}, ${bumpBase})`;
      floorBumpCtx.fillRect(px + 2, py + 2, tile - 4, tile - 4);

      // Polished center, slightly rougher outer chiseled rim, foot-traffic sheen variation
      const roughBase = (dark ? 132 : 148) + (((tx * 11 + ty * 23) % 20) - 10);
      floorRoughCtx.fillStyle = `rgb(${roughBase + 28}, ${roughBase + 28}, ${roughBase + 28})`;
      floorRoughCtx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
      floorRoughCtx.fillStyle = `rgb(${roughBase}, ${roughBase}, ${roughBase})`;
      floorRoughCtx.fillRect(px + 7, py + 7, tile - 14, tile - 14);

      // Mineral grain speckles, surface pitting & subtle veins per stone block
      for (let g = 0; g < 30; g++) {
        const gx = px + 4 + Math.floor(seededNoise(tx * 13 + g, ty * 29, 3) * (tile - 8));
        const gy = py + 4 + Math.floor(seededNoise(tx * 37, ty * 17 + g, 5) * (tile - 8));
        const gs = 2 + (g % 4);
        const lightGrain = g % 2 === 0;
        floorCtx.fillStyle = lightGrain ? 'rgba(210, 200, 175, 0.065)' : 'rgba(10, 12, 16, 0.14)';
        floorCtx.fillRect(gx, gy, gs, 2);

        floorBumpCtx.fillStyle = lightGrain ? 'rgba(235, 235, 235, 0.18)' : 'rgba(55, 55, 55, 0.24)';
        floorBumpCtx.fillRect(gx, gy, gs, 2);

        const rSpec = lightGrain ? 108 : 196;
        floorRoughCtx.fillStyle = `rgba(${rSpec}, ${rSpec}, ${rSpec}, 0.26)`;
        floorRoughCtx.fillRect(gx, gy, gs, 2);
      }

      // Chiseled warm bevel along top/left edges & shadow along bottom/right
      floorCtx.fillStyle = 'rgba(224, 198, 145, 0.08)';
      floorCtx.fillRect(px + 3, py + 3, tile - 6, 3);
      floorCtx.fillRect(px + 3, py + 3, 3, tile - 6);
      floorCtx.fillStyle = 'rgba(8, 10, 14, 0.32)';
      floorCtx.fillRect(px + 3, py + tile - 5, tile - 6, 3);

      floorBumpCtx.fillStyle = 'rgb(225, 225, 225)';
      floorBumpCtx.fillRect(px + 3, py + 3, tile - 6, 3);
      floorBumpCtx.fillRect(px + 3, py + 3, 3, tile - 6);
      floorBumpCtx.fillStyle = 'rgb(85, 85, 85)';
      floorBumpCtx.fillRect(px + 3, py + tile - 5, tile - 6, 3);

      // Diagonal hairline fracture on selected slabs
      if ((tx * 7 + ty * 11) % 5 === 0) {
        floorCtx.strokeStyle = 'rgba(12, 14, 18, 0.35)';
        floorCtx.lineWidth = 1;
        floorCtx.beginPath();
        floorCtx.moveTo(px + 10, py + 12);
        floorCtx.lineTo(px + 32, py + 28);
        floorCtx.lineTo(px + 46, py + 48);
        floorCtx.stroke();

        floorBumpCtx.strokeStyle = 'rgb(42, 42, 42)';
        floorBumpCtx.lineWidth = 1.4;
        floorBumpCtx.beginPath();
        floorBumpCtx.moveTo(px + 10, py + 12);
        floorBumpCtx.lineTo(px + 32, py + 28);
        floorBumpCtx.lineTo(px + 46, py + 48);
        floorBumpCtx.stroke();

        floorRoughCtx.strokeStyle = 'rgb(232, 232, 232)';
        floorRoughCtx.lineWidth = 1.6;
        floorRoughCtx.beginPath();
        floorRoughCtx.moveTo(px + 10, py + 12);
        floorRoughCtx.lineTo(px + 32, py + 28);
        floorRoughCtx.lineTo(px + 46, py + 48);
        floorRoughCtx.stroke();
      }
    }
  }
  const floorNormalC = heightCanvasToNormalCanvas(floorBumpC, 2.8);
  const stoneFloor = configureTexture(floorC, maxAnisotropy, true, 6, 8);
  const stoneFloorNormal = configureTexture(floorNormalC, maxAnisotropy, false, 6, 8);
  const stoneFloorBump = configureTexture(floorBumpC, maxAnisotropy, false, 6, 8);
  const stoneFloorRoughness = configureTexture(floorRoughC, maxAnisotropy, false, 6, 8);

  // 1b. Highland Ashlar Running-Bond Paving Slabs (Viaducts, Cloisters, Classrooms)
  const [corrC, corrCtx] = makeCanvas(512, 512);
  const [corrH, corrHCtx] = makeCanvas(512, 512);
  const [corrR, corrRCtx] = makeCanvas(512, 512);
  corrCtx.fillStyle = '#1B1E24';
  corrCtx.fillRect(0, 0, 512, 512);
  corrHCtx.fillStyle = 'rgb(28, 28, 28)';
  corrHCtx.fillRect(0, 0, 512, 512);
  corrRCtx.fillStyle = 'rgb(232, 232, 232)';
  corrRCtx.fillRect(0, 0, 512, 512);

  const slabRows = 8;
  const slabH = 512 / slabRows;
  for (let r = 0; r < slabRows; r++) {
    const stagger = (r % 2) * 64;
    for (let c = -1; c < 5; c++) {
      const sx = c * 128 + stagger;
      const sy = r * slabH;
      const tone = 54 + Math.floor(seededNoise(c * 13, r * 17, 11) * 18);
      const warm = Math.floor(seededNoise(c * 29, r * 7, 13) * 8) - 2;
      corrCtx.fillStyle = `rgb(${tone + warm}, ${tone + 1}, ${tone + 4})`;
      corrCtx.fillRect(sx + 3, sy + 3, 122, slabH - 6);

      const hVal = 165 + Math.floor(seededNoise(c * 19, r * 31, 15) * 35);
      corrHCtx.fillStyle = `rgb(${hVal}, ${hVal}, ${hVal})`;
      corrHCtx.fillRect(sx + 3, sy + 3, 122, slabH - 6);

      const rVal = 175 + Math.floor(seededNoise(c * 23, r * 11, 19) * 30);
      corrRCtx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      corrRCtx.fillRect(sx + 3, sy + 3, 122, slabH - 6);

      // Highlight top bevel & weather speckles
      corrCtx.fillStyle = 'rgba(220, 208, 185, 0.08)';
      corrCtx.fillRect(sx + 4, sy + 4, 120, 3);
      corrHCtx.fillStyle = 'rgb(218, 218, 218)';
      corrHCtx.fillRect(sx + 4, sy + 4, 120, 3);
      for (let g = 0; g < 18; g++) {
        const gx = sx + 6 + Math.floor(seededNoise(c * 31 + g, r * 13, 21) * 112);
        const gy = sy + 6 + Math.floor(seededNoise(c * 17, r * 29 + g, 23) * (slabH - 14));
        corrCtx.fillStyle = g % 3 === 0 ? 'rgba(92, 108, 74, 0.14)' : 'rgba(12, 14, 18, 0.16)';
        corrCtx.fillRect(gx, gy, 4, 3);
        corrHCtx.fillStyle = g % 2 === 0 ? 'rgba(230,230,230,0.16)' : 'rgba(72,72,72,0.2)';
        corrHCtx.fillRect(gx, gy, 4, 3);
      }
    }
  }
  const corrNormalC = heightCanvasToNormalCanvas(corrH, 2.5);
  const corridorStone = configureTexture(corrC, maxAnisotropy, true, 3, 3);
  const corridorStoneNormal = configureTexture(corrNormalC, maxAnisotropy, false, 3, 3);
  const corridorStoneRoughness = configureTexture(corrR, maxAnisotropy, false, 3, 3);

  // 1c. Aged English Oak Herringbone Parquet (Library, Headmaster's Office, Gryffindor, Hufflepuff)
  const [parqC, parqCtx] = makeCanvas(512, 512);
  const [parqH, parqHCtx] = makeCanvas(512, 512);
  const [parqR, parqRCtx] = makeCanvas(512, 512);
  parqCtx.fillStyle = '#24150C';
  parqCtx.fillRect(0, 0, 512, 512);
  parqHCtx.fillStyle = 'rgb(55, 55, 55)';
  parqHCtx.fillRect(0, 0, 512, 512);
  parqRCtx.fillStyle = 'rgb(195, 195, 195)';
  parqRCtx.fillRect(0, 0, 512, 512);

  const cell = 64;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const horiz = (gx + gy) % 2 === 0;
      const x0 = gx * cell;
      const y0 = gy * cell;
      for (let s = 0; s < 2; s++) {
        const tone = Math.floor(seededNoise(gx * 13 + s, gy * 29, 31) * 16) - 8;
        const rx = horiz ? x0 + 2 : x0 + s * 32 + 2;
        const ry = horiz ? y0 + s * 32 + 2 : y0 + 2;
        const rw = horiz ? cell - 4 : 28;
        const rh = horiz ? 28 : cell - 4;
        parqCtx.fillStyle = `rgb(${78 + tone}, ${48 + Math.floor(tone * 0.7)}, ${28 + Math.floor(tone * 0.4)})`;
        parqCtx.fillRect(rx, ry, rw, rh);
        const hv = 175 + tone * 2;
        parqHCtx.fillStyle = `rgb(${hv}, ${hv}, ${hv})`;
        parqHCtx.fillRect(rx, ry, rw, rh);
        const rv = 112 + Math.abs(tone) * 3;
        parqRCtx.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
        parqRCtx.fillRect(rx + 2, ry + 2, rw - 4, rh - 4);
        // Fine grain lines
        parqCtx.fillStyle = 'rgba(20, 10, 4, 0.28)';
        if (horiz) {
          parqCtx.fillRect(rx + 3, ry + 9, rw - 6, 2);
          parqCtx.fillRect(rx + 6, ry + 19, rw - 10, 1);
        } else {
          parqCtx.fillRect(rx + 9, ry + 3, 2, rh - 6);
          parqCtx.fillRect(rx + 19, ry + 6, 1, rh - 10);
        }
      }
    }
  }
  const parqNormalC = heightCanvasToNormalCanvas(parqH, 2.2);
  const woodParquet = configureTexture(parqC, maxAnisotropy, true, 3, 3);
  const woodParquetNormal = configureTexture(parqNormalC, maxAnisotropy, false, 3, 3);
  const woodParquetRoughness = configureTexture(parqR, maxAnisotropy, false, 3, 3);

  // 1d. Damp Dark Basalt Dungeon Flagstones (Slytherin, Potions, Chamber, Restricted)
  const [dungC, dungCtx] = makeCanvas(512, 512);
  const [dungH, dungHCtx] = makeCanvas(512, 512);
  const [dungR, dungRCtx] = makeCanvas(512, 512);
  dungCtx.fillStyle = '#0D1214';
  dungCtx.fillRect(0, 0, 512, 512);
  dungHCtx.fillStyle = 'rgb(22, 22, 22)';
  dungHCtx.fillRect(0, 0, 512, 512);
  dungRCtx.fillStyle = 'rgb(215, 215, 215)';
  dungRCtx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 6; r++) {
    const off = (r % 2) * 42;
    for (let c = -1; c < 6; c++) {
      const sx = c * 96 + off;
      const sy = r * 86;
      const shade = 28 + Math.floor(seededNoise(c * 17, r * 23, 41) * 14);
      const dampPatch = seededNoise(c * 37, r * 19, 43) > 0.58;
      dungCtx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 7})`;
      dungCtx.fillRect(sx + 3, sy + 3, 90, 80);

      const hv = 160 + Math.floor(seededNoise(c * 11, r * 29, 47) * 40);
      dungHCtx.fillStyle = `rgb(${hv}, ${hv}, ${hv})`;
      dungHCtx.fillRect(sx + 3, sy + 3, 90, 80);

      // Damp areas have much lower roughness (glistening wet dungeon sheen)
      const rv = dampPatch ? 72 : 178;
      dungRCtx.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
      dungRCtx.fillRect(sx + 6, sy + 6, 84, 74);

      if (dampPatch) {
        dungCtx.fillStyle = 'rgba(16, 185, 129, 0.08)';
        dungCtx.fillRect(sx + 8, sy + 8, 76, 66);
      }
      dungCtx.strokeStyle = 'rgba(6, 10, 10, 0.48)';
      dungCtx.lineWidth = 1.5;
      dungCtx.beginPath();
      dungCtx.moveTo(sx + 14, sy + 14);
      dungCtx.lineTo(sx + 58, sy + 52);
      dungCtx.stroke();
      dungHCtx.strokeStyle = 'rgb(36, 36, 36)';
      dungHCtx.lineWidth = 1.8;
      dungHCtx.beginPath();
      dungHCtx.moveTo(sx + 14, sy + 14);
      dungHCtx.lineTo(sx + 58, sy + 52);
      dungHCtx.stroke();
    }
  }
  const dungNormalC = heightCanvasToNormalCanvas(dungH, 2.9);
  const dungeonSlate = configureTexture(dungC, maxAnisotropy, true, 3, 3);
  const dungeonSlateNormal = configureTexture(dungNormalC, maxAnisotropy, false, 3, 3);
  const dungeonSlateRoughness = configureTexture(dungR, maxAnisotropy, false, 3, 3);

  // 1e. Honed Ivory & Gold-Veined Scottish Marble (Trophy Room, Hospital Wing, Room of Requirement)
  const [marC, marCtx] = makeCanvas(512, 512);
  const [marH, marHCtx] = makeCanvas(512, 512);
  const [marR, marRCtx] = makeCanvas(512, 512);
  marCtx.fillStyle = '#383A40';
  marCtx.fillRect(0, 0, 512, 512);
  marHCtx.fillStyle = 'rgb(75, 75, 75)';
  marHCtx.fillRect(0, 0, 512, 512);
  marRCtx.fillStyle = 'rgb(145, 145, 145)';
  marRCtx.fillRect(0, 0, 512, 512);

  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const px = tx * 128;
      const py = ty * 128;
      const warm = ((tx + ty) % 2) * 8;
      marCtx.fillStyle = `rgb(${188 - warm}, ${182 - warm}, ${168 - warm})`;
      marCtx.fillRect(px + 3, py + 3, 122, 122);
      marHCtx.fillStyle = 'rgb(198, 198, 198)';
      marHCtx.fillRect(px + 3, py + 3, 122, 122);
      marRCtx.fillStyle = 'rgb(88, 88, 88)';
      marRCtx.fillRect(px + 5, py + 5, 118, 118);

      // Subtle mineral marbling vein
      marCtx.strokeStyle = 'rgba(148, 124, 78, 0.25)';
      marCtx.lineWidth = 2;
      marCtx.beginPath();
      marCtx.moveTo(px + 12, py + 24 + (tx % 2) * 20);
      marCtx.bezierCurveTo(px + 48, py + 45, px + 76, py + 78, px + 114, py + 102);
      marCtx.stroke();
    }
  }
  const marNormalC = heightCanvasToNormalCanvas(marH, 1.8);
  const marbleTile = configureTexture(marC, maxAnisotropy, true, 3, 3);
  const marbleTileNormal = configureTexture(marNormalC, maxAnisotropy, false, 3, 3);
  const marbleTileRoughness = configureTexture(marR, maxAnisotropy, false, 3, 3);

  // 2. Coursed Scottish Ashlar Castle Stone Wall + Linear Bump Map
  const [wallC, wallCtx] = makeCanvas(512, 512);
  const [wallBumpC, wallBumpCtx] = makeCanvas(512, 512);

  wallCtx.fillStyle = '#1D2026';
  wallCtx.fillRect(0, 0, 512, 512);
  wallBumpCtx.fillStyle = 'rgb(35, 35, 35)';
  wallBumpCtx.fillRect(0, 0, 512, 512);

  const rowH = 42;
  for (let r = 0; r < 13; r++) {
    const offset = (r % 2) * 48;
    for (let c = -1; c < 6; c++) {
      const x = c * 96 + offset;
      const y = r * rowH;
      const shade = 44 + ((r * 13 + c * 29) % 18);
      const warmTint = ((r * 5 + c * 7) % 9) - 3;
      wallCtx.fillStyle = `rgb(${shade + warmTint}, ${shade + 2}, ${shade + 5})`;
      wallCtx.fillRect(x + 2, y + 2, 92, rowH - 4);

      const bump = 165 + ((r * 17 + c * 11) % 40);
      wallBumpCtx.fillStyle = `rgb(${bump}, ${bump}, ${bump})`;
      wallBumpCtx.fillRect(x + 2, y + 2, 92, rowH - 4);

      // Chiseled stone grain & weathered streaks
      for (let k = 0; k < 18; k++) {
        const kx = x + 4 + Math.floor(seededNoise(c * 19 + k, r * 23, 7) * 84);
        const ky = y + 4 + Math.floor(seededNoise(c * 31, r * 11 + k, 9) * (rowH - 10));
        wallCtx.fillStyle = k % 2 === 0 ? 'rgba(215, 185, 130, 0.055)' : 'rgba(10, 12, 15, 0.16)';
        wallCtx.fillRect(kx, ky, 5, 2);
        wallBumpCtx.fillStyle = k % 2 === 0 ? 'rgba(225,225,225,0.18)' : 'rgba(70,70,70,0.22)';
        wallBumpCtx.fillRect(kx, ky, 5, 2);
      }

      // Upper chamfered edge & soot/mortar shadow
      wallCtx.fillStyle = 'rgba(201, 164, 92, 0.08)';
      wallCtx.fillRect(x + 3, y + 3, 90, 4);
      wallCtx.fillStyle = 'rgba(8, 10, 12, 0.25)';
      wallCtx.fillRect(x + 3, y + rowH - 6, 90, 4);
      wallBumpCtx.fillStyle = 'rgb(210, 210, 210)';
      wallBumpCtx.fillRect(x + 3, y + 3, 90, 2);
    }
  }
  const stoneWall = configureTexture(wallC, maxAnisotropy, true, 3, 2);
  const stoneWallBump = configureTexture(wallBumpC, maxAnisotropy, false, 3, 2);

  // 3. Fluted Gothic Limestone Pillars & Arch Trim + Bump Map
  const [pilC, pilCtx] = makeCanvas(256, 256);
  const [pilBumpC, pilBumpCtx] = makeCanvas(256, 256);
  pilCtx.fillStyle = '#3B4049';
  pilCtx.fillRect(0, 0, 256, 256);
  pilBumpCtx.fillStyle = 'rgb(140, 140, 140)';
  pilBumpCtx.fillRect(0, 0, 256, 256);

  // Vertical carved fluting channels
  for (let fx = 0; fx < 16; fx++) {
    const x = fx * 16;
    const grad = pilCtx.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#2C3138');
    grad.addColorStop(0.5, '#4A505B');
    grad.addColorStop(1, '#2B3037');
    pilCtx.fillStyle = grad;
    pilCtx.fillRect(x, 0, 16, 256);

    const bGrad = pilBumpCtx.createLinearGradient(x, 0, x + 16, 0);
    bGrad.addColorStop(0, 'rgb(70,70,70)');
    bGrad.addColorStop(0.5, 'rgb(215,215,215)');
    bGrad.addColorStop(1, 'rgb(70,70,70)');
    pilBumpCtx.fillStyle = bGrad;
    pilBumpCtx.fillRect(x, 0, 16, 256);
  }
  // Horizontal carved ashlar bands
  for (let by = 0; by < 256; by += 64) {
    pilCtx.fillStyle = 'rgba(15, 17, 21, 0.45)';
    pilCtx.fillRect(0, by, 256, 4);
    pilCtx.fillStyle = 'rgba(205, 175, 115, 0.14)';
    pilCtx.fillRect(0, by + 4, 256, 3);
    pilBumpCtx.fillStyle = 'rgb(30, 30, 30)';
    pilBumpCtx.fillRect(0, by, 256, 4);
  }
  const pillarStone = configureTexture(pilC, maxAnisotropy, true, 1, 3);
  const pillarStoneBump = configureTexture(pilBumpC, maxAnisotropy, false, 1, 3);

  // 4. Aged Oiled English Oak Planks (Great Hall Tables, Benches, Lectern) + Normal & Roughness Maps
  const [oakC, oakCtx] = makeCanvas(512, 512);
  const [oakBumpC, oakBumpCtx] = makeCanvas(512, 512);
  const [oakRoughC, oakRoughCtx] = makeCanvas(512, 512);
  oakCtx.fillStyle = '#3C2516';
  oakCtx.fillRect(0, 0, 512, 512);
  oakBumpCtx.fillStyle = 'rgb(160, 160, 160)';
  oakBumpCtx.fillRect(0, 0, 512, 512);
  oakRoughCtx.fillStyle = 'rgb(138, 138, 138)';
  oakRoughCtx.fillRect(0, 0, 512, 512);

  // 4 plank bands across width
  for (let p = 0; p < 4; p++) {
    const py = p * 128;
    const toneShift = (p % 2 === 0 ? 6 : -5);
    oakCtx.fillStyle = `rgb(${60 + toneShift}, ${37 + toneShift}, ${22 + Math.floor(toneShift / 2)})`;
    oakCtx.fillRect(0, py + 2, 512, 124);

    // Hand-rubbed beeswax center sheen vs slightly drier plank margins
    const plankRough = 122 + (p % 2) * 14;
    oakRoughCtx.fillStyle = `rgb(${plankRough + 16}, ${plankRough + 16}, ${plankRough + 16})`;
    oakRoughCtx.fillRect(0, py + 3, 512, 122);
    oakRoughCtx.fillStyle = `rgb(${plankRough}, ${plankRough}, ${plankRough})`;
    oakRoughCtx.fillRect(0, py + 16, 512, 96);

    // Rich wood grain fibers
    for (let i = 0; i < 40; i++) {
      const y = py + 5 + (i / 40) * 118;
      const darkFiber = i % 3 === 0;
      oakCtx.strokeStyle = darkFiber ? 'rgba(18, 9, 4, 0.48)' : 'rgba(116, 76, 46, 0.34)';
      oakCtx.lineWidth = 1.4 + (i % 3) * 0.7;
      oakCtx.beginPath();
      oakCtx.moveTo(0, y);
      oakCtx.bezierCurveTo(
        140,
        y + Math.sin(i + p) * 7,
        350,
        y - Math.cos(i - p) * 7,
        512,
        y,
      );
      oakCtx.stroke();

      oakBumpCtx.strokeStyle = darkFiber ? 'rgba(82,82,82,0.52)' : 'rgba(218,218,218,0.34)';
      oakBumpCtx.lineWidth = 1.6;
      oakBumpCtx.beginPath();
      oakBumpCtx.moveTo(0, y);
      oakBumpCtx.bezierCurveTo(
        140,
        y + Math.sin(i + p) * 7,
        350,
        y - Math.cos(i - p) * 7,
        512,
        y,
      );
      oakBumpCtx.stroke();

      oakRoughCtx.strokeStyle = darkFiber ? 'rgba(195,195,195,0.36)' : 'rgba(102,102,102,0.28)';
      oakRoughCtx.lineWidth = 1.5;
      oakRoughCtx.beginPath();
      oakRoughCtx.moveTo(0, y);
      oakRoughCtx.bezierCurveTo(
        140,
        y + Math.sin(i + p) * 7,
        350,
        y - Math.cos(i - p) * 7,
        512,
        y,
      );
      oakRoughCtx.stroke();
    }

    // Occasional oak knot ring (raised density + distinct roughness)
    const kx = 90 + ((p * 137) % 340);
    const ky = py + 42 + ((p * 29) % 44);
    oakCtx.strokeStyle = 'rgba(20, 10, 5, 0.55)';
    oakCtx.lineWidth = 2;
    oakCtx.beginPath();
    oakCtx.ellipse(kx, ky, 14, 7, 0.1, 0, Math.PI * 2);
    oakCtx.stroke();

    oakBumpCtx.strokeStyle = 'rgb(70, 70, 70)';
    oakBumpCtx.lineWidth = 2.2;
    oakBumpCtx.beginPath();
    oakBumpCtx.ellipse(kx, ky, 14, 7, 0.1, 0, Math.PI * 2);
    oakBumpCtx.stroke();

    oakRoughCtx.fillStyle = 'rgba(175, 175, 175, 0.5)';
    oakRoughCtx.beginPath();
    oakRoughCtx.ellipse(kx, ky, 12, 6, 0.1, 0, Math.PI * 2);
    oakRoughCtx.fill();

    // Chamfered plank bevel + recessed seam groove + brass/iron nail studs at butt joint
    oakCtx.fillStyle = 'rgba(14, 7, 3, 0.75)';
    oakCtx.fillRect(0, py, 512, 3);
    oakBumpCtx.fillStyle = 'rgb(205, 205, 205)';
    oakBumpCtx.fillRect(0, py + 3, 512, 2);
    oakBumpCtx.fillStyle = 'rgb(22, 22, 22)';
    oakBumpCtx.fillRect(0, py, 512, 3);
    oakRoughCtx.fillStyle = 'rgb(236, 236, 236)';
    oakRoughCtx.fillRect(0, py, 512, 3);

    const jointX = (p * 173 + 80) % 460;
    oakCtx.fillStyle = 'rgba(14, 7, 3, 0.75)';
    oakCtx.fillRect(jointX, py, 2, 128);
    oakBumpCtx.fillStyle = 'rgb(24, 24, 24)';
    oakBumpCtx.fillRect(jointX, py, 2, 128);
    oakRoughCtx.fillStyle = 'rgb(236, 236, 236)';
    oakRoughCtx.fillRect(jointX, py, 2, 128);

    // Raised polished brass/iron stud heads
    oakCtx.fillStyle = 'rgba(195, 158, 102, 0.52)';
    oakCtx.beginPath();
    oakCtx.arc(jointX + 10, py + 22, 3.2, 0, Math.PI * 2);
    oakCtx.arc(jointX + 10, py + 106, 3.2, 0, Math.PI * 2);
    oakCtx.fill();

    oakBumpCtx.fillStyle = 'rgb(245, 245, 245)';
    oakBumpCtx.beginPath();
    oakBumpCtx.arc(jointX + 10, py + 22, 3.2, 0, Math.PI * 2);
    oakBumpCtx.arc(jointX + 10, py + 106, 3.2, 0, Math.PI * 2);
    oakBumpCtx.fill();

    oakRoughCtx.fillStyle = 'rgb(68, 68, 68)';
    oakRoughCtx.beginPath();
    oakRoughCtx.arc(jointX + 10, py + 22, 3.2, 0, Math.PI * 2);
    oakRoughCtx.arc(jointX + 10, py + 106, 3.2, 0, Math.PI * 2);
    oakRoughCtx.fill();
  }
  const oakNormalC = heightCanvasToNormalCanvas(oakBumpC, 2.4);
  const darkOak = configureTexture(oakC, maxAnisotropy, true, 1, 3);
  const darkOakNormal = configureTexture(oakNormalC, maxAnisotropy, false, 1, 3);
  const darkOakBump = configureTexture(oakBumpC, maxAnisotropy, false, 1, 3);
  const darkOakRoughness = configureTexture(oakRoughC, maxAnisotropy, false, 1, 3);

  // 5. Woven Brocade Table Runner Texture (White/Silver Grayscale for House Tinting + Gold Trim)
  const [runC, runCtx] = makeCanvas(256, 512);
  const [runBumpC, runBumpCtx] = makeCanvas(256, 512);
  const [runRoughC, runRoughCtx] = makeCanvas(256, 512);
  runCtx.fillStyle = '#E8E4DC';
  runCtx.fillRect(0, 0, 256, 512);
  runBumpCtx.fillStyle = 'rgb(122, 122, 122)';
  runBumpCtx.fillRect(0, 0, 256, 512);
  runRoughCtx.fillStyle = 'rgb(218, 218, 218)';
  runRoughCtx.fillRect(0, 0, 256, 512);

  // Subtle damask diamond weave
  runCtx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  runCtx.lineWidth = 2;
  runBumpCtx.strokeStyle = 'rgb(205, 205, 205)';
  runBumpCtx.lineWidth = 2;
  runRoughCtx.strokeStyle = 'rgb(168, 168, 168)';
  runRoughCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    for (let x = 24; x < 232; x += 32) {
      runCtx.beginPath();
      runCtx.moveTo(x, y + 16);
      runCtx.lineTo(x + 16, y);
      runCtx.lineTo(x + 32, y + 16);
      runCtx.lineTo(x + 16, y + 32);
      runCtx.closePath();
      runCtx.stroke();

      runBumpCtx.beginPath();
      runBumpCtx.moveTo(x, y + 16);
      runBumpCtx.lineTo(x + 16, y);
      runBumpCtx.lineTo(x + 32, y + 16);
      runBumpCtx.lineTo(x + 16, y + 32);
      runBumpCtx.closePath();
      runBumpCtx.stroke();

      runRoughCtx.beginPath();
      runRoughCtx.moveTo(x, y + 16);
      runRoughCtx.lineTo(x + 16, y);
      runRoughCtx.lineTo(x + 32, y + 16);
      runRoughCtx.lineTo(x + 16, y + 32);
      runRoughCtx.closePath();
      runRoughCtx.stroke();
    }
  }
  // Ornate gold embroidered side borders (raised + metallic-satin roughness)
  runCtx.fillStyle = '#D9B664';
  runCtx.fillRect(8, 0, 12, 512);
  runCtx.fillRect(236, 0, 12, 512);
  runBumpCtx.fillStyle = 'rgb(232, 232, 232)';
  runBumpCtx.fillRect(8, 0, 12, 512);
  runBumpCtx.fillRect(236, 0, 12, 512);
  runRoughCtx.fillStyle = 'rgb(92, 92, 92)';
  runRoughCtx.fillRect(8, 0, 12, 512);
  runRoughCtx.fillRect(236, 0, 12, 512);

  const runNormalC = heightCanvasToNormalCanvas(runBumpC, 2.0);
  const velvetRunner = configureTexture(runC, maxAnisotropy, true, 1, 5);
  const velvetRunnerNormal = configureTexture(runNormalC, maxAnisotropy, false, 1, 5);
  const velvetRunnerBump = configureTexture(runBumpC, maxAnisotropy, false, 1, 5);
  const velvetRunnerRoughness = configureTexture(runRoughC, maxAnisotropy, false, 1, 5);

  // 6. Carved Filigree Brass / Gold Bump Map (Owl Throne, Candlesticks, Goblets)
  const [goldC, goldCtx] = makeCanvas(256, 256);
  goldCtx.fillStyle = 'rgb(135, 135, 135)';
  goldCtx.fillRect(0, 0, 256, 256);
  goldCtx.strokeStyle = 'rgb(225, 225, 225)';
  goldCtx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const cy = 24 + i * 42;
    goldCtx.beginPath();
    goldCtx.arc(128, cy, 18, 0, Math.PI * 2);
    goldCtx.stroke();
    goldCtx.beginPath();
    goldCtx.moveTo(16, cy);
    goldCtx.bezierCurveTo(60, cy - 14, 90, cy + 14, 108, cy);
    goldCtx.moveTo(148, cy);
    goldCtx.bezierCurveTo(166, cy + 14, 196, cy - 14, 240, cy);
    goldCtx.stroke();
  }
  const carvedGoldBump = configureTexture(goldC, maxAnisotropy, false, 1, 1);

  // 7. Illuminated Aged Vellum Parchment (Lectern Scroll & Books)
  const [parchC, parchCtx] = makeCanvas(256, 256);
  const pGrad = parchCtx.createRadialGradient(128, 128, 20, 128, 128, 180);
  pGrad.addColorStop(0, '#F6EED9');
  pGrad.addColorStop(1, '#D9C59E');
  parchCtx.fillStyle = pGrad;
  parchCtx.fillRect(0, 0, 256, 256);
  parchCtx.strokeStyle = '#8B5E34';
  parchCtx.lineWidth = 4;
  parchCtx.strokeRect(10, 10, 236, 236);
  parchCtx.fillStyle = '#52341C';
  for (let l = 0; l < 11; l++) {
    const lw = l === 0 ? 110 : 160 + ((l * 37) % 45);
    parchCtx.fillRect(28, 34 + l * 18, lw, l === 0 ? 6 : 3);
  }
  parchCtx.fillStyle = '#991B1B';
  parchCtx.fillRect(24, 30, 16, 16);
  const parchment = configureTexture(parchC, maxAnisotropy, true, 1, 1);

  // 8. Enchanted Starry Texture (Ravenclaw Astronomy Floor Medallion)
  const [skyC, skyCtx] = makeCanvas(512, 512);
  const skyGrad = skyCtx.createRadialGradient(256, 256, 20, 256, 256, 360);
  skyGrad.addColorStop(0, '#182442');
  skyGrad.addColorStop(0.6, '#0E1528');
  skyGrad.addColorStop(1, '#070A12');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 512, 512);
  for (let s = 0; s < 240; s++) {
    const sx = (s * 73 + 19) % 512;
    const sy = (s * 137 + 41) % 512;
    const r = s % 5 === 0 ? 1.9 : 0.9;
    skyCtx.fillStyle = s % 7 === 0 ? '#FFE8A3' : '#DCE7FF';
    skyCtx.globalAlpha = 0.45 + ((s * 13) % 55) / 100;
    skyCtx.beginPath();
    skyCtx.arc(sx, sy, r, 0, Math.PI * 2);
    skyCtx.fill();
  }
  skyCtx.globalAlpha = 1;
  const starryCeiling = configureTexture(skyC, maxAnisotropy, true, 2, 2);

  // 9. Open Enchanted Twilight Sky Dome Texture (1024x512 Equirectangular Panorama)
  const [domeC, domeCtx] = makeCanvas(1024, 512);
  const domeGrad = domeCtx.createLinearGradient(0, 0, 0, 512);
  domeGrad.addColorStop(0.0, '#070B18'); // Deep zenith night
  domeGrad.addColorStop(0.28, '#101A36'); // Indigo night sky
  domeGrad.addColorStop(0.48, '#1A284B'); // Velvety twilight blue above horizon
  domeGrad.addColorStop(0.62, '#131B2E'); // Highland horizon haze
  domeGrad.addColorStop(1.0, '#090C12'); // Lower cliff shadow
  domeCtx.fillStyle = domeGrad;
  domeCtx.fillRect(0, 0, 1024, 512);

  // Subtle Milky Way / Enchanted Nebula band across the upper hemisphere
  for (let n = 0; n < 18; n++) {
    const nx = n * 62 + 20;
    const ny = 120 + Math.sin(n * 0.45) * 48;
    const nGrad = domeCtx.createRadialGradient(nx, ny, 6, nx, ny, 95);
    nGrad.addColorStop(0, n % 2 === 0 ? 'rgba(110, 155, 235, 0.14)' : 'rgba(195, 165, 110, 0.08)');
    nGrad.addColorStop(1, 'rgba(15, 25, 48, 0)');
    domeCtx.fillStyle = nGrad;
    domeCtx.fillRect(nx - 95, ny - 95, 190, 190);
  }

  // Crisp stars in upper celestial hemisphere
  for (let s = 0; s < 520; s++) {
    const sx = Math.floor(seededNoise(s, 11, 21) * 1024);
    const sy = Math.floor(seededNoise(s, 37, 43) * 265);
    const rad = s % 17 === 0 ? 2.1 : s % 5 === 0 ? 1.3 : 0.85;
    domeCtx.fillStyle = s % 9 === 0 ? '#FFE6A8' : s % 6 === 0 ? '#BFD9FF' : '#F4F8FF';
    domeCtx.globalAlpha = 0.35 + seededNoise(s, 59, 17) * 0.65;
    domeCtx.beginPath();
    domeCtx.arc(sx, sy, rad, 0, Math.PI * 2);
    domeCtx.fill();
  }
  domeCtx.globalAlpha = 1;
  const enchantedSkyDome = configureTexture(domeC, maxAnisotropy, true, 1, 1);
  enchantedSkyDome.wrapS = THREE.RepeatWrapping;
  enchantedSkyDome.wrapT = THREE.ClampToEdgeWrapping;

  // 10. Soft Radial Contact Shadow
  const [shadC, shadCtx] = makeCanvas(128, 128);
  const sg = shadCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sg.addColorStop(0, 'rgba(6, 8, 12, 0.72)');
  sg.addColorStop(0.55, 'rgba(6, 8, 12, 0.34)');
  sg.addColorStop(1, 'rgba(6, 8, 12, 0)');
  shadCtx.fillStyle = sg;
  shadCtx.fillRect(0, 0, 128, 128);
  const contactShadow = configureTexture(shadC, 1, false, 1, 1);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 10b. Radial Additive Priority Aura Glow Texture (tinted per task priority)
  const [auraC, auraCtx] = makeCanvas(128, 128);
  const ag = auraCtx.createRadialGradient(64, 64, 14, 64, 64, 62);
  ag.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
  ag.addColorStop(0.45, 'rgba(255, 255, 255, 0.92)');
  ag.addColorStop(0.76, 'rgba(255, 255, 255, 0.42)');
  ag.addColorStop(1, 'rgba(255, 255, 255, 0)');
  auraCtx.fillStyle = ag;
  auraCtx.fillRect(0, 0, 128, 128);
  const priorityAura = configureTexture(auraC, maxAnisotropy, true, 1, 1);
  priorityAura.wrapS = THREE.ClampToEdgeWrapping;
  priorityAura.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Pensieve Swirling Silver Memory Liquid
  const [penC, penCtx] = makeCanvas(256, 256);
  const pg = penCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
  pg.addColorStop(0, '#F2F9FF');
  pg.addColorStop(0.45, '#8BC0E8');
  pg.addColorStop(1, '#192A40');
  penCtx.fillStyle = pg;
  penCtx.fillRect(0, 0, 256, 256);
  penCtx.strokeStyle = 'rgba(255,255,255,0.5)';
  penCtx.lineWidth = 3;
  for (let a = 0; a < 5; a++) {
    penCtx.beginPath();
    for (let t = 0; t < 40; t++) {
      const ang = a * 1.25 + t * 0.16;
      const rad = 14 + t * 2.5;
      const px = 128 + Math.cos(ang) * rad;
      const py = 128 + Math.sin(ang) * rad;
      if (t === 0) penCtx.moveTo(px, py);
      else penCtx.lineTo(px, py);
    }
    penCtx.stroke();
  }
  const pensieveSwirl = configureTexture(penC, maxAnisotropy, true, 1, 1);

  // 12. Codex Runic Code Slate
  const [slateC, slateCtx] = makeCanvas(256, 160);
  slateCtx.fillStyle = '#0E161E';
  slateCtx.fillRect(0, 0, 256, 160);
  slateCtx.strokeStyle = '#C9A45C';
  slateCtx.lineWidth = 4;
  slateCtx.strokeRect(6, 6, 244, 148);
  const lineColors = ['#66D9EF', '#A6E22E', '#F4ECD8', '#C9A45C', '#FD971F'];
  for (let l = 0; l < 9; l++) {
    slateCtx.fillStyle = lineColors[l % lineColors.length];
    const w = 70 + ((l * 47) % 130);
    slateCtx.fillRect(20 + (l % 2) * 14, 22 + l * 13, w, 6);
  }
  const codeSlate = configureTexture(slateC, maxAnisotropy, true, 1, 1);

  // 13. Gothic Stained Glass Tracery (Great Hall Lancet Windows)
  const [glassC, glassCtx] = makeCanvas(192, 384);
  const glassGrad = glassCtx.createLinearGradient(0, 0, 0, 384);
  glassGrad.addColorStop(0, '#43699C');
  glassGrad.addColorStop(0.5, '#284673');
  glassGrad.addColorStop(1, '#1A2D4D');
  glassCtx.fillStyle = glassGrad;
  glassCtx.fillRect(0, 0, 192, 384);
  glassCtx.strokeStyle = '#181C24';
  glassCtx.lineWidth = 4;
  for (let i = -384; i < 384; i += 32) {
    glassCtx.beginPath();
    glassCtx.moveTo(0, i);
    glassCtx.lineTo(192, i + 192);
    glassCtx.stroke();
    glassCtx.beginPath();
    glassCtx.moveTo(192, i);
    glassCtx.lineTo(0, i + 192);
    glassCtx.stroke();
  }
  glassCtx.fillStyle = '#C9A45C';
  glassCtx.beginPath();
  glassCtx.arc(96, 82, 42, 0, Math.PI * 2);
  glassCtx.fill();
  const qColors = ['#991B1B', '#1D4ED8', '#D97706', '#047857'];
  qColors.forEach((qc, qi) => {
    glassCtx.fillStyle = qc;
    glassCtx.beginPath();
    glassCtx.moveTo(96, 82);
    glassCtx.arc(96, 82, 34, (qi * Math.PI) / 2, ((qi + 1) * Math.PI) / 2);
    glassCtx.closePath();
    glassCtx.fill();
  });
  glassCtx.strokeStyle = '#14171D';
  glassCtx.lineWidth = 5;
  glassCtx.strokeRect(4, 4, 184, 376);
  const stainedGlass = configureTexture(glassC, maxAnisotropy, true, 1, 1);

  // 14. Marauder's Map Aged Parchment
  const [mapC, mapCtx] = makeCanvas(256, 192);
  mapCtx.fillStyle = '#DFCFAF';
  mapCtx.fillRect(0, 0, 256, 192);
  mapCtx.strokeStyle = '#6E4C2D';
  mapCtx.lineWidth = 3;
  mapCtx.strokeRect(8, 8, 240, 176);
  mapCtx.strokeStyle = 'rgba(110, 76, 45, 0.55)';
  mapCtx.lineWidth = 1.5;
  mapCtx.strokeRect(24, 24, 90, 56);
  mapCtx.strokeRect(134, 24, 96, 56);
  mapCtx.strokeRect(48, 96, 160, 68);
  mapCtx.fillStyle = '#7C2D12';
  for (let f = 0; f < 14; f++) {
    mapCtx.fillRect(32 + f * 14, 86 + (f % 2) * 4, 5, 3);
  }
  mapCtx.fillStyle = '#4A2E1B';
  mapCtx.font = 'bold 11px Georgia, serif';
  mapCtx.textAlign = 'center';
  mapCtx.fillText('MARAUDER LEDGER', 128, 176);
  const maraudersMap = configureTexture(mapC, maxAnisotropy, true, 1, 1);

  // 15. Rich Heraldic House Banners
  const makeBanner = (
    primary: string,
    secondary: string,
    trim: string,
    emblem: 'lion' | 'eagle' | 'badger' | 'serpent',
  ) => {
    const [bc, bctx] = makeCanvas(160, 320);
    bctx.fillStyle = primary;
    bctx.fillRect(0, 0, 160, 320);
    bctx.fillStyle = secondary;
    bctx.fillRect(0, 212, 160, 26);
    bctx.fillRect(0, 250, 160, 14);

    bctx.strokeStyle = trim;
    bctx.lineWidth = 10;
    bctx.strokeRect(7, 7, 146, 306);

    bctx.fillStyle = trim;
    bctx.beginPath();
    bctx.moveTo(80, 46);
    bctx.lineTo(126, 62);
    bctx.lineTo(118, 134);
    bctx.lineTo(80, 164);
    bctx.lineTo(42, 134);
    bctx.lineTo(34, 62);
    bctx.closePath();
    bctx.fill();

    bctx.fillStyle = primary;
    bctx.beginPath();
    bctx.moveTo(80, 54);
    bctx.lineTo(118, 68);
    bctx.lineTo(111, 130);
    bctx.lineTo(80, 155);
    bctx.lineTo(49, 130);
    bctx.lineTo(42, 68);
    bctx.closePath();
    bctx.fill();

    bctx.fillStyle = trim;
    if (emblem === 'lion') {
      bctx.beginPath();
      bctx.arc(80, 92, 18, 0, Math.PI * 2);
      bctx.fill();
      bctx.fillRect(72, 108, 16, 26);
      bctx.fillRect(62, 70, 36, 8);
    } else if (emblem === 'eagle') {
      bctx.beginPath();
      bctx.moveTo(80, 74);
      bctx.lineTo(112, 92);
      bctx.lineTo(94, 104);
      bctx.lineTo(88, 134);
      bctx.lineTo(72, 134);
      bctx.lineTo(66, 104);
      bctx.lineTo(48, 92);
      bctx.closePath();
      bctx.fill();
    } else if (emblem === 'badger') {
      bctx.fillRect(58, 82, 44, 10);
      bctx.fillRect(54, 100, 52, 12);
      bctx.fillRect(64, 120, 32, 10);
    } else {
      bctx.lineWidth = 8;
      bctx.strokeStyle = trim;
      bctx.beginPath();
      bctx.moveTo(96, 76);
      bctx.bezierCurveTo(56, 76, 58, 106, 82, 108);
      bctx.bezierCurveTo(106, 110, 102, 136, 66, 136);
      bctx.stroke();
    }

    return configureTexture(bc, maxAnisotropy, true, 1, 1);
  };

  const banners = {
    gryffindor: makeBanner('#74161D', '#B98E1D', '#E6B93A', 'lion'),
    ravenclaw: makeBanner('#18335B', '#9D713B', '#CD9A5B', 'eagle'),
    hufflepuff: makeBanner('#D1A01E', '#1F1D1A', '#1E1D1B', 'badger'),
    slytherin: makeBanner('#144B32', '#95A2AD', '#CBD5E1', 'serpent'),
  };

  // 16. Tapestry of Barnabas the Barmy (Teaching Ballet to Trolls)
  const [barC, barCtx] = makeCanvas(256, 320);
  barCtx.fillStyle = '#4A1E28';
  barCtx.fillRect(0, 0, 256, 320);
  // Woven tapestry thread grain
  barCtx.strokeStyle = 'rgba(214, 178, 108, 0.14)';
  barCtx.lineWidth = 1;
  for (let y = 0; y < 320; y += 4) {
    barCtx.beginPath();
    barCtx.moveTo(0, y);
    barCtx.lineTo(256, y);
    barCtx.stroke();
  }
  barCtx.strokeStyle = '#C9A45C';
  barCtx.lineWidth = 10;
  barCtx.strokeRect(10, 10, 236, 300);
  barCtx.strokeStyle = '#7C5828';
  barCtx.lineWidth = 3;
  barCtx.strokeRect(20, 20, 216, 280);
  // Barnabas the Barmy in blue robe & pointed hat with baton
  barCtx.fillStyle = '#1E3A5F';
  barCtx.beginPath();
  barCtx.moveTo(58, 140);
  barCtx.lineTo(42, 260);
  barCtx.lineTo(84, 260);
  barCtx.closePath();
  barCtx.fill();
  barCtx.fillStyle = '#E6C7A3';
  barCtx.beginPath();
  barCtx.arc(62, 126, 12, 0, Math.PI * 2);
  barCtx.fill();
  barCtx.fillStyle = '#1E3A5F';
  barCtx.beginPath();
  barCtx.moveTo(46, 118);
  barCtx.lineTo(62, 72);
  barCtx.lineTo(78, 118);
  barCtx.closePath();
  barCtx.fill();
  barCtx.strokeStyle = '#E5C675';
  barCtx.lineWidth = 3;
  barCtx.beginPath();
  barCtx.moveTo(76, 156);
  barCtx.lineTo(106, 134);
  barCtx.stroke();
  // Three clumsy trolls in pink tutus
  [124, 172, 214].forEach((tx, ti) => {
    const ty = 152 + (ti % 2) * 14;
    barCtx.fillStyle = '#6C7D68';
    barCtx.beginPath();
    barCtx.ellipse(tx, ty + 28, 17, 26, 0, 0, Math.PI * 2);
    barCtx.fill();
    barCtx.beginPath();
    barCtx.arc(tx, ty - 6, 11, 0, Math.PI * 2);
    barCtx.fill();
    // Pink ballet tutu
    barCtx.fillStyle = '#F4A6BE';
    barCtx.beginPath();
    barCtx.ellipse(tx, ty + 36, 23, 8, (ti - 1) * 0.14, 0, Math.PI * 2);
    barCtx.fill();
    // Club
    barCtx.fillStyle = '#5B3E26';
    barCtx.fillRect(tx + 12, ty - 18, 6, 36);
  });
  barCtx.fillStyle = '#E8D5A7';
  barCtx.font = 'bold 11px Georgia, serif';
  barCtx.textAlign = 'center';
  barCtx.fillText('BARNABAS THE BARMY', 128, 290);
  const barnabasTapestry = configureTexture(barC, maxAnisotropy, true, 1, 1);

  // 17. The Fat Lady Portrait (Pink Silk Dress in Golden Frame)
  const [flC, flCtx] = makeCanvas(256, 320);
  const flBg = flCtx.createRadialGradient(128, 132, 24, 128, 160, 170);
  flBg.addColorStop(0, '#5A322E');
  flBg.addColorStop(1, '#1E1113');
  flCtx.fillStyle = flBg;
  flCtx.fillRect(0, 0, 256, 320);
  // Draped crimson curtain backdrop
  flCtx.fillStyle = '#6B1D2C';
  flCtx.fillRect(0, 0, 44, 320);
  flCtx.fillRect(212, 0, 44, 320);
  // Plump figure in pink silk gown
  flCtx.fillStyle = '#DB7CA2';
  flCtx.beginPath();
  flCtx.moveTo(64, 305);
  flCtx.quadraticCurveTo(66, 175, 102, 152);
  flCtx.lineTo(154, 152);
  flCtx.quadraticCurveTo(190, 175, 192, 305);
  flCtx.closePath();
  flCtx.fill();
  // Lace collar & silk folds
  flCtx.strokeStyle = '#F9D6E5';
  flCtx.lineWidth = 4;
  flCtx.beginPath();
  flCtx.arc(128, 155, 28, 0.15, Math.PI - 0.15);
  flCtx.stroke();
  // Head & curled coiffure
  flCtx.fillStyle = '#9A634C';
  flCtx.beginPath();
  flCtx.arc(128, 98, 36, 0, Math.PI * 2);
  flCtx.fill();
  flCtx.fillStyle = '#F0C7AC';
  flCtx.beginPath();
  flCtx.arc(128, 112, 26, 0, Math.PI * 2);
  flCtx.fill();
  // Rosy cheeks
  flCtx.fillStyle = 'rgba(219, 88, 106, 0.48)';
  flCtx.beginPath();
  flCtx.arc(114, 118, 6, 0, Math.PI * 2);
  flCtx.arc(142, 118, 6, 0, Math.PI * 2);
  flCtx.fill();
  flCtx.strokeStyle = '#C9A45C';
  flCtx.lineWidth = 8;
  flCtx.strokeRect(4, 4, 248, 312);
  const fatLadyPortrait = configureTexture(flC, maxAnisotropy, true, 1, 1);

  // 18. Sentient Hogwarts Headmaster Oil Portrait
  const [hmC, hmCtx] = makeCanvas(256, 320);
  const hmBg = hmCtx.createRadialGradient(128, 120, 20, 128, 160, 165);
  hmBg.addColorStop(0, '#3D2E20');
  hmBg.addColorStop(1, '#121014');
  hmCtx.fillStyle = hmBg;
  hmCtx.fillRect(0, 0, 256, 320);
  // Scholar robes
  hmCtx.fillStyle = '#4B1D2F';
  hmCtx.beginPath();
  hmCtx.moveTo(58, 312);
  hmCtx.lineTo(84, 152);
  hmCtx.lineTo(172, 152);
  hmCtx.lineTo(198, 312);
  hmCtx.closePath();
  hmCtx.fill();
  // Gold stole
  hmCtx.fillStyle = '#C9A45C';
  hmCtx.fillRect(102, 152, 14, 140);
  hmCtx.fillRect(140, 152, 14, 140);
  // Face & silver beard
  hmCtx.fillStyle = '#DDB89A';
  hmCtx.beginPath();
  hmCtx.arc(128, 108, 25, 0, Math.PI * 2);
  hmCtx.fill();
  hmCtx.fillStyle = '#E5E7EB';
  hmCtx.beginPath();
  hmCtx.moveTo(104, 118);
  hmCtx.quadraticCurveTo(128, 214, 152, 118);
  hmCtx.closePath();
  hmCtx.fill();
  // Wizard cap
  hmCtx.fillStyle = '#2B1B3D';
  hmCtx.beginPath();
  hmCtx.moveTo(92, 92);
  hmCtx.lineTo(128, 40);
  hmCtx.lineTo(164, 92);
  hmCtx.closePath();
  hmCtx.fill();
  hmCtx.strokeStyle = '#C9A45C';
  hmCtx.lineWidth = 8;
  hmCtx.strokeRect(4, 4, 248, 312);
  const headmasterPortrait = configureTexture(hmC, maxAnisotropy, true, 1, 1);

  // 19. Transfiguration Chalkboard (Vera Verto & Transformation Formulae)
  const [tcC, tcCtx] = makeCanvas(512, 256);
  tcCtx.fillStyle = '#18201E';
  tcCtx.fillRect(0, 0, 512, 256);
  // Subtle chalk smudge
  tcCtx.fillStyle = 'rgba(235, 242, 238, 0.06)';
  tcCtx.fillRect(24, 24, 464, 208);
  tcCtx.strokeStyle = 'rgba(238, 244, 240, 0.86)';
  tcCtx.lineWidth = 2.5;
  tcCtx.fillStyle = 'rgba(241, 245, 242, 0.9)';
  tcCtx.font = 'bold 20px Georgia, serif';
  tcCtx.fillText('TRANSFIGURATION · FORMULAE', 28, 42);
  tcCtx.font = '15px Georgia, serif';
  tcCtx.fillText('1. VERA VERTO (Animal -> Silver Goblet)', 28, 80);
  tcCtx.fillText('2. MUS -> SNUFFBOX   3. BEETLE -> BUTTON', 28, 108);
  tcCtx.fillText('GAMP’S LAW OF ELEMENTAL TRANSFIGURATION', 28, 214);
  // Geometric alchemy circle & arrow diagram
  tcCtx.beginPath();
  tcCtx.arc(140, 158, 34, 0, Math.PI * 2);
  tcCtx.stroke();
  tcCtx.strokeRect(118, 136, 44, 44);
  tcCtx.beginPath();
  tcCtx.moveTo(192, 158);
  tcCtx.lineTo(290, 158);
  tcCtx.lineTo(278, 150);
  tcCtx.moveTo(290, 158);
  tcCtx.lineTo(278, 166);
  tcCtx.stroke();
  // Goblet chalk outline
  tcCtx.beginPath();
  tcCtx.moveTo(332, 128);
  tcCtx.lineTo(382, 128);
  tcCtx.lineTo(364, 158);
  tcCtx.lineTo(350, 158);
  tcCtx.closePath();
  tcCtx.stroke();
  tcCtx.beginPath();
  tcCtx.moveTo(357, 158);
  tcCtx.lineTo(357, 186);
  tcCtx.moveTo(338, 186);
  tcCtx.lineTo(376, 186);
  tcCtx.stroke();
  const transfigChalkboard = configureTexture(tcC, maxAnisotropy, true, 1, 1);

  // 20. Potions Dungeon Blackboard (Snape's Brewing Notes)
  const [pbC, pbCtx] = makeCanvas(512, 256);
  pbCtx.fillStyle = '#141B19';
  pbCtx.fillRect(0, 0, 512, 256);
  pbCtx.strokeStyle = 'rgba(209, 250, 229, 0.72)';
  pbCtx.lineWidth = 2;
  pbCtx.fillStyle = 'rgba(236, 253, 245, 0.9)';
  pbCtx.font = 'bold 19px Georgia, serif';
  pbCtx.fillText('ADVANCED POTION-MAKING · DUNGEON V', 28, 42);
  pbCtx.font = '15px Georgia, serif';
  pbCtx.fillText('1. Crush Sopophorous Bean w/ flat silver dagger', 28, 82);
  pbCtx.fillText('2. Stir 7x counter-clockwise, then 1x clockwise', 28, 112);
  pbCtx.fillText('3. Simmer until pale lilac vapor rises', 28, 142);
  pbCtx.fillStyle = 'rgba(110, 231, 183, 0.85)';
  pbCtx.fillText('VERITASERUM  ·  FELIX FELICIS  ·  POLYJUICE', 28, 212);
  // Cauldron & spiral stir diagram
  pbCtx.beginPath();
  pbCtx.arc(418, 134, 34, 0, Math.PI, false);
  pbCtx.stroke();
  pbCtx.beginPath();
  pbCtx.arc(418, 110, 18, 0.4, Math.PI * 1.85);
  pbCtx.stroke();
  const potionsBlackboard = configureTexture(pbC, maxAnisotropy, true, 1, 1);

  // 21. Moody's Foe-Glass Mirror Texture (Shadowy Figures in Smoky Slate)
  const [fgC, fgCtx] = makeCanvas(256, 384);
  const fgGrad = fgCtx.createRadialGradient(128, 180, 16, 128, 192, 180);
  fgGrad.addColorStop(0, '#36546E');
  fgGrad.addColorStop(0.55, '#192938');
  fgGrad.addColorStop(1, '#0B1117');
  fgCtx.fillStyle = fgGrad;
  fgCtx.fillRect(0, 0, 256, 384);
  // Smoky diagonal mist streaks
  fgCtx.strokeStyle = 'rgba(147, 197, 253, 0.2)';
  fgCtx.lineWidth = 14;
  for (let s = 0; s < 6; s++) {
    fgCtx.beginPath();
    fgCtx.moveTo(20 + s * 36, 340);
    fgCtx.quadraticCurveTo(128, 192, 40 + s * 32, 44);
    fgCtx.stroke();
  }
  // Three shadowy enemy silhouettes in mist
  [
    [82, 160, 0.85],
    [130, 134, 1.05],
    [176, 174, 0.8],
  ].forEach(([sx, sy, sc]) => {
    fgCtx.fillStyle = 'rgba(7, 12, 18, 0.82)';
    fgCtx.beginPath();
    fgCtx.arc(sx, sy, 22 * sc, 0, Math.PI * 2);
    fgCtx.fill();
    fgCtx.beginPath();
    fgCtx.moveTo(sx - 34 * sc, sy + 96 * sc);
    fgCtx.quadraticCurveTo(sx, sy + 8 * sc, sx + 34 * sc, sy + 96 * sc);
    fgCtx.closePath();
    fgCtx.fill();
    // Foe eye glints
    fgCtx.fillStyle = '#38BDF8';
    fgCtx.fillRect(sx - 7 * sc, sy - 2 * sc, 4, 3);
    fgCtx.fillRect(sx + 3 * sc, sy - 2 * sc, 4, 3);
  });
  const foeGlass = configureTexture(fgC, maxAnisotropy, true, 1, 1);

  // 22. Gryffindor Woven Scarlet & Gold Hearth Rug
  const [grC, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#6A141C';
  grCtx.fillRect(0, 0, 256, 256);
  grCtx.strokeStyle = '#C89828';
  grCtx.lineWidth = 14;
  grCtx.strokeRect(14, 14, 228, 228);
  grCtx.strokeStyle = '#991B1B';
  grCtx.lineWidth = 6;
  grCtx.strokeRect(28, 28, 200, 200);
  grCtx.fillStyle = '#8F1D26';
  grCtx.fillRect(36, 36, 184, 184);
  // Central gold diamond medallion
  grCtx.fillStyle = '#C89828';
  grCtx.beginPath();
  grCtx.moveTo(128, 56);
  grCtx.lineTo(196, 128);
  grCtx.lineTo(128, 200);
  grCtx.lineTo(60, 128);
  grCtx.closePath();
  grCtx.fill();
  grCtx.fillStyle = '#5B1118';
  grCtx.beginPath();
  grCtx.moveTo(128, 74);
  grCtx.lineTo(178, 128);
  grCtx.lineTo(128, 182);
  grCtx.lineTo(78, 128);
  grCtx.closePath();
  grCtx.fill();
  const gryffindorRug = configureTexture(grC, maxAnisotropy, true, 1, 1);

  // 23. Hufflepuff Honey & Patchwork Badger Sett Rug
  const [hrC, hrCtx] = makeCanvas(256, 256);
  hrCtx.fillStyle = '#B8841B';
  hrCtx.fillRect(0, 0, 256, 256);
  const patchColors = ['#CA9624', '#312A22', '#8F6416', '#DFAC34'];
  for (let py = 0; py < 4; py++) {
    for (let px = 0; px < 4; px++) {
      hrCtx.fillStyle = patchColors[(px + py * 2) % patchColors.length];
      hrCtx.fillRect(16 + px * 56, 16 + py * 56, 52, 52);
    }
  }
  hrCtx.strokeStyle = '#1E1B18';
  hrCtx.lineWidth = 10;
  hrCtx.strokeRect(10, 10, 236, 236);
  hrCtx.strokeStyle = '#EAB308';
  hrCtx.lineWidth = 4;
  hrCtx.strokeRect(20, 20, 216, 216);
  const hufflepuffRug = configureTexture(hrC, maxAnisotropy, true, 1, 1);

  // 24. Carved Dark English Oak Wainscot Dado Paneling
  const [wsC, wsCtx] = makeCanvas(256, 128);
  wsCtx.fillStyle = '#332013';
  wsCtx.fillRect(0, 0, 256, 128);
  wsCtx.fillStyle = '#432A18';
  wsCtx.fillRect(0, 0, 256, 14);
  wsCtx.fillRect(0, 114, 256, 14);
  for (let i = 0; i < 4; i++) {
    const px = 8 + i * 62;
    wsCtx.fillStyle = '#24150B';
    wsCtx.fillRect(px, 20, 50, 88);
    wsCtx.strokeStyle = '#5C3C22';
    wsCtx.lineWidth = 3;
    wsCtx.strokeRect(px + 2, 22, 46, 84);
    wsCtx.beginPath();
    wsCtx.arc(px + 25, 42, 14, Math.PI, 0);
    wsCtx.stroke();
  }
  const wainscotWood = configureTexture(wsC, maxAnisotropy, true, 2, 1);

  // 25. Hogwarts Four-House Coat of Arms Crest
  const [hcC, hcCtx] = makeCanvas(256, 256);
  hcCtx.fillStyle = '#1E1A16';
  hcCtx.fillRect(0, 0, 256, 256);
  hcCtx.strokeStyle = '#D4AD5A';
  hcCtx.lineWidth = 10;
  hcCtx.beginPath();
  hcCtx.moveTo(42, 32);
  hcCtx.lineTo(214, 32);
  hcCtx.lineTo(214, 145);
  hcCtx.quadraticCurveTo(214, 205, 128, 228);
  hcCtx.quadraticCurveTo(42, 205, 42, 145);
  hcCtx.closePath();
  hcCtx.fillStyle = '#2B241E';
  hcCtx.fill();
  hcCtx.stroke();
  // Quartered house colors
  hcCtx.fillStyle = '#8B1C24';
  hcCtx.fillRect(54, 42, 72, 78); // Gryffindor
  hcCtx.fillStyle = '#14532D';
  hcCtx.fillRect(130, 42, 72, 78); // Slytherin
  hcCtx.fillStyle = '#CA9624';
  hcCtx.fillRect(54, 124, 72, 70); // Hufflepuff
  hcCtx.fillStyle = '#1E3A8A';
  hcCtx.fillRect(130, 124, 72, 70); // Ravenclaw
  hcCtx.fillStyle = '#F3D27A';
  hcCtx.beginPath();
  hcCtx.arc(128, 122, 22, 0, Math.PI * 2);
  hcCtx.fill();
  hcCtx.fillStyle = '#1E1A16';
  hcCtx.font = 'bold 26px Georgia, serif';
  hcCtx.textAlign = 'center';
  hcCtx.fillText('H', 128, 131);
  hcCtx.fillStyle = '#E8DFC5';
  hcCtx.font = 'bold 14px Georgia, serif';
  hcCtx.fillText('DRACO DORMIENS', 128, 246);
  const hogwartsCrest = configureTexture(hcC, maxAnisotropy, true, 1, 1);

  // 26. Slytherin Medieval Silver & Emerald Tapestry
  const [stC, stCtx] = makeCanvas(256, 384);
  stCtx.fillStyle = '#0F2E23';
  stCtx.fillRect(0, 0, 256, 384);
  stCtx.strokeStyle = '#94A3B8';
  stCtx.lineWidth = 10;
  stCtx.strokeRect(12, 12, 232, 360);
  stCtx.strokeStyle = '#34D399';
  stCtx.lineWidth = 3;
  stCtx.strokeRect(24, 24, 208, 336);
  // Winding silver serpent motif + medieval Slytherin figure
  stCtx.strokeStyle = '#CBD5E1';
  stCtx.lineWidth = 16;
  stCtx.lineCap = 'round';
  stCtx.beginPath();
  stCtx.moveTo(64, 310);
  stCtx.bezierCurveTo(190, 260, 50, 180, 175, 110);
  stCtx.bezierCurveTo(145, 70, 95, 65, 125, 52);
  stCtx.stroke();
  stCtx.fillStyle = '#10B981';
  stCtx.beginPath();
  stCtx.arc(120, 52, 6, 0, Math.PI * 2);
  stCtx.fill();
  const slytherinTapestry = configureTexture(stC, maxAnisotropy, true, 1, 1);

  // 27. Gryffindor "Lady & the Unicorn" Style Crimson Tapestry
  const [gtC, gtCtx] = makeCanvas(256, 384);
  gtCtx.fillStyle = '#74161D';
  gtCtx.fillRect(0, 0, 256, 384);
  gtCtx.strokeStyle = '#D4AD5A';
  gtCtx.lineWidth = 10;
  gtCtx.strokeRect(12, 12, 232, 360);
  // Millefleur navy oval island
  gtCtx.fillStyle = '#1A2B4C';
  gtCtx.beginPath();
  gtCtx.ellipse(128, 210, 82, 116, 0, 0, Math.PI * 2);
  gtCtx.fill();
  // Golden lion & white unicorn silhouettes
  gtCtx.fillStyle = '#F2EFE9';
  gtCtx.beginPath();
  gtCtx.ellipse(98, 225, 24, 15, -0.2, 0, Math.PI * 2);
  gtCtx.fill();
  gtCtx.fillRect(108, 188, 12, 32);
  gtCtx.fillStyle = '#E5B94C';
  gtCtx.beginPath();
  gtCtx.arc(158, 205, 19, 0, Math.PI * 2);
  gtCtx.fill();
  gtCtx.fillRect(142, 222, 32, 26);
  const gryffindorUnicornTapestry = configureTexture(gtC, maxAnisotropy, true, 1, 1);

  // 28. Classroom 3C DADA Blackboard (Boggarts / Expecto Patronum)
  const [dbC, dbCtx] = makeCanvas(512, 256);
  dbCtx.fillStyle = '#181C22';
  dbCtx.fillRect(0, 0, 512, 256);
  dbCtx.strokeStyle = '#475569';
  dbCtx.lineWidth = 10;
  dbCtx.strokeRect(6, 6, 500, 244);
  dbCtx.fillStyle = '#E2E8F0';
  dbCtx.font = 'bold 26px Georgia, serif';
  dbCtx.fillText('DEFENCE AGAINST THE DARK ARTS', 24, 44);
  dbCtx.fillStyle = '#7DD3FC';
  dbCtx.font = '20px Georgia, serif';
  dbCtx.fillText('I. Boggarts -> Incantation: "Riddikulus!"', 28, 92);
  dbCtx.fillText('II. Dementor Ward -> "Expecto Patronum"', 28, 130);
  dbCtx.fillStyle = '#FCD34D';
  dbCtx.font = '18px monospace';
  dbCtx.fillText('Dark Detectors: Sneakoscope | Foe-Glass | Secrecy Sensor', 28, 174);
  dbCtx.strokeStyle = '#38BDF8';
  dbCtx.lineWidth = 3;
  dbCtx.beginPath();
  dbCtx.arc(430, 125, 42, 0, Math.PI * 2);
  dbCtx.stroke();
  dbCtx.beginPath();
  dbCtx.moveTo(430, 83);
  dbCtx.lineTo(430, 167);
  dbCtx.moveTo(388, 125);
  dbCtx.lineTo(472, 125);
  dbCtx.stroke();
  const dadaBlackboard = configureTexture(dbC, maxAnisotropy, true, 1, 1);

  // 29. Ravenclaw Celestial Astronomy Chart Mural
  const [acC, acCtx] = makeCanvas(256, 256);
  acCtx.fillStyle = '#0B1736';
  acCtx.fillRect(0, 0, 256, 256);
  acCtx.strokeStyle = '#C9A45C';
  acCtx.lineWidth = 6;
  acCtx.strokeRect(8, 8, 240, 240);
  acCtx.lineWidth = 2;
  [44, 78, 106].forEach((r) => {
    acCtx.beginPath();
    acCtx.arc(128, 128, r, 0, Math.PI * 2);
    acCtx.stroke();
  });
  acCtx.fillStyle = '#FDE68A';
  for (let i = 0; i < 28; i++) {
    const sx = 24 + seededNoise(i, 1, 77) * 208;
    const sy = 24 + seededNoise(i, 2, 77) * 208;
    acCtx.beginPath();
    acCtx.arc(sx, sy, i % 4 === 0 ? 3 : 1.5, 0, Math.PI * 2);
    acCtx.fill();
  }
  const astronomyChart = configureTexture(acC, maxAnisotropy, true, 1, 1);

  // 30. Trophy Room Silver & Gold House Award Shields
  const [qsC, qsCtx] = makeCanvas(256, 128);
  qsCtx.fillStyle = '#2B1D13';
  qsCtx.fillRect(0, 0, 256, 128);
  qsCtx.strokeStyle = '#D4AD5A';
  qsCtx.lineWidth = 6;
  qsCtx.strokeRect(6, 6, 244, 116);
  [64, 128, 192].forEach((sx, idx) => {
    qsCtx.fillStyle = idx === 1 ? '#D4AD5A' : '#CBD5E1';
    qsCtx.beginPath();
    qsCtx.moveTo(sx - 22, 28);
    qsCtx.lineTo(sx + 22, 28);
    qsCtx.lineTo(sx + 20, 74);
    qsCtx.lineTo(sx, 102);
    qsCtx.lineTo(sx - 20, 74);
    qsCtx.closePath();
    qsCtx.fill();
    qsCtx.fillStyle = idx === 0 ? '#991B1B' : idx === 1 ? '#1E3A8A' : '#14532D';
    qsCtx.fillRect(sx - 9, 44, 18, 22);
  });
  const quidditchShields = configureTexture(qsC, maxAnisotropy, true, 1, 1);

  return {
    stoneFloor,
    stoneFloorNormal,
    stoneFloorBump,
    stoneFloorRoughness,
    corridorStone,
    corridorStoneNormal,
    corridorStoneRoughness,
    woodParquet,
    woodParquetNormal,
    woodParquetRoughness,
    dungeonSlate,
    dungeonSlateNormal,
    dungeonSlateRoughness,
    marbleTile,
    marbleTileNormal,
    marbleTileRoughness,
    stoneWall,
    stoneWallBump,
    pillarStone,
    pillarStoneBump,
    darkOak,
    darkOakNormal,
    darkOakBump,
    darkOakRoughness,
    velvetRunner,
    velvetRunnerNormal,
    velvetRunnerBump,
    velvetRunnerRoughness,
    carvedGoldBump,
    parchment,
    starryCeiling,
    enchantedSkyDome,
    contactShadow,
    priorityAura,
    pensieveSwirl,
    codeSlate,
    stainedGlass,
    maraudersMap,
    barnabasTapestry,
    fatLadyPortrait,
    headmasterPortrait,
    transfigChalkboard,
    potionsBlackboard,
    foeGlass,
    gryffindorRug,
    hufflepuffRug,
    wainscotWood,
    hogwartsCrest,
    slytherinTapestry,
    gryffindorUnicornTapestry,
    dadaBlackboard,
    astronomyChart,
    quidditchShields,
    banners,
    dispose: () => {
      stoneFloor.dispose();
      stoneFloorNormal.dispose();
      stoneFloorBump.dispose();
      stoneFloorRoughness.dispose();
      corridorStone.dispose();
      corridorStoneNormal.dispose();
      corridorStoneRoughness.dispose();
      woodParquet.dispose();
      woodParquetNormal.dispose();
      woodParquetRoughness.dispose();
      dungeonSlate.dispose();
      dungeonSlateNormal.dispose();
      dungeonSlateRoughness.dispose();
      marbleTile.dispose();
      marbleTileNormal.dispose();
      marbleTileRoughness.dispose();
      stoneWall.dispose();
      stoneWallBump.dispose();
      pillarStone.dispose();
      pillarStoneBump.dispose();
      darkOak.dispose();
      darkOakNormal.dispose();
      darkOakBump.dispose();
      darkOakRoughness.dispose();
      velvetRunner.dispose();
      velvetRunnerNormal.dispose();
      velvetRunnerBump.dispose();
      velvetRunnerRoughness.dispose();
      carvedGoldBump.dispose();
      parchment.dispose();
      starryCeiling.dispose();
      enchantedSkyDome.dispose();
      contactShadow.dispose();
      priorityAura.dispose();
      pensieveSwirl.dispose();
      codeSlate.dispose();
      stainedGlass.dispose();
      maraudersMap.dispose();
      barnabasTapestry.dispose();
      fatLadyPortrait.dispose();
      headmasterPortrait.dispose();
      transfigChalkboard.dispose();
      potionsBlackboard.dispose();
      foeGlass.dispose();
      gryffindorRug.dispose();
      hufflepuffRug.dispose();
      wainscotWood.dispose();
      hogwartsCrest.dispose();
      slytherinTapestry.dispose();
      gryffindorUnicornTapestry.dispose();
      dadaBlackboard.dispose();
      astronomyChart.dispose();
      quidditchShields.dispose();
      Object.values(banners).forEach((b) => b.dispose());
    },
  };
}
