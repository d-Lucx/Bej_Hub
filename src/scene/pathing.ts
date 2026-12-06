import * as THREE from 'three';
import { CharacterId, RoomId } from './scene-types.ts';

export interface WaypointNode {
  id: string;
  room: RoomId | 'corridor';
  pos: [number, number, number];
  neighbors: string[];
  lookAt?: [number, number, number];
}

export const WAYPOINT_GRAPH: Record<string, WaypointNode> = {
  // GREAT HALL (Main y = 0, centered at [0, 0, 0])
  gh_center: {
    id: 'gh_center',
    room: 'great_hall',
    pos: [0, 0, 1.5],
    neighbors: [
      'gh_aisle_north',
      'gh_aisle_south',
      'gh_west_arch',
      'gh_east_arch',
      'gh_bench_g',
      'gh_bench_h',
    ],
  },
  gh_aisle_north: {
    id: 'gh_aisle_north',
    room: 'great_hall',
    pos: [0, 0, -6.2],
    neighbors: ['gh_center', 'gh_dais_left', 'gh_dais_right', 'gh_north_portal', 'slyth_landing'],
  },
  gh_dais_left: {
    id: 'gh_dais_left',
    room: 'great_hall',
    pos: [-2.2, 0.3, -8.6],
    neighbors: ['gh_aisle_north'],
    lookAt: [-2.2, 1.2, 0],
  },
  gh_dais_right: {
    id: 'gh_dais_right',
    room: 'great_hall',
    pos: [2.2, 0.3, -8.6],
    neighbors: ['gh_aisle_north'],
    lookAt: [2.2, 1.2, 0],
  },
  gh_bench_g: {
    id: 'gh_bench_g',
    room: 'great_hall',
    pos: [-5.4, 0, 4.5],
    neighbors: ['gh_center', 'gh_aisle_south', 'gh_west_arch', 'gh_sw_kitchen_portal', 'gh_bench_nw'],
    lookAt: [-4.4, 1.0, 4.5],
  },
  gh_bench_nw: {
    id: 'gh_bench_nw',
    room: 'great_hall',
    pos: [-4.2, 0, -2.6],
    neighbors: ['gh_center', 'gh_bench_g'],
    lookAt: [-3.5, 1.0, -2.6],
  },
  gh_bench_h: {
    id: 'gh_bench_h',
    room: 'great_hall',
    pos: [5.4, 0, 4.5],
    neighbors: ['gh_center', 'gh_aisle_south', 'gh_east_arch', 'gh_se_cloister_portal', 'gh_bench_ne'],
    lookAt: [4.4, 1.0, 4.5],
  },
  gh_bench_ne: {
    id: 'gh_bench_ne',
    room: 'great_hall',
    pos: [4.2, 0, -2.6],
    neighbors: ['gh_center', 'gh_bench_h'],
    lookAt: [3.5, 1.0, -2.6],
  },
  gh_aisle_south: {
    id: 'gh_aisle_south',
    room: 'great_hall',
    pos: [0, 0, 8.8],
    neighbors: [
      'gh_center',
      'gh_bench_g',
      'gh_bench_h',
      'gh_sw_kitchen_portal',
      'gh_se_cloister_portal',
      'trophy_viaduct_mid',
    ],
  },
  gh_west_arch: {
    id: 'gh_west_arch',
    room: 'great_hall',
    pos: [-7.7, 0, -1.5],
    neighbors: ['gh_center', 'gh_bench_g', 'west_viaduct_mid'],
  },
  gh_east_arch: {
    id: 'gh_east_arch',
    room: 'great_hall',
    pos: [7.7, 0, 1.5],
    neighbors: ['gh_center', 'gh_bench_h', 'east_viaduct_mid'],
  },

  // NORTH GRAND STAIRCASE ATRIUM, CLASSROOMS & ROOM OF REQUIREMENT
  gh_north_portal: {
    id: 'gh_north_portal',
    room: 'corridor',
    pos: [0, 0, -10.8],
    neighbors: ['gh_aisle_north', 'atrium_center'],
  },
  atrium_center: {
    id: 'atrium_center',
    room: 'corridor',
    pos: [0, 0, -15.5],
    neighbors: ['gh_north_portal', 'atrium_west', 'atrium_east', 'ror_stair_mid'],
  },
  atrium_west: {
    id: 'atrium_west',
    room: 'corridor',
    pos: [-5.8, 0, -17.3],
    neighbors: ['atrium_center', 'transfig_desk'],
  },
  transfig_desk: {
    id: 'transfig_desk',
    room: 'transfiguration',
    pos: [-12.5, 0, -18.8],
    neighbors: ['atrium_west', 'transfig_bench2'],
    lookAt: [-12.5, 1.3, -20.5],
  },
  transfig_bench2: {
    id: 'transfig_bench2',
    room: 'transfiguration',
    pos: [-10.8, 0, -20.8],
    neighbors: ['transfig_desk'],
    lookAt: [-12.5, 1.3, -20.5],
  },
  atrium_east: {
    id: 'atrium_east',
    room: 'corridor',
    pos: [5.8, 0, -17.3],
    neighbors: ['atrium_center', 'charms_desk'],
  },
  charms_desk: {
    id: 'charms_desk',
    room: 'charms',
    pos: [12.5, 0, -18.8],
    neighbors: ['atrium_east', 'gargoyle_landing', 'charms_east'],
    lookAt: [12.5, 1.3, -20.5],
  },
  charms_east: {
    id: 'charms_east',
    room: 'charms',
    pos: [14.1, 0, -20.6],
    neighbors: ['charms_desk'],
    lookAt: [12.5, 1.3, -20.5],
  },
  ror_stair_mid: {
    id: 'ror_stair_mid',
    room: 'corridor',
    pos: [0, 1.8, -20.3],
    neighbors: ['atrium_center', 'ror_floor'],
  },
  ror_floor: {
    id: 'ror_floor',
    room: 'room_of_requirement',
    pos: [0, 3.6, -24.8],
    neighbors: ['ror_stair_mid', 'ror_bench'],
    lookAt: [0, 4.8, -26.4],
  },
  ror_bench: {
    id: 'ror_bench',
    room: 'room_of_requirement',
    pos: [2.0, 3.6, -25.4],
    neighbors: ['ror_floor'],
    lookAt: [0, 4.6, -26.2],
  },

  // HEADMASTER'S OFFICE (Upper y = 4.2, centered at [26.5, 4.2, -20.0])
  gargoyle_landing: {
    id: 'gargoyle_landing',
    room: 'corridor',
    pos: [17.2, 0, -20.0],
    neighbors: ['charms_desk', 'head_stair_mid'],
    lookAt: [17.2, 1.2, -21.2],
  },
  head_stair_mid: {
    id: 'head_stair_mid',
    room: 'corridor',
    pos: [20.3, 2.1, -20.0],
    neighbors: ['gargoyle_landing', 'head_threshold'],
  },
  head_threshold: {
    id: 'head_threshold',
    room: 'headmaster_office',
    pos: [23.8, 4.2, -20.0],
    neighbors: ['head_stair_mid', 'head_desk'],
    lookAt: [26.5, 5.2, -21.2],
  },
  head_desk: {
    id: 'head_desk',
    room: 'headmaster_office',
    pos: [26.5, 4.2, -19.5],
    neighbors: ['head_threshold', 'head_alcove'],
    lookAt: [26.5, 5.2, -21.2],
  },
  head_alcove: {
    id: 'head_alcove',
    room: 'headmaster_office',
    pos: [28.1, 4.2, -19.4],
    neighbors: ['head_desk'],
    lookAt: [26.5, 5.2, -21.0],
  },

  // WEST WING: LIBRARY, RESTRICTED SECTION & RAVENCLAW TOWER
  west_viaduct_mid: {
    id: 'west_viaduct_mid',
    room: 'corridor',
    pos: [-13.5, 0, -1.5],
    neighbors: ['gh_west_arch', 'lib_entry'],
  },
  lib_entry: {
    id: 'lib_entry',
    room: 'library',
    pos: [-20.5, 0, -1.5],
    neighbors: [
      'west_viaduct_mid',
      'lib_desk',
      'lib_alcove',
      'restricted_gate',
      'rav_stair_mid',
      'lib_south_cloister',
    ],
  },
  lib_desk: {
    id: 'lib_desk',
    room: 'library',
    pos: [-22.2, 0, -3.8],
    neighbors: ['lib_entry'],
    lookAt: [-22.8, 1.2, -5.1],
  },
  lib_alcove: {
    id: 'lib_alcove',
    room: 'library',
    pos: [-24.4, 0, -1.8],
    neighbors: ['lib_entry'],
    lookAt: [-22.5, 1.2, -3.5],
  },
  restricted_gate: {
    id: 'restricted_gate',
    room: 'restricted_section',
    pos: [-23.0, 0, -11.5],
    neighbors: ['lib_entry', 'restricted_vault'],
    lookAt: [-23.0, 1.4, -12.5],
  },
  restricted_vault: {
    id: 'restricted_vault',
    room: 'restricted_section',
    pos: [-23.0, 0, -15.2],
    neighbors: ['restricted_gate'],
    lookAt: [-23.0, 1.2, -16.8],
  },
  rav_stair_mid: {
    id: 'rav_stair_mid',
    room: 'corridor',
    pos: [-29.0, 2.0, -3.5],
    neighbors: ['lib_entry', 'rav_study'],
  },
  rav_study: {
    id: 'rav_study',
    room: 'ravenclaw_tower',
    pos: [-33.6, 4.0, -3.5],
    neighbors: ['rav_stair_mid'],
    lookAt: [-35.6, 5.0, -3.5],
  },

  // SOUTH-WEST WING: HUFFLEPUFF BASEMENT & GRYFFINDOR TOWER
  lib_south_cloister: {
    id: 'lib_south_cloister',
    room: 'corridor',
    pos: [-23.0, 0, 3.5],
    neighbors: ['lib_entry', 'huff_entry'],
  },
  gh_sw_kitchen_portal: {
    id: 'gh_sw_kitchen_portal',
    room: 'corridor',
    pos: [-13.6, 0, 8.5],
    neighbors: ['gh_bench_g', 'gh_aisle_south', 'huff_entry'],
  },
  huff_entry: {
    id: 'huff_entry',
    room: 'hufflepuff_common',
    pos: [-21.8, 0, 9.5],
    neighbors: ['lib_south_cloister', 'gh_sw_kitchen_portal', 'gryff_stair_landing', 'huff_hearth'],
    lookAt: [-24.2, 1.2, 9.8],
  },
  huff_hearth: {
    id: 'huff_hearth',
    room: 'hufflepuff_common',
    pos: [-24.3, 0, 10.7],
    neighbors: ['huff_entry'],
    lookAt: [-22.0, 1.2, 9.5],
  },
  gryff_stair_landing: {
    id: 'gryff_stair_landing',
    room: 'corridor',
    pos: [-23.0, 0, 14.0],
    neighbors: ['huff_entry', 'gryff_stair_mid'],
  },
  gryff_stair_mid: {
    id: 'gryff_stair_mid',
    room: 'corridor',
    pos: [-23.0, 2.0, 16.5],
    neighbors: ['gryff_stair_landing', 'gryff_lounge'],
  },
  gryff_lounge: {
    id: 'gryff_lounge',
    room: 'gryffindor_tower',
    pos: [-22.2, 4.0, 21.8],
    neighbors: ['gryff_stair_mid', 'gryff_codex', 'gryff_hearth2'],
    lookAt: [-22.3, 4.8, 24.5],
  },
  gryff_codex: {
    id: 'gryff_codex',
    room: 'gryffindor_tower',
    pos: [-24.0, 4.0, 21.2],
    neighbors: ['gryff_lounge'],
    lookAt: [-25.5, 5.0, 21.2],
  },
  gryff_hearth2: {
    id: 'gryff_hearth2',
    room: 'gryffindor_tower',
    pos: [-21.0, 4.0, 20.6],
    neighbors: ['gryff_lounge'],
    lookAt: [-22.5, 4.8, 22.8],
  },

  // SOUTH AXIS: TROPHY ROOM & CHAMBER OF SECRETS
  trophy_viaduct_mid: {
    id: 'trophy_viaduct_mid',
    room: 'corridor',
    pos: [0, 0, 14.8],
    neighbors: ['gh_aisle_south', 'trophy_entry'],
  },
  trophy_entry: {
    id: 'trophy_entry',
    room: 'trophy_room',
    pos: [0, 0, 20.6],
    neighbors: ['trophy_viaduct_mid', 'chamber_stair_mid', 'trophy_east'],
    lookAt: [0, 1.4, 23.2],
  },
  trophy_east: {
    id: 'trophy_east',
    room: 'trophy_room',
    pos: [2.2, 0, 21.8],
    neighbors: ['trophy_entry'],
    lookAt: [0, 1.4, 22.8],
  },
  chamber_stair_mid: {
    id: 'chamber_stair_mid',
    room: 'corridor',
    pos: [7.2, -1.4, 24.0],
    neighbors: ['trophy_entry', 'chamber_gate'],
  },
  chamber_gate: {
    id: 'chamber_gate',
    room: 'chamber_of_secrets',
    pos: [11.8, -2.8, 24.0],
    neighbors: ['chamber_stair_mid'],
    lookAt: [14.2, -1.4, 24.0],
  },

  // EAST WING: DADA & HOSPITAL WING
  east_viaduct_mid: {
    id: 'east_viaduct_mid',
    room: 'corridor',
    pos: [13.1, 0, 1.5],
    neighbors: ['gh_east_arch', 'dada_entry'],
  },
  dada_entry: {
    id: 'dada_entry',
    room: 'dada',
    pos: [20.8, 0, 1.5],
    neighbors: ['east_viaduct_mid', 'dada_south_cloister', 'dada_ward'],
    lookAt: [23.4, 1.2, 1.5],
  },
  dada_ward: {
    id: 'dada_ward',
    room: 'dada',
    pos: [23.4, 0, 2.8],
    neighbors: ['dada_entry'],
    lookAt: [21.5, 1.2, 1.0],
  },
  dada_south_cloister: {
    id: 'dada_south_cloister',
    room: 'corridor',
    pos: [22.0, 0, 7.4],
    neighbors: ['dada_entry', 'hosp_entry'],
  },
  gh_se_cloister_portal: {
    id: 'gh_se_cloister_portal',
    room: 'corridor',
    pos: [13.1, 0, 10.2],
    neighbors: ['gh_bench_h', 'gh_aisle_south', 'hosp_entry'],
  },
  hosp_entry: {
    id: 'hosp_entry',
    room: 'hospital_wing',
    pos: [20.6, 0, 12.2],
    neighbors: ['dada_south_cloister', 'gh_se_cloister_portal', 'hosp_station'],
  },
  hosp_station: {
    id: 'hosp_station',
    room: 'hospital_wing',
    pos: [22.2, 0, 13.8],
    neighbors: ['hosp_entry'],
    lookAt: [23.7, 1.2, 13.2],
  },

  // DUNGEONS: SLYTHERIN & POTIONS (y = -2.6)
  slyth_landing: {
    id: 'slyth_landing',
    room: 'corridor',
    pos: [9.8, 0, -9.5],
    neighbors: ['gh_aisle_north', 'slyth_stair_mid'],
  },
  slyth_stair_mid: {
    id: 'slyth_stair_mid',
    room: 'corridor',
    pos: [14.5, -1.3, -9.5],
    neighbors: ['slyth_landing', 'slyth_table'],
  },
  slyth_table: {
    id: 'slyth_table',
    room: 'slytherin_dungeon',
    pos: [20.8, -2.6, -9.5],
    neighbors: ['slyth_stair_mid', 'potions_corridor_mid', 'slyth_alcove'],
    lookAt: [23.2, -1.4, -9.5],
  },
  slyth_alcove: {
    id: 'slyth_alcove',
    room: 'slytherin_dungeon',
    pos: [22.6, -2.6, -7.8],
    neighbors: ['slyth_table'],
    lookAt: [21.5, -1.4, -9.5],
  },
  potions_corridor_mid: {
    id: 'potions_corridor_mid',
    room: 'corridor',
    pos: [27.5, -2.6, -9.5],
    neighbors: ['slyth_table', 'potions_bench'],
  },
  potions_bench: {
    id: 'potions_bench',
    room: 'potions_dungeon',
    pos: [32.8, -2.6, -9.5],
    neighbors: ['potions_corridor_mid', 'potions_east'],
    lookAt: [34.2, -1.4, -9.5],
  },
  potions_east: {
    id: 'potions_east',
    room: 'potions_dungeon',
    pos: [34.4, -2.6, -8.1],
    neighbors: ['potions_bench'],
    lookAt: [33.0, -1.4, -9.8],
  },
};

