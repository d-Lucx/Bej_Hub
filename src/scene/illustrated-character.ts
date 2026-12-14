import * as THREE from 'three';
import { atlasFrame, createCharacterFrameClock, getCharacterAtlas,
  type IllustratedCharacter, type SpriteState } from '../hogwarts/asset-catalog.ts';

export function createIllustratedCharacter(id: IllustratedCharacter, height: number) {
  const atlas = getCharacterAtlas(id);
  const frame = createCharacterFrameClock(atlas);
  const width = height * atlas.frameWidth / atlas.frameHeight;
  const geometry = new THREE.PlaneGeometry(width, height);
  // A vertical world-space quad keeps the floor contact at the same 3D point as the rig.
  geometry.translate(width * (0.5 - atlas.anchorX / atlas.frameWidth),
    height * (atlas.anchorY / atlas.frameHeight - 0.5), 0);
  const material = new THREE.MeshBasicMaterial({ alphaTest: 0.5, depthWrite: true, toneMapped: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  mesh.userData.illustratedCharacter = id;
  let disposed = false;
  const texture = new THREE.TextureLoader().load(atlas.image, loaded => {
    if (disposed) return;
    const image = loaded.image as HTMLImageElement;
    if (image.naturalWidth !== atlas.width || image.naturalHeight !== atlas.height) return;
    material.map = loaded;
    material.needsUpdate = true;
  }, undefined, () => { /* The original rig remains visible. */ });
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  const position = new THREE.Vector3();
  const cameraPosition = new THREE.Vector3();
  const orientation = new THREE.Quaternion();
  const facing = new THREE.Vector3();
  let previousState: SpriteState | undefined;
  let previousColumn = -1;
  let previousFlip = false;
  return {
    mesh,
    update(camera: THREE.Camera, state: SpriteState, time: number, frozen: boolean, flip = false) {
      const column = frame(state, time, frozen);
      if (!material.map) return false;
      const parent = mesh.parent;
      if (!parent) return false;
      mesh.getWorldPosition(position);
      camera.getWorldPosition(cameraPosition);
      parent.getWorldQuaternion(orientation).invert();
      facing.subVectors(cameraPosition, position).applyQuaternion(orientation);
      mesh.rotation.y = Math.atan2(facing.x, facing.z);
      if (state !== previousState || column !== previousColumn || flip !== previousFlip) {
        const { x, y, w, h } = atlasFrame(atlas, state, column);
        texture.repeat.set((flip ? -w : w) / atlas.width, h / atlas.height);
        texture.offset.set((flip ? x + w : x) / atlas.width, 1 - (y + h) / atlas.height);
        previousState = state;
        previousColumn = column;
        previousFlip = flip;
        mesh.userData.frame = column;
        mesh.userData.state = state;
      }
      mesh.visible = true;
      return true;
    },
    dispose() {
      disposed = true;
      mesh.removeFromParent();
      texture.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
