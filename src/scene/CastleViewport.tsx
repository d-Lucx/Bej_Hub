'use client';

import { staggerNameplates } from './nameplate-layout';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, X } from 'lucide-react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AgentMapLocation,
  AgentProfile,
  AgentVisualState,
  CharacterId,
  DialogueMessage,
  OfficeTask,
  PropInteractionEvent,
  RoomHeatmapEntry,
  RoomId,
} from './scene-types.ts';
import { castleNameplate, ROOM_DEFINITIONS } from './castle-cast.ts';
import { resolveAgentRoomAtPoint } from './floorMapLayout.ts';
import { computeRoomTaskHeatmap } from './scene-heatmap.ts';
import { deriveAgentPriority, PRIORITY_META } from './scene-priority.ts';
import { createProceduralTextures } from './textures.ts';
import { buildHogwartsCastle, CastleSceneHandles } from './castle.ts';
import {
  CharacterRig,
  HedwigRig,
  createCharacterRig,
  createHedwigRig,
  disposeCharacterRig,
  setCharacterPriority,
  setCharacterTargetState,
  updateCharacterRig,
} from './characters.ts';
import { CastleNavigation } from './navigation.ts';
import { getClosestWaypoint, WAYPOINT_GRAPH } from './pathing.ts';
import { officeAudio } from './audio.ts';
import { adjustLightingBySystemTime, SceneLightingTargets } from './lighting.ts';
import { MagicTrailSystem } from './magicTrail.ts';
import { TaskHeatmapOverlay } from './taskHeatmap.ts';
import { ProximityRippleSystem } from './proximityRipple.ts';

export interface HandoffCommand {
  id: number;
  fromId: CharacterId;
  toId: CharacterId;
  label: string;
}

export interface CastleCameraPose {
  room: RoomId | 'overview';
  position: [number, number, number];
  target: [number, number, number];
}

export interface InteractionCommand {
  id: number;
  kind: 'env' | 'peer';
  actorId: CharacterId;
  targetNode: string;
  propId?: string;
  peerId?: CharacterId;
  banner: string;
}

interface ProjectedLabel {
  id: CharacterId;
  name: string;
  state: AgentVisualState;
  x: number;
  y: number;
  visible: boolean;
  dialogue?: string;
}

interface CastleViewportProps {
  agents: AgentProfile[];
  tasks: OfficeTask[];
  activeRoom: RoomId | 'overview';
  selectedCharacterId: CharacterId | null;
  drawerOpen?: boolean;
  heatmapEnabled: boolean;
  dynamicWallsEnabled?: boolean;
  reducedMotion: boolean;
  audible: boolean;
  conflictRooms: ReadonlySet<RoomId>;
  initialPose?: CastleCameraPose;
  onCameraDispose: (pose: CastleCameraPose) => void;
  simSpeed: number;
  candlesBright: boolean;
  chamberSandboxEnabled: boolean;
  dialogues: DialogueMessage[];
  handoffCommand: HandoffCommand | null;
  interactionCommand: InteractionCommand | null;
  laptopOffline: boolean;
  globalAgentAvailability: boolean;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectRoom: (roomId: RoomId) => void;
  onToggleHeatmap: () => void;
  onPropInteract: (event: PropInteractionEvent) => void;
  focusRequest?: number;
  briefing?: { secretary:string; summary:string } | null;
  onAgentLocationsChange?: (locations: Partial<Record<CharacterId, AgentMapLocation>>) => void;
}

const OVERVIEW_CAM: [number, number, number] = [0, 44, 48];
const OVERVIEW_TARGET: [number, number, number] = [0, 0, -1.0];

const _projVec = new THREE.Vector3();

