import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { handleKeyInput } from '../src/input/keyHandler';

describe('keyHandler & hardcore typo risk mechanics', () => {
  it('locks onto matched enemy, never steals target, and preserves progress on hardcore typo', () => {
    const engine = new GameEngine(undefined, { seed: 'INPUT-TEST' });
    engine.startNewRun('INPUT-TEST');
    expect(engine.phase).toBe('playing');
    expect(engine.enemies.length).toBeGreaterThanOrEqual(2);

    const target = engine.enemies[0];
    const firstChar = target.word[0];
    const secondChar = target.word[1];

    // Type first char -> locks target
    handleKeyInput(engine, { key: firstChar });
    expect(engine.lockedEnemyId).toBe(target.id);
    expect(target.typedIndex).toBe(1);

    // Boost streak so typo halving is observable
    engine.streakMult = 4.0;
    const oldDist = target.distance;

    // Wrong key -> hardcore typo! Keeps typedIndex, halves mult, surges enemy forward
    const wrongChar = secondChar === 'z' ? 'q' : 'z';
    handleKeyInput(engine, { key: wrongChar });

    expect(engine.lockedEnemyId).toBe(target.id);
    expect(target.typedIndex).toBe(1); // Progress preserved!
    expect(engine.streakMult).toBe(2.0); // Halved!
    expect(target.distance).toBeLessThan(oldDist); // Surged forward!
    expect(engine.stats.typos).toBe(1);
  });

  it('enters command mode via "/" mid-word without losing locked progress and auto-fires /nova', () => {
    const engine = new GameEngine(undefined, { seed: 'CMD-TEST' });
    engine.startNewRun('CMD-TEST');
    const target = engine.enemies[0];

    handleKeyInput(engine, { key: target.word[0] });
    expect(engine.lockedEnemyId).toBe(target.id);

    handleKeyInput(engine, { key: '/' });
    expect(engine.commandMode).toBe(true);
    expect(engine.lockedEnemyId).toBe(target.id); // Still locked!

    const nova = engine.commands.find((c) => c.id === 'nova')!;
    expect(nova.cooldownLeft).toBe(0);

    for (const ch of 'nova') {
      handleKeyInput(engine, { key: ch });
    }
    // /nova auto-fired on exact unique match and exited command mode!
    expect(engine.commandMode).toBe(false);
    expect(nova.cooldownLeft).toBeGreaterThan(0);
  });

  it('keeps full word length when casting /nova (never shortens words)', () => {
    const engine = new GameEngine(undefined, { seed: 'FULL-WORD-TEST' });
    engine.startNewRun('FULL-WORD-TEST');
    const before = engine.enemies.map((e) => ({ id: e.id, word: e.word, typedIndex: e.typedIndex }));

    handleKeyInput(engine, { key: '/' });
    for (const ch of 'nova') handleKeyInput(engine, { key: ch });

    for (const b of before) {
      const after = engine.enemies.find((e) => e.id === b.id);
      if (after) {
        expect(after.word).toBe(b.word);
        expect(after.typedIndex).toBe(b.typedIndex);
        expect(after.stunTimer).toBeGreaterThan(0);
      }
    }
  });

  it('locks onto the next untyped letter if a word is unlocked mid-way', () => {
    const engine = new GameEngine(undefined, { seed: 'CLIP-LOCK-TEST' });
    engine.startNewRun('CLIP-LOCK-TEST');
    const target = engine.enemies[0];
    // Simulate /nova or auto-weapon clipping the first letter while unlocked
    target.typedIndex = 1;
    engine.lockedEnemyId = null;

    const nextUntyped = target.word[1];
    handleKeyInput(engine, { key: nextUntyped });

    expect(engine.lockedEnemyId).toBe(target.id);
    expect(target.typedIndex).toBe(2);
    expect(engine.stats.typos).toBe(0);
  });

  it('handles Tab+Enter instant restart and cancels cleanly on other keys', () => {
    const engine = new GameEngine(undefined, { seed: 'RESTART-TEST' });
    engine.startNewRun('RESTART-TEST');
    engine.score = 9999;

    handleKeyInput(engine, { key: 'Tab' });
    expect(engine.restartArmed).toBe(true);

    // Non-Enter cancels arm
    handleKeyInput(engine, { key: 'a' });
    expect(engine.restartArmed).toBe(false);
    expect(engine.score).toBe(9999);

    // Tab + Enter restarts immediately
    handleKeyInput(engine, { key: 'Tab' });
    handleKeyInput(engine, { key: 'Enter' });
    expect(engine.restartArmed).toBe(false);
    expect(engine.score).toBe(0);
    expect(engine.phase).toBe('playing');
  });
});
