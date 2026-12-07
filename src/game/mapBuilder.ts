import * as THREE from 'three';
import type { MapTheme } from '../types';

export interface WorldCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface MapBuildResult {
  group: THREE.Group;
  coverMeshes: THREE.Object3D[];
  colliders: WorldCollider[];
  onUpdate: (elapsedSec: number, dt: number) => void;
}

function makeSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
  ctx.fillStyle = fg;
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  cover?: THREE.Object3D[],
  colliders?: WorldCollider[],
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (cover) cover.push(mesh);
  if (colliders) {
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      maxY: y + h / 2,
    });
  }
  return mesh;
}

function buildAutoRickshaw(
  x: number,
  z: number,
  rotY: number,
  headlights: boolean,
  colliders: WorldCollider[],
): THREE.Group {
  const g = new THREE.Group();
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.2, metalness: 0.3 });

  addBox(g, 1.45, 0.75, 2.35, 0, 0.65, 0, greenMat);
  addBox(g, 1.38, 0.55, 0.75, 0, 0.75, 1.05, yellowMat);
  addBox(g, 1.4, 0.85, 1.6, 0, 1.45, -0.15, canopyMat);
  addBox(g, 1.2, 0.55, 0.08, 0, 1.35, 0.72, glassMat);
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [0, 1.1],
    [-0.72, -0.75],
    [0.72, -0.75],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, 0.28, wz);
    w.castShadow = true;
    g.add(w);
  }
  if (headlights) {
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    addBox(g, 0.2, 0.14, 0.06, -0.35, 0.75, 1.43, beamMat);
    addBox(g, 0.2, 0.14, 0.06, 0.35, 0.75, 1.43, beamMat);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  colliders.push({ minX: x - 1.1, maxX: x + 1.1, minZ: z - 1.4, maxZ: z + 1.4, maxY: 1.9 });
  return g;
}

function buildCityBus(
  x: number,
  z: number,
  rotY: number,
  isRed: boolean,
  colliders: WorldCollider[],
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: isRed ? 0xb91c1c : 0x16a34a, roughness: 0.5 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });

  addBox(g, 2.6, 2.5, 8.6, 0, 1.65, 0, bodyMat);
  addBox(g, 2.64, 0.35, 8.64, 0, 1.25, 0, creamMat);
  addBox(g, 2.66, 0.95, 7.6, 0, 2.1, 0, winMat);

  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-1.25, 2.7],
    [1.25, 2.7],
    [-1.25, -2.7],
    [1.25, -2.7],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, 0.48, wz);
    g.add(w);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  colliders.push({ minX: x - 1.5, maxX: x + 1.5, minZ: z - 4.4, maxZ: z + 4.4, maxY: 2.9 });
  return g;
}

function buildBarricade(
  x: number,
  z: number,
  rotY: number,
  colliders: WorldCollider[],
): THREE.Group {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
  addBox(g, 3.0, 0.95, 0.45, 0, 0.5, 0, yellowMat);
  addBox(g, 0.6, 0.97, 0.48, -0.75, 0.5, 0, darkMat);
  addBox(g, 0.6, 0.97, 0.48, 0.75, 0.5, 0, darkMat);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  colliders.push({ minX: x - 1.5, maxX: x + 1.5, minZ: z - 0.35, maxZ: z + 0.35, maxY: 0.98 });
  return g;
}

function buildCrateCluster(
  parent: THREE.Object3D,
  x: number,
  z: number,
  cover: THREE.Object3D[],
  colliders: WorldCollider[],
): void {
  const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.88 });
  addBox(parent, 1.6, 1.0, 1.6, x, 0.5, z, wood, cover, colliders);
  addBox(parent, 1.1, 0.85, 1.1, x + 1.35, 0.425, z + 0.2, wood, cover, colliders);
}

