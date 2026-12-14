import type { AgentVisualState } from '../scene/scene-types.ts';

export const SPRITE_STATES = ['idle', 'walk', 'work', 'wait', 'blocked', 'error'] as const;
export type SpriteState = (typeof SPRITE_STATES)[number];
export const ILLUSTRATED_CHARACTERS = ['dumbledore', 'mcgonagall', 'hermione'] as const;
export type IllustratedCharacter = (typeof ILLUSTRATED_CHARACTERS)[number];

const SHEET_HASHES: Record<IllustratedCharacter, string> = {
  dumbledore: '4375960462fc2d279be820dbf2b861837d250820c1ddb4f127a8ddbef893d225',
  mcgonagall: '6328c9750fec388188f90167d7c9654c0136d0eb39bd946a078743c2751a5b9e',
  hermione: 'ce3aee5604974963db8986a71991dad9cf98c3c6e74eac28b8c34e41f4d5bad7',
};

export interface SpriteStateFrame {
  frames: number;
  fps: number;
  loop: boolean;
  row: number;
}

export interface CharacterAtlasSpec {
  characterId: IllustratedCharacter;
  displayName: string;
  frameWidth: number;
  frameHeight: number;
  lightingProfile: 'warm-candle-isometric-22deg';
  layers: readonly ['shadow', 'robes_base', 'head_portrait', 'status_aura'];
  portrait: {
    width: number;
    height: number;
    altText: string;
  };
  states: Record<SpriteState, SpriteStateFrame>;
}

export interface AssetSpecification {
  assetId: string;
  category: 'environment' | 'character-atlas' | 'portrait' | 'typography-ui';
  path: string;
  provenance: string;
  license: string;
  altText: string;
  lightingProfile: 'warm-candle-isometric-22deg';
  exportSpec: {
    format: 'png' | 'json' | 'css-token';
    width: number;
    height: number;
    pixelArt: true;
    scaleFactor: number;
  };
}

function buildCharacterStates(): Record<SpriteState, SpriteStateFrame> {
  return {
    idle: { frames: 4, fps: 4, loop: true, row: 0 },
    walk: { frames: 6, fps: 8, loop: true, row: 1 },
    work: { frames: 6, fps: 6, loop: true, row: 2 },
    wait: { frames: 2, fps: 2, loop: true, row: 3 },
    blocked: { frames: 2, fps: 3, loop: true, row: 4 },
    error: { frames: 2, fps: 4, loop: false, row: 5 },
  };
}

const CHARACTER_ATLASES: Record<CharacterAtlasSpec['characterId'], CharacterAtlasSpec> = {
  dumbledore: {
    characterId: 'dumbledore',
    displayName: 'Albus Dumbledore',
    frameWidth: 64,
    frameHeight: 96,
    lightingProfile: 'warm-candle-isometric-22deg',
    layers: ['shadow', 'robes_base', 'head_portrait', 'status_aura'],
    portrait: {
      width: 64,
      height: 64,
      altText: 'Pixel portrait of Albus Dumbledore in midnight-violet wizard robes.',
    },
    states: buildCharacterStates(),
  },
  mcgonagall: {
    characterId: 'mcgonagall',
    displayName: 'Minerva McGonagall',
    frameWidth: 64,
    frameHeight: 96,
    lightingProfile: 'warm-candle-isometric-22deg',
    layers: ['shadow', 'robes_base', 'head_portrait', 'status_aura'],
    portrait: {
      width: 64,
      height: 64,
      altText: 'Pixel portrait of Minerva McGonagall in emerald planning robes and spectacles.',
    },
    states: buildCharacterStates(),
  },
  hermione: {
    characterId: 'hermione',
    displayName: 'Hermione Granger',
    frameWidth: 64,
    frameHeight: 96,
    lightingProfile: 'warm-candle-isometric-22deg',
    layers: ['shadow', 'robes_base', 'head_portrait', 'status_aura'],
    portrait: {
      width: 64,
      height: 64,
      altText: 'Pixel portrait of Hermione Granger in warm brass-gold research robes.',
    },
    states: buildCharacterStates(),
  },
};

