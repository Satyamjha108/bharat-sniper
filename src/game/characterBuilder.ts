import * as THREE from 'three';
import type { EnemyRole } from '../types';

export interface CharacterHitMeshes {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  legLPivot: THREE.Group;
  legRPivot: THREE.Group;
  armLPivot: THREE.Group;
  armRPivot: THREE.Group;
  head: THREE.Mesh;
  body: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  alertBadge: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
}

export function createCharacterMesh(role: EnemyRole | 'civilian' | 'player', isHvt = false): CharacterHitMeshes {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const palette =
    role === 'player'
      ? { shirt: 0x1e293b, pants: 0x0f172a, accent: 0xf97316, skin: 0xc68652 }
      : role === 'civilian'
        ? { shirt: 0x38bdf8, pants: 0x334155, accent: 0xfbbf24, skin: 0xc68652 }
        : isHvt || role === 'hvt'
          ? { shirt: 0x991b1b, pants: 0x111827, accent: 0xf59e0b, skin: 0xc68652 }
          : role === 'sniper'
            ? { shirt: 0x1e293b, pants: 0x0f172a, accent: 0xef4444, skin: 0xb97a49 }
            : { shirt: 0x3f4e37, pants: 0x1f2937, accent: 0xd97706, skin: 0xc68652 };

  const shirtMat = new THREE.MeshStandardMaterial({ color: palette.shirt, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: palette.pants, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.68 });
  const accentMat = new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.55 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.55, roughness: 0.35 });

  // Articulated hip pivots at y = 0.85
  const legGeo = new THREE.BoxGeometry(0.22, 0.85, 0.24);
  const legLPivot = new THREE.Group();
  legLPivot.position.set(-0.14, 0.85, 0);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(0, -0.425, 0);
  legL.castShadow = true;
  legLPivot.add(legL);

  const legRPivot = new THREE.Group();
  legRPivot.position.set(0.14, 0.85, 0);
  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(0, -0.425, 0);
  legR.castShadow = true;
  legRPivot.add(legR);
  bodyPivot.add(legLPivot, legRPivot);

  // Torso
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.74, 0.32), shirtMat);
  body.position.set(0, 1.22, 0);
  body.castShadow = true;
  body.userData.hitZone = 'body';
  bodyPivot.add(body);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.4, 0.35), accentMat);
  vest.position.set(0, 1.26, 0);
  vest.userData.hitZone = 'body';
  bodyPivot.add(vest);

  // Tactical backpack for player
  if (role === 'player') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.2), pantsMat);
    pack.position.set(0, 1.25, -0.24);
    pack.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.22), accentMat);
    stripe.position.set(0, 1.38, -0.24);
    bodyPivot.add(pack, stripe);
  }

  // Articulated shoulder pivots at y = 1.5
  const armGeo = new THREE.BoxGeometry(0.16, 0.64, 0.18);
  const armLPivot = new THREE.Group();
  armLPivot.position.set(-0.37, 1.5, 0);
  const armL = new THREE.Mesh(armGeo, shirtMat);
  armL.position.set(0, -0.28, 0.04);
  armL.castShadow = true;
  armLPivot.add(armL);

  const armRPivot = new THREE.Group();
  armRPivot.position.set(0.37, 1.5, 0);
  const armR = new THREE.Mesh(armGeo, shirtMat);
  armR.position.set(0, -0.28, 0.04);
  armR.castShadow = true;
  armRPivot.add(armR);

  const muzzlePoint = new THREE.Object3D();
  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  muzzleFlash.visible = false;

  if (role !== 'civilian') {
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 1.02), gunMat);
    rifle.position.set(-0.1, -0.26, 0.45);
    armRPivot.add(rifle);
    if (role === 'player') {
      const scope = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.28), accentMat);
      scope.position.set(-0.1, -0.17, 0.32);
      armRPivot.add(scope);
    }
    muzzlePoint.position.set(-0.1, -0.24, 0.98);
    muzzleFlash.position.copy(muzzlePoint.position);
    armRPivot.add(muzzlePoint, muzzleFlash);
  }
  bodyPivot.add(armLPivot, armRPivot);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), skinMat);
  head.position.set(0, 1.81, 0);
  head.castShadow = true;
  head.userData.hitZone = 'head';
  bodyPivot.add(head);

  if (role === 'player') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.225, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      gunMat,
    );
    helmet.position.set(0, 1.84, 0);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.1, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.2 }),
    );
    visor.position.set(0, 1.82, 0.15);
    bodyPivot.add(helmet, visor);
  } else if (isHvt || role === 'hvt') {
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.12, 14), accentMat);
    beret.position.set(0, 1.98, 0);
    beret.userData.hitZone = 'head';
    bodyPivot.add(beret);
  } else if (role !== 'civilian') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      gunMat,
    );
    helmet.position.set(0, 1.83, 0);
    helmet.userData.hitZone = 'head';
    bodyPivot.add(helmet);
  }

  const alertBadge = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  alertBadge.position.set(0, 2.42, 0);
  alertBadge.visible = false;
  root.add(alertBadge);

  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.2, 0);
  hpBarGroup.visible = false;
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
  );
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.66, 0.05),
    new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
  );
  hpBarFill.position.z = 0.005;
  hpBarGroup.add(bg, hpBarFill);
  root.add(hpBarGroup);

  return {
    root,
    bodyPivot,
    legLPivot,
    legRPivot,
    armLPivot,
    armRPivot,
    head,
    body,
    muzzleFlash,
    muzzlePoint,
    alertBadge,
    hpBarFill,
    hpBarGroup,
  };
}
