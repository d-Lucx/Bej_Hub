import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { atlasFrame, getCharacterAtlas, ILLUSTRATED_CHARACTERS, SPRITE_STATES,
  type IllustratedCharacter, type SpriteState } from '../src/hogwarts/asset-catalog.ts';

// Original low-resolution drawings. Coordinates are frame-local and all poses share a floor line.
const palettes = {
  dumbledore: { dark: '#272241', cloth: '#46366b', lit: '#766098', hair: '#bcb4bd', hairLit: '#f5dec5' },
  mcgonagall: { dark: '#142d2d', cloth: '#295347', lit: '#4b7964', hair: '#534a54', hairLit: '#afa0a2' },
  hermione: { dark: '#25293b', cloth: '#3b4563', lit: '#627597', hair: '#5d3227', hairLit: '#b06c42' },
} satisfies Record<IllustratedCharacter, Record<string, string>>;
type Point = [number, number];
type Polygon = (colour: string, ...points: Point[]) => void;

function drawCharacter(id: IllustratedCharacter, state: SpriteState, frame: number, poly: Polygon) {
  const { dark, cloth, lit, hair, hairLit } = palettes[id];
  const ink = '#211a23', gold = '#d6a65b', warmGold = '#f5cf85', skin = '#dd9d76';
  const stride = state === 'walk' ? [4, 7, 4, -4, -7, -4][frame] : 0;
  const sway = state === 'walk' ? [0, -2, -1, 0, -2, -1][frame] :
    state === 'idle' ? [0, -1, -2, -1][frame] : state === 'error' ? -3 - frame : 0;
  const lean = state === 'work' ? 2 : state === 'blocked' ? -2 : 0;
  const box = (colour: string, x: number, y: number, w: number, h: number) =>
    poly(colour, [x, y], [x + w, y], [x + w, y + h], [x, y + h]);
  const head = (colour: string, ...points: Point[]) =>
    poly(colour, ...points.map(([x, y]): Point => [x + lean, y + sway]));

  // Far foot lifts during locomotion. The near sole always meets y=88.
  const farX = 34 - stride, farY = stride < 0 ? 82 : 86;
  poly(ink, [32, 70], [39, 70], [farX + 5, farY - 4], [farX + 9, farY],
    [farX + 8, farY + 2], [farX - 2, farY + 2], [farX - 3, farY - 2]);
  box('#775141', farX + 2, farY - 2, 5, 1);
  const foot = 25 + stride;
  poly(ink, [24, 69], [32, 69], [foot + 4, 82], [foot + 9, 84],
    [foot + 9, 88], [foot - 3, 88], [foot - 4, 85]);
  poly('#765346', [foot, 82], [foot + 4, 83], [foot + 8, 85], [foot - 1, 85]);

  poly(ink, [23, 35 + sway], [35, 34 + sway], [43, 43 + sway], [40, 61],
    [45 - stride, 77], [38 - stride, 82], [23 + stride, 82], [16 + stride, 77], [21, 54], [17, 45 + sway]);
  poly(dark, [23, 38 + sway], [35, 37 + sway], [40, 45], [37, 62], [42 - stride, 76],
    [36 - stride, 80], [23 + stride, 80], [19 + stride, 76], [24, 53], [19, 46]);
  poly(cloth, [23, 38 + sway], [31, 40 + sway], [34, 64], [30 + stride, 79],
    [21 + stride, 76], [25, 57], [21, 47]);
  poly(lit, [24, 41 + sway], [29, 43], [29, 60], [23 + stride, 75], [25, 59], [24, 49]);
  poly(gold, [31, 47], [33, 47], [34, 60], [31 + stride, 79], [29 + stride, 79], [32, 61]);
  poly(warmGold, [21 + stride, 76], [28 + stride, 78], [36 - stride, 78], [35 - stride, 80], [22 + stride, 79]);
  box(gold, 34, 55, 2, 2);
  box(gold, 34, 62, 2, 2);

  // Head drawn three-quarter facing the warm light. Each profile has its own silhouette.
  head(ink, [22, 25], [21, 18], [26, 13], [35, 13], [40, 19], [41, 28], [38, 35],
    [33, 38], [25, 35]);
  head(skin, [25, 22], [32, 19], [38, 23], [38, 28], [41, 29], [38, 31],
    [36, 35], [29, 35], [26, 31], [24, 30]);
  head('#f1bf8c', [27, 23], [33, 21], [37, 24], [35, 27], [29, 27], [28, 31], [26, 29]);
  head(ink, [29, 25], [32, 25], [32, 27], [29, 27]);
  head(ink, [35, 24], [38, 24], [38, 26], [35, 26]);
  head('#936151', [33, 32], [37, 32], [36, 33], [33, 33]);
  if (id === 'dumbledore') {
    head(hair, [22, 21], [27, 21], [27, 29], [32, 33], [37, 31], [40, 34], [37, 43],
      [32, 49], [26, 44], [22, 36]);
    head(hairLit, [25, 30], [30, 34], [36, 34], [37, 37], [32, 45], [28, 41]);
    head(ink, [17, 20], [22, 16], [24, 9], [31, 6], [38, 10], [40, 16], [46, 18], [45, 21], [26, 24]);
    head(cloth, [24, 16], [26, 10], [31, 8], [36, 11], [39, 17], [29, 20]);
    head(gold, [22, 17], [40, 16], [43, 18], [27, 21]);
    head(warmGold, [29, 11], [31, 10], [32, 13], [30, 15]);
  } else if (id === 'mcgonagall') {
    head(ink, [19, 19], [17, 14], [21, 10], [26, 11], [27, 17], [24, 21]);
    head(hair, [20, 17], [19, 14], [22, 12], [25, 13], [25, 17]);
    head(hair, [21, 25], [22, 18], [27, 14], [34, 15], [39, 20], [36, 22], [32, 19], [27, 23], [26, 29], [23, 28]);
    head(hairLit, [24, 19], [28, 16], [34, 17], [30, 19], [25, 24]);
    head(gold, [28, 24], [39, 23], [39, 24], [28, 25]);
    head(gold, [27, 24], [28, 24], [29, 28], [36, 28], [36, 29], [28, 29]);
    box(warmGold, 33, 43 + sway, 4, 3);
  } else {
    head(ink, [19, 25], [20, 18], [25, 12], [35, 12], [40, 16], [42, 21],
      [36, 23], [33, 20], [29, 23], [27, 31], [30, 37], [27, 42], [19, 40], [16, 34]);
    head(hair, [21, 25], [22, 18], [27, 14], [35, 14], [40, 20], [36, 21],
      [33, 18], [26, 24], [23, 31], [27, 37], [25, 40], [20, 38], [18, 34]);
    head(hairLit, [24, 18], [28, 15], [34, 16], [30, 18], [24, 24], [22, 31], [21, 26]);
    poly('#9a453d', [26, 37 + sway], [36, 38 + sway], [34, 43 + sway], [26, 42 + sway], [22, 46], [22, 40]);
    poly(warmGold, [25, 39 + sway], [34, 40 + sway], [33, 42 + sway], [25, 41 + sway]);
  }

  // Hand and sleeve follow each pose; props and cues stay inside the frame.
  const handX = state === 'walk' ? 38 - stride : state === 'work' ? 43 + frame % 3 :
    state === 'blocked' ? 43 : state === 'wait' ? 40 : state === 'error' ? 44 : 37 + frame % 3;
  const handY = state === 'work' ? 53 - Math.floor(frame / 3) * 3 : state === 'blocked' ? 43 - frame :
    state === 'wait' ? 52 : state === 'error' ? 36 + frame * 4 : 62 + sway;
  poly(ink, [35, 42 + sway], [41, 43 + sway], [handX + 4, handY - 1],
    [handX + 3, handY + 5], [handX - 3, handY + 4], [33, 51 + sway]);
  poly(lit, [35, 44 + sway], [39, 44 + sway], [handX + 1, handY],
    [handX - 3, handY + 2], [35, 50 + sway]);
  box(skin, handX, handY, 4, 4);
  box(warmGold, handX, handY, 2, 1);
  if (state === 'work') {
    poly(ink, [38, 55], [45, 53], [55, 48], [58, 55], [47, 62], [40, 61]);
    poly('#e6ba7b', [40, 55], [46, 55], [48, 60], [41, 59]);
    poly('#ffe1ab', [46, 55], [54, 50], [56, 54], [48, 60]);
    poly(warmGold, [handX + 1, handY + 2], [handX + 7, handY - 7], [handX + 8, handY - 6],
      [handX + 3, handY + 2]);
  } else if (state === 'wait') {
    box(ink, 44, 48, 8, 10);
    box(gold, 45, 49, 6, 1);
    box(gold, 45, 56, 6, 1);
    poly('#f9dba2', [46, 50], [50, 50], [49, 53], [50, 56], [46, 56], [48, 53]);
    box(warmGold, 47, 54 + frame, 2, 1);
  } else if (state === 'blocked' || state === 'error') {
    const y = state === 'blocked' ? 29 - frame : 18 + frame * 2;
    poly(ink, [48, y], [53, y - 4], [58, y], [58, y + 6], [53, y + 10], [48, y + 6]);
    box(state === 'blocked' ? '#d59846' : '#d66055', 50, y, 6, 6);
    if (state === 'blocked') box('#fff0c3', 51, y + 2, 4, 2);
    else {
      box('#ffe0ad', 52, y, 2, 3);
      box('#ffe0ad', 52, y + 4, 2, 1);
    }
  }
}

