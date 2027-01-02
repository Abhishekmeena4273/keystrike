import { describe, it, expect } from 'vitest';
import { calculateKillScore } from '../src/systems/scoring';
import type { Enemy } from '../src/core/types';

function makeEnemy(partial: Partial<Enemy>): Enemy {
  return {
    id: 1,
    kind: 'grunt',
    word: 'strike',
    typedIndex: 0,
    angle: 0,
    distance: 0.5,
    speed: 0.04,
    maxHp: 1,
    hp: 1,
    basePoints: 20,
    stunTimer: 0,
    flashTimer: 0,
    hadTypo: false,
    spawnTime: 0,
    hitShake: 0,
    ...partial,
  };
}

describe('calculateKillScore (pure typing-speed pipeline)', () => {
  it('rewards clean words, streak multiplier, and level progression', () => {
    const e = makeEnemy({ word: 'hello', hadTypo: false });
    const l1 = calculateKillScore(e, {
      streakMult: 2.0,
      level: 1,
      overdriveTimer: 0,
      overdriveLevel: 0,
      iceTimer: 0,
      iceLevel: 0,
    });
    const l6 = calculateKillScore(e, {
      streakMult: 2.0,
      level: 6,
      overdriveTimer: 0,
      overdriveLevel: 0,
      iceTimer: 0,
      iceLevel: 0,
    });
    expect(l1.wordTypeBonus).toBe(1.5);
    expect(l6.total).toBeGreaterThan(l1.total);
  });

  it('applies /over and /ice Lv2+ command multipliers', () => {
    const e = makeEnemy({ kind: 'risk', word: 'quartz' });
    const res = calculateKillScore(e, {
      streakMult: 3.0,
      level: 2,
      overdriveTimer: 5,
      overdriveLevel: 3,
      iceTimer: 3,
      iceLevel: 2,
    });
    expect(res.wordTypeBonus).toBe(2.5);
    expect(res.commandMult).toBeCloseTo(2.5 * 1.3, 2);
  });
});