export const CHARACTER_STATIONS: Record<
  CharacterId,
  { idleNode: string; workNode: string; waitNode: string; errorNode: string }
> = {
  dumbledore: {
    idleNode: 'gh_dais_left',
    workNode: 'head_desk',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  mcgonagall: {
    idleNode: 'gh_dais_right',
    workNode: 'gh_dais_right',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  hermione: {
    idleNode: 'gh_bench_g',
    workNode: 'lib_desk',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  harry: {
    idleNode: 'gryff_lounge',
    workNode: 'gryff_codex',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  ron: {
    idleNode: 'gh_center',
    workNode: 'gryff_lounge',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  cedric: {
    idleNode: 'huff_entry',
    workNode: 'potions_bench',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  neville: {
    idleNode: 'huff_entry',
    workNode: 'huff_entry',
    waitNode: 'lib_entry',
    errorNode: 'hosp_station',
  },
  snape: {
    idleNode: 'slyth_table',
    workNode: 'potions_bench',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  pomfrey: {
    idleNode: 'hosp_station',
    workNode: 'hosp_station',
    waitNode: 'hosp_entry',
    errorNode: 'hosp_station',
  },
  pince: {
    idleNode: 'restricted_gate',
    workNode: 'restricted_vault',
    waitNode: 'lib_entry',
    errorNode: 'hosp_station',
  },
  flitwick: {
    idleNode: 'charms_desk',
    workNode: 'charms_desk',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  moody: {
    idleNode: 'dada_entry',
    workNode: 'dada_entry',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  luna: {
    idleNode: 'rav_study',
    workNode: 'rav_study',
    waitNode: 'lib_entry',
    errorNode: 'hosp_station',
  },
  hagrid: {
    idleNode: 'gh_aisle_south',
    workNode: 'gh_aisle_south',
    waitNode: 'gargoyle_landing',
    errorNode: 'hosp_station',
  },
  dobby: {
    idleNode: 'trophy_entry',
    workNode: 'trophy_entry',
    waitNode: 'huff_entry',
    errorNode: 'hosp_station',
  },
  ginny: {
    idleNode: 'gryff_hearth2',
    workNode: 'trophy_east',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  cho: {
    idleNode: 'rav_study',
    workNode: 'lib_alcove',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  sprout: {
    idleNode: 'huff_hearth',
    workNode: 'huff_hearth',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  lupin: {
    idleNode: 'dada_ward',
    workNode: 'dada_ward',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  arthur: {
    idleNode: 'charms_east',
    workNode: 'charms_east',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  molly: {
    idleNode: 'gh_bench_ne',
    workNode: 'huff_hearth',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  bill: {
    idleNode: 'transfig_bench2',
    workNode: 'transfig_bench2',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  charlie: {
    idleNode: 'ror_bench',
    workNode: 'potions_east',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  fred: {
    idleNode: 'gryff_hearth2',
    workNode: 'ror_floor',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  george: {
    idleNode: 'gryff_lounge',
    workNode: 'ror_bench',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  percy: {
    idleNode: 'gh_bench_nw',
    workNode: 'head_alcove',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  tonks: {
    idleNode: 'huff_entry',
    workNode: 'dada_ward',
    waitNode: 'head_threshold',
    errorNode: 'hosp_station',
  },
  kreacher: {
    idleNode: 'slyth_alcove',
    workNode: 'restricted_vault',
    waitNode: 'slyth_table',
    errorNode: 'hosp_station',
  },
  hedwig: {
    idleNode: 'head_alcove',
    workNode: 'head_alcove',
    waitNode: 'head_threshold',
    errorNode: 'head_alcove',
  },
  sorting_hat: {
    idleNode: 'head_threshold',
    workNode: 'head_threshold',
    waitNode: 'head_threshold',
    errorNode: 'head_threshold',
  },
};

export function findWaypointPath(startId: string, goalId: string): string[] {
  if (!Object.hasOwn(WAYPOINT_GRAPH, startId) || !Object.hasOwn(WAYPOINT_GRAPH, goalId)) return [];
  if (startId === goalId) return [goalId];
  const queue: string[][] = [[startId]];
  const visited = new Set<string>([startId]);

  while (queue.length > 0) {
    const path = queue.shift()!;
    const current = path[path.length - 1];
    const node = WAYPOINT_GRAPH[current];
    if (!node) continue;

    for (const neighbor of node.neighbors) {
      if (neighbor === goalId) {
        return [...path, neighbor];
      }
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push([...path, neighbor]);
      }
    }
  }
  return [];
}

export function getClosestWaypoint(pos: THREE.Vector3): string {
  let bestId = 'gh_center';
  let bestDistSq = Infinity;
  for (const [id, node] of Object.entries(WAYPOINT_GRAPH)) {
    const dx = pos.x - node.pos[0];
    const dy = (pos.y - node.pos[1]) * 1.4;
    const dz = pos.z - node.pos[2];
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestId = id;
    }
  }
  return bestId;
}