export const CastleViewport: React.FC<CastleViewportProps> = ({
  agents,
  tasks,
  activeRoom,
  selectedCharacterId,
  drawerOpen = false,
  heatmapEnabled,
  dynamicWallsEnabled = true,
  reducedMotion,
  audible,
  conflictRooms,
  initialPose,
  onCameraDispose,
  simSpeed,
  candlesBright,
  chamberSandboxEnabled,
  dialogues,
  handoffCommand,
  interactionCommand,
  laptopOffline,
  globalAgentAvailability,
  onSelectCharacter,
  onSelectRoom,
  onToggleHeatmap,
  onPropInteract,
  focusRequest,
  briefing,
  onAgentLocationsChange,
}) => {
  const briefingRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [ready, setReady] = useState(false);
  const chamberRef = useRef(chamberSandboxEnabled);
  chamberRef.current = chamberSandboxEnabled;
  const roomRef = useRef(activeRoom);
  roomRef.current = activeRoom;
  const audibleRef = useRef(audible && !reducedMotion);
  audibleRef.current = audible && !reducedMotion;
  const conflictRef = useRef(conflictRooms);
  conflictRef.current = conflictRooms;
  const savePose = useRef(onCameraDispose);
  savePose.current = onCameraDispose;
  const plateNodes = useRef(new Map<string, HTMLButtonElement>());
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [activeHandoffBanner, setActiveHandoffBanner] = useState<string | null>(null);
  const [recentSpeakerId, setRecentSpeakerId] = useState<CharacterId | null>(null);
  const [liveLocationsSnapshot, setLiveLocationsSnapshot] = useState<
    Partial<Record<CharacterId, AgentMapLocation>>
  >({});

  const agentsRef = useRef(agents);
  agentsRef.current = agents;
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const selectedCharRef = useRef<CharacterId | null>(selectedCharacterId);
  selectedCharRef.current = selectedCharacterId;
  const heatmapEnabledRef = useRef(heatmapEnabled);
  heatmapEnabledRef.current = heatmapEnabled;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const simSpeedRef = useRef(simSpeed);
  simSpeedRef.current = simSpeed;
  const dialoguesRef = useRef(dialogues);
  dialoguesRef.current = dialogues;
  const laptopOfflineRef = useRef(laptopOffline);
  laptopOfflineRef.current = laptopOffline;
  const globalAgentAvailabilityRef = useRef(globalAgentAvailability);
  globalAgentAvailabilityRef.current = globalAgentAvailability;
  const candlesBrightRef = useRef(candlesBright);
  candlesBrightRef.current = candlesBright;

  const callbacksRef = useRef({
    onSelectCharacter,
    onSelectRoom,
    onPropInteract,
    onAgentLocationsChange,
  });
  callbacksRef.current = {
    onSelectCharacter,
    onSelectRoom,
    onPropInteract,
    onAgentLocationsChange,
  };

  const castleRef = useRef<CastleSceneHandles | null>(null);
  const lightingTargetsRef = useRef<SceneLightingTargets | null>(null);
  const rigsRef = useRef<Map<CharacterId, CharacterRig>>(new Map());
  const hedwigRef = useRef<HedwigRig | null>(null);
  const magicTrailRef = useRef<MagicTrailSystem | null>(null);
  const heatmapOverlayRef = useRef<TaskHeatmapOverlay | null>(null);
  const proximityRippleRef = useRef<ProximityRippleSystem | null>(null);
  const lastHeatmapRoomSigRef = useRef<string>('');
  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...ROOM_DEFINITIONS[0].cameraPosition),
    target: new THREE.Vector3(...ROOM_DEFINITIONS[0].cameraTarget),
    active: false,
  });

  const heatmapEntries = useMemo(
    () => computeRoomTaskHeatmap(agents, tasks, liveLocationsSnapshot, laptopOffline),
    [agents, tasks, liveLocationsSnapshot, laptopOffline],
  );

  const activeHotspots = useMemo(
    () =>
      [...heatmapEntries]
        .filter((e) => e.intensity > 0.05)
        .sort((a, b) => b.concentrationScore - a.concentrationScore || b.activeTasksCount - a.activeTasksCount),
    [heatmapEntries],
  );

  useEffect(() => {
    const overlay = heatmapOverlayRef.current;
    if (!overlay) return;
    overlay.setVisible(heatmapEnabled);
    overlay.applyData(heatmapEntries);
  }, [heatmapEnabled, heatmapEntries]);

  useEffect(() => {
    if (audible && !reducedMotion && !document.hidden) officeAudio.setRoomAmbient(activeRoom);
    else officeAudio.stopAmbient(0);
    if (activeRoom === 'overview') {
      cameraGoalRef.current.pos.set(...OVERVIEW_CAM);
      cameraGoalRef.current.target.set(...OVERVIEW_TARGET);
      cameraGoalRef.current.active = true;
    } else {
      const def = ROOM_DEFINITIONS.find((r) => r.id === activeRoom);
      if (def) {
        cameraGoalRef.current.pos.set(...def.cameraPosition);
        cameraGoalRef.current.target.set(...def.cameraTarget);
        cameraGoalRef.current.active = true;
      }
    }
  }, [activeRoom, audible, reducedMotion, focusRequest]);

  useEffect(() => {
    const castle = castleRef.current;
    if (!castle) return;
    castle.setCandlesBright(candlesBright);
    if (lightingTargetsRef.current) {
      const preset = adjustLightingBySystemTime(
        lightingTargetsRef.current,
        new Date(),
        candlesBright,
      );
      castle.setStarVisibility(preset.starOpacity);
    }
  }, [candlesBright]);

  useEffect(() => {
    castleRef.current?.setChamberUnlocked(chamberSandboxEnabled);
  }, [chamberSandboxEnabled]);

  useEffect(() => {
    castleRef.current?.setDynamicWallsEnabled(dynamicWallsEnabled);
  }, [dynamicWallsEnabled]);

  useEffect(() => {
    const rigs = rigsRef.current;
    agents.forEach((agent) => {
      const rig = rigs.get(agent.id);
      if (!rig) return;
      const effectiveState: AgentVisualState =
        agent.paused || (laptopOffline && agent.id !== 'dumbledore')
          ? 'offline'
          : !globalAgentAvailability
            ? 'busy'
            : agent.visualState;
      if (rig.visualState !== effectiveState) {
        setCharacterTargetState(rig, effectiveState);
        if (!reducedMotionRef.current && rig.isTransitioningRooms) {
          magicTrailRef.current?.emitBurst(rig.currentPos, rig.trailColor, 9);
        }
      }
      const nextPriority = deriveAgentPriority(agent, tasks, laptopOffline);
      if (rig.priorityLevel !== nextPriority) {
        setCharacterPriority(rig, nextPriority);
      }
    });
  }, [agents, tasks, laptopOffline, globalAgentAvailability]);

  useEffect(() => {
    const castle = castleRef.current;
    if (!castle) return;
    if (!selectedCharacterId) {
      castle.highlightPosition(null);
      return;
    }
    if (selectedCharacterId === 'hedwig' && hedwigRef.current) {
      castle.highlightPosition(hedwigRef.current.root.position);
      return;
    }
    if (selectedCharacterId === 'sorting_hat') {
      castle.highlightPosition(new THREE.Vector3(24.7, 4.2, -21.2));
      return;
    }
    const rig = rigsRef.current.get(selectedCharacterId);
    if (rig) {
      castle.highlightPosition(rig.currentPos);
    }
  }, [selectedCharacterId]);

  useEffect(() => {
    const latest = dialogues[0];
    if (!latest) return;
    if (latest.characterId === 'hedwig' || latest.characterId === 'sorting_hat') return;
    setRecentSpeakerId(latest.characterId);
    const timer = window.setTimeout(() => {
      setRecentSpeakerId((curr) => (curr === latest.characterId ? null : curr));
    }, 6200);
    return () => window.clearTimeout(timer);
  }, [dialogues]);

  useEffect(() => {
    if (!handoffCommand) return;
    const hedwig = hedwigRef.current;
    const fromRig = rigsRef.current.get(handoffCommand.fromId);
    const toRig = rigsRef.current.get(handoffCommand.toId);
    if (!hedwig || !fromRig || !toRig) return;

    hedwig.fromPos.copy(fromRig.currentPos).add(new THREE.Vector3(0, 1.9, 0));
    hedwig.toPos.copy(toRig.currentPos).add(new THREE.Vector3(0, 1.9, 0));
    hedwig.progress = 0;
    hedwig.isDelivering = !reducedMotionRef.current;
    hedwig.envelope.visible = !reducedMotionRef.current;
    if (!reducedMotionRef.current) castleRef.current?.triggerHandoffArc(fromRig.currentPos, toRig.currentPos);
    setActiveHandoffBanner(`Hedwig Delivery · ${handoffCommand.label}`);
    officeAudio.playOwlHoot();
    const timer = window.setTimeout(() => setActiveHandoffBanner(null), 3200);
    return () => window.clearTimeout(timer);
  }, [handoffCommand]);

  useEffect(() => {
    if (!interactionCommand) return;
    const castle = castleRef.current;
    if (!castle) return;

    if (
      interactionCommand.actorId === 'hedwig' ||
      interactionCommand.actorId === 'sorting_hat'
    ) {
      if (interactionCommand.actorId === 'hedwig') {
        officeAudio.playOwlHoot();
      } else {
        castle.triggerPropReaction('sorting_hat');
        officeAudio.playChime(1.08);
      }
      setActiveHandoffBanner(interactionCommand.banner);
      const timer = window.setTimeout(() => setActiveHandoffBanner(null), 3200);
      return () => window.clearTimeout(timer);
    }

    const actorRig = rigsRef.current.get(interactionCommand.actorId);
    if (!actorRig) return;

    if (WAYPOINT_GRAPH[interactionCommand.targetNode]) {
      setCharacterTargetState(
        actorRig,
        interactionCommand.kind === 'peer' ? 'handing_off' : 'working',
        interactionCommand.targetNode,
      );
      if (!reducedMotionRef.current && actorRig.isTransitioningRooms) {
        magicTrailRef.current?.emitBurst(actorRig.currentPos, actorRig.trailColor, 10);
      }
    }

    if (interactionCommand.kind === 'env' && interactionCommand.propId) {
      castle.triggerPropReaction(interactionCommand.propId);
      if (interactionCommand.propId === 'qa_cauldron') {
        officeAudio.playBubble();
      } else {
        officeAudio.playChime(1.08);
      }
    }

    if (interactionCommand.kind === 'peer' && interactionCommand.peerId) {
      const peerRig = rigsRef.current.get(interactionCommand.peerId);
      if (peerRig) {
        if (WAYPOINT_GRAPH[interactionCommand.targetNode]) {
          setCharacterTargetState(peerRig, 'handing_off', interactionCommand.targetNode);
          if (!reducedMotionRef.current && peerRig.isTransitioningRooms) {
            magicTrailRef.current?.emitBurst(peerRig.currentPos, peerRig.trailColor, 10);
          }
        }
        castle.triggerHandoffArc(actorRig.currentPos, peerRig.currentPos);
      }
      officeAudio.playChime(1.15);
    }

    setActiveHandoffBanner(interactionCommand.banner);
    const timer = window.setTimeout(() => setActiveHandoffBanner(null), 3200);
    return () => window.clearTimeout(timer);
  }, [interactionCommand]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      cancelAnimationFrame(frameId);
      frameId = 0;
      setReady(false);
      setWebglError(true);
    };
    const onContextRestored = () => {
      contextLost = false;
      rendered = false;
      setWebglError(false);
      scheduleNextFrame();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1120);
    scene.fog = new THREE.FogExp2(0x0d1526, 0.0082);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const environment = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(environment, 0.04);
    environment.dispose();
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.2, 260);
    camera.position.set(...ROOM_DEFINITIONS[0].cameraPosition);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...ROOM_DEFINITIONS[0].cameraTarget);
    if (initialPose?.room === roomRef.current) {
      camera.position.set(...initialPose.position);
      controls.target.set(...initialPose.target);
      cameraGoalRef.current.active = false;
    }
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 6;
    controls.maxDistance = 95;
    controls.maxPolarAngle = Math.PI / 2.1;
    controls.minPolarAngle = 0.14;
    controls.update();

    const onControlsStart = () => {
      cameraGoalRef.current.active = false;
    };
    controls.addEventListener('start', onControlsStart);

    const ambientLight = new THREE.AmbientLight(0x6c82b0, 0.32);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0x92b8f0, 0x2a2018, 0.7);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffdca8, 1.55);
    keyLight.position.set(14, 24, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 120;
    keyLight.shadow.camera.left = -48;
    keyLight.shadow.camera.right = 48;
    keyLight.shadow.camera.top = 48;
    keyLight.shadow.camera.bottom = -48;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x769ed8, 0.6);
    rimLight.position.set(-20, 14, -20);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);

    const skyDomeGeo = new THREE.SphereGeometry(160, 32, 20);
    const skyDomeMat = new THREE.MeshBasicMaterial({
      map: textures.enchantedSkyDome,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    scene.add(skyDome);

    const castle = buildHogwartsCastle(textures);
    castleRef.current = castle;
    castle.setChamberUnlocked(chamberRef.current);
    castle.setDynamicWallsEnabled(dynamicWallsEnabled);
    scene.add(castle.root);

    const lightingTargets: SceneLightingTargets = {
      scene,
      ambientLight,
      hemiLight,
      keyLight,
      rimLight,
      pointLights: castle.candleLights,
    };
    lightingTargetsRef.current = lightingTargets;
    const initialPreset = adjustLightingBySystemTime(
      lightingTargets,
      new Date(),
      candlesBrightRef.current,
    );
    castle.setStarVisibility(initialPreset.starOpacity);

    const navigation = new CastleNavigation(castle.root);
    const rigs = new Map<CharacterId, CharacterRig>();
    const clickables = [...castle.clickables];

    agentsRef.current.forEach((agent) => {
      if (agent.id === 'hedwig' || agent.id === 'sorting_hat') return;
      const effectiveState: AgentVisualState =
        agent.paused || (laptopOfflineRef.current && agent.id !== 'dumbledore')
          ? 'offline'
          : !globalAgentAvailabilityRef.current
            ? 'busy'
            : agent.visualState;
      const initialPriority = deriveAgentPriority(
        agent,
        tasksRef.current,
        laptopOfflineRef.current,
      );
      const rig = createCharacterRig(
        agent.id,
        textures.contactShadow,
        effectiveState,
        textures.priorityAura,
        initialPriority,
      );
      const spawn = navigation.nearest(rig.currentPos, Array.from(rigs.values(), r => r.currentPos));
      if (!spawn) throw Error('No free castle station for ' + agent.id);
      rig.currentPos.copy(spawn);
      rig.root.position.copy(spawn);
      rigs.set(agent.id, rig);
      scene.add(rig.root);
      clickables.push(rig.hitProxy);
    });
    rigsRef.current = rigs;
    const positions = Array.from(rigs.values(), r => r.currentPos);
    rigs.forEach(rig => {
      rig.navigation = navigation;
      rig.peers = positions.filter(p => p !== rig.currentPos);
    });

    const hedwig = createHedwigRig(new THREE.Vector3(25.1, 6.4, -20.3));
    hedwigRef.current = hedwig;
    scene.add(hedwig.root);
    clickables.push(hedwig.hitProxy);

    const emitAgentLocations = () => {
      const cb = callbacksRef.current.onAgentLocationsChange;
      const locMap: Partial<Record<CharacterId, AgentMapLocation>> = {};
      rigs.forEach((rig, id) => {
        const nodeId = getClosestWaypoint(rig.currentPos);
        const wp = WAYPOINT_GRAPH[nodeId];
        const room = resolveAgentRoomAtPoint(
          rig.currentPos.x,
          rig.currentPos.y,
          rig.currentPos.z,
          wp?.room ?? 'corridor',
        );
        locMap[id] = {
          x: rig.currentPos.x,
          y: rig.currentPos.y,
          z: rig.currentPos.z,
          nodeId,
          room,
        };
      });
      locMap.hedwig = {
        x: hedwig.root.position.x,
        y: hedwig.root.position.y,
        z: hedwig.root.position.z,
        nodeId: 'head_alcove',
        room: resolveAgentRoomAtPoint(
          hedwig.root.position.x,
          hedwig.root.position.y,
          hedwig.root.position.z,
          'headmaster_office',
        ),
      };
      locMap.sorting_hat = {
        x: 24.7,
        y: 4.2,
        z: -21.2,
        nodeId: 'head_threshold',
        room: 'headmaster_office',
      };

      const sig = Object.entries(locMap)
        .map(([k, v]) => `${k}:${v?.room ?? ''}`)
        .sort()
        .join('|');
      if (sig !== lastHeatmapRoomSigRef.current) {
        lastHeatmapRoomSigRef.current = sig;
        setLiveLocationsSnapshot(locMap);
      }

      if (heatmapOverlayRef.current) {
        heatmapOverlayRef.current.applyData(
          computeRoomTaskHeatmap(
            agentsRef.current,
            tasksRef.current,
            locMap,
            laptopOfflineRef.current,
          ),
        );
      }

      if (proximityRippleRef.current) {
        proximityRippleRef.current.syncLocations(
          locMap,
          agentsRef.current,
          laptopOfflineRef.current,
          conflictRef.current,
        );
      }

      if (cb) cb(locMap);
    };

    const magicTrail = new MagicTrailSystem(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    magicTrailRef.current = magicTrail;
    scene.add(magicTrail.points);

    const heatmapOverlay = new TaskHeatmapOverlay();
    heatmapOverlay.setVisible(heatmapEnabledRef.current);
    heatmapOverlayRef.current = heatmapOverlay;
    scene.add(heatmapOverlay.group);

    const proximityRipple = new ProximityRippleSystem();
    proximityRippleRef.current = proximityRipple;
    scene.add(proximityRipple.group);

    emitAgentLocations();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let lastMoveCheck = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 55) return;
      lastMoveCheck = now;

      updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      if (hits.length > 0) {
        const priorityHover =
          hits.find((h) => h.object.userData.kind === 'character') ??
          hits.find((h) => h.object.userData.kind === 'prop') ??
          hits[0];
        const data = priorityHover.object.userData;
        renderer.domElement.style.cursor = 'pointer';
        if (data.kind === 'character') {
          const ag = agentsRef.current.find((a) => a.id === data.characterId);
          if (ag) {
            const pLevel = deriveAgentPriority(
              ag,
              tasksRef.current,
              laptopOfflineRef.current,
            );
            const pSuffix =
              pLevel !== 'none' ? ` · ${PRIORITY_META[pLevel].shortLabel} Aura` : '';
            setHoveredLabel(`${ag.name} · ${ag.officeRole}${pSuffix}`);
          } else {
            setHoveredLabel(null);
          }
          const rig = rigs.get(data.characterId as CharacterId);
          castle.highlightHover(rig ? rig.currentPos : null);
        } else if (data.kind === 'prop') {
          setHoveredLabel(String(data.label ?? 'Interact'));
          const propWorld = new THREE.Vector3();
          priorityHover.object.getWorldPosition(propWorld);
          propWorld.y = Math.max(0, propWorld.y - 0.5);
          castle.highlightHover(propWorld);
        } else if (data.kind === 'room') {
          const rm = ROOM_DEFINITIONS.find((r) => r.id === data.roomId);
          setHoveredLabel(rm ? `${rm.name} (${rm.subtitle})` : null);
          castle.highlightHover(null);
        }
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredLabel(null);
        castle.highlightHover(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return;

      updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      if (hits.length === 0) return;

      // Prioritize character or prop hits over room floor slabs
      const priorityHit =
        hits.find((h) => h.object.userData.kind === 'character') ??
        hits.find((h) => h.object.userData.kind === 'prop') ??
        hits[0];

      const data = priorityHit.object.userData;
      if (data.kind === 'character') {
        const cid = data.characterId as CharacterId;
        officeAudio.playChime(1.0);
        callbacksRef.current.onSelectCharacter(cid);
        const rig = rigs.get(cid);
        if (rig) castle.highlightPosition(rig.currentPos);
      } else if (data.kind === 'prop') {
        const propId = String(data.propId);
        const roomId = data.roomId as RoomId;
        const label = String(data.label);
        if (!reducedMotionRef.current) castle.triggerPropReaction(propId);
        if (propId === 'floating_candles') {
          castle.setCandlesBright(!castle.candlesBright);
          officeAudio.playChime(1.25);
        } else if (propId === 'qa_cauldron') {
          officeAudio.playBubble();
        } else if (propId === 'hedwig_owl') {
          officeAudio.playOwlHoot();
        } else {
          officeAudio.playChime(0.92);
        }
        const meta = {
          speakerId: 'dumbledore' as const,
          speakerName: 'Albus Dumbledore',
          dialogue: propId === 'chamber_gate' && !chamberRef.current ? 'The Chamber is locked.' : `Castle prop · ${label}.`,
        };
        callbacksRef.current.onPropInteract({
          propId,
          label,
          roomId,
          ...meta,
        });
      } else if (data.kind === 'room') {
        const roomId = data.roomId as RoomId;
        if (roomId !== 'chamber_of_secrets' || chamberRef.current) callbacksRef.current.onSelectRoom(roomId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let ambientTimer = 0;
    const idleSpotProps: Array<{ node: string; propId?: string }> = [
      { node: 'gh_center' },
      { node: 'gh_aisle_north', propId: 'great_hall_lectern' },
      { node: 'gh_aisle_south', propId: 'marauders_map' },
      { node: 'gh_bench_g', propId: 'wizards_chess' },
      { node: 'gh_bench_h' },
      { node: 'atrium_center' },
      { node: 'lib_desk', propId: 'research_desk' },
      { node: 'restricted_gate', propId: 'restricted_gate' },
      { node: 'huff_entry', propId: 'barrel_entrance' },
      { node: 'trophy_entry', propId: 'trophy_triwizard' },
      { node: 'gryff_lounge', propId: 'fat_lady_portrait' },
      { node: 'rav_study', propId: 'eagle_knocker' },
      { node: 'slyth_table', propId: 'slytherin_window' },
      { node: 'charms_desk', propId: 'charms_feather' },
      { node: 'dada_entry', propId: 'dada_foeglass' },
    ];

    let frameId = 0;
    let disposed = false;
    let lastLabelSync = 0;
    let lastLocationSync = 0;
    let lastLightingSync = performance.now();
    const clock = new THREE.Clock();

    let lastFrame = -Infinity;
    let rendered = false;
    function tick(now: number) {
      frameId = 0;
      if (disposed || document.hidden || contextLost) return;
      if (isSoftwareGl && now - lastFrame < 85) { scheduleNextFrame(); return; }
      lastFrame = now;
      const rm = reducedMotionRef.current;
      const delta = clock.getDelta();
      const dt = rm ? 0 : Math.min(delta, 0.1);
      const elapsed = rm ? 0 : clock.elapsedTime;
      const speed = simSpeedRef.current;

      if (cameraGoalRef.current.active) {
        if (rm) {
          camera.position.copy(cameraGoalRef.current.pos);
          controls.target.copy(cameraGoalRef.current.target);
          cameraGoalRef.current.active = false;
        } else {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraGoalRef.current.pos.x, 5.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraGoalRef.current.pos.y, 5.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraGoalRef.current.pos.z, 5.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, cameraGoalRef.current.target.x, 5.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, cameraGoalRef.current.target.y, 5.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, cameraGoalRef.current.target.z, 5.5, dt);
          if (
            camera.position.distanceTo(cameraGoalRef.current.pos) < 0.08 &&
            controls.target.distanceTo(cameraGoalRef.current.target) < 0.08
          ) {
            cameraGoalRef.current.active = false;
          }
        }
      }
      controls.enableDamping = !rm && !isSoftwareGl;
      controls.update();

      castle.update(dt * speed, elapsed, rm, camera.position, controls.target);
      if (!rm) {
        skyDome.rotation.y += dt * 0.006;
      }

      const lightingNowMs = performance.now();
      if (!rm && lightingNowMs - lastLightingSync > 30000) {
        lastLightingSync = lightingNowMs;
        const preset = adjustLightingBySystemTime(
          lightingTargets,
          new Date(),
          candlesBrightRef.current,
        );
        castle.setStarVisibility(preset.starOpacity);
      }

      if (!rm && speed > 0 && !laptopOfflineRef.current && globalAgentAvailabilityRef.current) {
        ambientTimer += dt * speed;
        if (ambientTimer > 5.2) {
          ambientTimer = 0;
          const idleRigs = Array.from(rigs.values()).filter(
            (r) => r.visualState === 'idle' && r.pathIndex >= r.targetPath.length,
          );
          if (idleRigs.length > 0) {
            const pick = idleRigs[Math.floor(Math.random() * idleRigs.length)];
            const spot = idleSpotProps[Math.floor(Math.random() * idleSpotProps.length)];
            if (WAYPOINT_GRAPH[spot.node]) {
              setCharacterTargetState(pick, 'idle', spot.node);
              if (pick.isTransitioningRooms) {
                magicTrail.emitBurst(pick.currentPos, pick.trailColor, 7);
              }
              if (spot.propId) {
                castle.triggerPropReaction(spot.propId);
              }
            }
          }
        }
      }

      rigs.forEach((rig) => {
        updateCharacterRig(rig, dt, elapsed, rm, speed);
        if (!rm && speed > 0 && rig.isTransitioningRooms) {
          magicTrail.emitForRig(rig, dt * speed);
        }
      });
      magicTrail.update(dt * speed, rm);
      heatmapOverlay.update(dt * speed, elapsed, rm);
      proximityRipple.update(dt * speed, elapsed, rm);

      const activeSelId = selectedCharRef.current;
      if (activeSelId) {
        const selRig = rigs.get(activeSelId);
        if (selRig) castle.highlightPosition(selRig.currentPos);
      }

      if (hedwig.isDelivering) {
        hedwig.progress = rm ? 1 : hedwig.progress + dt * .55 * Math.max(1, speed);
        const t = Math.min(1, hedwig.progress);
        hedwig.root.position.lerpVectors(hedwig.fromPos, hedwig.toPos, t);
        hedwig.root.position.y += Math.sin(t * Math.PI) * 2.4;
        const flap = Math.sin(elapsed * 18) * 0.65;
        hedwig.leftWing.rotation.z = flap;
        hedwig.rightWing.rotation.z = -flap;
        hedwig.root.lookAt(hedwig.toPos);
        if (t >= 1) {
          hedwig.isDelivering = false;
          hedwig.envelope.visible = false;
          hedwig.root.position.copy(hedwig.homePos);
          hedwig.leftWing.rotation.z = 0;
          hedwig.rightWing.rotation.z = 0;
        }
      } else if (!rm) {
        hedwig.root.position.y = hedwig.homePos.y + Math.sin(elapsed * 2.0) * 0.05;
      }

      renderer.render(scene, camera);
      if (!rendered) { rendered = true; setReady(true); }

      const nowMs = performance.now();
      if (nowMs - lastLabelSync > 55 && container) {
        lastLabelSync = nowMs;
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        // Anchor to the High Table dais in world space, including during orbit.
        const bubble = briefingRef.current;
        if (bubble) {
          _projVec.set(0,3.45,-8.7).project(camera);
          const x = (_projVec.x+1)*cw/2;
          const y = (1-_projVec.y)*ch/2;
          bubble.hidden = Math.abs(_projVec.z)>=1 || x<0 || x>cw || y<0 || y>ch;
          const edge = Math.min(cw/2,155);
          bubble.style.left = Math.max(edge,Math.min(cw-edge,x))+'px';
          bubble.style.top = Math.max(94,y-12)+'px';
        }
        const latestDlg = dialoguesRef.current;
        const nextLabels: ProjectedLabel[] = [];
        agentsRef.current.forEach((ag) => {
          const rig = rigs.get(ag.id);
          if (!rig) return;
          _projVec.copy(rig.currentPos).add(new THREE.Vector3(0, 2.35, 0));
          _projVec.project(camera);
          const onScreen = _projVec.z < 1 && _projVec.z > -1;
          const sx = ((_projVec.x + 1) / 2) * cw;
          const sy = ((-_projVec.y + 1) / 2) * ch;
          const recentMsg = latestDlg.find((d) => d.characterId === ag.id);
          nextLabels.push({
            id: ag.id,
            name: castleNameplate(ag.name),
            state:
              ag.paused || (laptopOfflineRef.current && ag.id !== 'dumbledore')
                ? 'offline'
                : !globalAgentAvailabilityRef.current
                  ? 'busy'
                  : ag.visualState,
            x: sx,
            y: sy,
            visible: onScreen && sx > 30 && sx < cw - 30 && sy > 50 && sy < ch - 50,
            dialogue: recentMsg?.text,
          });
        });
        setLabels(staggerNameplates(nextLabels, ch, id => plateNodes.current.get(id)?.offsetWidth || 145));
      }

      if (nowMs - lastLocationSync > 420) {
        lastLocationSync = nowMs;
        emitAgentLocations();
      }

      scheduleNextFrame();
    }

    function scheduleNextFrame() {
      if (!frameId && !disposed && !document.hidden && !contextLost) frameId = requestAnimationFrame(tick);
    }

    const onVisibilityChange = () => {
      cancelAnimationFrame(frameId);
      frameId = 0;
      if (!document.hidden && !disposed) {
        clock.getDelta();
        if (audibleRef.current) officeAudio.setRoomAmbient(roomRef.current);
        scheduleNextFrame();
      } else officeAudio.stopAmbient(0);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    scheduleNextFrame();

    return () => {
      disposed = true;
      savePose.current({ room: roomRef.current, position: camera.position.toArray(), target: controls.target.toArray() });
      document.removeEventListener('visibilitychange', onVisibilityChange);
      officeAudio.stopAmbient(0);
      hedwigRef.current = null;
      castleRef.current = null;
      lightingTargetsRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      magicTrailRef.current = null;
      magicTrail.dispose();
      heatmapOverlayRef.current = null;
      heatmapOverlay.dispose();
      proximityRippleRef.current = null;
      proximityRipple.dispose();
      rigs.forEach((rig) => disposeCharacterRig(rig));
      rigs.clear();
      skyDomeGeo.dispose();
      skyDomeMat.dispose();
      envTarget.dispose();
      castle.dispose();
      textures.dispose();
      hedwig.root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        for (const material of (Array.isArray(object.material) ? object.material : [object.material])) material.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const labelsByState: Record<AgentVisualState, string> = {
    working: 'Working', busy: 'Busy', waiting_for_approval: 'In review',
    handing_off: 'Handoff', error: 'Blocked', offline: 'Offline', idle: 'Standby',
  };
  return (
    <div className="h4-viewport" role="region" aria-label="Castle scene" data-webgl={webglError ? 'unavailable' : ready ? 'ready' : 'loading'}>
      <div ref={mountRef} className="h4-canvas" role="img" aria-label="Three.js Hogwarts castle" />
      {!ready && <p className="h4-scene-notice" role="status">{webglError ? 'WebGL is unavailable. Use the floor map to navigate.' : 'Loading the connected castle…'}</p>}
      {briefing && ready && <aside ref={briefingRef} className="h4-briefing" aria-label="Headmaster briefing">
        <strong>Headmaster briefing</strong><span>{briefing.secretary}</span><span>{briefing.summary}</span>
      </aside>}
      <div className="h4-scene-labels">
        {labels.filter(label => label.visible).map(label => (
          <button key={label.id} ref={node => { if (node) plateNodes.current.set(label.id, node); else plateNodes.current.delete(label.id); }} type="button" className="h4-scene-character"
            aria-label={`Inspect ${agents.find(agent => agent.id === label.id)?.name ?? label.name}`}
            aria-pressed={selectedCharacterId === label.id} data-state={label.state}
            onClick={() => onSelectCharacter(label.id)}
            style={{ translate: `${label.x}px ${label.y}px` }}>
            <span className="h4-nameplate"><span aria-hidden="true" />{label.name}<small> · {labelsByState[label.state]}</small></span>
          </button>
        ))}
      </div>
      {(activeHandoffBanner || hoveredLabel || (recentSpeakerId && selectedCharacterId === recentSpeakerId)) && (
        <div className="h4-scene-notice">
          {activeHandoffBanner || hoveredLabel || dialogues.find(dialogue => dialogue.characterId === recentSpeakerId)?.text}
        </div>
      )}
      {heatmapEnabled && !drawerOpen && (
        <aside className="h4-scene-heatmap" aria-label="Task activity heatmap">
          <div><Flame size={15} aria-hidden="true" /><strong>Task activity</strong>
            <button type="button" onClick={onToggleHeatmap} aria-label="Hide heatmap overlay"><X size={16} aria-hidden="true" /></button>
          </div>
          {activeHotspots.length ? <ul>{activeHotspots.slice(0, 4).map(entry => (
            <li key={entry.roomId}><button type="button" onClick={() => onSelectRoom(entry.roomId)}>{entry.roomName} · {entry.activeTasksCount}</button></li>
          ))}</ul> : <p>No linked task activity in the selected records.</p>}
        </aside>
      )}
    </div>
  );
};
