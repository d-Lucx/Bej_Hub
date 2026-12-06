import { castleHandoffWaypoints } from './castle-handoff.ts';
import { castleStops } from './castle-walk.ts';

type AmbientCharacter = {
  id: string;
  route: readonly [string, ...string[]];
  robe: number;
  trim: number;
  scale?: number;
  shape?: 'elf' | 'owl' | 'hat';
};

export const castleAmbientCharacters: readonly AmbientCharacter[] = [
  { id: 'ron-weasley', route: ['0,6', '1,6', '0,6', '0,7', '0,6'], robe: 0x80524b, trim: 0xc07048 },
  { id: 'luna-lovegood', route: ['1,-3', '2,-3', '2,-2', '1,-2', '1,-3'], robe: 0x50668f, trim: 0xe0cc98 },
  { id: 'cedric-diggory', route: ['-1,12', '0,12', '0,13', '-1,13', '-1,12'], robe: 0x827048, trim: 0xe1b659 },
  { id: 'filius-flitwick', route: ['6,-4', '7,-4', '7,-3', '6,-3', '6,-4'], robe: 0x68587f, trim: 0xd6c1a0, scale: 0.73 },
  { id: 'pomona-sprout', route: ['3,11', '4,11', '4,12', '3,12', '3,11'], robe: 0x576346, trim: 0xab925d },
  { id: 'severus-snape', route: ['2,17', '3,17', '3,18', '2,18', '2,17'], robe: 0x343144, trim: 0x969098, scale: 1.08 },
  { id: 'remus-lupin', route: ['9,9', '10,9', '10,10', '9,10', '9,9'], robe: 0x7a6552, trim: 0xba9a76 },
  { id: 'poppy-pomfrey', route: ['3,-1', '4,-1', '4,0', '3,0', '3,-1'], robe: 0x4f6c76, trim: 0xd8cdc0 },
  { id: 'irma-pince', route: ['12,4', '13,4', '13,5', '12,5', '12,4'], robe: 0x704747, trim: 0xaa946e, scale: 0.92 },
  { id: 'neville-longbottom', route: ['4,7', '5,7', '5,8', '4,8', '4,7'], robe: 0x66734d, trim: 0xb99c65 },
  { id: 'ginny-weasley', route: ['0,-3', '0,-2', '0,-3'], robe: 0x944742, trim: 0xd39158 },
  { id: 'cho-chang', route: ['12,6', '13,6', '13,7', '12,7', '12,6'], robe: 0x525b87, trim: 0xc1986c },
  { id: 'rubeus-hagrid', route: ['-1,3', '0,3', '0,4', '-1,4', '-1,3'], robe: 0x70513b, trim: 0xb49168, scale: 1.3 },
  { id: 'alastor-moody', route: ['11,8', '11,9', '11,10', '11,9', '11,8'], robe: 0x555e61, trim: 0xc5a973 },
  { id: 'arthur-weasley', route: ['6,1', '6,2', '7,2', '7,1', '6,1'], robe: 0x526869, trim: 0xbb8454 },
  { id: 'molly-weasley', route: ['5,11', '5,12', '5,11'], robe: 0x884f59, trim: 0xcfa364 },
  { id: 'bill-weasley', route: ['6,15', '7,15', '7,16', '6,16', '6,15'], robe: 0x785540, trim: 0xaabd97 },
  { id: 'charlie-weasley', route: ['8,15', '8,16', '8,17', '8,16', '8,15'], robe: 0x915c48, trim: 0xdda36f },
  { id: 'fred-weasley', route: ['-5,1', '-4,1', '-4,2', '-5,2', '-5,1'], robe: 0x9b565c, trim: 0xbfa460 },
  { id: 'george-weasley', route: ['-3,1', '-3,2', '-3,3', '-3,2', '-3,1'], robe: 0x895864, trim: 0xd18c4b },
  { id: 'percy-weasley', route: ['-5,4', '-4,4', '-4,5', '-5,5', '-5,4'], robe: 0x655b76, trim: 0xbf885d },
  { id: 'nymphadora-tonks', route: ['8,-4', '8,-3', '8,-2', '8,-3', '8,-4'], robe: 0x925172, trim: 0xe4a4b9 },
  { id: 'dobby', route: ['2,11', '2,12', '2,11'], robe: 0xb6a890, trim: 0xddbb97, shape: 'elf' },
  { id: 'kreacher', route: ['4,17', '4,18', '4,17'], robe: 0x766b57, trim: 0xb99b7c, shape: 'elf' },
  { id: 'hedwig', route: ['-3,-3', '-2,-3', '-1,-3', '-2,-3', '-3,-3'], robe: 0xe3ddd2, trim: 0x77717e, shape: 'owl' },
  { id: 'sorting-hat', route: ['3,3'], robe: 0x745442, trim: 0xa57b54, shape: 'hat' },
];

export const castleStationCharacters = [
  { id: 'albus-dumbledore', tile: '1,5', offset: -18, robe: 0x8463a9, trim: 0xdebd80 },
  { id: 'minerva-mcgonagall', tile: castleStops.landing, offset: -18, robe: 0x4c8d73, trim: 0xc2d7aa },
  { id: 'hermione-granger', tile: castleHandoffWaypoints[0], offset: 0, robe: 0x93734b, trim: 0xe8b986 },
  { id: 'harry-potter', tile: castleHandoffWaypoints[castleHandoffWaypoints.length - 1], offset: 0, robe: 0x793f50, trim: 0xe6b76e },
] as const;

export const castleVisualCharacterIds = [
  ...castleStationCharacters.map(character => character.id),
  ...castleAmbientCharacters.map(character => character.id),
];

export function castleEmployeeIds(agents: readonly { agentId: string }[]) {
  const configured = new Set(agents.map(agent => agent.agentId));
  return castleVisualCharacterIds.filter(id => configured.has(id));
}
