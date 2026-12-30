import type { BossArchetype } from '../core/types';

export interface BossBlueprint {
  archetype: BossArchetype;
  name: string;
  subtitle: string;
  basePhrases: readonly string[];
  chargePhrases: readonly string[];
}

export const BOSS_BLUEPRINTS: Record<BossArchetype, BossBlueprint> = {
  mimic: {
    archetype: 'mimic',
    name: 'THE MIMIC',
    subtitle: 'SHIELDED SHIFTER',
    basePhrases: [
      'break the shell',
      'mirror image',
      'shatter protocol',
      'false reflection',
      'copycat overload',
    ],
    chargePhrases: ['drop the shield'],
  },
  scrambler: {
    archetype: 'scrambler',
    name: 'THE SCRAMBLER',
    subtitle: 'MIRAGE WEAVER',
    basePhrases: [
      'spot the real one',
      'phantom signal',
      'static deception',
      'echoes lie twice',
      'ignore the ghosts',
    ],
    chargePhrases: ['clear the noise'],
  },
  deadline: {
    archetype: 'deadline',
    name: 'THE DEADLINE',
    subtitle: 'SUDDEN DEATH WARDEN',
    basePhrases: [
      'beat the clock',
      'final sentence',
      'no second chances',
      'time is bleeding',
      'last key standing',
    ],
    chargePhrases: [
      'type or perish',
      'zero time left',
      'beat the bell',
      'no room for error',
      'clutch the round',
    ],
  },
  hydra: {
    archetype: 'hydra',
    name: 'THE HYDRA',
    subtitle: 'TRI-HEAD SWARM',
    basePhrases: [
      'cut one head',
      'two more rise',
      'sever the spine',
      'venom protocol',
      'burn the roots',
    ],
    chargePhrases: ['sever the core'],
  },
  overlord: {
    archetype: 'overlord',
    name: 'THE OVERLORD',
    subtitle: 'SIGNAL JAMMER',
    basePhrases: [
      'override lockout',
      'system breach',
      'kill the uplink',
      'silent terminal',
      'root access lost',
    ],
    chargePhrases: ['break the signal'],
  },
};

export function getBossForSector(sector: number): BossArchetype {
  const order: BossArchetype[] = ['mimic', 'scrambler', 'deadline', 'hydra', 'overlord'];
  return order[(sector - 1) % order.length];
}
