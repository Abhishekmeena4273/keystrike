import { describe, it, expect } from 'vitest';
import { DifficultyTracker } from '../src/systems/difficulty';
import { CONFIG } from '../src/core/config';

describe('DifficultyTracker adaptive WPM & endless scaling', () => {
  it('starts at default seed WPM and scales smoothly upward with fast clean keys', () => {
    const tracker = new DifficultyTracker();
    tracker.reset(CONFIG.defaultSeedWpm);
    expect(tracker.getRollingWpm(0)).toBe(CONFIG.defaultSeedWpm);

    for (let i = 1; i <= 40; i++) {
      tracker.recordCleanKey(i * 0.1);
    }
    const fastWpm = tracker.getRollingWpm(4.0);
    expect(fastWpm).toBeGreaterThan(CONFIG.defaultSeedWpm);
    expect(fastWpm).toBeLessThanOrEqual(CONFIG.maxAdaptiveWpm);
  });

  it('uses fixed level curve when adaptive is disabled', () => {
    const tracker = new DifficultyTracker();
    tracker.reset(120);
    const fixedL1 = tracker.getPaceFactor(0, false, 1);
    const fixedL8 = tracker.getPaceFactor(0, false, 8);
    expect(fixedL1).toBeCloseTo(1.0, 5);
    expect(fixedL8).toBeGreaterThan(fixedL1);
  });

  it('clamps target tier cleanly between 0 and 4 across endless levels', () => {
    const tracker = new DifficultyTracker();
    tracker.reset(30);
    expect(tracker.getTargetTier(0, true, 1)).toBe(0);
    tracker.reset(140);
    expect(tracker.getTargetTier(0, true, 14)).toBe(4);
  });
});