function buildTree(x: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.85 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 3.2, 8), trunkMat);
  trunk.position.y = 1.6;
  trunk.castShadow = true;
  g.add(trunk);
  for (const [cx, cy, cz, r] of [
    [0, 4.1, 0, 1.9],
    [-0.9, 3.5, 0.5, 1.35],
    [0.9, 3.6, -0.4, 1.35],
  ]) {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
    crown.position.set(cx, cy, cz);
    crown.castShadow = true;
    g.add(crown);
  }
  g.scale.setScalar(scale);
  g.position.set(x, 0, z);
  return g;
}

function buildTricolorFlag(x: number, y: number, z: number): { group: THREE.Group; cloth: THREE.Group } {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.6, roughness: 0.3 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 8, 8), poleMat);
  pole.position.y = 4;
  group.add(pole);

  const cloth = new THREE.Group();
  cloth.position.set(1.2, 7.2, 0);
  const saffron = new THREE.MeshStandardMaterial({ color: 0xff9933, roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  const green = new THREE.MeshStandardMaterial({ color: 0x138808, roughness: 0.8 });
  const navy = new THREE.MeshStandardMaterial({ color: 0x000080, roughness: 0.7 });
  addBox(cloth, 2.3, 0.42, 0.05, 0, 0.42, 0, saffron);
  addBox(cloth, 2.3, 0.42, 0.05, 0, 0, 0, white);
  addBox(cloth, 2.3, 0.42, 0.05, 0, -0.42, 0, green);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 12), navy);
  wheel.rotation.x = Math.PI / 2;
  cloth.add(wheel);

  group.add(cloth);
  group.position.set(x, y, z);
  return { group, cloth };
}

function buildIndiaGate(zPos: number): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xc98a5b, roughness: 0.85 });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0x9c6239, roughness: 0.9 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

  addBox(g, 28, 1.4, 12, 0, 0.7, 0, darkStone);
  addBox(g, 7.5, 22, 9, -8.5, 12, 0, stone);
  addBox(g, 7.5, 22, 9, 8.5, 12, 0, stone);
  addBox(g, 26, 6.2, 9.4, 0, 24.5, 0, stone);
  addBox(g, 27.6, 1.6, 10.4, 0, 28.2, 0, darkStone);
  addBox(g, 19, 2.5, 7.5, 0, 30.2, 0, stone);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 2.2, 16), darkStone);
  dome.position.set(0, 32.3, 0);
  g.add(dome);
  addBox(g, 3.4, 1.1, 3.4, 0, 0.55, 10, darkStone);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 8), flameMat);
  flame.position.set(0, 1.6, 10);
  g.add(flame);

  g.position.set(0, 0, zPos);
  return g;
}

function buildTajMahalBackdrop(zPos: number): THREE.Group {
  const g = new THREE.Group();
  const marble = new THREE.MeshStandardMaterial({ color: 0xf8f5f0, roughness: 0.45 });
  const shadowMarble = new THREE.MeshStandardMaterial({ color: 0xe2ddd5, roughness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.25 });

  addBox(g, 140, 0.3, 18, 0, 0.15, 18, new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.25 }));
  addBox(g, 48, 3.4, 34, 0, 1.7, 0, shadowMarble);
  addBox(g, 22, 14, 22, 0, 10.4, 0, marble);
  addBox(g, 8.6, 13.5, 1.2, 0, 10.6, 11.1, marble);
  addBox(g, 5.4, 9.5, 1.4, 0, 8.6, 11.2, new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.8 }));

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.8, 4.2, 20), marble);
  drum.position.set(0, 19.4, 0);
  g.add(drum);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6.1, 24, 18), marble);
  dome.scale.set(1, 1.18, 1);
  dome.position.set(0, 23.6, 0);
  g.add(dome);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 3.8, 8), goldMat);
  spire.position.set(0, 32, 0);
  g.add(spire);

  for (const [mx, mz] of [
    [-20, -14],
    [20, -14],
    [-20, 14],
    [20, 14],
  ]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 22, 12), marble);
    tower.position.set(mx, 14.4, mz);
    g.add(tower);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 10), marble);
    cap.position.set(mx, 26.2, mz);
    g.add(cap);
  }
  for (const [cx, cz] of [
    [-6.8, -6.8],
    [6.8, -6.8],
    [-6.8, 6.8],
    [6.8, 6.8],
  ]) {
    const chhatri = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 10), marble);
    chhatri.position.set(cx, 19.2, cz);
    g.add(chhatri);
  }
  g.position.set(0, 0, zPos);
  return g;
}

