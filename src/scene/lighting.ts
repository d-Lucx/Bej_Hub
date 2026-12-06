import * as THREE from 'three';

export interface TimeOfDayLightingPreset {
  period: 'dawn' | 'daylight' | 'sunset' | 'night';
  ambientColor: number;
  ambientIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  rimColor: number;
  rimIntensity: number;
  pointLightMultiplier: number;
  fogColor: number;
  starOpacity: number;
}

export interface SceneLightingTargets {
  scene: THREE.Scene;
  ambientLight: THREE.AmbientLight;
  hemiLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  pointLights: THREE.PointLight[];
  skyStarMat?: THREE.PointsMaterial;
}

interface LightingKeyframe {
  hour: number;
  period: TimeOfDayLightingPreset['period'];
  ambientColor: THREE.Color;
  ambientIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  pointLightMultiplier: number;
  fogColor: THREE.Color;
  starOpacity: number;
}

const KEYFRAMES: LightingKeyframe[] = [
  {
    hour: 0,
    period: 'night',
    ambientColor: new THREE.Color(0x365080),
    ambientIntensity: 0.28,
    hemiSkyColor: new THREE.Color(0x6e98d8),
    hemiGroundColor: new THREE.Color(0x1f1812),
    hemiIntensity: 0.56,
    keyColor: new THREE.Color(0xa6c8ff),
    keyIntensity: 1.05,
    rimColor: new THREE.Color(0x638fd4),
    rimIntensity: 0.68,
    pointLightMultiplier: 1.25,
    fogColor: new THREE.Color(0x091020),
    starOpacity: 0.92,
  },
  {
    hour: 6,
    period: 'dawn',
    ambientColor: new THREE.Color(0x9a7a88),
    ambientIntensity: 0.34,
    hemiSkyColor: new THREE.Color(0xd8a8b4),
    hemiGroundColor: new THREE.Color(0x36281c),
    hemiIntensity: 0.68,
    keyColor: new THREE.Color(0xffb478),
    keyIntensity: 1.35,
    rimColor: new THREE.Color(0x88a8dc),
    rimIntensity: 0.55,
    pointLightMultiplier: 0.85,
    fogColor: new THREE.Color(0x181728),
    starOpacity: 0.42,
  },
  {
    hour: 12,
    period: 'daylight',
    ambientColor: new THREE.Color(0xb8cdf0),
    ambientIntensity: 0.42,
    hemiSkyColor: new THREE.Color(0xb8d4f8),
    hemiGroundColor: new THREE.Color(0x3d3024),
    hemiIntensity: 0.84,
    keyColor: new THREE.Color(0xfff1d6),
    keyIntensity: 1.72,
    rimColor: new THREE.Color(0x8db2e6),
    rimIntensity: 0.52,
    pointLightMultiplier: 0.55,
    fogColor: new THREE.Color(0x162236),
    starOpacity: 0.14,
  },
  {
    hour: 18,
    period: 'sunset',
    ambientColor: new THREE.Color(0x8e6b88),
    ambientIntensity: 0.36,
    hemiSkyColor: new THREE.Color(0xd49678),
    hemiGroundColor: new THREE.Color(0x322218),
    hemiIntensity: 0.72,
    keyColor: new THREE.Color(0xffa652),
    keyIntensity: 1.52,
    rimColor: new THREE.Color(0x7c86c8),
    rimIntensity: 0.62,
    pointLightMultiplier: 1.05,
    fogColor: new THREE.Color(0x1a1426),
    starOpacity: 0.62,
  },
  {
    hour: 21,
    period: 'night',
    ambientColor: new THREE.Color(0x3c588c),
    ambientIntensity: 0.3,
    hemiSkyColor: new THREE.Color(0x76a0de),
    hemiGroundColor: new THREE.Color(0x221a14),
    hemiIntensity: 0.58,
    keyColor: new THREE.Color(0x9ec4ff),
    keyIntensity: 1.08,
    rimColor: new THREE.Color(0x6692d6),
    rimIntensity: 0.68,
    pointLightMultiplier: 1.22,
    fogColor: new THREE.Color(0x0b1222),
    starOpacity: 0.88,
  },
  {
    hour: 24,
    period: 'night',
    ambientColor: new THREE.Color(0x365080),
    ambientIntensity: 0.28,
    hemiSkyColor: new THREE.Color(0x6e98d8),
    hemiGroundColor: new THREE.Color(0x1f1812),
    hemiIntensity: 0.56,
    keyColor: new THREE.Color(0xa6c8ff),
    keyIntensity: 1.05,
    rimColor: new THREE.Color(0x638fd4),
    rimIntensity: 0.68,
    pointLightMultiplier: 1.25,
    fogColor: new THREE.Color(0x091020),
    starOpacity: 0.92,
  },
];

