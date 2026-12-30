import { describe, it, expect } from 'vitest';
import { evaluateNewAchievements, ACHIEVEMENTS } from '../src/content/achievements';
import { getAscensionDef } from '../src/content/ascensions';
import { getWeakKeys, loadPersistence } from '../src/storage/persistence';

describe('Phase 7 achievements, ascensions & weak keys', () => {
  it('unlocks achievements accurately without duplicates', () => {
    const unlocked = new Set<string>(['first_blood']);
    const fresh = evaluateNewAchievements(
      unlocked,
      {
        seed: 'A1',
        isDaily: true,
        wordPack: 'english',
        adaptiveEnabled: false,
        score: 55000,
        sector: 3,
        wave: 15,
        kills: 105,
        correctChars: 500,
        totalKeystrokes: 500,
        typos: 0,
        maxStreak: 130,
        peakMultiplier: 5.5,
        biggestHit: 2500,
        elapsedSec: 200,
        wpmHistory: [90, 105],
        keyErrorCounts: {},
        keyTotalCounts: {},
        victory: true,
      },
      108,
      100,
      3
    );
    expect(fresh).not.toContain('first_blood');
    expect(fresh).toEqual(
      expect.arrayContaining([
        'sector_3',
        'wpm_100',
        'zero_typos',
        'score_50k',
        'big_hit_2k',
        'streak_120',
        'mult_5',
        'kills_100',
        'daily_3',
      ])
    );
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(18);
  });

  it('scales ascension heat definitions cleanly', () => {
    const h0 = getAscensionDef(0);
    const h5 = getAscensionDef(5);
    expect(h5.enemySpeedMult).toBeGreaterThan(h0.enemySpeedMult);
    expect(h5.scoreMult).toBeGreaterThan(h0.scoreMult);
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
