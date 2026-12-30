import type { WeaponDef, WeaponId } from '../core/types';

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'sentry',
    name: 'Sentry Turret',
    description: (lv) => {
      const req = lv === 1 ? 12 : lv === 2 ? 9 : 7;
      return `Every ${req} clean keys, knocks back & stuns closest enemy.`;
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
      return `Every ${req} kills, slices close enemies back & stuns them.`;
    },
    baseCost: 45,
    upgradeCosts: [55, 85],
    maxLevel: 3,
  },
  {
    id: 'coil',
    name: 'Chain Coil',
    description: (lv) => `Brute/Gold kills stun & knock back ${lv + 1} nearby threats.`,
    baseCost: 55,
    upgradeCosts: [60, 95],
    maxLevel: 3,
  },
  {
    id: 'mortar',
    name: 'Plasma Mortar',
    description: (lv) => {
      const cd = lv === 1 ? 16 : lv === 2 ? 12 : 9;
      return `Every ${cd}s (faster at high WPM), blasts 2 enemies far back.`;
    },
    baseCost: 50,
    upgradeCosts: [55, 90],
    maxLevel: 3,
  },
  {
    id: 'rail',
    name: 'Rail Beam',
    description: (lv) => {
      const req = lv === 1 ? 3 : 2;
      return `Every ${req} kills, pierces & shoves ${lv + 1} threats back.`;
    },
    baseCost: 55,
    upgradeCosts: [60, 95],
    maxLevel: 3,
  },
  {
    id: 'drone',
    name: 'Interceptor Drone',
    description: (lv) => {
      const cd = lv === 1 ? 6 : lv === 2 ? 4.5 : 3.5;
      return `Every ${cd}s, intercepts & stuns the fastest threat.`;
    },
    baseCost: 48,
    upgradeCosts: [52, 80],
    maxLevel: 3,
  },
  {
    id: 'mines',
    name: 'Perimeter Mines',
    description: (lv) => {
      const cd = lv === 1 ? 14 : lv === 2 ? 11 : 8;
      return `Blasts any enemy breaching 24% range (${cd}s recharge).`;
    },
    baseCost: 52,
    upgradeCosts: [58, 90],
    maxLevel: 3,
  },
];

export const WEAPON_MAP: Record<WeaponId, WeaponDef> = Object.fromEntries(
  WEAPONS.map((w) => [w.id, w])
) as Record<WeaponId, WeaponDef>;
