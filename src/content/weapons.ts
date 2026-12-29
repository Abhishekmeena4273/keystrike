import type { WeaponDef, WeaponId } from '../core/types';

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'sentry',
    name: 'Sentry Turret',
    description: (lv) => {
      const req = lv === 1 ? 12 : lv === 2 ? 9 : 7;
      return `Every ${req} clean keys, clips 1 letter off closest enemy.`;
    },
    baseCost: 45,
    upgradeCosts: [50, 80],
    maxLevel: 3,
  },
  {
    id: 'blade',
    name: 'Blade Ring',
    description: (lv) => {
      const req = lv === 1 ? 4 : lv === 2 ? 3 : 2;
      return `Every ${req} kills, slices & pushes close enemies back.`;
    },
    baseCost: 45,
    upgradeCosts: [55, 85],
    maxLevel: 3,
  },
  {
    id: 'coil',
    name: 'Chain Coil',
    description: (lv) => `Brute/Gold kills arc to ${lv + 1} threats (clips ${lv === 3 ? 2 : 1} letter${lv === 3 ? 's' : ''}).`,
    baseCost: 55,
    upgradeCosts: [60, 95],
    maxLevel: 3,
  },
  {
    id: 'mortar',
    name: 'Plasma Mortar',
    description: (lv) => {
      const cd = lv === 1 ? 16 : lv === 2 ? 12 : 9;
      return `Every ${cd}s (faster at high WPM), blasts 2 enemies back.`;
    },
    baseCost: 50,
    upgradeCosts: [55, 90],
    maxLevel: 3,
  },
];

export const WEAPON_MAP: Record<WeaponId, WeaponDef> = Object.fromEntries(
  WEAPONS.map((w) => [w.id, w])
) as Record<WeaponId, WeaponDef>;
