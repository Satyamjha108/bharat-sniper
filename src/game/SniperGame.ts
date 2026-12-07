import * as THREE from 'three';
import type {
  FloatingDamage,
  HudSnapshot,
  MissionConfig,
  MissionOutcome,
  RadarBlip,
  WeaponDef,
  WeaponUpgradeState,
} from '../types';
import { getComputedWeaponStats } from '../data/weapons';
import { SoundEngine } from '../audio/soundEngine';
import { buildIndianMap, type MapBuildResult, type WorldCollider } from './mapBuilder';
import { createCharacterMesh, type CharacterHitMeshes } from './characterBuilder';

interface ActiveTarget {
  id: string;
  name: string;
  isHvt: boolean;
  hp: number;
  maxHp: number;
  alive: boolean;
  collapseProgress: number;
  flinchTimer: number;
  muzzleTimer: number;
  alerted: boolean;
  patrol: { x: number; y: number; z: number }[];
  waypointIndex: number;
  speed: number;
  walkPhase: number;
  strafeDir: number;
  strafeTimer: number;
  fireCooldown: number;
  meshes: CharacterHitMeshes;
}

interface ActiveCivilian {
  alive: boolean;
  collapseProgress: number;
  patrol: { x: number; y: number; z: number }[];
  waypointIndex: number;
  speed: number;
  walkPhase: number;
  meshes: CharacterHitMeshes;
}

interface EnemyBullet {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

interface BulletCamState {
  active: boolean;
  elapsed: number;
  duration: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
  bulletMesh: THREE.Group;
  trailLine: THREE.Line;
  onImpact: () => void;
  impacted: boolean;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

interface PendingDamagePopup {
  id: number;
  text: string;
  worldPos: THREE.Vector3;
  headshot: boolean;
  life: number;
}

export class SniperGame {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sound: SoundEngine;

  private mission: MissionConfig | null = null;
  private weapon!: WeaponDef;
  private weaponStats!: ReturnType<typeof getComputedWeaponStats>;
  private mapData: MapBuildResult | null = null;
  private dynamicCovers: THREE.Object3D[] = [];
  private dynamicColliders: WorldCollider[] = [];

  // First-person weapon viewmodels
  private viewModelGroup = new THREE.Group();
  private sniperModel!: THREE.Group;
  private arModel!: THREE.Group;
  private viewMuzzleFlash!: THREE.Mesh;
  private viewMuzzleTimer = 0;
  private viewRecoilZ = 0;
  private viewBobPhase = 0;

  private targets: ActiveTarget[] = [];
  private civilians: ActiveCivilian[] = [];
  private enemyBullets: EnemyBullet[] = [];
  private sparks: SparkParticle[] = [];
  private popups: PendingDamagePopup[] = [];
  private nextPopupId = 1;
  private bulletCam: BulletCamState | null = null;

  // Player transform & physics
  private playerPos = new THREE.Vector3(0, 0, 36);
  private playerVelY = 0;
  private grounded = true;
  private crouching = false;
  private eyeHeight = 1.68;
  private yaw = 0;
  private pitch = 0;
  private footstepTimer = 0;

  // Movement input
  private keysDown = new Set<string>();
  private joystickX = 0;
  private joystickY = 0;
  private sprintToggle = false;

  // Weapons & combat state
  private activeSlot: 1 | 2 = 1;
  private scoped = false;
  private zoomIndex = 1;
  private sensitivity = 1.0;

  private ammo = 5;
  private arAmmo = 30;
  private readonly arMaxAmmo = 30;
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 2.0;
  private shotCooldown = 0;
  private autoFiring = false;
  private medkits = 2;
  private walls = 2;

  private breath = 100;
  private holdingBreath = false;
  private breathExhausted = false;
  private heartbeatTimer = 0;

  private playerHp = 100;
  private timeRemaining = 150;
  private missionElapsed = 0;
  private score = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private lastHitMessage = '';
  private hitMsgTimer = 0;

  private paused = false;
  private ended = false;
  private rafId = 0;
  private lastFrameMs = 0;
  private swayTime = 0;
  private recoilPitch = 0;

  // Pointer drag state
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerMovedDist = 0;

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onMissionEnd: (outcome: MissionOutcome) => void;
  private onDamageFlash: () => void;

  private readonly raycaster = new THREE.Raycaster();
  private readonly baseFov = 62;

  constructor(
    private container: HTMLElement,
    sound: SoundEngine,
    callbacks: {
      onHudUpdate: (hud: HudSnapshot) => void;
      onMissionEnd: (outcome: MissionOutcome) => void;
      onDamageFlash: () => void;
    },
  ) {
    this.sound = sound;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onMissionEnd = callbacks.onMissionEnd;
    this.onDamageFlash = callbacks.onDamageFlash;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.baseFov,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.08,
      260,
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.buildViewModels();
    this.bindInput();
    window.addEventListener('resize', this.handleResize);
  }

  private buildViewModels(): void {
    const metal = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 });
    const olive = new THREE.MeshStandardMaterial({ color: 0x3f4e37, roughness: 0.65 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
    const saffron = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });

