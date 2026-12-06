import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const hallStops = [
  { label: 'Entrance', z: 9 },
  { label: 'Lower aisle', z: 5 },
  { label: 'Upper aisle', z: 0 },
  { label: 'Staff dais', z: -5 },
] as const;

export function mountGreatHall(host: HTMLElement, onArrival: (index: number) => void) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#15141d');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  host.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 160);
  camera.position.set(15, 16, 28);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.4, 0);
  controls.minDistance = 13;
  controls.maxDistance = 56;
  controls.minAzimuthAngle = -0.72;
  controls.maxAzimuthAngle = 0.72;
  controls.minPolarAngle = 0.38;
  controls.maxPolarAngle = 1.22;
  controls.enablePan = false;
  controls.update();
  controls.saveState();

  const material = (color: string, roughness = 0.8, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const stone = material('#494454');
  const floor = ['#645867', '#534c59', '#5d535f', '#6a5b62'].map(color => material(color));
  const trim = material('#a37348', 0.45, 0.4);
  const wood = material('#542e25');
  const edge = material('#925430');
  const carpet = material('#791f36');
  const windowGlass = new THREE.MeshStandardMaterial({ color: '#182745', emissive: '#132b74', emissiveIntensity: 1.3 });
  const flame = new THREE.MeshBasicMaterial({ color: '#ffcf8e' });
  const paleStone = material('#71616b');
  const brass = material('#ba8a49', 0.38, 0.46);
  const wax = material('#ead1a1');
  const parchment = material('#dac197');
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const box = (parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number,
    width: number, height: number, depth: number) => {
    const mesh = new THREE.Mesh(cube, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const place = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material,
    x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const molding = (path: THREE.Path, radius: number) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(path.getPoints(18).map(point => new THREE.Vector3(point.x, point.y, 0))),
    48, radius, 6, false,
  );

  scene.add(new THREE.HemisphereLight('#a8baff', '#44302b', 2.2));
  const key = new THREE.DirectionalLight('#ffd399', 2.4);
  key.position.set(-5, 15, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 16, bottom: -16 });
  key.shadow.normalBias = 0.035;
  key.shadow.camera.updateProjectionMatrix();
  scene.add(key);
  box(scene, stone, 0, -0.55, 0, 16, 1, 22);
  for (let x = 0; x < 16; x++) for (let z = 0; z < 22; z++) {
    box(scene, floor[(x * x + z * 7 + x * z) % floor.length], x - 7.5, 0, z - 10.5, 0.98, 0.12, 0.98);
  }
  box(scene, carpet, 0, 0.072, 1.7, 2.75, 0.02, 18.5);
  for (const x of [-1.29, 1.29]) box(scene, trim, x, 0.082, 1.7, 0.039, 0.016, 18.5);
  for (const x of [-1.17, 1.17]) box(scene, brass, x, 0.084, 1.7, 0.025, 0.012, 18.5);
  const weave = material('#9b3947');
  for (let z = -6.5; z < 11; z += 0.8) {
    const motif = box(scene, trim, 0, 0.088, z, 0.10, 0.015, 0.10);
    motif.rotation.y = Math.PI / 4;
    for (const x of [-0.74, 0.74]) {
      box(scene, weave, x, 0.087, z, 0.24, 0.013, 0.24).rotation.y = Math.PI / 4;
      box(scene, brass, x * 1.43, 0.091, z, 0.055, 0.012, 0.055).rotation.y = Math.PI / 4;
    }
  }

  const back = new THREE.Group();
  back.position.z = -11;
  scene.add(back);
  box(back, stone, 0, 4, 0, 16, 8, 0.45);
  const sideWalls = [-1, 1].map(side => {
    const wall = new THREE.Group();
    wall.position.set(side * 8, 0, -3);
    wall.rotation.y = side * Math.PI / 2;
    box(wall, stone, 0, 3.65, 0, 15.8, 7.3, 0.45);
    scene.add(wall);
    return wall;
  });
  const panes = new THREE.Shape();
  panes.moveTo(-0.7, 0);
  panes.lineTo(-0.7, 2.65);
  panes.quadraticCurveTo(-0.63, 3.35, 0, 3.95);
  panes.quadraticCurveTo(0.63, 3.35, 0.7, 2.65);
  panes.lineTo(0.7, 0);
  panes.closePath();
  const glassGeometry = new THREE.ShapeGeometry(panes);
  const windowFrame = molding(panes, 0.067);
  const innerWindowFrame = molding(panes, 0.022);
  windowGlass.side = THREE.DoubleSide;
  for (const wall of [back, ...sideWalls]) {
    const front = wall === back ? 1 : -1;
    for (let row = 0; row < 11; row++) for (let column = 0; column < 13; column++) {
      const x = (column - 6) * 1.21 + (row % 2 ? 0.15 : -0.15);
      box(wall, floor[(row * 3 + column * column) % floor.length], x, 0.35 + row * 0.64,
        front * 0.235, 1.18, 0.609, 0.026);
    }
    for (const x of [-6, -3, 0, 3, 6]) {
      const pane = new THREE.Mesh(glassGeometry, windowGlass);
      pane.position.set(x, 2, front * 0.255);
      wall.add(pane);
      place(wall, windowFrame, paleStone, x, 2, front * 0.31);
      place(wall, innerWindowFrame, brass, x, 2.06, front * 0.337).scale.set(0.88, 0.96, 1);
      for (const side of [-1, 1]) {
        box(wall, brass, x + side * 0.30, 3.45, front * 0.33, 0.029, 2.85, 0.03);
        box(wall, paleStone, x + side * 0.79, 3.30, front * 0.31, 0.14, 2.6, 0.12);
      }
      box(wall, trim, x, 3.6, front * 0.28, 0.07, 3.2, 0.07);
      box(wall, trim, x, 3.24, front * 0.28, 1.42, 0.065, 0.065);
      box(wall, trim, x, 2, front * 0.28, 1.58, 0.13, 0.12);
      for (let i = 0; i < 9; i++) {
        box(wall, flame, x + Math.sin(i * 4) * 0.53, 2.25 + i * 0.32, front * 0.271, 0.025, 0.032, 0.012);
      }
    }
    for (const x of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) {
      box(wall, stone, x, 3.55, front * 0.25, 0.34, 7.1, 0.46);
      for (const y of [0.25, 0.55, 6.45, 7.05]) box(wall, trim, x, y, front * 0.30, 0.49, 0.12, 0.55);
    }
  }
  box(scene, stone, 0, 0.32, -8.5, 8.5, 0.55, 4.3);
  box(scene, carpet, 0, 0.61, -8.5, 7.7, 0.03, 3.7);
  box(scene, stone, 0, 0.16, -6.18, 4.6, 0.23, 0.42);
  box(scene, wood, 0, 1.1, -8.55, 5.8, 0.85, 1.2);
  box(scene, edge, 0, 1.57, -8.55, 6, 0.16, 1.38);
  for (let x = -2; x <= 2; x++) {
    box(scene, carpet, x, 1.55, -9.8, 0.65, 1.32, 0.22);
    box(scene, trim, x, 2.24, -9.8, 0.72, 0.08, 0.25);
  }
  const banners = ['#842a3c', '#235c51', '#a67525', '#334c8d'].map(color => material(color));
  const pennant = new THREE.Shape();
  pennant.moveTo(-0.45, 0);
  pennant.lineTo(0.45, 0);
  pennant.lineTo(0.45, -1.48);
  pennant.lineTo(0, -1.86);
  pennant.lineTo(-0.45, -1.48);
  pennant.closePath();
  const bannerCloth = new THREE.ShapeGeometry(pennant);
  const bannerHem = molding(pennant, 0.025);
  for (const [index, x] of [-4.7, -1.55, 1.55, 4.7].entries()) {
    place(back, bannerCloth, banners[index], x, 6.55, 0.63);
    place(back, bannerHem, brass, x, 6.55, 0.65);
    box(back, brass, x, 6.61, 0.68, 1.12, 0.075, 0.075);
    box(back, brass, x, 5.70, 0.66, 0.30, 0.30, 0.035).rotation.z = Math.PI / 4;
    box(back, parchment, x, 5.70, 0.69, 0.12, 0.12, 0.03).rotation.z = Math.PI / 4;
  }
  const vault = new THREE.Path();
  vault.moveTo(-7.8, 5.9);
  vault.quadraticCurveTo(-6.7, 9.2, 0, 9.9);
  vault.quadraticCurveTo(6.7, 9.2, 7.8, 5.9);
  const vaultRib = molding(vault, 0.17);
  const vaultTrim = molding(vault, 0.045);
  for (const z of [-10.3, -6.6]) {
    place(scene, vaultRib, stone, 0, 0, z);
    place(scene, vaultTrim, brass, 0, -0.14, z + 0.05);
  }
  const sky = new THREE.Group();
  scene.add(sky);
  for (let index = 0; index < 56; index++) {
    const x = Math.sin(index * 8.13) * 6.8;
    const z = -10.6 + (index * 0.619 % 1) * 4.8;
    const size = index % 8 === 0 ? 0.08 : 0.035;
    box(sky, flame, x, 9.75 - x * x * 0.065, z, size, size, size);
  }
  const candles: THREE.Mesh[] = [];
  const floatingCandles: { group: THREE.Group; height: number; amplitude: number; period: number; phase: number }[] = [];
  const candleGeometry = new THREE.SphereGeometry(0.08, 10, 8);
  const stem = new THREE.CylinderGeometry(0.055, 0.064, 0.33, 9);
  const plate = new THREE.CylinderGeometry(0.18, 0.15, 0.035, 14);
  const goblet = new THREE.CylinderGeometry(0.075, 0.042, 0.13, 9);
  function addCandle(x: number, y: number, z: number, parent: THREE.Object3D = scene) {
    place(parent, stem, wax, x, y, z);
    const glow = place(parent, candleGeometry, flame, x, y + 0.22, z);
    glow.scale.y = 1.7;
    candles.push(glow);
  }
  for (const [index, z] of [-6.1, -3.8, -1.1, 1.7, 4.2, 7.2].entries()) {
    for (const x of [-4.7, -2.5, 2.5, 4.7]) {
      const candle = floatingCandles.length;
      const height = 4.65 + Math.sin(index * 2 + x) * 0.52;
      const group = new THREE.Group();
      group.position.set(x, height, z);
      scene.add(group);
      addCandle(0, 0, 0, group);
      floatingCandles.push({ group, height, amplitude: 0.045 + candle % 5 * 0.012,
        period: 4200 + candle % 7 * 430, phase: candle * 2.4 });
    }
  }
  const chandelier = new THREE.TorusGeometry(0.86, 0.055, 7, 32);
  const chandelierZ = -6.6;
  for (const x of [-2.9, 2.9]) {
    place(scene, chandelier, brass, x, 5.53, chandelierZ).rotation.x = Math.PI / 2;
    box(scene, trim, x, 7.22, chandelierZ, 0.045, 3.4, 0.045);
    for (let index = 0; index < 8; index++) {
      const angle = index * Math.PI / 4;
      addCandle(x + Math.cos(angle) * 0.86, 5.73, chandelierZ + Math.sin(angle) * 0.86);
    }
  }
  for (const [index, x, z] of [[0, -3.55, -3.2], [1, 3.55, -3.2], [2, -3.55, 4.2], [3, 3.55, 4.2]]) {
    box(scene, wood, x, 0.49, z, 1.1, 0.87, 5.1).castShadow = true;
    box(scene, edge, x, 0.98, z, 1.35, 0.16, 5.35).castShadow = true;
    box(scene, banners[index], x, 1.07, z, 0.51, 0.025, 5.1);
    for (const side of [-1, 1]) {
      box(scene, wood, x + side * 1.04, 0.27, z, 0.42, 0.42, 4.95).castShadow = true;
      box(scene, edge, x + side * 1.04, 0.50, z, 0.45, 0.10, 5.1);
      for (const dz of [-1.8, -0.6, 0.6, 1.8]) {
        place(scene, plate, parchment, x + side * 0.42, 1.078, z + dz);
        place(scene, goblet, brass, x + side * 0.31, 1.12, z + dz + 0.24);
      }
    }
    for (const dz of [-1.7, 0, 1.7]) {
      box(scene, trim, x, 1.24, z + dz, 0.12, 0.33, 0.12);
      addCandle(x, 1.42, z + dz);
    }
    const light = new THREE.PointLight('#ff9a46', 12, 6, 2);
    light.position.set(x, 2.3, z);
    scene.add(light);
  }
  box(scene, wood, 5.8, 0.49, -8.1, 1.84, 0.86, 0.79).castShadow = true;
  box(scene, edge, 5.8, 0.99, -8.1, 1.93, 0.15, 0.91).castShadow = true;
  for (const [x, y, z, size] of [[0, 1.69, -8.53, 1], [5.8, 1.12, -8.1, 0.66]]) {
    box(scene, wood, x, y, z, size * 0.76, 0.061, size * 0.5);
    for (const side of [-1, 1]) {
      box(scene, parchment, x + side * size * 0.18, y + 0.04, z, size * 0.34, 0.038, size * 0.46)
        .rotation.z = side * 0.06;
      for (const line of [-0.13, -0.045, 0.045, 0.13]) {
        box(scene, edge, x + side * size * 0.18, y + 0.063, z + line * size, size * 0.24, 0.006, 0.009);
      }
    }
    addCandle(x + size * 0.63, y + 0.19, z - 0.12);
  }

  // Batch static boxes without mixing cutaway walls or moving character parts.
  for (const parent of [scene, back, ...sideWalls, sky]) {
    const groups = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>();
    for (const child of parent.children) {
      if (!(child instanceof THREE.Mesh) || child.geometry !== cube || Array.isArray(child.material)) continue;
      const key = [child.material.id, child.castShadow, child.receiveShadow].join('/');
      const group = groups.get(key) ?? [];
      group.push(child);
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      if (group.length < 3) continue;
      const [first] = group;
      const instances = new THREE.InstancedMesh(cube, first.material, group.length);
      instances.castShadow = first.castShadow;
      instances.receiveShadow = first.receiveShadow;
      group.forEach((mesh, index) => {
        mesh.updateMatrix();
        instances.setMatrixAt(index, mesh.matrix);
      });
      parent.remove(...group);
      parent.add(instances);
    }
  }

  const figure = new THREE.Group();
  figure.position.z = hallStops[0].z;
  scene.add(figure);
  const robe = material('#242744');
  const hair = material('#492b24');
  const skin = material('#d79d79');
  const knees = [-0.13, 0.13].map(x => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.52, 0);
    figure.add(leg);
    box(leg, robe, 0, -0.24, 0, 0.15, 0.48, 0.16);
    box(leg, hair, 0, -0.49, 0.05, 0.16, 0.11, 0.27);
    return leg;
  });
  box(figure, robe, 0, 0.86, 0, 0.59, 0.82, 0.38).castShadow = true;
  box(figure, carpet, 0, 0.95, 0.20, 0.09, 0.66, 0.035);
  const headGeometry = new THREE.SphereGeometry(0.21, 18, 12);
  const head = new THREE.Mesh(headGeometry, skin);
  head.position.set(0, 1.45, 0.03);
  figure.add(head);
  const curls = new THREE.Mesh(headGeometry, hair);
  curls.position.set(0, 1.51, -0.075);
  curls.scale.set(1.2, 1.12, 1.08);
  figure.add(curls);

  let target = 0;
  let arrived = 0;
  let paused = false;
  let previous = 0;
  let hoverTime = 0;
  let frame = 0;
  const ray = new THREE.Raycaster();
  const aisle = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.08);
  const hit = new THREE.Vector3();
  const pointer = new THREE.Vector2();
  let start: { x: number; y: number } | undefined;
  const rememberPointer = (event: PointerEvent) => {
    if (event.isPrimary && event.button === 0) start = { x: event.clientX, y: event.clientY };
  };
  const chooseStop = (event: PointerEvent) => {
    const origin = start;
    start = undefined;
    if (!event.isPrimary || !origin || Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 6) return;
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2);
    ray.setFromCamera(pointer, camera);
    if (!ray.ray.intersectPlane(aisle, hit) || Math.abs(hit.x) > 1.4 || hit.z < -6 || hit.z > 11) return;
    target = hallStops.reduce((nearest, stop, index) =>
      Math.abs(stop.z - hit.z) < Math.abs(hallStops[nearest].z - hit.z) ? index : nearest, 0);
  };
  renderer.domElement.addEventListener('pointerdown', rememberPointer);
  renderer.domElement.addEventListener('pointerup', chooseStop);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const resize = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = host;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  });
  resize.observe(host);
  const render = (time: number) => {
    const delta = Math.min((time - previous) / 1000, 0.05);
    previous = time;
    const animate = !paused && !reduced.matches;
    const stop = hallStops[target].z;
    const distance = stop - figure.position.z;
    if (!animate || Math.abs(distance) <= delta * 5) figure.position.z = stop;
    else figure.position.z += Math.sign(distance) * delta * 5;
    if (Math.abs(distance) > 0.01) figure.rotation.y = distance < 0 ? Math.PI : 0;
    knees.forEach((leg, index) => {
      leg.rotation.x = animate && figure.position.z !== stop ? Math.sin(time / 125 + Math.PI * index) * 0.45 : 0;
    });
    if (figure.position.z === stop && arrived !== target) {
      arrived = target;
      onArrival(arrived);
    }
    candles.forEach((mesh, index) => { mesh.scale.y = animate ? 1.6 + Math.sin(time / 170 + index) * 0.24 : 1.6; });
    if (animate) {
      hoverTime += delta * 1000;
      for (const { group, height, amplitude, period, phase } of floatingCandles) {
        group.position.y = height + Math.sin(hoverTime * 2 * Math.PI / period + phase) * amplitude;
      }
    }
    sideWalls[0].visible = camera.position.x >= -8;
    sideWalls[1].visible = camera.position.x <= 8;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  };
  frame = requestAnimationFrame(render);

  return {
    step(direction: number) { target = Math.max(0, Math.min(hallStops.length - 1, target + direction)); },
    setPaused(value: boolean) { paused = value; },
    resetCamera() { controls.reset(); },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      renderer.domElement.removeEventListener('pointerdown', rememberPointer);
      renderer.domElement.removeEventListener('pointerup', chooseStop);
      controls.dispose();
      const materials = new Set<THREE.Material>();
      const geometries = new Set<THREE.BufferGeometry>();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          materials.add(object.material);
          geometries.add(object.geometry);
          if (object instanceof THREE.InstancedMesh) object.dispose();
        }
      });
      for (const mat of materials) mat.dispose();
      for (const geometry of geometries) geometry.dispose();
      key.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
