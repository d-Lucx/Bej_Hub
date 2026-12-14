import * as THREE from 'three';
import { buildGothicWindow, CastleDecorPalette, withTangents } from './roomDecor.ts';

export interface WallPortalSpec {
  /** Offset along the wall's horizontal axis from its midpoint (world +X for N/S walls, world +Z for E/W walls). */
  offset: number;
  width: number;
  height?: number;
}

export interface WallWindowSpec {
  offset: number;
  width?: number;
  height?: number;
  sillY?: number;
  emissiveHex?: number;
  glassMat?: THREE.Material;
}

export interface RoomInsideBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

interface DynamicOpacityUniforms {
  uDynCameraPos: { value: THREE.Vector3 };
  uDynPanelOpacity: { value: number };
  uDynWallNormal: { value: THREE.Vector3 };
  uDynMinOpacity: { value: number };
  uDynFadeDistances: { value: THREE.Vector2 };
}

interface PanelMaterialBinding {
  mat: THREE.Material & { opacity: number; transparent: boolean; depthWrite: boolean };
  baseOpacity: number;
  wasTransparent: boolean;
  minOpacityScale: number;
  meshes: THREE.Mesh[];
  origCastShadow: boolean[];
  uniforms: DynamicOpacityUniforms;
}

export interface DynamicWallPanel {
  group: THREE.Group;
  worldCenter: THREE.Vector3;
  outwardNormal: THREE.Vector3;
  minOpacity: number;
  opacity: number;
  bindings: PanelMaterialBinding[];
  insideBounds?: RoomInsideBounds;
}

const _toCam = new THREE.Vector3();
const _raySeg = new THREE.Vector3();
const _panelOffset = new THREE.Vector3();

/**
 * Injects a per-fragment dynamic-opacity shader extension onto standard/physical PBR wall materials.
 * Calculates camera-to-fragment distance and view angle against the wall outward normal so walls
 * between the camera and room interior feather smoothly to translucent while staying fully PBR-lit.
 */