const ASSET_SPECIFICATIONS: readonly AssetSpecification[] = Object.freeze([
  {
    assetId: 'great-hall-concept-v1',
    category: 'environment',
    path: '/hogwarts/art/great-hall-concept-v1.png',
    provenance: 'Owner-commissioned Great Hall isometric pixel concept stored locally in public/hogwarts/art.',
    license: 'Owner-exclusive personal Bej Hub asset (non-commercial)',
    altText: 'Isometric pixel art of the Hogwarts Great Hall with floating candles and three character desks.',
    lightingProfile: 'warm-candle-isometric-22deg',
    exportSpec: { format: 'png', width: 1536, height: 1024, pixelArt: true, scaleFactor: 1 },
  },
  {
    assetId: 'atlas-dumbledore-v1',
    category: 'character-atlas',
    path: '/hogwarts/atlases/dumbledore.json',
    provenance: 'Bej Hub layered pixel-sheet specification aligned to the Great Hall candle-lit 22deg grid.',
    license: 'Owner-exclusive personal Bej Hub asset (non-commercial)',
    altText: 'Six-state layered sprite atlas metadata for Albus Dumbledore.',
    lightingProfile: 'warm-candle-isometric-22deg',
    exportSpec: { format: 'json', width: 384, height: 576, pixelArt: true, scaleFactor: 2 },
  },
  {
    assetId: 'atlas-mcgonagall-v1',
    category: 'character-atlas',
    path: '/hogwarts/atlases/mcgonagall.json',
    provenance: 'Bej Hub layered pixel-sheet specification aligned to the Great Hall candle-lit 22deg grid.',
    license: 'Owner-exclusive personal Bej Hub asset (non-commercial)',
    altText: 'Six-state layered sprite atlas metadata for Minerva McGonagall.',
    lightingProfile: 'warm-candle-isometric-22deg',
    exportSpec: { format: 'json', width: 384, height: 576, pixelArt: true, scaleFactor: 2 },
  },
  {
    assetId: 'atlas-hermione-v1',
    category: 'character-atlas',
    path: '/hogwarts/atlases/hermione.json',
    provenance: 'Bej Hub layered pixel-sheet specification aligned to the Great Hall candle-lit 22deg grid.',
    license: 'Owner-exclusive personal Bej Hub asset (non-commercial)',
    altText: 'Six-state layered sprite atlas metadata for Hermione Granger.',
    lightingProfile: 'warm-candle-isometric-22deg',
    exportSpec: { format: 'json', width: 384, height: 576, pixelArt: true, scaleFactor: 2 },
  },
  {
    assetId: 'portrait-frames-v1',
    category: 'portrait',
    path: '/hogwarts/portraits/frames-v1.png',
    provenance: 'Bej Hub CSS/pixel medallion portraits with brass frame tokens in app/hogwarts/hogwarts.css.',
    license: 'Owner-exclusive personal Bej Hub asset (non-commercial)',
    altText: 'Brass-framed circular character portraits for Hogwarts Office inspectors and buttons.',
    lightingProfile: 'warm-candle-isometric-22deg',
    exportSpec: { format: 'png', width: 192, height: 64, pixelArt: true, scaleFactor: 2 },
  },
  {
    assetId: 'hogwarts-obsidian-palette-v1',
    category: 'typography-ui',
    path: '/hogwarts/hogwarts.css',
    provenance: 'Local Bej Hub Hogwarts UI palette (#141118 obsidian, #e2bb6f brass-gold, 44px responsive touch targets).',
    license: 'Owner-exclusive personal Bej Hub style sheet (non-commercial)',
    altText: 'Obsidian & brass-gold Hogwarts Office visual theme stylesheet.',
    lightingProfile: 'warm-candle-isometric-22deg',
    exportSpec: { format: 'css-token', width: 960, height: 640, pixelArt: true, scaleFactor: 1 },
  },
]);

export function listAssetSpecifications(): AssetSpecification[] {
  return ASSET_SPECIFICATIONS.map(spec => ({ ...spec, exportSpec: { ...spec.exportSpec } }));
}

export function getCharacterAtlas(characterId: IllustratedCharacter) {
  const atlas = CHARACTER_ATLASES[characterId];
  if (!atlas) throw Error('Unknown Hogwarts character atlas.');
  return {
    ...structuredClone(atlas),
    image: `/hogwarts/atlases/${characterId}.png`,
    pngSha256: SHEET_HASHES[characterId],
    anchorX: 32,
    anchorY: 88,
    width: 384,
    height: 576,
  };
}

export function atlasFrame(atlas: CharacterAtlasSpec, state: SpriteState, column: number) {
  return { x: column * atlas.frameWidth, y: atlas.states[state].row * atlas.frameHeight,
    w: atlas.frameWidth, h: atlas.frameHeight };
}

export function createCharacterFrameClock(atlas: CharacterAtlasSpec) {
  let current: SpriteState | undefined;
  let started = 0;
  let wasFrozen = false;
  return (state: SpriteState, now: number, frozen: boolean) => {
    if (state !== current || frozen || wasFrozen || now < started) started = now;
    current = state;
    wasFrozen = frozen;
    const { frames, fps, loop } = atlas.states[state];
    const index = Math.floor((now - started) * fps / 1000);
    return loop ? index % frames : Math.min(index, frames - 1);
  };
}

const AGENT_SPRITES: Record<AgentVisualState, SpriteState> = {
  idle: 'idle', working: 'work', busy: 'work', handing_off: 'work',
  waiting_for_approval: 'wait', offline: 'blocked', error: 'error',
};

export function characterSpriteState(state: AgentVisualState, walking: boolean): SpriteState {
  return walking ? 'walk' : AGENT_SPRITES[state];
}
