import { CONFIG } from '../core/config';

export class DifficultyTracker {
  private keyTimestamps: number[] = [];
  private smoothedWpm: number = CONFIG.defaultSeedWpm;

  reset(initialWpm: number = CONFIG.defaultSeedWpm): void {
    this.keyTimestamps = [];
    this.smoothedWpm = initialWpm;
  }

  recordCleanKey(nowSec: number): void {
    this.keyTimestamps.push(nowSec);
    this.prune(nowSec);
    const instant = this.computeWindowWpm(nowSec);
    if (this.keyTimestamps.length >= 4) {
      this.smoothedWpm = this.smoothedWpm * 0.85 + instant * 0.15;
    }
  }

  private prune(nowSec: number): void {
    const cutoff = nowSec - CONFIG.wpmWindowSec;
    while (this.keyTimestamps.length > 0 && this.keyTimestamps[0] < cutoff) {
      this.keyTimestamps.shift();
    }
  }

  private computeWindowWpm(nowSec: number): number {
    if (this.keyTimestamps.length < 2) return this.smoothedWpm;
    const span = Math.max(2.5, Math.min(CONFIG.wpmWindowSec, nowSec - this.keyTimestamps[0]));
    const wpm = this.keyTimestamps.length / 5 / (span / 60);
    return Math.max(CONFIG.minAdaptiveWpm, Math.min(CONFIG.maxAdaptiveWpm, wpm));
  }

  getRollingWpm(nowSec: number): number {
    this.prune(nowSec);
    return Math.round(Math.max(CONFIG.minAdaptiveWpm, Math.min(CONFIG.maxAdaptiveWpm, this.smoothedWpm)));
  }

  /**
   * Maps endless level (and optional rolling WPM) to a smooth pace multiplier.
   */
  getPaceFactor(nowSec: number, adaptiveEnabled: boolean, level: number): number {
    const levelScale = 1 + (level - 1) * 0.085;
    if (!adaptiveEnabled) {
      return levelScale;
    }
    const wpm = this.getRollingWpm(nowSec);
    const wpmFactor = 0.72 + ((Math.min(130, Math.max(30, wpm)) - 30) / 100) * 0.88;
    return levelScale * wpmFactor;
  }

  /**
   * Progressive word tier (0..4) escalating smoothly as level increases.
   */
  getTargetTier(nowSec: number, adaptiveEnabled: boolean, level: number): number {
    const base = Math.min(4, Math.floor((level - 1) / 2.2));
    if (!adaptiveEnabled) return base;
    const wpm = this.getRollingWpm(nowSec);
    const wpmShift = wpm >= 105 ? 1 : wpm < 42 ? -1 : 0;
    return Math.max(0, Math.min(4, base + wpmShift));
  }
}
