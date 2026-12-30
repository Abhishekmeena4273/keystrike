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
    const wpm = (this.keyTimestamps.length / 5) / (span / 60);
    return Math.max(CONFIG.minAdaptiveWpm, Math.min(CONFIG.maxAdaptiveWpm, wpm));
  }

  getRollingWpm(nowSec: number): number {
    this.prune(nowSec);
    return Math.round(Math.max(CONFIG.minAdaptiveWpm, Math.min(CONFIG.maxAdaptiveWpm, this.smoothedWpm)));
  }

  /**
   * Maps rolling WPM (or fixed curve when adaptive=false) to a smooth pace multiplier.
   * Keeps 40 WPM players exhilarated and 120 WPM players challenged.
   */
  getPaceFactor(nowSec: number, adaptiveEnabled: boolean, waveIndex: number): number {
    const waveScale = 1 + (waveIndex - 1) * 0.085;
    if (!adaptiveEnabled) {
      return waveScale;
    }
    const wpm = this.getRollingWpm(nowSec);
    // Normalize 30..130 WPM -> 0.68..1.62
    const wpmFactor = 0.68 + ((Math.min(130, Math.max(30, wpm)) - 30) / 100) * 0.94;
    return waveScale * wpmFactor;
  }

  /** Choose ideal word length tier (0..3) based on wave & adaptive WPM. */
  getTargetTier(nowSec: number, adaptiveEnabled: boolean, sector: number, waveInSector: number): number {
    const base = Math.min(3, Math.floor((sector - 1) * 0.8 + (waveInSector - 1) * 0.35));
    if (!adaptiveEnabled) return base;
    const wpm = this.getRollingWpm(nowSec);
    const wpmShift = wpm >= 100 ? 1 : wpm < 45 ? -1 : 0;
    return Math.max(0, Math.min(3, base + wpmShift));
  }
}
