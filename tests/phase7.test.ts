import { describe, it, expect } from 'vitest';
import { evaluateNewAchievements, ACHIEVEMENTS } from '../src/content/achievements';
import { getWeakKeys, loadPersistence } from '../src/storage/persistence';

describe('Phase 7 achievements & weak keys', () => {
  it('unlocks endless achievements accurately without duplicates', () => {
    const unlocked = new Set<string>(['first_blood']);
    const fresh = evaluateNewAchievements(
      unlocked,
      {
        seed: 'A1',
        isDaily: true,
        wordPack: 'english',
        adaptiveEnabled: false,
        score: 55000,
        levelReached: 12,
        kills: 105,
        bossesDefeated: 2,
        correctChars: 500,
        totalKeystrokes: 500,
        typos: 0,
        maxStreak: 130,
        peakMultiplier: 5.0,
        peakWpm: 108,
        biggestHit: 2500,
        elapsedSec: 200,
        xpEarned: 300,
        skillPointsEarned: 1,
        wpmHistory: [90, 105],
        keyErrorCounts: {},
        keyTotalCounts: {},
        maxSimultaneousBosses: 2,
      },
      108,
      100,
      3
    );
    expect(fresh).not.toContain('first_blood');
    expect(fresh).toEqual(
      expect.arrayContaining([
        'level_5',
        'level_10',
        'boss_1',
        'multi_boss',
        'wpm_100',
        'zero_typos',
        'score_50k',
        'big_hit_2k',
        'streak_120',
        'mult_5',
        'daily_3',
      ])
    );
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(18);
  });

  it('extracts worst weak keys from lifetime stats', () => {
    const data = loadPersistence();
    data.lifetimeKeyErrors = { z: 8, q: 5, a: 1 };
    data.lifetimeKeyTotals = { z: 20, q: 12, a: 200 };
    const weak = getWeakKeys(data, 2);
    expect(weak[0]).toBe('z');
    expect(weak).toHaveLength(2);
  });
});
