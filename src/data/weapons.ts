import type { WeaponDef, WeaponUpgradeState } from '../types';

export const WEAPONS: WeaponDef[] = [
  {
    id: 'vidhwansak-308',
    name: 'Vidhwansak .308',
    subtitle: 'Indigenous tactical bolt-action rifle',
    cost: 0,
    baseDamage: 95,
    baseSway: 0.42,
    baseReloadSec: 2.2,
    baseMagSize: 5,
    zoomLevels: [1, 2.5, 4.5],
    accentColor: '#ff9933',
  },
  {
    id: 'trishul-x90',
    name: 'Trishul X-90',
    subtitle: 'Suppressor-ready urban precision marksman',
    cost: 1800,
    baseDamage: 125,
    baseSway: 0.28,
    baseReloadSec: 1.75,
    baseMagSize: 6,
    zoomLevels: [1, 2.5, 4.5, 6],
    accentColor: '#38bdf8',
  },
  {
    id: 'garuda-50',
    name: 'Garuda .50 AMR',
    subtitle: 'Heavy long-range anti-materiel platform',
    cost: 3600,
    baseDamage: 185,
    baseSway: 0.22,
    baseReloadSec: 1.9,
    baseMagSize: 7,
    zoomLevels: [1, 2.5, 5, 7.5],
    accentColor: '#22c55e',
  },
];

export const MAX_UPGRADE_LEVEL = 5;

export function defaultUpgradeState(): WeaponUpgradeState {
  return { damageLvl: 1, stabilityLvl: 1, reloadLvl: 1, magLvl: 1 };
}

export function getComputedWeaponStats(
  weapon: WeaponDef,
  upg: WeaponUpgradeState,
): {
  damage: number;
  sway: number;
  reloadSec: number;
  magSize: number;
} {
  return {
    damage: Math.round(weapon.baseDamage + (upg.damageLvl - 1) * 18),
    sway: Math.max(0.06, +(weapon.baseSway * Math.pow(0.84, upg.stabilityLvl - 1)).toFixed(3)),
    reloadSec: Math.max(0.85, +(weapon.baseReloadSec - (upg.reloadLvl - 1) * 0.22).toFixed(2)),
    magSize: weapon.baseMagSize + (upg.magLvl - 1),
  };
}

export function getUpgradeCost(currentLvl: number): number {
  return 350 + currentLvl * 300;
}