function applyDynamicOpacityShader(
  mat: THREE.Material,
  uniforms: DynamicOpacityUniforms,
): void {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return;
  mat.customProgramCacheKey = () => 'hogwarts-dynamic-opacity-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDynCameraPos = uniforms.uDynCameraPos;
    shader.uniforms.uDynPanelOpacity = uniforms.uDynPanelOpacity;
    shader.uniforms.uDynWallNormal = uniforms.uDynWallNormal;
    shader.uniforms.uDynMinOpacity = uniforms.uDynMinOpacity;
    shader.uniforms.uDynFadeDistances = uniforms.uDynFadeDistances;

    shader.vertexShader =
      `varying vec3 vDynWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vDynWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader =
      `uniform vec3 uDynCameraPos;
uniform float uDynPanelOpacity;
uniform vec3 uDynWallNormal;
uniform float uDynMinOpacity;
uniform vec2 uDynFadeDistances;
varying vec3 vDynWorldPos;\n` +
      shader.fragmentShader.replace(
        '#include <alphamap_fragment>',
        `#include <alphamap_fragment>
        if (uDynPanelOpacity < 0.985) {
          vec3 dynToCam = uDynCameraPos - vDynWorldPos;
          float dynDist = length(dynToCam);
          vec2 dynDirXZ = normalize(dynToCam.xz + vec2(0.0001));
          vec2 dynNormXZ = normalize(uDynWallNormal.xz + vec2(0.0001));
          float dynFacing = dot(dynDirXZ, dynNormXZ);
          float dynAngleFade = smoothstep(-0.18, 0.26, dynFacing);
          float dynNearBias = 1.0 - smoothstep(uDynFadeDistances.x, uDynFadeDistances.y, dynDist);
          float dynLocalFactor = mix(1.0, max(uDynMinOpacity, 0.12), dynAngleFade * mix(0.72, 1.0, dynNearBias));
          float dynAlpha = min(uDynPanelOpacity, dynLocalFactor);
          diffuseColor.a *= clamp(dynAlpha, 0.08, 1.0);
        }`,
      );
  };
  mat.needsUpdate = true;
}

/**
 * Manages directional room, tower, vault & corridor walls using the dynamic-opacity shader
 * and camera-to-target sightline occlusion math so interiors remain legible from any angle.
 */
export class DynamicWallManager {
  public readonly panels: DynamicWallPanel[] = [];
  public enabled = true;
  private readonly sharedCameraPos = new THREE.Vector3();

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public registerPanel(
    group: THREE.Group,
    worldCenter: [number, number, number],
    outwardNormal: [number, number, number],
    opts: {
      minOpacity?: number;
      insideBounds?: RoomInsideBounds;
      keepOpaqueNames?: Set<string>;
    } = {},
  ): DynamicWallPanel {
    const minOpacity = opts.minOpacity ?? 0.14;
    const normalVec = new THREE.Vector3(outwardNormal[0], 0, outwardNormal[2]).normalize();
    const matMap = new Map<THREE.Material, PanelMaterialBinding>();

    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.userData?.keepOpaque || opts.keepOpaqueNames?.has(obj.name)) return;
      const srcMat = obj.material;
      if (!srcMat || Array.isArray(srcMat)) return;

      let binding = matMap.get(srcMat);
      if (!binding) {
        const cloned = srcMat.clone() as THREE.Material & {
          opacity: number;
          transparent: boolean;
          depthWrite: boolean;
        };
        const baseOpacity = typeof cloned.opacity === 'number' ? cloned.opacity : 1;
        const isTrimRim = obj.userData?.wallRim === true;
        const uniforms: DynamicOpacityUniforms = {
          uDynCameraPos: { value: this.sharedCameraPos },
          uDynPanelOpacity: { value: 1.0 },
          uDynWallNormal: { value: normalVec.clone() },
          uDynMinOpacity: { value: isTrimRim ? Math.min(0.45, minOpacity * 2.15) : minOpacity },
          uDynFadeDistances: { value: new THREE.Vector2(4.0, 26.0) },
        };
        applyDynamicOpacityShader(cloned, uniforms);
        binding = {
          mat: cloned,
          baseOpacity,
          wasTransparent: Boolean(cloned.transparent),
          minOpacityScale: isTrimRim ? 2.15 : 1.0,
          meshes: [],
          origCastShadow: [],
          uniforms,
        };
        matMap.set(srcMat, binding);
      }

      obj.material = binding.mat;
      binding.meshes.push(obj);
      binding.origCastShadow.push(obj.castShadow);
    });

    const panel: DynamicWallPanel = {
      group,
      worldCenter: new THREE.Vector3(...worldCenter),
      outwardNormal: normalVec,
      minOpacity,
      opacity: 1,
      bindings: Array.from(matMap.values()),
      insideBounds: opts.insideBounds,
    };
    this.panels.push(panel);
    return panel;
  }

  public update(
    cameraPos: THREE.Vector3 | undefined,
    dt: number,
    cameraTarget?: THREE.Vector3,
    reducedMotion = false,
  ): void {
    if (!cameraPos) return;
    this.sharedCameraPos.copy(cameraPos);

    // Ensure wall fade still updates smoothly when simulation speed is paused (0x)
    const stepDt = dt > 0.001 ? Math.min(dt, 0.1) : 0.04;

    let rayLenSq = 0;
    let rayLen = 0;
    if (cameraTarget) {
      _raySeg.subVectors(cameraTarget, cameraPos);
      rayLenSq = _raySeg.lengthSq();
      rayLen = Math.sqrt(rayLenSq);
    }

    for (let i = 0; i < this.panels.length; i++) {
      const p = this.panels[i];

      let target = 1.0;
      if (this.enabled) {
        const ib = p.insideBounds;
        const isInsideRoom =
          ib !== undefined &&
          cameraPos.x > ib.minX &&
          cameraPos.x < ib.maxX &&
          cameraPos.y > ib.minY &&
          cameraPos.y < ib.maxY &&
          cameraPos.z > ib.minZ &&
          cameraPos.z < ib.maxZ;

        if (!isInsideRoom) {
          _toCam.set(cameraPos.x - p.worldCenter.x, 0, cameraPos.z - p.worldCenter.z);
          const horizDist = Math.hypot(_toCam.x, _toCam.z);
          const fullDist = Math.hypot(
            cameraPos.x - p.worldCenter.x,
            cameraPos.y - p.worldCenter.y,
            cameraPos.z - p.worldCenter.z,
          );

          if (horizDist > 0.35) {
            _toCam.x /= horizDist;
            _toCam.z /= horizDist;
            const dot = _toCam.x * p.outwardNormal.x + _toCam.z * p.outwardNormal.z;

            // Distance-weighted outward facing fade: closer foreground walls fade further down
            if (dot > -0.08) {
              const angT = THREE.MathUtils.clamp((dot + 0.08) / 0.24, 0, 1);
              const angSmooth = angT * angT * (3 - 2 * angT);
              const distWeight = THREE.MathUtils.clamp(1 - (fullDist - 10) / 55, 0.68, 1.0);
              const effectiveMin = THREE.MathUtils.lerp(0.32, p.minOpacity, distWeight);
              target = THREE.MathUtils.lerp(1.0, effectiveMin, angSmooth);
            }
          } else {
            target = 0.32;
          }

          // Sightline occlusion check: fade walls sitting directly between camera and controls.target
          if (cameraTarget && rayLen > 2.5 && fullDist < rayLen - 1.2) {
            _panelOffset.subVectors(p.worldCenter, cameraPos);
            const proj = _panelOffset.dot(_raySeg) / rayLenSq;
            if (proj > 0.06 && proj < 0.88) {
              const closestX = cameraPos.x + _raySeg.x * proj - p.worldCenter.x;
              const closestY = cameraPos.y + _raySeg.y * proj - p.worldCenter.y;
              const closestZ = cameraPos.z + _raySeg.z * proj - p.worldCenter.z;
              const perpDist = Math.hypot(closestX, closestY * 0.55, closestZ);
              if (perpDist < 6.4) {
                const occT = THREE.MathUtils.clamp(1 - perpDist / 6.4, 0, 1);
                const occTarget = THREE.MathUtils.lerp(1.0, p.minOpacity, occT * occT * (3 - 2 * occT));
                target = Math.min(target, occTarget);
              }
            }
          }
        }
      }

      const nextOpacity = reducedMotion ? target : THREE.MathUtils.damp(p.opacity, target, 12, stepDt);
      if (Math.abs(nextOpacity - p.opacity) < 0.002 && Math.abs(target - nextOpacity) < 0.002) {
        p.opacity = target;
      } else {
        p.opacity = nextOpacity;
      }

      const panelOp = p.opacity;
      for (let b = 0; b < p.bindings.length; b++) {
        const bind = p.bindings[b];
        const effFactor = Math.min(1, panelOp * bind.minOpacityScale);
        const effOpacity = bind.baseOpacity * effFactor;
        const shouldBeTransparent = effOpacity < 0.985;

        bind.uniforms.uDynPanelOpacity.value = effFactor;
        bind.mat.opacity = effOpacity;
        if (bind.wasTransparent !== shouldBeTransparent) {
          bind.mat.transparent = shouldBeTransparent;
          bind.mat.depthWrite = !shouldBeTransparent;
          bind.mat.needsUpdate = true;
          bind.wasTransparent = shouldBeTransparent;
        } else {
          bind.mat.depthWrite = !shouldBeTransparent;
        }

        const allowShadow = panelOp > 0.58;
        for (let m = 0; m < bind.meshes.length; m++) {
          const mesh = bind.meshes[m];
          mesh.castShadow = allowShadow && bind.origCastShadow[m];
          mesh.renderOrder = shouldBeTransparent ? 4 : 0;
        }
      }
    }
  }

  public dispose(): void {
    const disposed = new Set<THREE.Material>();
    for (const p of this.panels) {
      for (const b of p.bindings) {
        if (!disposed.has(b.mat)) {
          b.mat.dispose();
          disposed.add(b.mat);
        }
      }
    }
    this.panels.length = 0;
  }
}

interface WallOpening {
  kind: 'portal' | 'window';
  offset: number;
  width: number;
  bottomY: number;
  topY: number;
  winSpec?: WallWindowSpec;
}

/**
 * Builds a rectangular room perimeter wall along either an East-West line ('x_span', running along X)
 * or a North-South line ('z_span', running along Z), with pierced arched doorway portals,
 * pierced stained-glass lancet windows, oak dado wainscoting, stone cornice coping, and wall sconces.
 */
export function buildStraightWallWithPortals(
  pal: CastleDecorPalette,
  opts: {
    axis: 'x_span' | 'z_span';
    center: [number, number, number];
    length: number;
    height?: number;
    thickness?: number;
    outwardSign: 1 | -1;
    portals?: WallPortalSpec[];
    windows?: WallWindowSpec[];
    wainscotTex?: THREE.Texture;
    torchesAt?: number[];
    battlements?: boolean;
  },
): THREE.Group {
  const height = opts.height ?? 3.5;
  const thick = opts.thickness ?? 0.34;
  const g = new THREE.Group();
  g.position.set(...opts.center);
  if (opts.axis === 'z_span') {
    // Rotate -90deg around Y: local +X maps to world +Z, and local +Z maps to world -X
    g.rotation.y = -Math.PI / 2;
  }

  const halfLen = opts.length * 0.5;
  const inwardSign = opts.axis === 'x_span' ? -opts.outwardSign : opts.outwardSign;
  const dadoMat = opts.wainscotTex
    ? new THREE.MeshStandardMaterial({ map: opts.wainscotTex, roughness: 0.78 })
    : null;

  const openings: WallOpening[] = [];
  for (const p of opts.portals ?? []) {
    openings.push({
      kind: 'portal',
      offset: p.offset,
      width: p.width,
      bottomY: 0,
      topY: p.height ?? Math.min(2.65, height - 0.52),
    });
  }
  for (const w of opts.windows ?? []) {
    const winW = w.width ?? 1.05;
    const winH = w.height ?? Math.min(1.85, height - 1.35);
    const sillY = w.sillY ?? 0.92;
    openings.push({
      kind: 'window',
      offset: w.offset,
      width: winW,
      bottomY: sillY + 0.14,
      topY: Math.min(height - 0.35, sillY + winH + 0.14),
      winSpec: { ...w, width: winW, height: winH, sillY },
    });
  }
  openings.sort((a, b) => a.offset - b.offset);

  const addSolidSpan = (xStart: number, xEnd: number) => {
    const segW = xEnd - xStart;
    if (segW <= 0.06) return;
    const segCx = (xStart + xEnd) * 0.5;
    const wallSeg = new THREE.Mesh(
      withTangents(new THREE.BoxGeometry(segW, height, thick)),
      pal.wallMat,
    );
    wallSeg.position.set(segCx, height * 0.5, 0);
    wallSeg.castShadow = true;
    wallSeg.receiveShadow = true;
    g.add(wallSeg);

    if (dadoMat) {
      const dadoH = Math.min(1.02, height * 0.32);
      const dado = new THREE.Mesh(
        new THREE.BoxGeometry(segW - 0.04, dadoH, thick + 0.05),
        dadoMat,
      );
      dado.position.set(segCx, dadoH * 0.5, 0);
      g.add(dado);
    }
  };

  let cursor = -halfLen;
  for (const op of openings) {
    const opStart = Math.max(-halfLen, op.offset - op.width * 0.5);
    const opEnd = Math.min(halfLen, op.offset + op.width * 0.5);
    if (opStart > cursor) {
      addSolidSpan(cursor, opStart);
    }
    const bayW = opEnd - opStart;
    const bayCx = (opStart + opEnd) * 0.5;

    if (bayW > 0.08) {
      if (op.kind === 'portal') {
        const lintelH = Math.max(0.28, height - op.topY);
        const lintel = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(bayW + 0.16, lintelH, thick + 0.08)),
          pal.pillarMat,
        );
        lintel.position.set(bayCx, op.topY + lintelH * 0.5, 0);
        lintel.castShadow = true;
        g.add(lintel);

        [-1, 1].forEach((side) => {
          const jamb = new THREE.Mesh(
            withTangents(new THREE.BoxGeometry(0.22, op.topY, thick + 0.14)),
            pal.pillarMat,
          );
          jamb.position.set(side < 0 ? opStart : opEnd, op.topY * 0.5, 0);
          jamb.castShadow = true;
          g.add(jamb);
        });
      } else if (op.winSpec) {
        if (op.bottomY > 0.08) {
          const sillWall = new THREE.Mesh(
            withTangents(new THREE.BoxGeometry(bayW + 0.04, op.bottomY, thick)),
            pal.wallMat,
          );
          sillWall.position.set(bayCx, op.bottomY * 0.5, 0);
          sillWall.castShadow = true;
          sillWall.receiveShadow = true;
          g.add(sillWall);

          if (dadoMat && op.bottomY >= 0.4) {
            const wDado = new THREE.Mesh(
              new THREE.BoxGeometry(bayW, Math.min(op.bottomY - 0.04, 0.96), thick + 0.05),
              dadoMat,
            );
            wDado.position.set(bayCx, Math.min(op.bottomY - 0.04, 0.96) * 0.5, 0);
            g.add(wDado);
          }
        }
        const topH = Math.max(0.22, height - op.topY);
        const headerWall = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(bayW + 0.04, topH, thick)),
          pal.wallMat,
        );
        headerWall.position.set(bayCx, op.topY + topH * 0.5, 0);
        headerWall.castShadow = true;
        g.add(headerWall);

        const gWin = buildGothicWindow(pal, {
          width: op.winSpec.width,
          height: op.topY - op.bottomY,
          emissiveHex: op.winSpec.emissiveHex,
          glassMat: op.winSpec.glassMat,
        });
        gWin.position.set(bayCx, op.winSpec.sillY ?? 0.92, 0);
        if (inwardSign < 0) gWin.rotation.y = Math.PI;
        g.add(gWin);
      }
    }

    cursor = Math.max(cursor, opEnd);
  }
  if (halfLen > cursor) {
    addSolidSpan(cursor, halfLen);
  }

  // Top stone cornice rim (tagged wallRim so room outline stays lightly legible when translucent)
  const topCornice = new THREE.Mesh(
    withTangents(new THREE.BoxGeometry(opts.length + 0.14, 0.22, thick + 0.14)),
    pal.pillarMat,
  );
  topCornice.position.set(0, height + 0.08, 0);
  topCornice.userData.wallRim = true;
  g.add(topCornice);

  if (opts.battlements) {
    for (let bx = -halfLen + 0.55; bx <= halfLen - 0.55; bx += 1.35) {
      const merlon = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.34, thick + 0.12),
        pal.pillarMat,
      );
      merlon.position.set(bx, height + 0.34, 0);
      merlon.userData.wallRim = true;
      g.add(merlon);
    }
  }

  if (opts.torchesAt) {
    for (const tx of opts.torchesAt) {
      const sconceZ = inwardSign * (thick * 0.5 + 0.12);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.22), pal.ironMat);
      bracket.position.set(tx, Math.min(2.15, height * 0.62), sconceZ);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 0.12, 8), pal.brassMat);
      cup.position.set(tx, Math.min(2.3, height * 0.62 + 0.15), sconceZ + inwardSign * 0.06);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), pal.sconceGlowMat);
      flame.position.set(tx, Math.min(2.43, height * 0.62 + 0.28), sconceZ + inwardSign * 0.06);
      g.add(bracket, cup, flame);
    }
  }

  return g;
}

export interface TowerFacetSpec {
  segmentIndex: number;
  group: THREE.Group;
  worldCenter: [number, number, number];
  outwardNormal: [number, number, number];
  angle: number;
}

/**
 * Builds an N-sided (default 8-sided) circular stone tower perimeter with pierced arched doorways
 * and pierced windows so every tower facet turns translucent smoothly when facing the camera.
 */
export function buildCurvedTowerWalls(
  pal: CastleDecorPalette,
  opts: {
    center: [number, number, number];
    radius: number;
    height?: number;
    segments?: number;
    thickness?: number;
    portalAngles?: number[];
    portalArcTolerance?: number;
    wainscotTex?: THREE.Texture;
    windowAngles?: number[];
    windowHeight?: number;
    windowEmissiveHex?: number;
    roundWindows?: boolean;
    battlements?: boolean;
  },
): TowerFacetSpec[] {
  const segments = opts.segments ?? 8;
  const height = opts.height ?? 3.6;
  const thick = opts.thickness ?? 0.34;
  const stepAngle = (Math.PI * 2) / segments;
  const facetWidth = 2 * opts.radius * Math.tan(stepAngle * 0.5) + 0.16;
  const portalTol = opts.portalArcTolerance ?? stepAngle * 0.45;
  const dadoMat = opts.wainscotTex
    ? new THREE.MeshStandardMaterial({ map: opts.wainscotTex, roughness: 0.78 })
    : null;

  const facets: TowerFacetSpec[] = [];

  for (let i = 0; i < segments; i++) {
    const ang = i * stepAngle;
    const nx = Math.sin(ang);
    const nz = Math.cos(ang);
    const wx = opts.center[0] + nx * opts.radius;
    const wy = opts.center[1];
    const wz = opts.center[2] + nz * opts.radius;

    const isPortal = (opts.portalAngles ?? []).some((pa) => {
      let diff = Math.abs(ang - pa) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      return diff < portalTol;
    });

    const isWindow =
      !isPortal &&
      (opts.windowAngles ?? []).some((wa) => {
        let diff = Math.abs(ang - wa) % (Math.PI * 2);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        return diff < stepAngle * 0.45;
      });

    const fg = new THREE.Group();
    fg.position.set(wx, wy, wz);
    fg.rotation.y = ang;

    if (isPortal) {
      const pHeight = Math.min(2.6, height - 0.55);
      const lintelH = Math.max(0.32, height - pHeight);
      const lintel = new THREE.Mesh(
        withTangents(new THREE.BoxGeometry(facetWidth, lintelH, thick + 0.08)),
        pal.pillarMat,
      );
      lintel.position.set(0, pHeight + lintelH * 0.5, 0);
      lintel.userData.wallRim = true;
      fg.add(lintel);

      [-facetWidth * 0.44, facetWidth * 0.44].forEach((jx) => {
        const jamb = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(0.28, pHeight, thick + 0.12)),
          pal.pillarMat,
        );
        jamb.position.set(jx, pHeight * 0.5, 0);
        fg.add(jamb);
      });
    } else if (isWindow) {
      const winW = Math.min(1.06, facetWidth * 0.46);
      const sideW = Math.max(0.26, (facetWidth - winW) * 0.5);
      [-1, 1].forEach((side) => {
        const jambWall = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(sideW, height, thick)),
          pal.wallMat,
        );
        jambWall.position.set(side * (winW * 0.5 + sideW * 0.5), height * 0.5, 0);
        jambWall.castShadow = true;
        jambWall.receiveShadow = true;
        fg.add(jambWall);
      });

      if (opts.roundWindows) {
        const sillH = height * 0.34;
        const headH = height * 0.28;
        const lowWall = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(winW + 0.04, sillH, thick)),
          pal.wallMat,
        );
        lowWall.position.set(0, sillH * 0.5, 0);
        const topWall = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(winW + 0.04, headH, thick)),
          pal.wallMat,
        );
        topWall.position.set(0, height - headH * 0.5, 0);
        fg.add(lowWall, topWall);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.1, 8, 18), pal.oakMat);
        ring.position.set(0, height * 0.54, 0);
        const roundPane = new THREE.Mesh(
          new THREE.CylinderGeometry(0.52, 0.52, 0.12, 16),
          new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: opts.windowEmissiveHex ?? 0xca8a04,
            emissiveIntensity: 0.58,
            roughness: 0.22,
          }),
        );
        roundPane.rotation.x = Math.PI / 2;
        roundPane.position.set(0, height * 0.54, 0);
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 0.16), pal.oakMat);
        crossH.position.set(0, height * 0.54, 0);
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.02, 0.16), pal.oakMat);
        crossV.position.set(0, height * 0.54, 0);
        fg.add(ring, roundPane, crossH, crossV);
      } else {
        const winH = opts.windowHeight ?? Math.min(2.05, height - 1.35);
        const sillY = 0.85;
        const lowWall = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(winW + 0.04, sillY + 0.12, thick)),
          pal.wallMat,
        );
        lowWall.position.set(0, (sillY + 0.12) * 0.5, 0);
        const topY = sillY + 0.12 + winH;
        const topH = Math.max(0.24, height - topY);
        const topWall = new THREE.Mesh(
          withTangents(new THREE.BoxGeometry(winW + 0.04, topH, thick)),
          pal.wallMat,
        );
        topWall.position.set(0, topY + topH * 0.5, 0);
        fg.add(lowWall, topWall);

        const gWin = buildGothicWindow(pal, {
          width: winW,
          height: winH,
          emissiveHex: opts.windowEmissiveHex,
        });
        gWin.position.set(0, sillY, 0);
        gWin.rotation.y = Math.PI;
        fg.add(gWin);
      }
    } else {
      const wallMesh = new THREE.Mesh(
        withTangents(new THREE.BoxGeometry(facetWidth, height, thick)),
        pal.wallMat,
      );
      wallMesh.position.set(0, height * 0.5, 0);
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      fg.add(wallMesh);

      if (dadoMat) {
        const dadoH = Math.min(1.0, height * 0.3);
        const dado = new THREE.Mesh(
          new THREE.BoxGeometry(facetWidth - 0.08, dadoH, thick + 0.05),
          dadoMat,
        );
        dado.position.set(0, dadoH * 0.5, 0);
        fg.add(dado);
      }
    }

    const cap = new THREE.Mesh(
      withTangents(new THREE.BoxGeometry(facetWidth + 0.08, 0.2, thick + 0.14)),
      pal.pillarMat,
    );
    cap.position.set(0, height + 0.08, 0);
    cap.userData.wallRim = true;
    fg.add(cap);

    if (opts.battlements && !isPortal) {
      [-facetWidth * 0.26, facetWidth * 0.26].forEach((bx) => {
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.3, thick + 0.1), pal.pillarMat);
        merlon.position.set(bx, height + 0.3, 0);
        merlon.userData.wallRim = true;
        fg.add(merlon);
      });
    }

    facets.push({
      segmentIndex: i,
      group: fg,
      worldCenter: [wx, wy + height * 0.5, wz],
      outwardNormal: [nx, 0, nz],
      angle: ang,
    });
  }

  return facets;
}
