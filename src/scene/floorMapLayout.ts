import {
  AgentMapLocation,
  AgentProfile,
  AgentVisualState,
  CharacterId,
  FloorLevel,
  RoomId,
} from './scene-types.ts';
import { CHARACTER_STATIONS, WAYPOINT_GRAPH } from './pathing.ts';

export interface SchematicRoomGeometry {
  id: RoomId;
  shortName: string;
  floor: FloorLevel;
  centerX: number;
  centerZ: number;
  elevationY: number;
  width: number;
  depth: number;
  tint: string;
  strokeTint: string;
}

export const SCHEMATIC_ROOMS: SchematicRoomGeometry[] = [
  // MAIN / GROUND FLOOR (y = 0)
  {
    id: 'great_hall',
    shortName: 'The Great Hall',
    floor: 'main',
    centerX: 0,
    centerZ: 0,
    elevationY: 0,
    width: 16.0,
    depth: 22.0,
    tint: '#302619',
    strokeTint: '#D8B467',
  },
  {
    id: 'transfiguration',
    shortName: 'Transfiguration',
    floor: 'main',
    centerX: -12.5,
    centerZ: -20.0,
    elevationY: 0,
    width: 7.4,
    depth: 6.4,
    tint: '#231D30',
    strokeTint: '#A78BFA',
  },
  {
    id: 'charms',
    shortName: 'Charms',
    floor: 'main',
    centerX: 12.5,
    centerZ: -20.0,
    elevationY: 0,
    width: 7.4,
    depth: 6.4,
    tint: '#182834',
    strokeTint: '#38BDF8',
  },
  {
    id: 'library',
    shortName: 'Library Vaults',
    floor: 'main',
    centerX: -23.0,
    centerZ: -3.5,
    elevationY: 0,
    width: 8.0,
    depth: 9.0,
    tint: '#18263A',
    strokeTint: '#6EA8FE',
  },
  {
    id: 'restricted_section',
    shortName: 'Restricted Section',
    floor: 'main',
    centerX: -23.0,
    centerZ: -15.5,
    elevationY: 0,
    width: 7.2,
    depth: 6.4,
    tint: '#2C181B',
    strokeTint: '#F87171',
  },
  {
    id: 'hufflepuff_common',
    shortName: 'Hufflepuff',
    floor: 'main',
    centerX: -23.0,
    centerZ: 9.5,
    elevationY: 0,
    width: 7.6,
    depth: 7.2,
    tint: '#2E2514',
    strokeTint: '#EAB308',
  },
  {
    id: 'trophy_room',
    shortName: 'Trophy Room',
    floor: 'main',
    centerX: 0,
    centerZ: 22.0,
    elevationY: 0,
    width: 10.5,
    depth: 7.0,
    tint: '#2B2416',
    strokeTint: '#D4AD5A',
  },
  {
    id: 'dada',
    shortName: 'DADA',
    floor: 'main',
    centerX: 22.0,
    centerZ: 1.5,
    elevationY: 0,
    width: 7.6,
    depth: 7.2,
    tint: '#20262E',
    strokeTint: '#94A3B8',
  },
  {
    id: 'hospital_wing',
    shortName: 'Hospital Wing',
    floor: 'main',
    centerX: 22.0,
    centerZ: 13.0,
    elevationY: 0,
    width: 7.8,
    depth: 6.8,
    tint: '#162924',
    strokeTint: '#34D399',
  },

  // UPPER TOWERS (y = 3.6..4.2)
  {
    id: 'room_of_requirement',
    shortName: 'Room of Req.',
    floor: 'upper',
    centerX: 0,
    centerZ: -26.0,
    elevationY: 3.6,
    width: 8.6,
    depth: 6.4,
    tint: '#2B2114',
    strokeTint: '#F59E0B',
  },
  {
    id: 'headmaster_office',
    shortName: "Headmaster's",
    floor: 'upper',
    centerX: 26.5,
    centerZ: -20.0,
    elevationY: 4.2,
    width: 8.2,
    depth: 8.2,
    tint: '#2E2518',
    strokeTint: '#E5C88B',
  },
  {
    id: 'ravenclaw_tower',
    shortName: 'Ravenclaw Tower',
    floor: 'upper',
    centerX: -34.8,
    centerZ: -3.5,
    elevationY: 4.0,
    width: 7.6,
    depth: 7.6,
    tint: '#162238',
    strokeTint: '#3B82F6',
  },
  {
    id: 'gryffindor_tower',
    shortName: 'Gryffindor Tower',
    floor: 'upper',
    centerX: -23.0,
    centerZ: 22.0,
    elevationY: 4.0,
    width: 8.0,
    depth: 7.2,
    tint: '#30171A',
    strokeTint: '#EF4444',
  },

  // DUNGEONS (y = -2.8..-2.6)
  {
    id: 'slytherin_dungeon',
    shortName: 'Slytherin',
    floor: 'dungeon',
    centerX: 21.5,
    centerZ: -9.5,
    elevationY: -2.6,
    width: 7.6,
    depth: 6.6,
    tint: '#12261E',
    strokeTint: '#10B981',
  },
  {
    id: 'potions_dungeon',
    shortName: 'Potions Dungeon',
    floor: 'dungeon',
    centerX: 33.5,
    centerZ: -9.5,
    elevationY: -2.6,
    width: 7.6,
    depth: 7.0,
    tint: '#12251E',
    strokeTint: '#34D399',
  },
  {
    id: 'chamber_of_secrets',
    shortName: 'Chamber of Secrets',
    floor: 'dungeon',
    centerX: 12.8,
    centerZ: 24.0,
    elevationY: -2.8,
    width: 7.2,
    depth: 6.4,
    tint: '#13221A',
    strokeTint: '#22C55E',
  },
];

