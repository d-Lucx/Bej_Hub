import * as THREE from 'three';
import { CharacterRig } from './characters.ts';

const MAX_PARTICLES = 450;

function createSparkleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const center = size / 2;
    const grad = ctx.createRadialGradient(center, center, 0, center, center, center);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.22, 'rgba(255, 248, 224, 0.92)');
    grad.addColorStop(0.52, 'rgba(245, 210, 128, 0.38)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle crisp four-point star glint at the center
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(center, center - 16);
    ctx.lineTo(center + 2.5, center - 2.5);
    ctx.lineTo(center + 16, center);
    ctx.lineTo(center + 2.5, center + 2.5);
    ctx.lineTo(center, center + 16);
    ctx.lineTo(center - 2.5, center + 2.5);
    ctx.lineTo(center - 16, center);
    ctx.lineTo(center - 2.5, center - 2.5);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const _tmpColor = new THREE.Color();
const _handoffTint = new THREE.Color(0x93c5fd);

export class MagicTrailSystem {
  public readonly points: THREE.Points;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly spriteTexture: THREE.CanvasTexture;

  private readonly positions = new Float32Array(MAX_PARTICLES * 3);
  private readonly colors = new Float32Array(MAX_PARTICLES * 3);
  private readonly sizes = new Float32Array(MAX_PARTICLES);
  private readonly alphas = new Float32Array(MAX_PARTICLES);

  private readonly vx = new Float32Array(MAX_PARTICLES);
  private readonly vy = new Float32Array(MAX_PARTICLES);
  private readonly vz = new Float32Array(MAX_PARTICLES);
  private readonly ages = new Float32Array(MAX_PARTICLES);
  private readonly lifetimes = new Float32Array(MAX_PARTICLES);
  private readonly baseSizes = new Float32Array(MAX_PARTICLES);

  private cursor = 0;
  private hasLiveParticles = false;

  constructor(pixelRatio = 1) {
    this.spriteTexture = createSparkleTexture();

    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    const sizeAttr = new THREE.BufferAttribute(this.sizes, 1);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    const alphaAttr = new THREE.BufferAttribute(this.alphas, 1);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', posAttr);
    this.geometry.setAttribute('aColor', colAttr);
    this.geometry.setAttribute('aSize', sizeAttr);
    this.geometry.setAttribute('aAlpha', alphaAttr);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uSprite: { value: this.spriteTexture },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (230.0 / max(1.0, -mvPosition.z)), 2.0, 42.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uSprite;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec4 tex = texture2D(uSprite, gl_PointCoord);
          float alpha = tex.a * vAlpha;
          if (alpha <= 0.004) discard;
          gl_FragColor = vec4(vColor * tex.rgb, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'magic_trail_particles';
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: THREE.Color,
    size: number,
    lifetime: number,
  ) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;

    const i3 = idx * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;

    this.colors[i3] = color.r;
    this.colors[i3 + 1] = color.g;
    this.colors[i3 + 2] = color.b;

    this.vx[idx] = vx;
    this.vy[idx] = vy;
    this.vz[idx] = vz;
    this.ages[idx] = 0;
    this.lifetimes[idx] = lifetime;
    this.baseSizes[idx] = size;
    this.sizes[idx] = size;
    this.alphas[idx] = 0.92;
    this.hasLiveParticles = true;
  }

  public emitBurst(pos: THREE.Vector3, colorHex: number, count = 10) {
    _tmpColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const radius = 0.14 + Math.random() * 0.24;
      const speed = 0.55 + Math.random() * 0.75;
      this.spawnParticle(
        pos.x + Math.cos(angle) * radius,
        pos.y + 0.55 + Math.random() * 0.65,
        pos.z + Math.sin(angle) * radius,
        Math.cos(angle) * speed,
        0.45 + Math.random() * 0.65,
        Math.sin(angle) * speed,
        _tmpColor,
        0.55 + Math.random() * 0.45,
        0.65 + Math.random() * 0.35,
      );
    }
  }

  public emitForRig(rig: CharacterRig, dt: number) {
    if (!rig.isTransitioningRooms || rig.pathIndex >= rig.targetPath.length) {
      return;
    }

    rig.trailAccumulator += dt * 34;
    const count = Math.min(4, Math.floor(rig.trailAccumulator));
    if (count <= 0) return;
    rig.trailAccumulator -= count;

    _tmpColor.setHex(rig.trailColor);
    if (rig.visualState === 'handing_off') {
      _tmpColor.lerp(_handoffTint, 0.35);
    }

    const backX = -Math.sin(rig.facingYaw);
    const backZ = -Math.cos(rig.facingYaw);

    for (let i = 0; i < count; i++) {
      const jitterX = (Math.random() - 0.5) * 0.34;
      const jitterZ = (Math.random() - 0.5) * 0.34;
      const height = 0.45 + Math.random() * 0.85;
      const driftBack = 0.28 + Math.random() * 0.42;

      this.spawnParticle(
        rig.currentPos.x + backX * 0.18 + jitterX,
        rig.currentPos.y + height,
        rig.currentPos.z + backZ * 0.18 + jitterZ,
        backX * driftBack + (Math.random() - 0.5) * 0.28,
        0.25 + Math.random() * 0.48,
        backZ * driftBack + (Math.random() - 0.5) * 0.28,
        _tmpColor,
        0.42 + Math.random() * 0.46,
        0.75 + Math.random() * 0.45,
      );
    }
  }

  public update(dt: number, clear = false) {
    if (clear) {
      if (!this.hasLiveParticles) return;
      this.alphas.fill(0);
      this.lifetimes.fill(0);
      this.ages.fill(0);
      this.hasLiveParticles = false;
      (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      return;
    }

    if (!this.hasLiveParticles) return;

    let anyAlive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const life = this.lifetimes[i];
      if (life <= 0) continue;

      const age = this.ages[i] + dt;
      if (age >= life) {
        this.lifetimes[i] = 0;
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }

      anyAlive = true;
      this.ages[i] = age;

      const i3 = i * 3;
      const drag = Math.max(0, 1 - dt * 1.45);
      this.vx[i] *= drag;
      this.vz[i] *= drag;
      this.vy[i] += dt * 0.26;

      this.positions[i3] += this.vx[i] * dt;
      this.positions[i3 + 1] += this.vy[i] * dt;
      this.positions[i3 + 2] += this.vz[i] * dt;

      const progress = age / life;
      const fadeIn = Math.min(1, progress * 5);
      const fadeOut = 1 - progress;
      this.alphas[i] = fadeIn * fadeOut * fadeOut * 0.95;
      this.sizes[i] = this.baseSizes[i] * (0.45 + 0.65 * (1 - progress * 0.55));
    }

    this.hasLiveParticles = anyAlive;
    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.spriteTexture.dispose();
  }
}