    // Slot 1: Sniper Rifle
    this.sniperModel = new THREE.Group();
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.55), olive);
    const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.62, 10), metal);
    sBarrel.rotation.x = Math.PI / 2;
    sBarrel.position.set(0, 0.02, -0.52);
    const sScope = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.24, 12), metal);
    sScope.rotation.x = Math.PI / 2;
    sScope.position.set(0, 0.075, -0.06);
    const sStripe = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.02, 0.16), saffron);
    sStripe.position.set(0, 0.01, -0.05);
    this.sniperModel.add(sBody, sBarrel, sScope, sStripe);

    // Slot 2: INSAS-X Assault Rifle
    this.arModel = new THREE.Group();
    const aBody = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.09, 0.44), metal);
    const aHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.075, 0.22), wood);
    aHandguard.position.set(0, -0.005, -0.26);
    const aBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.3, 10), metal);
    aBarrel.rotation.x = Math.PI / 2;
    aBarrel.position.set(0, 0.01, -0.44);
    const aMag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.065), saffron);
    aMag.position.set(0, -0.1, -0.08);
    aMag.rotation.x = 0.22;
    const aSight = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.035, 0.07), metal);
    aSight.position.set(0, 0.062, -0.02);
    this.arModel.add(aBody, aHandguard, aBarrel, aMag, aSight);
    this.arModel.visible = false;

    this.viewMuzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    this.viewMuzzleFlash.position.set(0, 0.02, -0.82);
    this.viewMuzzleFlash.visible = false;

    this.viewModelGroup.position.set(0.24, -0.22, -0.38);
    this.viewModelGroup.add(this.sniperModel, this.arModel, this.viewMuzzleFlash);
    this.camera.add(this.viewModelGroup);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  setSensitivity(val: number): void {
    this.sensitivity = val;
  }

  setJoystick(nx: number, ny: number): void {
    this.joystickX = Math.max(-1, Math.min(1, nx));
    this.joystickY = Math.max(-1, Math.min(1, ny));
  }

  toggleSprint(): void {
    this.sprintToggle = !this.sprintToggle;
  }

  toggleCrouch(): void {
    if (this.ended || this.paused) return;
    this.crouching = !this.crouching;
    this.emitHud();
  }

  jump(): void {
    if (this.ended || this.paused || this.bulletCam || !this.grounded) return;
    this.crouching = false;
    this.playerVelY = 7.6;
    this.grounded = false;
    this.sound.playJump();
    this.emitHud();
  }

  switchWeapon(slot?: 1 | 2): void {
    if (this.ended || this.paused || this.bulletCam) return;
    const next: 1 | 2 = slot ?? (this.activeSlot === 1 ? 2 : 1);
    if (next === this.activeSlot) return;
    this.activeSlot = next;
    this.reloading = false;
    this.reloadTimer = 0;
    this.scoped = false;
    this.holdingBreath = false;
    this.autoFiring = false;
    this.shotCooldown = 0.05;
    this.sniperModel.visible = this.activeSlot === 1;
    this.arModel.visible = this.activeSlot === 2;
    this.sound.playSwitch();
    this.emitHud();
  }

  deployKavachWall(): void {
    if (this.ended || this.paused || this.bulletCam || this.walls <= 0) return;
    this.walls--;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    const pos = this.playerPos.clone().addScaledVector(forward, 2.5);
    pos.y = 0;

    const wallGroup = new THREE.Group();
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.78,
      roughness: 0.2,
      metalness: 0.4,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 0.24), panelMat);
    panel.position.y = 1.05;
    panel.castShadow = true;
    panel.receiveShadow = true;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 0.28), frameMat);
    topBar.position.y = 2.12;
    wallGroup.add(panel, topBar);
    wallGroup.position.copy(pos);
    wallGroup.rotation.y = this.yaw;

    this.scene.add(wallGroup);
    this.dynamicCovers.push(wallGroup);
    this.dynamicColliders.push({
      minX: pos.x - 1.5,
      maxX: pos.x + 1.5,
      minZ: pos.z - 1.5,
      maxZ: pos.z + 1.5,
      maxY: 2.15,
    });
    this.sound.playWallDeploy();
    this.setHitMessage('KAVACH SHIELD DEPLOYED');
    this.emitHud();
  }

  useMedkit(): void {
    if (this.ended || this.paused || this.medkits <= 0 || this.playerHp >= 100) return;
    this.medkits--;
    this.playerHp = Math.min(100, this.playerHp + 50);
    this.sound.playHeal();
    this.setHitMessage('MEDKIT APPLIED (+50 ARMOR)');
    this.emitHud();
  }

  togglePointerLock(): void {
    if (this.ended || this.paused) return;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    } else {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  startMission(mission: MissionConfig, weapon: WeaponDef, upgrades: WeaponUpgradeState): void {
    this.clearMissionObjects();

    this.mission = mission;
    this.weapon = weapon;
    this.weaponStats = getComputedWeaponStats(weapon, upgrades);
    this.mapData = buildIndianMap(this.scene, mission.mapTheme);

    this.playerPos.set(mission.vantage.x, mission.vantage.y, mission.vantage.z);
    this.playerVelY = 0;
    this.grounded = true;
    this.crouching = false;
    this.eyeHeight = 1.68;
    this.yaw = mission.vantage.yaw;
    this.pitch = mission.vantage.pitch;
    this.camera.position.set(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);

    this.activeSlot = 1;
    this.sniperModel.visible = true;
    this.arModel.visible = false;
    this.scoped = false;
    this.zoomIndex = 1;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();

    this.ammo = this.weaponStats.magSize;
    this.arAmmo = this.arMaxAmmo;
    this.reloading = false;
    this.reloadTimer = 0;
    this.shotCooldown = 0;
    this.autoFiring = false;
    this.medkits = 2;
    this.walls = 2;

    this.breath = 100;
    this.holdingBreath = false;
    this.breathExhausted = false;
    this.playerHp = 100;
    this.timeRemaining = mission.timeLimitSec;
    this.missionElapsed = 0;
    this.score = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.lastHitMessage = '';
    this.hitMsgTimer = 0;
    this.recoilPitch = 0;
    this.viewRecoilZ = 0;
    this.keysDown.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.sprintToggle = false;
    this.paused = false;
    this.ended = false;

    for (const tc of mission.targets) {
      const meshes = createCharacterMesh(tc.role, tc.isHvt);
      meshes.root.position.set(tc.x, tc.y, tc.z);
      this.scene.add(meshes.root);
      const hp = tc.hp ?? 100;
      this.targets.push({
        id: tc.id,
        name: tc.name,
        isHvt: Boolean(tc.isHvt || tc.role === 'hvt'),
        hp,
        maxHp: hp,
        alive: true,
        collapseProgress: 0,
        flinchTimer: 0,
        muzzleTimer: 0,
        alerted: false,
        patrol: tc.patrol && tc.patrol.length > 0 ? tc.patrol : [{ x: tc.x, y: tc.y, z: tc.z }],
        waypointIndex: 0,
        speed: tc.speed ?? 0,
        walkPhase: Math.random() * Math.PI * 2,
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        strafeTimer: 1.5 + Math.random() * 1.5,
        fireCooldown: 1.4 + Math.random() * 1.2,
        meshes,
      });
    }

    for (const cc of mission.civilians) {
      const meshes = createCharacterMesh('civilian', false);
      meshes.root.position.set(cc.x, cc.y, cc.z);
      this.scene.add(meshes.root);
      this.civilians.push({
        alive: true,
        collapseProgress: 0,
        patrol: cc.patrol && cc.patrol.length > 0 ? cc.patrol : [{ x: cc.x, y: cc.y, z: cc.z }],
        waypointIndex: 0,
        speed: cc.speed ?? 0,
        walkPhase: Math.random() * Math.PI * 2,
        meshes,
      });
    }

    this.lastFrameMs = performance.now();
    cancelAnimationFrame(this.rafId);
    this.emitHud();
    this.loop(this.lastFrameMs);
  }

  private clearMissionObjects(): void {
    if (this.mapData) {
      this.scene.remove(this.mapData.group);
      this.mapData = null;
    }
    for (const d of this.dynamicCovers) this.scene.remove(d);
    this.dynamicCovers = [];
    this.dynamicColliders = [];
    for (const t of this.targets) this.scene.remove(t.meshes.root);
    for (const c of this.civilians) this.scene.remove(c.meshes.root);
    for (const b of this.enemyBullets) this.scene.remove(b.mesh);
    for (const s of this.sparks) this.scene.remove(s.mesh);
    if (this.bulletCam) {
      this.scene.remove(this.bulletCam.bulletMesh);
      this.scene.remove(this.bulletCam.trailLine);
      this.bulletCam = null;
    }
    this.targets = [];
    this.civilians = [];
    this.enemyBullets = [];
    this.sparks = [];
    this.popups = [];
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keysDown.clear();
      this.autoFiring = false;
      this.holdingBreath = false;
    } else {
      this.lastFrameMs = performance.now();
    }
  }

  toggleScope(force?: boolean): void {
    if (this.ended || this.paused || this.bulletCam) return;
    const next = force !== undefined ? force : !this.scoped;
    if (next !== this.scoped) {
      this.scoped = next;
      if (!this.scoped) {
        this.holdingBreath = false;
      } else if (this.zoomIndex === 0) {
        this.zoomIndex = 1;
      }
      this.sound.playScopeToggle(this.scoped);
      this.emitHud();
    }
  }

  cycleZoom(direction = 1): void {
    if (!this.weapon || this.ended || this.paused || this.activeSlot !== 1) return;
    if (!this.scoped) {
      this.toggleScope(true);
      return;
    }
    const maxIdx = this.weapon.zoomLevels.length - 1;
    let next = this.zoomIndex + direction;
    if (next < 1) next = maxIdx;
    if (next > maxIdx) next = 1;
    this.zoomIndex = next;
    this.sound.playScopeToggle(true);
    this.emitHud();
  }

  setHoldingBreath(active: boolean): void {
    if (active && this.breathExhausted) {
      this.holdingBreath = false;
      return;
    }
    this.holdingBreath = active && this.scoped && this.activeSlot === 1 && this.breath > 2;
  }

  setAutoFire(active: boolean): void {
    this.autoFiring = active;
    if (active) this.fire();
  }

  startReload(): void {
    if (this.ended || this.paused || this.reloading) return;
    const curAmmo = this.activeSlot === 1 ? this.ammo : this.arAmmo;
    const maxA = this.activeSlot === 1 ? this.weaponStats.magSize : this.arMaxAmmo;
    if (curAmmo >= maxA) return;
    this.reloading = true;
    this.reloadDuration = this.activeSlot === 1 ? this.weaponStats.reloadSec : 1.5;
    this.reloadTimer = this.reloadDuration;
    this.holdingBreath = false;
    this.autoFiring = false;
    this.sound.playReload();
    this.emitHud();
  }

  fire(): void {
    if (this.ended || this.paused || this.bulletCam || this.reloading || this.shotCooldown > 0) return;
    const isSniper = this.activeSlot === 1;
    const curAmmo = isSniper ? this.ammo : this.arAmmo;

    if (curAmmo <= 0) {
      this.sound.playEmpty();
      this.startReload();
      return;
    }

    if (isSniper) {
      this.ammo--;
      this.shotCooldown = 0.58;
      this.recoilPitch += this.crouching ? 0.015 : 0.022;
      this.viewRecoilZ = 0.1;
      this.sound.playShot();
    } else {
      this.arAmmo--;
      this.shotCooldown = 0.11;
      this.recoilPitch += this.crouching ? 0.004 : 0.007;
      this.viewRecoilZ = 0.045;
      this.sound.playArShot();
    }

    this.viewMuzzleTimer = 0.05;
    this.shotsFired++;

    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    // Slight hip-fire spread when unscoped with AR
    if (!isSniper && !this.scoped) {
      const spread = this.crouching ? 0.012 : 0.022;
      dir.x += (Math.random() - 0.5) * spread;
      dir.y += (Math.random() - 0.5) * spread;
      dir.normalize();
    }
    const origin = this.camera.position.clone();
    const hitInfo = this.evaluateBallisticRay(origin, dir);

    if (isSniper && this.mission && hitInfo.distance > 14) {
      const tFlight = hitInfo.distance / 180;
      const windOffset = this.mission.windX * 0.22 * tFlight;
      const dropOffset = -0.32 * tFlight * tFlight;
      const adjustedTarget = origin
        .clone()
        .addScaledVector(dir, hitInfo.distance)
        .add(new THREE.Vector3(windOffset, dropOffset, 0));
      const adjustedDir = adjustedTarget.sub(origin).normalize();
      const compensatedHit = this.evaluateBallisticRay(origin, adjustedDir);
      this.resolveShotImpact(origin, compensatedHit, isSniper);
    } else {
      this.resolveShotImpact(origin, hitInfo, isSniper);
    }

    const remaining = isSniper ? this.ammo : this.arAmmo;
    if (remaining === 0 && !this.ended) {
      setTimeout(() => {
        if (!this.ended && !this.bulletCam) this.startReload();
      }, 280);
    }
    this.emitHud();
  }

  private evaluateBallisticRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
  ): {
    point: THREE.Vector3;
    distance: number;
    target?: ActiveTarget;
    civilian?: ActiveCivilian;
    headshot: boolean;
  } {
    this.raycaster.set(origin, dir);
    this.raycaster.far = 220;

    const collectables: THREE.Object3D[] = [...this.dynamicCovers];
    if (this.mapData) collectables.push(...this.mapData.coverMeshes);
    for (const t of this.targets) {
      if (t.alive) collectables.push(t.meshes.root);
    }
    for (const c of this.civilians) {
      if (c.alive) collectables.push(c.meshes.root);
    }

    const hits = this.raycaster.intersectObjects(collectables, true);
    if (hits.length === 0) {
      return { point: origin.clone().addScaledVector(dir, 140), distance: 140, headshot: false };
    }

    const first = hits[0];
    let matchedTarget: ActiveTarget | undefined;
    let matchedCiv: ActiveCivilian | undefined;
    let curr: THREE.Object3D | null = first.object;
    while (curr) {
      if (!matchedTarget) matchedTarget = this.targets.find((t) => t.meshes.root === curr);
      if (!matchedCiv) matchedCiv = this.civilians.find((c) => c.meshes.root === curr);
      curr = curr.parent;
    }

    const headshot = first.object.userData.hitZone === 'head';
    return {
      point: first.point.clone(),
      distance: first.distance,
      target: matchedTarget,
      civilian: matchedCiv,
      headshot,
    };
  }

  private resolveShotImpact(
    muzzleOrigin: THREE.Vector3,
    hit: ReturnType<SniperGame['evaluateBallisticRay']>,
    isSniper: boolean,
  ): void {
    const startPos = muzzleOrigin
      .clone()
      .add(new THREE.Vector3(0.2, -0.15, -0.65).applyQuaternion(this.camera.quaternion));

    if (hit.civilian) {
      const civ = hit.civilian;
      this.spawnSparks(hit.point, 0xef4444, 14);
      civ.alive = false;
      this.endMission(false, 'Civilian casualty — rules of engagement violated.');
      return;
    }

    if (hit.target) {
      const target = hit.target;
      this.shotsHit++;
      const baseDmg = isSniper ? this.weaponStats.damage : 28;
      const dmg = Math.round(baseDmg * (hit.headshot ? 2.2 : 1.0));
      const willKill = target.hp - dmg <= 0;
      const aliveAfter = this.targets.filter((t) => t.alive && t !== target).length + (willKill ? 0 : 1);
      const isFinalKill = willKill && aliveAfter === 0;

      const applyTargetDamage = () => {
        target.hp -= dmg;
        target.flinchTimer = 0.22;
        this.spawnSparks(hit.point, hit.headshot ? 0xfbbf24 : 0xef4444, hit.headshot ? 18 : 10);
        this.sound.playHit(hit.headshot);
        this.popups.push({
          id: this.nextPopupId++,
          text: hit.headshot ? `HEADSHOT -${dmg}` : `-${dmg}`,
          worldPos: hit.point.clone().add(new THREE.Vector3(0, 0.35, 0)),
          headshot: hit.headshot,
          life: 0.9,
        });

        if (target.hp <= 0) {
          target.alive = false;
          target.meshes.alertBadge.visible = false;
          target.meshes.hpBarGroup.visible = false;
          const distBonus = Math.round(hit.distance * 3);
          const hsBonus = hit.headshot ? 250 : 0;
          if (hit.headshot) this.headshots++;
          this.score += 300 + distBonus + hsBonus;
          this.setHitMessage(
            hit.headshot
              ? `HEADSHOT! ${target.name} (${Math.round(hit.distance)}m)`
              : `ELIMINATED ${target.name} (${Math.round(hit.distance)}m)`,
          );
          this.alertNearby(target.meshes.root.position, 20);
          if (this.targets.every((t) => !t.alive)) {
            this.endMission(true, 'All hostiles neutralized.');
          }
        } else {
          target.alerted = true;
          target.meshes.alertBadge.visible = true;
          target.meshes.hpBarGroup.visible = true;
          const ratio = Math.max(0.05, target.hp / target.maxHp);
          target.meshes.hpBarFill.scale.x = ratio;
          target.meshes.hpBarFill.position.x = -0.33 * (1 - ratio);
          this.sound.playAlert();
          this.setHitMessage(`HIT ${target.name} (-${dmg})`);
          this.alertNearby(target.meshes.root.position, 24);
        }
      };

      if (isSniper && ((willKill && hit.headshot) || isFinalKill)) {
        this.launchBulletCam(startPos, hit.point, applyTargetDamage);
      } else {
        applyTargetDamage();
      }
      return;
    }

    this.spawnSparks(hit.point, 0xfef08a, 6);
    this.alertNearby(hit.point, 14);
  }

  private launchBulletCam(start: THREE.Vector3, end: THREE.Vector3, onImpact: () => void): void {
    const bulletMesh = new THREE.Group();
    const brass = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 10), brass);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.08;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), brass);
    body.rotation.x = Math.PI / 2;
    bulletMesh.add(tip, body);
    bulletMesh.position.copy(start);
    bulletMesh.lookAt(end);
    this.scene.add(bulletMesh);

    const trailGeo = new THREE.BufferGeometry().setFromPoints([start.clone(), start.clone()]);
    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 }),
    );
    this.scene.add(trailLine);

    this.holdingBreath = false;
    this.autoFiring = false;
    this.bulletCam = {
      active: true,
      elapsed: 0,
      duration: 1.0,
      start,
      end,
      bulletMesh,
      trailLine,
      onImpact,
      impacted: false,
    };
  }

  private spawnSparks(pos: THREE.Vector3, color: number, count: number): void {
    const geo = new THREE.SphereGeometry(0.07, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          Math.random() * 5 + 1.5,
          (Math.random() - 0.5) * 7,
        ),
        life: 0.42 + Math.random() * 0.28,
      });
    }
  }

  private alertNearby(origin: THREE.Vector3, radius: number): void {
    let anyNewlyAlerted = false;
    for (const t of this.targets) {
      if (!t.alive || t.alerted) continue;
      if (t.meshes.root.position.distanceTo(origin) <= radius) {
        t.alerted = true;
        t.meshes.alertBadge.visible = true;
        anyNewlyAlerted = true;
      }
    }
    if (anyNewlyAlerted) this.sound.playAlert();
  }

  private setHitMessage(msg: string): void {
    this.lastHitMessage = msg;
    this.hitMsgTimer = 1.8;
  }

  private endMission(victory: boolean, reason: string): void {
    if (this.ended) return;
    this.ended = true;
    this.scoped = false;
    this.holdingBreath = false;
    this.autoFiring = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    const accuracy = this.shotsFired > 0 ? this.shotsHit / this.shotsFired : 0;
    const timeBonus = victory && this.mission ? Math.round(Math.max(0, this.timeRemaining) * 5) : 0;
    const totalScore = victory ? this.score + timeBonus : this.score;
    const earnedCredits =
      victory && this.mission
        ? this.mission.rewardCredits + this.headshots * 150 + Math.round(accuracy * 250)
        : Math.round(this.headshots * 60);

    let stars = 0;
    if (victory) {
      stars = 1;
      if (accuracy >= 0.6 || this.headshots >= 2) stars = 2;
      if (accuracy >= 0.75 && this.headshots >= Math.ceil((this.mission?.targets.length ?? 4) / 2)) stars = 3;
    }

    this.onMissionEnd({
      victory,
      reason,
      score: totalScore,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      earnedCredits,
      stars,
      timeTakenSec: Math.round(this.missionElapsed),
    });
  }

  private loop = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (!this.mission || this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.bulletCam) {
      this.updateBulletCam(rawDt);
      this.updateSparks(rawDt * 0.35);
      this.renderer.render(this.scene, this.camera);
      this.emitHud();
      return;
    }

    if (!this.ended) {
      this.missionElapsed += rawDt;
      if (this.mission.timeLimitSec > 0) {
        this.timeRemaining -= rawDt;
        if (this.timeRemaining <= 0) {
          this.timeRemaining = 0;
          this.endMission(false, 'Operation timer expired — targets escaped.');
          return;
        }
      }
      this.updatePlayerMovement(rawDt);
      this.updatePlayerSystems(rawDt);
      this.updateActors(rawDt);
      this.updateEnemyBullets(rawDt);
    }

    this.mapData?.onUpdate(this.missionElapsed, rawDt);
    this.updateSparks(rawDt);
    this.updatePopups(rawDt);
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  };

  private updatePlayerMovement(dt: number): void {
    let moveForward = 0;
    let moveRight = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveForward += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveForward -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveRight += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveRight -= 1;

    moveRight += this.joystickX;
    moveForward -= this.joystickY;

    const mag = Math.hypot(moveForward, moveRight);
    const sprinting =
      (this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight') || this.sprintToggle) &&
      !this.scoped &&
      !this.crouching &&
      mag > 0.1;

    const speed = this.crouching ? 3.1 : this.scoped ? 2.4 : sprinting ? 9.2 : 6.0;

    if (mag > 0.05) {
      const nf = moveForward / Math.max(1, mag);
      const nr = moveRight / Math.max(1, mag);
      const fwdVec = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const rightVec = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const delta = new THREE.Vector3()
        .addScaledVector(fwdVec, nf * speed * dt)
        .addScaledVector(rightVec, nr * speed * dt);

      this.moveWithCollision(delta.x, delta.z);

      if (this.grounded) {
        this.viewBobPhase += dt * (sprinting ? 14 : 9.5);
        this.footstepTimer -= dt;
        if (this.footstepTimer <= 0) {
          this.sound.playFootstep();
          this.footstepTimer = sprinting ? 0.3 : 0.45;
        }
      }
    } else {
      this.viewBobPhase = 0;
    }

    // Vertical gravity & jump landing on ground or crate/barricade tops
    this.playerVelY -= 20 * dt;
    this.playerPos.y += this.playerVelY * dt;

    let floorY = 0;
    const allColliders = [...(this.mapData?.colliders ?? []), ...this.dynamicColliders];
    const r = 0.45;
    for (const c of allColliders) {
      if (
        this.playerPos.x + r > c.minX &&
        this.playerPos.x - r < c.maxX &&
        this.playerPos.z + r > c.minZ &&
        this.playerPos.z - r < c.maxZ &&
        this.playerPos.y >= c.maxY - 0.35
      ) {
        floorY = Math.max(floorY, c.maxY);
      }
    }

    if (this.playerPos.y <= floorY) {
      this.playerPos.y = floorY;
      this.playerVelY = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    const targetEye = this.crouching ? 1.02 : 1.68;
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 12);
    this.camera.position.set(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
  }

  private moveWithCollision(dx: number, dz: number): void {
    const r = 0.48;
    const allColliders = [...(this.mapData?.colliders ?? []), ...this.dynamicColliders];
    const hitsCollider = (nx: number, nz: number): boolean => {
      if (nx < -14.5 || nx > 14.5 || nz < -46 || nz > 46) return true;
      for (const c of allColliders) {
        if (this.playerPos.y >= c.maxY - 0.15) continue;
        if (nx + r > c.minX && nx - r < c.maxX && nz + r > c.minZ && nz - r < c.maxZ) {
          return true;
        }
      }
      return false;
    };

    if (!hitsCollider(this.playerPos.x + dx, this.playerPos.z)) {
      this.playerPos.x += dx;
    }
    if (!hitsCollider(this.playerPos.x, this.playerPos.z + dz)) {
      this.playerPos.z += dz;
    }
  }

  private updateBulletCam(dt: number): void {
    const bc = this.bulletCam;
    if (!bc) return;
    bc.elapsed += dt;
    const flyDur = 0.72;
    const progress = Math.min(1, bc.elapsed / flyDur);
    const currentPos = new THREE.Vector3().lerpVectors(bc.start, bc.end, progress);
    bc.bulletMesh.position.copy(currentPos);
    bc.bulletMesh.rotateZ(dt * 28);

    const posAttr = bc.trailLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setXYZ(1, currentPos.x, currentPos.y, currentPos.z);
    posAttr.needsUpdate = true;

    const dir = bc.end.clone().sub(bc.start).normalize();
    const side = new THREE.Vector3(-dir.z, 0.22, dir.x).normalize();
    const camPos = currentPos.clone().addScaledVector(dir, -2.1).addScaledVector(side, 0.85);
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(camPos);
    this.camera.lookAt(currentPos.clone().addScaledVector(dir, 1.4));
    this.viewModelGroup.visible = false;

    if (progress >= 1 && !bc.impacted) {
      bc.impacted = true;
      bc.bulletMesh.visible = false;
      bc.onImpact();
    }

    if (bc.elapsed >= bc.duration) {
      this.scene.remove(bc.bulletMesh);
      this.scene.remove(bc.trailLine);
      this.bulletCam = null;
      this.camera.position.set(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    }
  }

  private updatePlayerSystems(dt: number): void {
    if (this.shotCooldown > 0) this.shotCooldown = Math.max(0, this.shotCooldown - dt);
    if (this.autoFiring && this.activeSlot === 2 && this.shotCooldown <= 0 && !this.reloading) {
      this.fire();
    }

    if (this.hitMsgTimer > 0) {
      this.hitMsgTimer = Math.max(0, this.hitMsgTimer - dt);
      if (this.hitMsgTimer === 0) this.lastHitMessage = '';
    }

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        this.reloadTimer = 0;
        if (this.activeSlot === 1) this.ammo = this.weaponStats.magSize;
        else this.arAmmo = this.arMaxAmmo;
      }
    }

    if (this.holdingBreath && this.scoped && this.activeSlot === 1) {
      this.breath = Math.max(0, this.breath - dt * 26);
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.sound.playHeartbeat();
        this.heartbeatTimer = 0.65;
      }
      if (this.breath <= 0) {
        this.holdingBreath = false;
        this.breathExhausted = true;
      }
    } else {
      this.breath = Math.min(100, this.breath + dt * 18);
      if (this.breathExhausted && this.breath >= 30) {
        this.breathExhausted = false;
      }
    }

    const zoom = !this.scoped
      ? 1
      : this.activeSlot === 1
        ? this.weapon.zoomLevels[this.zoomIndex]
        : 2;
    const targetFov = this.baseFov / zoom;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
    this.camera.updateProjectionMatrix();

    // Viewmodel visibility & animations
    this.viewModelGroup.visible = !(this.scoped && this.activeSlot === 1);
    if (this.viewMuzzleTimer > 0) {
      this.viewMuzzleTimer = Math.max(0, this.viewMuzzleTimer - dt);
      this.viewMuzzleFlash.visible = this.viewMuzzleTimer > 0;
    } else {
      this.viewMuzzleFlash.visible = false;
    }
    this.viewRecoilZ = Math.max(0, this.viewRecoilZ - dt * 0.45);
    const bobX = Math.sin(this.viewBobPhase) * 0.014;
    const bobY = Math.abs(Math.cos(this.viewBobPhase)) * 0.014;
    const adsOffsetX = this.scoped && this.activeSlot === 2 ? -0.24 : 0;
    const adsOffsetY = this.scoped && this.activeSlot === 2 ? 0.06 : 0;
    const reloadTilt = this.reloading ? -0.55 : 0;
    this.viewModelGroup.position.set(0.24 + adsOffsetX + bobX, -0.22 + adsOffsetY - bobY, -0.38 + this.viewRecoilZ);
    this.viewModelGroup.rotation.x = reloadTilt;

    this.swayTime += dt;
    this.recoilPitch = Math.max(0, this.recoilPitch - dt * 0.085);
    const crouchBonus = this.crouching ? 0.65 : 1.0;
    const swayMult =
      this.scoped && this.activeSlot === 1
        ? (this.holdingBreath ? 0.14 : 1.0) * (this.weaponStats.sway * 0.024) * crouchBonus
        : 0.001;
    const swayYaw = Math.sin(this.swayTime * 1.4) * swayMult;
    const swayPitch = Math.cos(this.swayTime * 2.1) * swayMult * 0.8;

    this.camera.rotation.y = this.yaw + swayYaw;
    this.camera.rotation.x = Math.max(-1.1, Math.min(0.65, this.pitch + swayPitch + this.recoilPitch));
  }

  private updateActors(dt: number): void {
    const playerEye = this.camera.position;

    for (const t of this.targets) {
      if (!t.alive) {
        if (t.collapseProgress < 1) {
          t.collapseProgress = Math.min(1, t.collapseProgress + dt * 3.2);
          t.meshes.bodyPivot.rotation.x = -t.collapseProgress * (Math.PI / 2);
          t.meshes.bodyPivot.position.y = -t.collapseProgress * 0.15;
        }
        continue;
      }

      if (t.flinchTimer > 0) {
        t.flinchTimer = Math.max(0, t.flinchTimer - dt);
        t.meshes.bodyPivot.rotation.x = -0.25 * (t.flinchTimer / 0.22);
      } else {
        t.meshes.bodyPivot.rotation.x = 0;
      }

      if (t.muzzleTimer > 0) {
        t.muzzleTimer = Math.max(0, t.muzzleTimer - dt);
        t.meshes.muzzleFlash.visible = t.muzzleTimer > 0;
      } else {
        t.meshes.muzzleFlash.visible = false;
      }

      const pos = t.meshes.root.position;
      const distToPlayer = pos.distanceTo(this.playerPos);

      // Detect player automatically when within close/mid line of sight
      if (!t.alerted && distToPlayer < 26 && Math.abs(pos.y - this.playerPos.y) < 3.5) {
        if (this.hasLineOfSight(pos.clone().add(new THREE.Vector3(0, 1.5, 0)), playerEye)) {
          t.alerted = true;
          t.meshes.alertBadge.visible = true;
          this.sound.playAlert();
        }
      }

      let isMoving = false;
      if (t.alerted && t.patrol.length > 0 && t.meshes.root.position.y < 1) {
        // Alerted street enemies strafe tactically while facing player!
        t.strafeTimer -= dt;
        if (t.strafeTimer <= 0) {
          t.strafeDir *= -1;
          t.strafeTimer = 1.4 + Math.random() * 1.4;
        }
        const toPlayer = new THREE.Vector3().subVectors(this.playerPos, pos);
        toPlayer.y = 0;
        if (toPlayer.lengthSq() > 0.1) {
          toPlayer.normalize();
          const strafeVec = new THREE.Vector3(-toPlayer.z * t.strafeDir, 0, toPlayer.x * t.strafeDir);
          const nextX = pos.x + strafeVec.x * 2.1 * dt;
          const nextZ = pos.z + strafeVec.z * 2.1 * dt;
          if (Math.abs(nextX) < 12.5 && nextZ > -38 && nextZ < 28) {
            pos.x = nextX;
            pos.z = nextZ;
            isMoving = true;
          }
        }
        t.meshes.root.lookAt(this.playerPos.x, pos.y, this.playerPos.z);
      } else if (t.patrol.length > 1 && t.speed > 0) {
        const dest = t.patrol[t.waypointIndex];
        const destVec = new THREE.Vector3(dest.x, dest.y, dest.z);
        const delta = destVec.clone().sub(pos);
        if (delta.length() < 0.25) {
          t.waypointIndex = (t.waypointIndex + 1) % t.patrol.length;
        } else {
          delta.normalize();
          pos.addScaledVector(delta, t.speed * dt);
          t.meshes.root.rotation.y = Math.atan2(delta.x, delta.z);
          isMoving = true;
        }
      } else {
        t.meshes.root.lookAt(this.playerPos.x, pos.y, this.playerPos.z);
      }

      // Limb walk & aim animation
      if (isMoving) {
        t.walkPhase += dt * (t.alerted ? 9 : 6);
        const swing = Math.sin(t.walkPhase) * 0.55;
        t.meshes.legLPivot.rotation.x = swing;
        t.meshes.legRPivot.rotation.x = -swing;
        t.meshes.armLPivot.rotation.x = -swing * 0.5;
      } else {
        t.meshes.legLPivot.rotation.x = 0;
        t.meshes.legRPivot.rotation.x = 0;
        t.meshes.armLPivot.rotation.x = 0;
      }

      if (t.alerted) {
        t.meshes.armRPivot.rotation.x = -1.35;
        t.meshes.alertBadge.rotation.y += dt * 4;
        t.fireCooldown -= dt;
        if (t.fireCooldown <= 0) {
          t.fireCooldown = 1.6 + Math.random() * 1.3;
          this.fireEnemyProjectile(t);
        }
      } else {
        t.meshes.armRPivot.rotation.x = isMoving ? Math.sin(t.walkPhase) * 0.25 : 0;
      }

      if (t.meshes.hpBarGroup.visible) {
        t.meshes.hpBarGroup.lookAt(playerEye);
      }
    }

    for (const c of this.civilians) {
      if (!c.alive) {
        if (c.collapseProgress < 1) {
          c.collapseProgress = Math.min(1, c.collapseProgress + dt * 3.2);
          c.meshes.bodyPivot.rotation.x = -c.collapseProgress * (Math.PI / 2);
        }
        continue;
      }
      if (c.patrol.length > 1 && c.speed > 0) {
        const dest = c.patrol[c.waypointIndex];
        const destVec = new THREE.Vector3(dest.x, dest.y, dest.z);
        const pos = c.meshes.root.position;
        const delta = destVec.clone().sub(pos);
        if (delta.length() < 0.25) {
          c.waypointIndex = (c.waypointIndex + 1) % c.patrol.length;
        } else {
          delta.normalize();
          pos.addScaledVector(delta, c.speed * dt);
          c.meshes.root.rotation.y = Math.atan2(delta.x, delta.z);
          c.walkPhase += dt * 6;
          const swing = Math.sin(c.walkPhase) * 0.5;
          c.meshes.legLPivot.rotation.x = swing;
          c.meshes.legRPivot.rotation.x = -swing;
          c.meshes.armLPivot.rotation.x = -swing * 0.6;
          c.meshes.armRPivot.rotation.x = swing * 0.6;
        }
      }
    }
  }

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const dir = to.clone().sub(from);
    const dist = dir.length();
    dir.normalize();
    this.raycaster.set(from, dir);
    this.raycaster.far = dist - 0.3;
    const obstacles = [...(this.mapData?.coverMeshes ?? []), ...this.dynamicCovers];
    return this.raycaster.intersectObjects(obstacles, true).length === 0;
  }

  private fireEnemyProjectile(t: ActiveTarget): void {
    const muzzleWorld = new THREE.Vector3();
    t.meshes.muzzlePoint.getWorldPosition(muzzleWorld);
    const aimAt = this.camera.position.clone().add(
      new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.45 - 0.2, (Math.random() - 0.5) * 0.7),
    );
    if (!this.hasLineOfSight(muzzleWorld, aimAt)) return;

    t.muzzleTimer = 0.09;
    this.sound.playEnemyShot();

    const dir = aimAt.sub(muzzleWorld).normalize();
    const tracer = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xff4500 }),
    );
    tracer.position.copy(muzzleWorld);
    this.scene.add(tracer);
    this.enemyBullets.push({
      mesh: tracer,
      pos: muzzleWorld,
      vel: dir.multiplyScalar(42),
      life: 2.2,
    });
  }

  private updateEnemyBullets(dt: number): void {
    const obstacles = [...(this.mapData?.coverMeshes ?? []), ...this.dynamicCovers];
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.life -= dt;
      const step = b.vel.clone().multiplyScalar(dt);
      const stepLen = step.length();

      // Check obstacle hit along segment
      this.raycaster.set(b.pos, step.clone().normalize());
      this.raycaster.far = stepLen;
      const wallHits = this.raycaster.intersectObjects(obstacles, true);
      if (wallHits.length > 0) {
        this.spawnSparks(wallHits[0].point, 0x38bdf8, 5);
        this.scene.remove(b.mesh);
        this.enemyBullets.splice(i, 1);
        continue;
      }

      b.pos.add(step);
      b.mesh.position.copy(b.pos);

      // Check player hit
      const playerCenter = new THREE.Vector3(
        this.playerPos.x,
        this.playerPos.y + this.eyeHeight * 0.75,
        this.playerPos.z,
      );
      if (b.pos.distanceTo(playerCenter) < 0.75) {
        this.scene.remove(b.mesh);
        this.enemyBullets.splice(i, 1);
        this.playerHp = Math.max(0, this.playerHp - 10);
        this.onDamageFlash();
        if (this.playerHp <= 0) {
          this.endMission(false, 'You were neutralized by hostile return fire.');
          return;
        }
        continue;
      }

      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.enemyBullets.splice(i, 1);
      }
    }
  }

  private updateSparks(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 12 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }
  }

  private updatePopups(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.worldPos.y += dt * 0.7;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
  }

  private getProjectedPopups(): FloatingDamage[] {
    const out: FloatingDamage[] = [];
    for (const p of this.popups) {
      const proj = p.worldPos.clone().project(this.camera);
      if (proj.z > 1) continue;
      out.push({
        id: p.id,
        text: p.text,
        xPct: (proj.x * 0.5 + 0.5) * 100,
        yPct: (-proj.y * 0.5 + 0.5) * 100,
        headshot: p.headshot,
      });
    }
    return out;
  }

  private getRadarBlips(): RadarBlip[] {
    const blips: RadarBlip[] = [];
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);
    for (const t of this.targets) {
      if (!t.alive) continue;
      const wx = t.meshes.root.position.x - this.playerPos.x;
      const wz = t.meshes.root.position.z - this.playerPos.z;
      // Transform into player-facing coordinates (up on radar = forward)
      const rx = wx * cos - wz * sin;
      const rz = wx * sin + wz * cos;
      blips.push({
        dx: Math.max(-1, Math.min(1, rx / 55)),
        dz: Math.max(-1, Math.min(1, rz / 55)),
        alerted: t.alerted,
        isHvt: t.isHvt,
      });
    }
    return blips;
  }

  private getRangefinderDistance(): number | null {
    if (!this.mission) return null;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.raycaster.set(this.camera.position, dir);
    this.raycaster.far = 200;
    const targets: THREE.Object3D[] = [...this.dynamicCovers];
    if (this.mapData) targets.push(...this.mapData.coverMeshes);
    for (const t of this.targets) if (t.alive) targets.push(t.meshes.root);
    const hits = this.raycaster.intersectObjects(targets, true);
    return hits.length > 0 ? Math.round(hits[0].distance) : null;
  }

  private emitHud(): void {
    if (!this.mission) return;
    const zoom = !this.scoped ? 1 : this.activeSlot === 1 ? this.weapon.zoomLevels[this.zoomIndex] : 2;
    this.onHudUpdate({
      activeSlot: this.activeSlot,
      sniperName: this.weapon.name,
      arName: 'INSAS-X AR',
      ammo: this.ammo,
      maxAmmo: this.weaponStats.magSize,
      arAmmo: this.arAmmo,
      arMaxAmmo: this.arMaxAmmo,
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / this.reloadDuration : 0,
      scoped: this.scoped,
      zoom,
      zoomLevels: this.weapon.zoomLevels,
      breath: Math.round(this.breath),
      holdingBreath: this.holdingBreath,
      crouching: this.crouching,
      sprinting: this.sprintToggle || this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight'),
      grounded: this.grounded,
      pointerLocked: document.pointerLockElement === this.renderer.domElement,
      medkits: this.medkits,
      walls: this.walls,
      distanceMeters: this.getRangefinderDistance(),
      windX: this.mission.windX,
      yaw: this.yaw,
      targetsAlive: this.targets.filter((t) => t.alive).length,
      targetsTotal: this.targets.length,
      playerHp: this.playerHp,
      alertedCount: this.targets.filter((t) => t.alive && t.alerted).length,
      timeRemaining: Math.max(0, Math.ceil(this.timeRemaining)),
      bulletCamActive: Boolean(this.bulletCam),
      lastHitMessage: this.lastHitMessage,
      score: this.score,
      headshots: this.headshots,
      radarBlips: this.getRadarBlips(),
      floatingDamages: this.getProjectedPopups(),
    });
  }

  private bindInput(): void {
    const el = this.renderer.domElement;
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      if (this.ended || this.paused) return;
      if (e.button === 2) {
        e.preventDefault();
        this.toggleScope();
        return;
      }
      if (document.pointerLockElement === el && e.button === 0) {
        this.setAutoFire(true);
        return;
      }
      this.dragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.pointerMovedDist = 0;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (this.ended || this.paused || this.bulletCam) return;
      const zoom = !this.scoped ? 1 : this.activeSlot === 1 ? this.weapon.zoomLevels[this.zoomIndex] : 2;
      const sens = (0.0028 * this.sensitivity) / Math.pow(zoom, 0.78);

      if (document.pointerLockElement === el) {
        this.yaw -= e.movementX * sens;
        this.pitch = Math.max(-0.95, Math.min(0.6, this.pitch - e.movementY * sens));
        return;
      }
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.pointerMovedDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
      this.yaw -= dx * sens;
      this.pitch = Math.max(-0.95, Math.min(0.6, this.pitch - dy * sens));
    });

    const endDrag = (e: PointerEvent) => {
      this.setAutoFire(false);
      if (!this.dragging) return;
      this.dragging = false;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (this.pointerMovedDist < 6 && e.button === 0 && !this.paused && !this.ended) {
        this.fire();
      }
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    el.addEventListener(
      'wheel',
      (e) => {
        if (this.ended || this.paused) return;
        e.preventDefault();
        this.cycleZoom(e.deltaY < 0 ? 1 : -1);
      },
      { passive: false },
    );

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.ended || this.paused) return;
    this.keysDown.add(e.code);

    if (e.code === 'Space') {
      e.preventDefault();
      this.jump();
    } else if (e.code === 'KeyE') {
      e.preventDefault();
      this.toggleScope();
    } else if (e.code === 'KeyC') {
      this.toggleCrouch();
    } else if (e.code === 'KeyQ') {
      this.switchWeapon();
    } else if (e.code === 'Digit1') {
      this.switchWeapon(1);
    } else if (e.code === 'Digit2') {
      this.switchWeapon(2);
    } else if (e.code === 'KeyG') {
      this.deployKavachWall();
    } else if (e.code === 'Digit4' || e.code === 'KeyH') {
      this.useMedkit();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (this.scoped && this.activeSlot === 1) this.setHoldingBreath(true);
    } else if (e.code === 'KeyR') {
      this.startReload();
    } else if (e.code === 'KeyF') {
      this.setAutoFire(true);
    } else if (e.code === 'KeyL') {
      this.togglePointerLock();
    } else if (e.code === 'Escape' && this.scoped) {
      e.preventDefault();
      this.toggleScope(false);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.setHoldingBreath(false);
    } else if (e.code === 'KeyF') {
      this.setAutoFire(false);
    }
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.clearMissionObjects();
    this.renderer.dispose();
  }
}