function buildRedFortBackdrop(zPos: number): THREE.Group {
  const g = new THREE.Group();
  const redStone = new THREE.MeshStandardMaterial({ color: 0x8b2e24, roughness: 0.85 });
  const trimStone = new THREE.MeshStandardMaterial({ color: 0xa63c30, roughness: 0.8 });
  const domeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });

  addBox(g, 88, 14, 10, 0, 7, 0, redStone);
  addBox(g, 18, 20, 13, 0, 10, 1.5, trimStone);
  addBox(g, 6.5, 9.5, 2, 0, 4.75, 7.6, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }));

  for (let i = -38; i <= 38; i += 4) {
    addBox(g, 2.2, 1.8, 1.5, i, 14.9, 4.4, trimStone);
  }
  for (const cx of [-6.2, 6.2]) {
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 5, 10), trimStone);
    turret.position.set(cx, 22.5, 2);
    g.add(turret);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.3, 14, 12), domeMat);
    dome.position.set(cx, 25.4, 2);
    g.add(dome);
  }
  g.position.set(0, 0, zPos);
  return g;
}

function buildMarketStall(
  x: number,
  z: number,
  rotY: number,
  awningColor: number,
  signLabel: string,
  colliders: WorldCollider[],
): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
  const awning = new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.75 });
  addBox(g, 5.2, 1.2, 3.2, 0, 0.6, 0, wood);
  const roof = addBox(g, 5.8, 0.25, 3.8, 0, 3.2, 0, awning);
  roof.rotation.x = 0.16;
  addBox(g, 0.2, 3.2, 0.2, -2.5, 1.6, 1.5, wood);
  addBox(g, 0.2, 3.2, 0.2, 2.5, 1.6, 1.5, wood);

  const signMat = new THREE.MeshBasicMaterial({
    map: makeSignTexture(signLabel, '#1e1b4b', '#fde047'),
  });
  addBox(g, 4.2, 0.9, 0.12, 0, 3.9, 1.6, signMat);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  colliders.push({ minX: x - 1.9, maxX: x + 1.9, minZ: z - 2.7, maxZ: z + 2.7, maxY: 3.4 });
  return g;
}

