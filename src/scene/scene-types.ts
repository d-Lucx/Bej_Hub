import type { CharacterId } from '../components/hogwarts/character-roster.ts';
import type { RoomId } from '../lib/hogwarts/floor-map-layout.ts';
export type { CharacterId, RoomId };
export type { OfficeTask } from '../lib/hogwarts/office-types.ts';
export type { AgentPriorityLevel } from '../lib/hogwarts/agentStamina.ts';
export type FloorLevel = 'upper' | 'main' | 'dungeon';
export type AgentVisualState = 'idle' | 'working' | 'busy' | 'handing_off' | 'waiting_for_approval' | 'error' | 'offline';
export interface AgentProfile {
  id: CharacterId;
  name: string;
  officeRole: string;
  homeRoom: RoomId;
  workRoom: RoomId;
  visualState: AgentVisualState;
  paused?: boolean;
  linked?: boolean;
}
export interface AgentMapLocation { x: number; y: number; z: number; nodeId: string; room: RoomId | 'corridor'; }
export interface DialogueMessage { characterId: CharacterId; text: string; }
export interface PropInteractionEvent { propId: string; label: string; roomId: RoomId; dialogue: string; speakerId: CharacterId; speakerName: string; }
export interface RoomDefinition {
  id: RoomId;
  name: string;
  floor: FloorLevel;
  subtitle: string;
  operationalFunction: string;
  fandomAesthetic?: string;
  architecturalMarkers?: string[];
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  restricted?: boolean;
  disabledByDefault?: boolean;
}
export interface RoomHeatmapEntry {
  roomId: RoomId;
  roomName: string;
  floor: FloorLevel;
  centerX: number;
  centerZ: number;
  elevationY: number;
  width: number;
  depth: number;
  workingAgentsCount: number;
  presentAgentsCount: number;
  activeTasksCount: number;
  blockedOrWaitingCount: number;
  concentrationScore: number;
  intensity: number;
  heatTier: 'idle' | 'low' | 'moderate' | 'high' | 'peak';
  topAgentNames: string[];
}
