import { describe, it, expect } from 'vitest';
import { DifficultyTracker } from '../src/systems/difficulty';
import { CONFIG } from '../src/core/config';

describe('DifficultyTracker adaptive WPM & pacing', () => {
  it('starts at default seed WPM and scales smoothly upward with fast clean keys', () => {
    const tracker = new DifficultyTracker();
    tracker.reset(CONFIG.defaultSeedWpm);
    expect(tracker.getRollingWpm(0)).toBe(CONFIG.defaultSeedWpm);

    // Simulate ~120 WPM (10 chars/sec = 0.1s per key)
    for (let i = 1; i <= 40; i++) {
      tracker.recordCleanKey(i * 0.1);
    }
    const fastWpm = tracker.getRollingWpm(4.0);
    expect(fastWpm).toBeGreaterThan(CONFIG.defaultSeedWpm);
    expect(fastWpm).toBeLessThanOrEqual(CONFIG.maxAdaptiveWpm);
  });

  it('uses fixed wave curve when adaptive is disabled', () => {
    const tracker = new DifficultyTracker();
    tracker.reset(120);
    const fixedW1 = tracker.getPaceFactor(0, false, 1);
    const fixedW5 = tracker.getPaceFactor(0, false, 5);
    expect(fixedW1).toBeCloseTo(1.0, 5);
    expect(fixedW5).toBeGreaterThan(fixedW1);
  });

  it('clamps target tier cleanly between 0 and 3', () => {
    const tracker = new DifficultyTracker();
    tracker.reset(30);
    expect(tracker.getTargetTier(0, true, 1, 1)).toBe(0);
    tracker.reset(140);
    expect(tracker.getTargetTier(0, true, 5, 5)).toBe(3);
  });
});