export interface SchematicEdge {
  id: string;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  isStair: boolean;
  floors: FloorLevel[];
}

const inferFloorFromY = (y: number): FloorLevel => {
  if (y > 1.5) return 'upper';
  if (y < -1.0) return 'dungeon';
  return 'main';
};

export const SCHEMATIC_EDGES: SchematicEdge[] = (() => {
  const seen = new Set<string>();
  const edges: SchematicEdge[] = [];
  for (const [fromId, nodeA] of Object.entries(WAYPOINT_GRAPH)) {
    for (const toId of nodeA.neighbors) {
      const nodeB = WAYPOINT_GRAPH[toId];
      if (!nodeB) continue;
      const key = fromId < toId ? `${fromId}__${toId}` : `${toId}__${fromId}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const isStair = Math.abs(nodeA.pos[1] - nodeB.pos[1]) > 0.5;
      const fA = inferFloorFromY(nodeA.pos[1]);
      const fB = inferFloorFromY(nodeB.pos[1]);
      const floors = fA === fB ? [fA] : [fA, fB];

      edges.push({
        id: key,
        fromX: nodeA.pos[0],
        fromZ: nodeA.pos[2],
        toX: nodeB.pos[0],
        toZ: nodeB.pos[2],
        isStair,
        floors,
      });
    }
  }
  return edges;
})();

export function resolveAgentRoomAtPoint(
  x: number,
  y: number,
  z: number,
  fallbackRoom: RoomId | 'corridor',
): RoomId | 'corridor' {
  for (const room of SCHEMATIC_ROOMS) {
    const halfW = room.width / 2 + 0.4;
    const halfD = room.depth / 2 + 0.4;
    if (
      Math.abs(x - room.centerX) <= halfW &&
      Math.abs(z - room.centerZ) <= halfD &&
      Math.abs(y - room.elevationY) <= 1.8
    ) {
      return room.id;
    }
  }
  return fallbackRoom;
}

export function getEffectiveAgentVisualState(
  agent: AgentProfile,
  laptopOffline: boolean,
  globalAgentAvailability = true,
): AgentVisualState {
  if (agent.paused || (laptopOffline && agent.id !== 'dumbledore')) {
    return 'offline';
  }
  if (!globalAgentAvailability) {
    return 'busy';
  }
  return agent.visualState;
}

export function getFallbackAgentLocation(
  agent: AgentProfile,
  laptopOffline: boolean,
  globalAgentAvailability = true,
): AgentMapLocation {
  const station = CHARACTER_STATIONS[agent.id];
  const state = getEffectiveAgentVisualState(agent, laptopOffline, globalAgentAvailability);
  const nodeId =
    state === 'working' || state === 'busy' || state === 'handing_off'
      ? station.workNode
      : state === 'waiting_for_approval'
        ? station.waitNode
        : state === 'error'
          ? station.errorNode
          : station.idleNode;
  const wp = WAYPOINT_GRAPH[nodeId] ?? WAYPOINT_GRAPH.gh_center;
  const room = resolveAgentRoomAtPoint(wp.pos[0], wp.pos[1], wp.pos[2], wp.room);
  return {
    x: wp.pos[0],
    y: wp.pos[1],
    z: wp.pos[2],
    nodeId: wp.id,
    room,
  };
}

export interface AgentPinPlacement {
  agent: AgentProfile;
  effectiveState: AgentVisualState;
  location: AgentMapLocation;
  drawX: number;
  drawZ: number;
  floor: FloorLevel;
  initials: string;
}

export function computeAgentPinPlacements(
  agents: AgentProfile[],
  liveLocations: Partial<Record<CharacterId, AgentMapLocation>>,
  laptopOffline: boolean,
  globalAgentAvailability = true,
): AgentPinPlacement[] {
  const raw = agents.map((agent) => {
    const loc =
      liveLocations[agent.id] ??
      getFallbackAgentLocation(agent, laptopOffline, globalAgentAvailability);
    const parts = agent.name.trim().split(/\s+/);
    const initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
        : agent.name.slice(0, 2).toUpperCase();
    return {
      agent,
      effectiveState: getEffectiveAgentVisualState(agent, laptopOffline, globalAgentAvailability),
      location: loc,
      drawX: loc.x,
      drawZ: loc.z,
      floor: inferFloorFromY(loc.y),
      initials,
    };
  });

  // Deterministic micro-fanning when two or more agents share the same station/room spot
  const visited = new Set<number>();
  for (let i = 0; i < raw.length; i++) {
    if (visited.has(i)) continue;
    const cluster: number[] = [i];
    for (let j = i + 1; j < raw.length; j++) {
      if (visited.has(j)) continue;
      const dx = raw[i].location.x - raw[j].location.x;
      const dz = raw[i].location.z - raw[j].location.z;
      const dy = raw[i].location.y - raw[j].location.y;
      if (dx * dx + dz * dz < 6.25 && Math.abs(dy) < 1.5) {
        cluster.push(j);
      }
    }
    if (cluster.length > 1) {
      const radius = cluster.length === 2 ? 1.25 : 1.55;
      cluster.forEach((idx, k) => {
        visited.add(idx);
        const angle = (k / cluster.length) * Math.PI * 2 - Math.PI / 4;
        raw[idx].drawX = raw[idx].location.x + Math.cos(angle) * radius;
        raw[idx].drawZ = raw[idx].location.z + Math.sin(angle) * radius;
      });
    } else {
      visited.add(i);
    }
  }

  return raw;
}
