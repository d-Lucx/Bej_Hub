import * as THREE from 'three';
import type { RoomHeatmapEntry, RoomId } from './scene-types.ts';
import { SCHEMATIC_ROOMS } from './floorMapLayout.ts';

interface RoomHeatVisual {
  roomId: RoomId;
  floorMat: THREE.MeshBasicMaterial;
  floorMesh: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
  beaconMesh: THREE.Mesh;
  ringMat: THREE.LineBasicMaterial;
  ringSegments: THREE.LineSegments;
  targetOpacity: number;
  targetHeight: number;
  targetColor: THREE.Color;
}

const HEAT_LOW = new THREE.Color(0x2dd4bf);
const HEAT_MOD = new THREE.Color(0xf59e0b);
const HEAT_HIGH = new THREE.Color(0xf97316);
const HEAT_PEAK = new THREE.Color(0xef4444);
const HEAT_IDLE = new THREE.Color(0x334155);
const _scratchColor = new THREE.Color();

function createRadialHeatTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 2, c, c, c);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.78)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.34)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function resolveHeatColor(intensity: number, out: THREE.Color) {
  if (intensity <= 0.05) {
    out.copy(HEAT_IDLE);
  } else if (intensity < 0.35) {
    out.copy(HEAT_LOW).lerp(HEAT_MOD, (intensity - 0.05) / 0.3);
  } else if (intensity < 0.72) {
    out.copy(HEAT_MOD).lerp(HEAT_HIGH, (intensity - 0.35) / 0.37);
  } else {
    out.copy(HEAT_HIGH).lerp(HEAT_PEAK, Math.min(1, (intensity - 0.72) / 0.28));
  }
}

export class TaskHeatmapOverlay {
  readonly group = new THREE.Group();
  private readonly texture: THREE.CanvasTexture;
  private readonly sharedFloorGeo: THREE.PlaneGeometry;
  private readonly sharedBeaconGeo: THREE.CylinderGeometry;
  private readonly visuals = new Map<RoomId, RoomHeatVisual>();
  private enabled = true;

  constructor() {
    this.group.name = 'TaskActivityHeatmapOverlay';
    this.texture = createRadialHeatTexture();
    this.sharedFloorGeo = new THREE.PlaneGeometry(1, 1);
    this.sharedFloorGeo.rotateX(-Math.PI / 2);
    this.sharedBeaconGeo = new THREE.CylinderGeometry(0.18, 0.72, 1, 16, 1, true);
    this.sharedBeaconGeo.translate(0, 0.5, 0);

    for (const room of SCHEMATIC_ROOMS) {
      const floorMat = new THREE.MeshBasicMaterial({
        map: this.texture,
        color: HEAT_IDLE.clone(),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });

      const floorMesh = new THREE.Mesh(this.sharedFloorGeo, floorMat);
      floorMesh.position.set(room.centerX, room.elevationY + 0.07, room.centerZ);
      floorMesh.scale.set(room.width * 0.94, 1, room.depth * 0.94);
      floorMesh.renderOrder = 4;

      const beaconMat = new THREE.MeshBasicMaterial({
        color: HEAT_IDLE.clone(),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const beaconMesh = new THREE.Mesh(this.sharedBeaconGeo, beaconMat);
      beaconMesh.position.set(room.centerX, room.elevationY + 0.08, room.centerZ);
      beaconMesh.scale.set(1, 0.1, 1);
      beaconMesh.visible = false;
      beaconMesh.renderOrder = 5;

      const tempBoxGeo = new THREE.BoxGeometry(room.width * 0.92, 0.04, room.depth * 0.92);
      const frameGeo = new THREE.EdgesGeometry(tempBoxGeo);
      tempBoxGeo.dispose();
      const ringMat = new THREE.LineBasicMaterial({
        color: HEAT_IDLE.clone(),
        transparent: true,
        opacity: 0.16,
      });
      const ringSegments = new THREE.LineSegments(frameGeo, ringMat);
      ringSegments.position.set(room.centerX, room.elevationY + 0.09, room.centerZ);

      this.group.add(floorMesh, beaconMesh, ringSegments);

      this.visuals.set(room.id, {
        roomId: room.id,
        floorMat,
        floorMesh,
        beaconMat,
        beaconMesh,
        ringMat,
        ringSegments,
        targetOpacity: 0,
        targetHeight: 0.1,
        targetColor: HEAT_IDLE.clone(),
      });
    }
  }

  setVisible(visible: boolean) {
    this.enabled = visible;
    this.group.visible = visible;
  }

  applyData(entries: RoomHeatmapEntry[]) {
    for (const item of entries) {
      const vis = this.visuals.get(item.roomId);
      if (!vis) continue;
      resolveHeatColor(item.intensity, _scratchColor);
      vis.targetColor.copy(_scratchColor);
      vis.targetOpacity =
        item.intensity <= 0.02 ? 0.04 : 0.16 + item.intensity * 0.56;
      vis.targetHeight =
        item.intensity <= 0.12 ? 0.05 : 0.9 + item.intensity * 3.1;
    }
  }

  update(dt: number, elapsed: number, reducedMotion: boolean) {
    if (!this.enabled) return;
    const dampFactor = reducedMotion ? 1 : 1 - Math.exp(-6 * dt);

    for (const vis of this.visuals.values()) {
      vis.floorMat.color.lerp(vis.targetColor, dampFactor);
      vis.beaconMat.color.lerp(vis.targetColor, dampFactor);
      vis.ringMat.color.lerp(vis.targetColor, dampFactor);

      const pulse =
        !reducedMotion && vis.targetOpacity > 0.22
          ? Math.sin(elapsed * 2.6 + vis.floorMesh.position.x * 0.3) * 0.05
          : 0;
      const desiredFloorOpacity = Math.max(0.03, vis.targetOpacity + pulse);
      vis.floorMat.opacity += (desiredFloorOpacity - vis.floorMat.opacity) * dampFactor;

      const desiredRingOpacity = vis.targetOpacity > 0.14 ? 0.42 + vis.targetOpacity * 0.5 : 0.14;
      vis.ringMat.opacity += (desiredRingOpacity - vis.ringMat.opacity) * dampFactor;

      const showBeacon = vis.targetHeight > 0.4;
      vis.beaconMesh.visible = showBeacon;
      if (showBeacon) {
        const nextScaleY =
          vis.beaconMesh.scale.y + (vis.targetHeight - vis.beaconMesh.scale.y) * dampFactor;
        vis.beaconMesh.scale.set(1, nextScaleY, 1);
        const desiredBeaconOpacity = Math.min(0.28, vis.targetOpacity * 0.42);
        vis.beaconMat.opacity += (desiredBeaconOpacity - vis.beaconMat.opacity) * dampFactor;
      } else {
        vis.beaconMat.opacity = 0;
      }
    }
  }

  dispose() {
    this.sharedFloorGeo.dispose();
    this.sharedBeaconGeo.dispose();
    this.texture.dispose();
    for (const vis of this.visuals.values()) {
      vis.floorMat.dispose();
      vis.beaconMat.dispose();
      vis.ringMat.dispose();
      vis.ringSegments.geometry.dispose();
    }
    this.visuals.clear();
  }
}
