import type { CommandDef, CommandId } from '../core/types';

export const COMMANDS: readonly CommandDef[] = [
  {
    id: 'pulse',
    keyword: 'pulse',
    name: 'Micro Pulse',
    description: (lv) =>
      `Quick shove & clear decoys (${lv === 1 ? '0.9s' : lv === 2 ? '1.4s' : '2.0s'} stun).`,
    baseCooldown: 9,
    maxLevel: 3,
  },
  {
    id: 'nova',
    keyword: 'nova',
    name: 'Shock Nova',
    description: (lv) => {
      const stun = lv === 1 ? '1.4s' : lv === 2 ? '2.0s' : '2.6s';
      return `Blast all enemies back & stun for ${stun} (clears decoys).`;
    },
    baseCooldown: 16,
    maxLevel: 3,
  },
  {
    id: 'ice',
    keyword: 'ice',
    name: 'Cryo Lock',
    description: (lv) => {
      const dur = lv === 1 ? '4.0s' : lv === 2 ? '5.5s' : '7.0s';
      return `Freeze all threats for ${dur}${lv >= 2 ? ' (+30% score)' : ''}.`;
    },
    baseCooldown: 20,
    maxLevel: 3,
  },
  {
    id: 'time',
    keyword: 'time',
    name: 'Time Warp',
    description: (lv) =>
      `Slow all enemies to 35% speed for ${lv === 1 ? '5.0s' : lv === 2 ? '6.5s' : '8.0s'}.`,
    baseCooldown: 22,
    maxLevel: 3,
  },
  {
    id: 'echo',
    keyword: 'echo',
    name: 'Stasis Echo',
    description: (lv) => {
      const dur = lv === 1 ? '2.5s' : lv === 2 ? '3.5s' : '4.5s';
      return `Shove & stun ${lv} closest threat${lv > 1 ? 's' : ''} for ${dur}.`;
    },
    baseCooldown: 12,
    maxLevel: 3,
  },
  {
    id: 'zap',
    keyword: 'zap',
    name: 'Arc Zap',
    description: (lv) =>
      `Vaporize ${lv} closest non-boss threat${lv > 1 ? 's' : ''} instantly.`,
    baseCooldown: 15,
    maxLevel: 3,
  },
  {
    id: 'dash',
    keyword: 'dash',
    name: 'Execute',
    description: (lv) =>
      `Instantly execute locked/closest word${lv >= 2 ? ' (+0.25× mult)' : ''}.`,
    baseCooldown: 14,
    maxLevel: 3,
  },
  {
    id: 'over',
    keyword: 'over',
    name: 'Overdrive',
    description: (lv) => {
      const dur = lv === 1 ? '6s' : lv === 2 ? '8s' : '10s';
      const m = lv === 1 ? '×2.0' : lv === 2 ? '×2.25' : '×2.5';
      return `${dur}: ${m} score, faster CDs & immune to typo surges.`;
    },
    baseCooldown: 26,
    maxLevel: 3,
  },
  {
    id: 'mark',
    keyword: 'mark',
    name: 'Focus Mark',
    description: (lv) =>
      `Mark ${lv} closest threat${lv > 1 ? 's' : ''} as high-value Bonus Target${lv > 1 ? 's' : ''} (2.5× score & extra XP).`,
    baseCooldown: 22,
    maxLevel: 3,
  },
  {
    id: 'heal',
    keyword: 'heal',
    name: 'Core Patch',
    description: (lv) =>
      `Restore +1 Core HP${lv >= 2 ? ' & push nearby foes back' : ''}${lv >= 3 ? ' (+stun)' : ''}.`,
    baseCooldown: 45,
    maxLevel: 3,
  },
];

export const COMMAND_MAP: Record<CommandId, CommandDef> = Object.fromEntries(
  COMMANDS.map((c) => [c.id, c])
) as Record<CommandId, CommandDef>;

export function getCommandCooldown(id: CommandId, level: number): number {
  const def = COMMAND_MAP[id];
  if (id === 'heal') {
    return level === 1 ? 45 : level === 2 ? 38 : 30;
  }
  return Math.max(6, Math.round(def.baseCooldown * Math.pow(0.84, level - 1) * 10) / 10);
}
