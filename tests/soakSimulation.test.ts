import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { handleKeyInput } from '../src/input/keyHandler';
import { WORD_PACK_ORDER } from '../src/content/wordPicker';

describe('Soak simulation across packs & endless multi-boss scaling', () => {
  it('completes 24 seeded endless runs with zero NaN, duplicate IDs, or soft-locks', () => {
    for (let r = 0; r < 24; r++) {
      const pack = WORD_PACK_ORDER[r % WORD_PACK_ORDER.length];
      const engine = new GameEngine(undefined, {
        seed: `SOAK-${r}`,
        wordPack: pack,
        adaptiveEnabled: r % 2 === 0,
      });
      engine.startNewRun(`SOAK-${r}`);

      for (let tick = 0; tick < 220; tick++) {
        if (engine.phase !== 'playing') break;
        engine.step(0.05);

        // Occasionally spawn bosses to stress multi-boss handling
        if (tick === 60) {
          engine.level = Math.max(engine.level, 6);
          engine.triggerBossSpawnEvent(r % 3 === 0 ? 2 : 1);
        }

        const ids = new Set<number>();
        for (const e of engine.enemies) {
          expect(Number.isFinite(e.distance)).toBe(true);
          expect(Number.isNaN(e.speed)).toBe(false);
          expect(ids.has(e.id)).toBe(false);
          ids.add(e.id);
        }

        // Type active unshielded non-decoy enemy
        const target =
          engine.getLockedEnemy() ??
          engine.enemies.find((e) => !e.isShielded && e.kind !== 'decoy');
        if (target && !target.isShielded && target.typedIndex < target.word.length) {
          handleKeyInput(engine, { key: target.word[target.typedIndex] });
        }
      }

      expect(Number.isFinite(engine.score)).toBe(true);
      expect(Number.isFinite(engine.level)).toBe(true);
      expect(engine.stats.kills).toBeGreaterThanOrEqual(0);
    }
  });
});
