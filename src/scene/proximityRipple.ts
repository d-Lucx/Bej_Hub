import * as THREE from 'three';
import { SCHEMATIC_ROOMS } from './floorMapLayout.ts';
import type { AgentMapLocation, AgentProfile, CharacterId, RoomId } from './scene-types.ts';

const RINGS_PER_ROOM = 3;
const COLLAB_TEAL = new THREE.Color(0x38bdf8);
const COLLAB_GOLD = new THREE.Color(0xfbbf24);
const PLANNED_CONFLICT = new THREE.Color(0xfb917b);

interface RoomRippleVisual {
  roomId: RoomId;
  elevationY: number;
  maxScale: number;
  container: THREE.Group;
  rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>;
  coreGlow: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  active: boolean;
  targetX: number;
  targetZ: number;
  targetScale: number;
  targetColor: THREE.Color;
  intensity: number;
}

function createRippleDiscTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 4, c, c, c);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.65)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    grad.addColorStop(0.82, 'rgba(255,255,255,0.08)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders concentric expanding floor ripples inside any room currently occupied
 * by two or more active agents to indicate collaborative proximity.
 * Uses pre-allocated room ring pools for zero GC overhead in the render loop.
 */
export class ProximityRippleSystem {
  readonly group = new THREE.Group();
  private readonly sharedRingGeo: THREE.RingGeometry;
  private readonly sharedDiscGeo: THREE.PlaneGeometry;
  private readonly discTex: THREE.CanvasTexture;
  private readonly visuals = new Map<RoomId, RoomRippleVisual>();
  private readonly roomAccumulator = new Map<
    RoomId,
    { sumX: number; sumZ: number; minX: number; maxX: number; minZ: number; maxZ: number; count: number }
  >();

  constructor() {
    this.group.name = 'CollaborativeProximityRipples';
    this.sharedRingGeo = new THREE.RingGeometry(0.88, 1.0, 48);
    this.sharedRingGeo.rotateX(-Math.PI / 2);

    this.sharedDiscGeo = new THREE.PlaneGeometry(2, 2);
    this.sharedDiscGeo.rotateX(-Math.PI / 2);
    this.discTex = createRippleDiscTexture();

    for (const room of SCHEMATIC_ROOMS) {
      const container = new THREE.Group();
      container.position.set(room.centerX, room.elevationY + 0.065, room.centerZ);
      container.visible = false;

      const coreMat = new THREE.MeshBasicMaterial({
        map: this.discTex,
        color: COLLAB_TEAL.clone(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const coreGlow = new THREE.Mesh(this.sharedDiscGeo, coreMat);
      coreGlow.renderOrder = 6;
      container.add(coreGlow);

      const rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
      for (let r = 0; r < RINGS_PER_ROOM; r++) {
        const mat = new THREE.MeshBasicMaterial({
          color: COLLAB_TEAL.clone(),
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        });
        const mesh = new THREE.Mesh(this.sharedRingGeo, mat);
        mesh.position.y = 0.012 + r * 0.004;
        mesh.renderOrder = 7;
        container.add(mesh);
        rings.push({ mesh, mat });
      }

      this.group.add(container);
      this.visuals.set(room.id, {
        roomId: room.id,
        elevationY: room.elevationY,
        maxScale: Math.min(room.width, room.depth) * 0.42,
        container,
        rings,
        coreGlow,
        coreMat,
        active: false,
        targetX: room.centerX,
        targetZ: room.centerZ,
        targetScale: 1.5,
        targetColor: COLLAB_TEAL.clone(),
        intensity: 0,
      });
    }
  }

  public syncLocations(
    locMap: Partial<Record<CharacterId, AgentMapLocation>>,
    agents: AgentProfile[],
    laptopOffline: boolean,
    conflicts: ReadonlySet<RoomId> = new Set(),
  ): void {
    this.roomAccumulator.clear();

    for (let i = 0; i < agents.length; i++) {
      const ag = agents[i];
      if (ag.id === 'hedwig' || ag.id === 'sorting_hat') continue;
      if (!ag.linked || ag.paused || laptopOffline) continue;

      const loc = locMap[ag.id];
      if (!loc || loc.room === 'corridor') continue;

      const entry = this.roomAccumulator.get(loc.room);
      if (!entry) {
        this.roomAccumulator.set(loc.room, {
          sumX: loc.x,
          sumZ: loc.z,
          minX: loc.x,
          maxX: loc.x,
          minZ: loc.z,
          maxZ: loc.z,
          count: 1,
        });
      } else {
        entry.sumX += loc.x;
        entry.sumZ += loc.z;
        if (loc.x < entry.minX) entry.minX = loc.x;
        if (loc.x > entry.maxX) entry.maxX = loc.x;
        if (loc.z < entry.minZ) entry.minZ = loc.z;
        if (loc.z > entry.maxZ) entry.maxZ = loc.z;
        entry.count += 1;
      }
    }

    this.visuals.forEach((vis, roomId) => {
      const acc = this.roomAccumulator.get(roomId);
      if (conflicts.has(roomId)) {
        const room = SCHEMATIC_ROOMS.find(item => item.id === roomId)!;
        vis.active = true;
        vis.targetX = room.centerX;
        vis.targetZ = room.centerZ;
        vis.targetScale = vis.maxScale;
        vis.targetColor.copy(PLANNED_CONFLICT);
      } else if (acc && acc.count >= 2) {
        vis.active = true;
        vis.targetX = acc.sumX / acc.count;
        vis.targetZ = acc.sumZ / acc.count;
        const spread = Math.hypot(acc.maxX - acc.minX, acc.maxZ - acc.minZ);
        vis.targetScale = THREE.MathUtils.clamp(1.15 + spread * 0.34, 1.15, vis.maxScale);
        vis.targetColor.copy(acc.count >= 3 ? COLLAB_GOLD : COLLAB_TEAL);
      } else {
        vis.active = false;
      }
    });
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean): void {
    const stepDt = dt > 0.001 ? Math.min(dt, 0.1) : 0.032;
    const damp = reducedMotion ? 1 : 1 - Math.exp(-7 * stepDt);

    this.visuals.forEach((vis) => {
      const targetIntensity = vis.active ? 1 : 0;
      vis.intensity = THREE.MathUtils.lerp(vis.intensity, targetIntensity, damp);

      if (vis.intensity < 0.015 && !vis.active) {
        vis.intensity = 0;
        vis.container.visible = false;
        return;
      }

      vis.container.visible = true;
      vis.container.position.x = THREE.MathUtils.lerp(vis.container.position.x, vis.targetX, damp);
      vis.container.position.z = THREE.MathUtils.lerp(vis.container.position.z, vis.targetZ, damp);

      vis.coreMat.color.lerp(vis.targetColor, damp);
      const pulse = reducedMotion ? 1 : 0.9 + Math.sin(elapsed * 2.6) * 0.1;
      vis.coreGlow.scale.setScalar(vis.targetScale * 0.92 * pulse);
      vis.coreMat.opacity = vis.intensity * 0.28;

      for (let r = 0; r < vis.rings.length; r++) {
        const ring = vis.rings[r];
        ring.mat.color.lerp(vis.targetColor, damp);

        if (reducedMotion) {
          const staticScale = vis.targetScale * (0.65 + r * 0.42);
          ring.mesh.scale.setScalar(staticScale);
          ring.mat.opacity = vis.intensity * (0.42 - r * 0.1);
        } else {
          const phase = (elapsed * 0.62 + r / RINGS_PER_ROOM) % 1;
          const expandScale = vis.targetScale * (0.48 + phase * 1.48);
          ring.mesh.scale.setScalar(expandScale);
          const fadeEnv = Math.sin(phase * Math.PI) * (1 - phase * 0.25);
          ring.mat.opacity = vis.intensity * fadeEnv * 0.62;
        }
      }
    });
  }

  public dispose(): void {
    this.sharedRingGeo.dispose();
    this.sharedDiscGeo.dispose();
    this.discTex.dispose();
    this.visuals.forEach((vis) => {
      vis.coreMat.dispose();
      vis.rings.forEach((r) => r.mat.dispose());
    });
    this.visuals.clear();
    this.roomAccumulator.clear();
  }
}
