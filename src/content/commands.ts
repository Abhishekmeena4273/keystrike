import type { CommandDef, CommandId } from '../core/types';

export const COMMANDS: readonly CommandDef[] = [
  {
    id: 'nova',
    keyword: 'nova',
    name: 'Shock Nova',
    description: (lv) => {
      const stun = lv === 1 ? '1.2s' : lv === 2 ? '1.8s' : '2.4s';
      return `Blast all enemies back & stun them for ${stun} (clears decoys).`;
    },
    baseCooldown: 16,
    baseCost: 40,
    upgradeCosts: [45, 75],
    maxLevel: 3,
  },
  {
    id: 'ice',
    keyword: 'ice',
    name: 'Cryo Lock',
    description: (lv) => {
      const dur = lv === 1 ? '4s' : lv === 2 ? '5.5s' : '7s';
      return `Freeze all threats for ${dur}${lv >= 2 ? ' (+30% score)' : ''}.`;
    },
    baseCooldown: 20,
    baseCost: 45,
    upgradeCosts: [50, 80],
    maxLevel: 3,
  },
  {
    id: 'zap',
    keyword: 'zap',
    name: 'Arc Zap',
    description: (lv) => `Vaporize ${lv} closest non-boss threat${lv > 1 ? 's' : ''} instantly.`,
    baseCooldown: 14,
    baseCost: 50,
    upgradeCosts: [55, 90],
    maxLevel: 3,
  },
  {
    id: 'echo',
    keyword: 'echo',
    name: 'Stasis Pulse',
    description: (lv) => {
      const dur = lv === 1 ? '2.5s' : lv === 2 ? '3.5s' : '4.5s';
      return `Shove & stun ${lv} closest threat${lv > 1 ? 's' : ''} for ${dur}.`;
    },
    baseCooldown: 12,
    baseCost: 35,
    upgradeCosts: [40, 65],
    maxLevel: 3,
  },
  {
    id: 'over',
    keyword: 'over',
    name: 'Overdrive',
    description: (lv) => {
      const dur = lv === 1 ? '6s' : lv === 2 ? '8s' : '10s';
      const m = lv === 1 ? 'x2.0' : lv === 2 ? 'x2.25' : 'x2.5';
      return `${dur}: ${m} score & immune to typo surges.`;
    },
    baseCooldown: 26,
    baseCost: 60,
    upgradeCosts: [65, 100],
    maxLevel: 3,
  },
  {
    id: 'heal',
    keyword: 'heal',
    name: 'Core Patch',
    description: (lv) => `Restore +1 Core HP (1/wave)${lv >= 2 ? ' + knockback wave' : ''}.`,
    baseCooldown: 0,
    perWaveLimit: 1,
    baseCost: 70,
    upgradeCosts: [80, 120],
    maxLevel: 3,
  },
  {
    id: 'pulse',
    keyword: 'pulse',
    name: 'Micro Pulse',
    description: (lv) => `Quick shove & reveal/clear decoys (${lv === 1 ? '0.8s' : lv === 2 ? '1.3s' : '1.8s'} stun).`,
    baseCooldown: 9,
    baseCost: 35,
    upgradeCosts: [40, 65],
    maxLevel: 3,
  },
  {
    id: 'time',
    keyword: 'time',
    name: 'Time Warp',
    description: (lv) => `Slow all enemies to 35% speed for ${lv === 1 ? '5s' : lv === 2 ? '6.5s' : '8s'}.`,
    baseCooldown: 20,
    baseCost: 50,
    upgradeCosts: [55, 85],
    maxLevel: 3,
  },
  {
    id: 'mark',
    keyword: 'mark',
    name: 'Gold Mark',
    description: (lv) => `Convert ${lv} closest non-boss threat${lv > 1 ? 's' : ''} into Gold Risk words!`,
    baseCooldown: 22,
    baseCost: 55,
    upgradeCosts: [60, 95],
    maxLevel: 3,
  },
  {
    id: 'dash',
    keyword: 'dash',
    name: 'Execute',
    description: (lv) => `Instantly execute locked non-boss word${lv >= 2 ? ' (+0.2x mult)' : ''}.`,
    baseCooldown: 14,
    baseCost: 48,
    upgradeCosts: [52, 85],
    maxLevel: 3,
  },
];

export const COMMAND_MAP: Record<CommandId, CommandDef> = Object.fromEntries(
  COMMANDS.map((c) => [c.id, c])
) as Record<CommandId, CommandDef>;

export function getCommandCooldown(id: CommandId, level: number): number {
  const def = COMMAND_MAP[id];
  if (def.baseCooldown === 0) return 0;
  return Math.max(6, Math.round(def.baseCooldown * Math.pow(0.84, level - 1) * 10) / 10);
}