export function buildIndianMap(scene: THREE.Scene, theme: MapTheme): MapBuildResult {
  const group = new THREE.Group();
  const coverMeshes: THREE.Object3D[] = [];
  const colliders: WorldCollider[] = [];
  const animatedFlags: THREE.Group[] = [];
  const isNight = theme === 'old-delhi-night';

  if (theme === 'delhi-gate') {
    scene.background = new THREE.Color(0xe5b98c);
    scene.fog = new THREE.FogExp2(0xe5b98c, 0.0068);
  } else if (theme === 'agra-taj') {
    scene.background = new THREE.Color(0xd9936a);
    scene.fog = new THREE.FogExp2(0xd9936a, 0.0062);
  } else {
    scene.background = new THREE.Color(0x0b1224);
    scene.fog = new THREE.FogExp2(0x0b1224, 0.0082);
  }

  const hemi = new THREE.HemisphereLight(
    isNight ? 0x475569 : 0xfff3db,
    isNight ? 0x0f172a : 0x5c4632,
    isNight ? 0.85 : 1.05,
  );
  group.add(hemi);

  const sun = new THREE.DirectionalLight(isNight ? 0x93c5fd : 0xffedd5, isNight ? 0.95 : 1.9);
  sun.position.set(28, 45, 24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 160;
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 55;
  sun.shadow.camera.bottom = -55;
  group.add(sun);

  const roadMat = new THREE.MeshStandardMaterial({ color: isNight ? 0x1f2430 : 0x333842, roughness: 0.92 });
  const sideGroundMat = new THREE.MeshStandardMaterial({
    color: theme === 'delhi-gate' ? 0x3f6212 : theme === 'agra-taj' ? 0x9a7b56 : 0x1e293b,
    roughness: 0.95,
  });
  const footpathMat = new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.9 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const road = new THREE.Mesh(new THREE.PlaneGeometry(24, 150), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  group.add(road);

  const groundL = new THREE.Mesh(new THREE.PlaneGeometry(120, 160), sideGroundMat);
  groundL.rotation.x = -Math.PI / 2;
  groundL.position.set(-72, -0.02, 0);
  groundL.receiveShadow = true;
  group.add(groundL);

  const groundR = new THREE.Mesh(new THREE.PlaneGeometry(120, 160), sideGroundMat);
  groundR.rotation.x = -Math.PI / 2;
  groundR.position.set(72, -0.02, 0);
  groundR.receiveShadow = true;
  group.add(groundR);

  addBox(group, 4, 0.22, 150, -14, 0.11, 0, footpathMat);
  addBox(group, 4, 0.22, 150, 14, 0.11, 0, footpathMat);

  for (let z = -50; z <= 50; z += 7) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 3.6), lineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.02, z);
    group.add(dash);
  }

  const buildingStone = new THREE.MeshStandardMaterial({
    color: theme === 'delhi-gate' ? 0xc27d52 : theme === 'agra-taj' ? 0xa44a3f : 0x7f3a32,
    roughness: 0.85,
  });
  const trimCream = new THREE.MeshStandardMaterial({
    color: isNight ? 0x64748b : 0xe7d8c9,
    roughness: 0.8,
  });

  const buildingSpecs: Array<[number, number, number, number, number]> = [
    [-20, -20, 10, 8.2, 14],
    [20, -16, 10, 8.2, 14],
    [-20, 6, 10, 7.4, 14],
    [20, 8, 10, 7.4, 14],
    [-20, 28, 10, 9.0, 14],
    [20, 30, 10, 9.0, 14],
  ];
  for (const [bx, bz, bw, bh, bd] of buildingSpecs) {
    addBox(group, bw, bh, bd, bx, bh / 2, bz, buildingStone, coverMeshes, colliders);
    addBox(group, bw + 0.5, 0.65, bd + 0.5, bx, bh + 0.3, bz, trimCream, coverMeshes);
    const innerX = bx < 0 ? bx + bw / 2 - 0.3 : bx - bw / 2 + 0.3;
    addBox(group, 0.5, 0.85, bd, innerX, bh + 0.85, bz, trimCream, coverMeshes);
  }

  // Climbable tactical crates near player spawn & mid-road
  buildCrateCluster(group, -6.5, 29, coverMeshes, colliders);
  buildCrateCluster(group, 7.5, 19, coverMeshes, colliders);
  buildCrateCluster(group, -8, -4, coverMeshes, colliders);

  // Indian Streetlamps
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: isNight ? 0xfef08a : 0xfde68a });
  for (let z = -34; z <= 34; z += 17) {
    for (const sx of [-12.2, 12.2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.2, 8), poleMat);
      pole.position.set(sx, 3.1, z);
      group.add(pole);
      const armX = sx < 0 ? sx + 0.9 : sx - 0.9;
      addBox(group, 1.8, 0.14, 0.14, armX, 6.1, z, poleMat);
      addBox(group, 0.5, 0.18, 0.35, sx < 0 ? sx + 1.6 : sx - 1.6, 5.95, z, bulbMat);
      if (isNight) {
        const pt = new THREE.PointLight(0xfbbf24, 14, 24, 1.6);
        pt.position.set(sx < 0 ? sx + 1.6 : sx - 1.6, 5.6, z);
        group.add(pt);
      }
    }
  }

  if (theme === 'delhi-gate') {
    group.add(buildIndiaGate(-58));
    const flag = buildTricolorFlag(0, 0, -42);
    group.add(flag.group);
    animatedFlags.push(flag.cloth);

    const bus = buildCityBus(8.5, -14, Math.PI * 0.03, true, colliders);
    group.add(bus);
    coverMeshes.push(bus);

    const auto1 = buildAutoRickshaw(-5.2, 23, 0.25, false, colliders);
    const auto2 = buildAutoRickshaw(5.2, 27, -0.35, false, colliders);
    group.add(auto1, auto2);
    coverMeshes.push(auto1, auto2);

    const b1 = buildBarricade(-4.5, 9, 0.08, colliders);
    const b2 = buildBarricade(3.5, -2, -0.08, colliders);
    const b3 = buildBarricade(-1.5, 31, 0, colliders);
    group.add(b1, b2, b3);
    coverMeshes.push(b1, b2, b3);

    for (let z = -32; z <= 32; z += 16) {
      group.add(buildTree(-13.8, z, 1.05));
      group.add(buildTree(13.8, z, 1.05));
    }
  } else if (theme === 'agra-taj') {
    group.add(buildTajMahalBackdrop(-74));
    const stall1 = buildMarketStall(-14.2, 12, Math.PI / 2, 0xea580c, 'AGRA PETHA & CHAI', colliders);
    const stall2 = buildMarketStall(14.2, -4, -Math.PI / 2, 0x0f766e, 'TAJ MARBLE CRAFTS', colliders);
    group.add(stall1, stall2);
    coverMeshes.push(stall1, stall2);

    const auto = buildAutoRickshaw(-5.0, 24, 0.35, false, colliders);
    const bus = buildCityBus(7.5, -20, 0.08, false, colliders);
    group.add(auto, bus);
    coverMeshes.push(auto, bus);

    const bar = buildBarricade(0, 31, 0, colliders);
    const bar2 = buildBarricade(-2.5, 14, 0, colliders);
    group.add(bar, bar2);
    coverMeshes.push(bar, bar2);

    for (const [tx, tz] of [
      [-14, -18],
      [14, 18],
      [-14, 28],
    ]) {
      group.add(buildTree(tx, tz, 0.95));
    }
  } else {
    group.add(buildRedFortBackdrop(-58));
    const flag = buildTricolorFlag(0, 20, -56);
    group.add(flag.group);
    animatedFlags.push(flag.cloth);

    const stall1 = buildMarketStall(-14.2, 8, Math.PI / 2, 0xdc2626, 'CHANDNI CHOWK', colliders);
    const stall2 = buildMarketStall(14.2, 16, -Math.PI / 2, 0xca8a04, 'DELHI CHAT BAZAAR', colliders);
    const stall3 = buildMarketStall(-14.2, -18, Math.PI / 2, 0x0284c7, 'LAHORE GATE TEXTILES', colliders);
    group.add(stall1, stall2, stall3);
    coverMeshes.push(stall1, stall2, stall3);

    const auto1 = buildAutoRickshaw(5.8, 25, -0.25, true, colliders);
    const auto2 = buildAutoRickshaw(-5.2, -10, 0.2, true, colliders);
    const bus = buildCityBus(-7.8, 22, -0.05, true, colliders);
    group.add(auto1, auto2, bus);
    coverMeshes.push(auto1, auto2, bus);

    const b1 = buildBarricade(0, 32, 0.04, colliders);
    const b2 = buildBarricade(3, -22, -0.1, colliders);
    group.add(b1, b2);
    coverMeshes.push(b1, b2);
  }

  scene.add(group);

  return {
    group,
    coverMeshes,
    colliders,
    onUpdate: (elapsedSec: number) => {
      for (const cloth of animatedFlags) {
        cloth.rotation.y = Math.sin(elapsedSec * 3.1) * 0.14;
      }
    },
  };
}
