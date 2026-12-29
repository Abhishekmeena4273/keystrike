import { describe, it, expect } from 'vitest';
import {
  calculateKillScore,
  getTypoMultFactor,
  countVowels,
  hasRareLetter,
} from '../src/systems/scoring';
import type { Enemy } from '../src/core/types';

function makeEnemy(overrides: Partial<Enemy> = {}): Enemy {
  return {
    id: 1,
    kind: 'grunt',
    word: 'quartz',
    typedIndex: 6,
    angle: 0,
    distance: 0.5,
    speed: 0.05,
    maxHp: 1,
    hp: 1,
    basePoints: 20,
    goldValue: 5,
    stunTimer: 0,
    flashTimer: 0,
    hadTypo: false,
    spawnTime: 0,
    hitShake: 0,
    ...overrides,
  };
}

describe('Balatro-style scoring pipeline', () => {
  it('computes base + flat chips * streak * xMult * wordTypeBonus accurately', () => {
    const enemy = makeEnemy({ word: 'apple', basePoints: 20, hadTypo: false });
    const res = calculateKillScore(enemy, {
      perks: { heavy_keys: 2, perfectionist: 1 },
      gold: 0,
      streakMult: 2.0,
      coreHp: 3,
      scarTissueStacks: 0,
      overdriveTimer: 0,
      iceTimer: 0,
      iceLevel: 0,
      overdriveLevel: 0,
      commands: [],
      doubleKill: false,
    });
    // base = 20 + 5*15 = 95, flatChips = 40 -> 135 * 2.0 * 1.5 (perf) * 1.5 (clean) = 607.5 -> 608
    expect(res.basePoints).toBe(95);
    expect(res.flatChips).toBe(40);
    expect(res.total).toBe(608);
  });

  it('stacks rare letter bounty & gold bonus on risk words', () => {
    const enemy = makeEnemy({ kind: 'risk', word: 'quartz', goldValue: 28 });
    expect(hasRareLetter(enemy.word)).toBe(true);
    expect(countVowels(enemy.word)).toBe(2);
    const res = calculateKillScore(enemy, {
      perks: { rare_letter_bounty: 1, bounty_magnet: 1, glass_keyboard: 1 },
      gold: 0,
      streakMult: 1.0,
      coreHp: 3,
      scarTissueStacks: 0,
      overdriveTimer: 0,
      iceTimer: 0,
      iceLevel: 0,
      overdriveLevel: 0,
      commands: [],
      doubleKill: false,
    });
    // base = 20 + 90 = 110; xMult = 2.0 * 1.8 = 3.6; risk wordType = 2.5 -> 110 * 3.6 * 2.5 = 990
    expect(res.total).toBe(990);
    expect(res.goldEarned).toBe(28 + 10 + 12);
  });

  it('softens typo mult cut with Second Wind perk', () => {
    expect(getTypoMultFactor({})).toBe(0.5);
    expect(getTypoMultFactor({ second_wind: 1 })).toBe(0.7);
  });
});