const _tmpColor = new THREE.Color();

export function getTimeOfDayLightingPreset(date: Date = new Date()): TimeOfDayLightingPreset {
  const hourFloat = date.getHours() + date.getMinutes() / 60;

  let prev = KEYFRAMES[0];
  let next = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (hourFloat >= KEYFRAMES[i].hour && hourFloat <= KEYFRAMES[i + 1].hour) {
      prev = KEYFRAMES[i];
      next = KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.001, next.hour - prev.hour);
  const t = THREE.MathUtils.clamp((hourFloat - prev.hour) / span, 0, 1);

  return {
    period: t < 0.5 ? prev.period : next.period,
    ambientColor: _tmpColor.copy(prev.ambientColor).lerp(next.ambientColor, t).getHex(),
    ambientIntensity: THREE.MathUtils.lerp(prev.ambientIntensity, next.ambientIntensity, t),
    hemiSkyColor: _tmpColor.copy(prev.hemiSkyColor).lerp(next.hemiSkyColor, t).getHex(),
    hemiGroundColor: _tmpColor.copy(prev.hemiGroundColor).lerp(next.hemiGroundColor, t).getHex(),
    hemiIntensity: THREE.MathUtils.lerp(prev.hemiIntensity, next.hemiIntensity, t),
    keyColor: _tmpColor.copy(prev.keyColor).lerp(next.keyColor, t).getHex(),
    keyIntensity: THREE.MathUtils.lerp(prev.keyIntensity, next.keyIntensity, t),
    rimColor: _tmpColor.copy(prev.rimColor).lerp(next.rimColor, t).getHex(),
    rimIntensity: THREE.MathUtils.lerp(prev.rimIntensity, next.rimIntensity, t),
    pointLightMultiplier: THREE.MathUtils.lerp(
      prev.pointLightMultiplier,
      next.pointLightMultiplier,
      t,
    ),
    fogColor: _tmpColor.copy(prev.fogColor).lerp(next.fogColor, t).getHex(),
    starOpacity: THREE.MathUtils.lerp(prev.starOpacity, next.starOpacity, t),
  };
}

export function adjustLightingBySystemTime(
  targets: SceneLightingTargets,
  date: Date = new Date(),
  candlesBright = true,
): TimeOfDayLightingPreset {
  const preset = getTimeOfDayLightingPreset(date);

  targets.ambientLight.color.setHex(preset.ambientColor);
  targets.ambientLight.intensity = preset.ambientIntensity;

  targets.hemiLight.color.setHex(preset.hemiSkyColor);
  targets.hemiLight.groundColor.setHex(preset.hemiGroundColor);
  targets.hemiLight.intensity = preset.hemiIntensity;

  targets.keyLight.color.setHex(preset.keyColor);
  targets.keyLight.intensity = preset.keyIntensity;

  targets.rimLight.color.setHex(preset.rimColor);
  targets.rimLight.intensity = preset.rimIntensity;

  const candleFactor = (candlesBright ? 1.0 : 0.34) * preset.pointLightMultiplier;
  targets.pointLights.forEach((light, idx) => {
    const base = idx < 2 ? 16 : 12;
    light.intensity = base * candleFactor;
  });

  if (targets.scene.background instanceof THREE.Color) {
    targets.scene.background.setHex(preset.fogColor);
  }
  if (targets.scene.fog) {
    targets.scene.fog.color.setHex(preset.fogColor);
  }
  if (targets.skyStarMat) {
    targets.skyStarMat.opacity = preset.starOpacity;
  }

  return preset;
}
