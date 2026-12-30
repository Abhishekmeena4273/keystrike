import type { CoreId, CommandId, WeaponId } from '../core/types';

export interface CoreDef {
  id: CoreId;
  name: string;
  tagline: string;
  startingHp: number;
  startingGold: number;
  startingCommands: CommandId[];
  startingWeapons: WeaponId[];
  startingPerks: Record<string, number>;
  enemySpeedMult: number;
  streakGainMult: number;
  extraShopSlots: number;
  allowWeapons: boolean;
  cleanXMult: number;
  accent: string;
}

export const CORES: readonly CoreDef[] = [
  {
    id: 'striker',
    name: 'STRIKER',
    tagline: 'Balanced core · Starts with /nova',
    startingHp: 3,
    startingGold: 20,
    startingCommands: ['nova'],
    startingWeapons: [],
    startingPerks: {},
    enemySpeedMult: 1.0,
    streakGainMult: 1.0,
    extraShopSlots: 0,
    allowWeapons: true,
    cleanXMult: 1.0,
    accent: '#38bdf8',
  },
  {
    id: 'overclocker',
    name: 'OVERCLOCKER',
    tagline: '/over start · +50% streak ramp · 2 HP',
    startingHp: 2,
    startingGold: 25,
    startingCommands: ['over'],
    startingWeapons: [],
    startingPerks: {},
    enemySpeedMult: 1.0,
    streakGainMult: 1.5,
    extraShopSlots: 0,
    allowWeapons: true,
    cleanXMult: 1.0,
    accent: '#f59e0b',
  },
  {
    id: 'architect',
    name: 'ARCHITECT',
    tagline: 'Sentry Turret L1 · +1 Shop Slot',
    startingHp: 3,
    startingGold: 15,
    startingCommands: ['nova'],
    startingWeapons: ['sentry'],
    startingPerks: {},
    enemySpeedMult: 1.0,
    streakGainMult: 1.0,
    extraShopSlots: 1,
    allowWeapons: true,
    cleanXMult: 1.0,
    accent: '#3fb950',
  },
  {
    id: 'high_roller',
    name: 'HIGH ROLLER',
    tagline: 'Compound Interest + 45g · Faster foes',
    startingHp: 3,
    startingGold: 45,
    startingCommands: ['nova'],
    startingWeapons: [],
    startingPerks: { compound_interest: 1 },
    enemySpeedMult: 1.12,
    streakGainMult: 1.0,
    extraShopSlots: 0,
    allowWeapons: true,
    cleanXMult: 1.0,
    accent: '#facc15',
  },
  {
    id: 'purist',
    name: 'PURIST',
    tagline: 'No auto-weapons · ×1.45 clean score',
    startingHp: 3,
    startingGold: 25,
    startingCommands: ['nova'],
    startingWeapons: [],
    startingPerks: {},
    enemySpeedMult: 1.0,
    streakGainMult: 1.1,
    extraShopSlots: 0,
    allowWeapons: false,
    cleanXMult: 1.45,
    accent: '#a78bfa',
  },
];

export const CORE_ORDER: readonly CoreId[] = CORES.map((c) => c.id);

export const CORE_MAP: Record<CoreId, CoreDef> = Object.fromEntries(
  CORES.map((c) => [c.id, c])
) as Record<CoreId, CoreDef>;