function pngChunk(name: string, content: Buffer) {
  const payload = Buffer.concat([Buffer.from(name), content]);
  let crc = 0xffffffff;
  for (const byte of payload) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const chunk = Buffer.alloc(payload.length + 8);
  chunk.writeUInt32BE(content.length);
  payload.copy(chunk, 4);
  chunk.writeUInt32BE((crc ^ 0xffffffff) >>> 0, payload.length + 4);
  return chunk;
}

const output = new URL('../public/hogwarts/atlases/', import.meta.url);
mkdirSync(output, { recursive: true });
for (const id of ILLUSTRATED_CHARACTERS) {
  const atlas = getCharacterAtlas(id);
  const rowBytes = atlas.width * 4 + 1;
  const rgba = Buffer.alloc(rowBytes * atlas.height);
  const states = Object.fromEntries(SPRITE_STATES.map(state => {
    const motion = atlas.states[state];
    const rects = Array.from({ length: motion.frames }, (_, index) => {
      const rect = atlasFrame(atlas, state, index);
      drawCharacter(id, state, index, (colour, ...vertices) => {
        const [r, g, b] = Buffer.from(colour.slice(1), 'hex');
        for (let y = 0; y < rect.h; y++) {
          for (let x = 0; x < rect.w; x++) {
            let inside = false;
            for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
              const [xi, yi] = vertices[i], [xj, yj] = vertices[j];
              if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < (xj - xi) * (y + 0.5 - yi) / (yj - yi) + xi) inside = !inside;
            }
            if (!inside) continue;
            const offset = (rect.y + y) * rowBytes + 1 + (rect.x + x) * 4;
            rgba[offset] = r;
            rgba[offset + 1] = g;
            rgba[offset + 2] = b;
            rgba[offset + 3] = 255;
          }
        }
      });
      return rect;
    });
    return [state, { ...motion, rects }];
  }));
  const header = Buffer.alloc(13);
  header.writeUInt32BE(atlas.width, 0);
  header.writeUInt32BE(atlas.height, 4);
  header[8] = 8;
  header[9] = 6;
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(rgba, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
  const pngSha256 = createHash('sha256').update(png).digest('hex');
  const image = `${id}.png`;
  const manifest = { version: 1, characterId: id, image, pngSha256, width: atlas.width, height: atlas.height,
    frameWidth: atlas.frameWidth, frameHeight: atlas.frameHeight, anchor: { x: atlas.anchorX, y: atlas.anchorY }, states };
  writeFileSync(new URL(image, output), png);
  writeFileSync(new URL(`${id}.json`, output), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`${id} ${pngSha256}`);
}
