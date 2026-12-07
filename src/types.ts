export type MapTheme = 'delhi-gate' | 'agra-taj' | 'old-delhi-night';

export type EnemyRole = 'guard' | 'sniper' | 'hvt' | 'hijacker';

export interface Waypoint {
  x: number;
  y: number;
  z: number;
}

export interface TargetConfig {
  id: string;
  name: string;
  role: EnemyRole;
  x: number;
  y: number;
  z: number;
  patrol?: Waypoint[];
  speed?: number;
  hp?: number;
  isHvt?: boolean;
}

export interface CivilianConfig {
  x: number;
  y: number;
  z: number;
  patrol?: Waypoint[];
  speed?: number;
}

export interface MissionConfig {
  id: string;
  number: number;
  title: string;
  sectorName: string;
  operationType: string;
  mapTheme: MapTheme;
  briefing: string;
  /** Player spawn on street / vantage */
  vantage: { x: number; y: number; z: number; yaw: number; pitch: number };
  windX: number;
  timeLimitSec: number;
  rewardCredits: number;
  targets: TargetConfig[];
  civilians: CivilianConfig[];
}

export interface WeaponDef {
  id: string;
  name: string;
  subtitle: string;
  cost: number;
  baseDamage: number;
  baseSway: number;
  baseReloadSec: number;
  baseMagSize: number;
  zoomLevels: number[];
  accentColor: string;
}

export interface WeaponUpgradeState {
  damageLvl: number;
  stabilityLvl: number;
  reloadLvl: number;
  magLvl: number;
}

export interface SaveData {
  credits: number;
  unlockedWeapons: string[];
  equippedWeaponId: string;
  upgrades: Record<string, WeaponUpgradeState>;
  completedMissions: Record<string, { stars: number; bestScore: number }>;
  sensitivity: number;
  muted: boolean;
  musicMode: 'raga' | 'anthem' | 'off';
  musicVolume: number;
}

export interface RadarBlip {
  dx: number;
  dz: number;
  alerted: boolean;
  isHvt: boolean;
}

export interface FloatingDamage {
  id: number;
  text: string;
  xPct: number;
  yPct: number;
  headshot: boolean;
}

export interface HudSnapshot {
  activeSlot: 1 | 2;
  sniperName: string;
  arName: string;
  ammo: number;
  maxAmmo: number;
  arAmmo: number;
  arMaxAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  scoped: boolean;
  zoom: number;
  zoomLevels: number[];
  breath: number;
  holdingBreath: boolean;
  crouching: boolean;
  sprinting: boolean;
  grounded: boolean;
  pointerLocked: boolean;
  medkits: number;
  walls: number;
  distanceMeters: number | null;
  windX: number;
  yaw: number;
  targetsAlive: number;
  targetsTotal: number;
  playerHp: number;
  alertedCount: number;
  timeRemaining: number;
  bulletCamActive: boolean;
  lastHitMessage: string;
  score: number;
  headshots: number;
  radarBlips: RadarBlip[];
  floatingDamages: FloatingDamage[];
}

export interface MissionOutcome {
  victory: boolean;
  reason: string;
  score: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  earnedCredits: number;
  stars: number;
  timeTakenSec: number;
}
