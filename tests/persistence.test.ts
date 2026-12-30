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
    sector: 1,
    wave: 3,
    kills: 20,
    correctChars: 100,
    totalKeystrokes: 104,
    typos: 4,
    maxStreak: 30,
    peakMultiplier: 2.5,
    biggestHit: 400,
    elapsedSec: 60,
    wpmHistory: [50, 60],
    keyErrorCounts: { z: 2 },
    keyTotalCounts: { z: 5, a: 10 },
    victory: false,
  };
}

describe('persistence storage', () => {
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
    expect(data.version).toBe(1);
    expect(data.history).toEqual([]);
  });

  it('records personal bests, accumulates lifetime key stats, and caps history at 10', () => {
    const settings: RunSettings = {
      wordPack: 'english',
      adaptiveEnabled: true,
      isDaily: false,
      seed: 'S1',
      soundPreset: 'thock_synth',
    };
    const data = loadPersistence();

    const first = recordRun(data, settings, makeStats(1000), 65, 96.2);
    expect(first.isNewBest).toBe(true);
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
