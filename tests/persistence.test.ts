import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadPersistence, recordRun, getBestKey } from '../src/storage/persistence';
import type { RunSettings, RunStats } from '../src/core/types';

function makeStats(score: number): RunStats {
  return {
    seed: 'S1',
    isDaily: false,
    wordPack: 'english',
    adaptiveEnabled: true,
    score,
    levelReached: 3,
    kills: 20,
    bossesDefeated: 1,
    correctChars: 100,
    totalKeystrokes: 104,
    typos: 4,
    maxStreak: 30,
    peakMultiplier: 2.5,
    peakWpm: 72,
    biggestHit: 400,
    elapsedSec: 60,
    xpEarned: 0,
    skillPointsEarned: 0,
    wpmHistory: [50, 60],
    keyErrorCounts: { z: 2 },
    keyTotalCounts: { z: 5, a: 10 },
    maxSimultaneousBosses: 1,
  };
}

describe('persistence storage v2 & migration', () => {
  const store = new Map<string, string>();
  const orig = (globalThis as { localStorage?: Storage }).localStorage;

  beforeEach(() => {
    store.clear();
    (globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    } as Storage;
  });

  afterEach(() => {
    (globalThis as { localStorage?: Storage }).localStorage = orig;
  });

  it('falls back gracefully on corrupt JSON', () => {
    store.set('keystrike_v1', '{not valid json');
    const data = loadPersistence();
    expect(data.version).toBe(2);
    expect(data.history).toEqual([]);
  });

  it('migrates v1 saves safely preserving heatmaps and converting wave PB to level', () => {
    store.set(
      'keystrike_v1',
      JSON.stringify({
        version: 1,
        settings: { wordPack: 'scifi', adaptiveEnabled: false, soundPreset: 'thock_only' },
        bestByKey: {
          scifi__fixed: { score: 4200, wpm: 78, accuracy: 96, wave: 4, date: '2026-12-01' },
        },
        lifetimeKeyErrors: { q: 5 },
        lifetimeKeyTotals: { q: 20 },
      })
    );
    const data = loadPersistence();
    expect(data.version).toBe(2);
    expect(data.bestByKey.scifi__fixed.level).toBe(4);
    expect(data.lifetimeKeyErrors.q).toBe(5);
    expect(data.commandRanks.pulse).toBe(1);
  });

  it('records personal bests, awards XP & SP, accumulates key stats, and caps history at 10', () => {
    const settings: RunSettings = {
      wordPack: 'english',
      adaptiveEnabled: true,
      isDaily: false,
      seed: 'S1',
      soundPreset: 'thock_synth',
    };
    const data = loadPersistence();

    const first = recordRun(data, settings, makeStats(1000), 75, 96.2);
    expect(first.isNewBest).toBe(true);
    expect(first.xpEarned).toBeGreaterThan(0);
    expect(data.bestByKey[getBestKey(settings)].score).toBe(1000);

    const worse = recordRun(data, settings, makeStats(500), 55, 92.0);
    expect(worse.isNewBest).toBe(false);
    expect(data.bestByKey[getBestKey(settings)].score).toBe(1000);

    for (let i = 0; i < 12; i++) {
      recordRun(data, settings, makeStats(200 + i), 60, 95);
    }
    expect(data.history.length).toBe(10);
    expect(data.lifetimeKeyErrors.z).toBe(28);
  });
});
