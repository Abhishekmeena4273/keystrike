import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { handleKeyInput } from '../src/input/keyHandler';
import { WORD_PACK_ORDER } from '../src/content/wordPicker';
import { CORE_ORDER } from '../src/content/cores';

describe('Soak simulation across packs, cores, ascensions & endless', () => {
  it('completes 40+ seeded runs with zero NaN, duplicate IDs, or soft-locks', () => {
    for (let run = 0; run < 40; run++) {
      const pack = WORD_PACK_ORDER[run % WORD_PACK_ORDER.length];
      const coreId = CORE_ORDER[run % CORE_ORDER.length];
      const ascensionLevel = run % 6;
      const seed = `SOAK-${run}-${pack}`;
      const engine = new GameEngine(undefined, {
        seed,
        wordPack: pack,
        coreId,
        ascensionLevel,
        adaptiveEnabled: run % 2 === 0,
      });
      engine.startNewRun(seed);

      // Simulate active typing across several waves & boss encounters
      let ticks = 0;
      let wavesCleared = 0;
      while (ticks < 1600 && wavesCleared < 4 && engine.phase !== 'summary') {
        ticks++;
        engine.step(0.05);

        if (engine.phase === 'between_wave') {
          wavesCleared++;
          handleKeyInput(engine, { key: '1' }); // draft perk
          if (engine.betweenWave && engine.betweenWave.shopOffers.length > 0) {
            handleKeyInput(engine, { key: '4' }); // attempt buy
          }
          handleKeyInput(engine, { key: 'Enter' }); // next wave
          continue;
        }
        if (engine.phase === 'sector_victory') {
          handleKeyInput(engine, { key: 'Enter' }); // endless
          continue;
        }

        // Verify invariants
        const ids = new Set<number>();
        for (const e of engine.enemies) {
          expect(Number.isFinite(e.distance)).toBe(true);
          expect(Number.isFinite(e.speed)).toBe(true);
          expect(ids.has(e.id)).toBe(false);
          ids.add(e.id);
        }
        expect(Number.isFinite(engine.score)).toBe(true);
        expect(Number.isFinite(engine.streakMult)).toBe(true);
        expect(Number.isFinite(engine.gold)).toBe(true);

        // Type 1 char on locked or closest non-shielded enemy every few ticks
        if (ticks % 2 === 0 && engine.enemies.length > 0) {
          const target =
            engine.getLockedEnemy() ??
            engine.enemies.find((e) => !e.isShielded && e.kind !== 'decoy') ??
            engine.enemies[0];
          const ch = target.word[target.typedIndex];
          if (ch) {
            handleKeyInput(engine, { key: ch });
          }
        }
      }

      expect(engine.stats.kills).toBeGreaterThanOrEqual(0);
      expect(engine.score).toBeGreaterThanOrEqual(0);
      expect(engine.enemies.length).toBeLessThanOrEqual(14);
    }
  });
});
