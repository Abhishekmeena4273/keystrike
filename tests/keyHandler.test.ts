import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { handleKeyInput } from '../src/input/keyHandler';

describe('keyHandler, Spacebar protection & hardcore typo risk', () => {
  it('locks onto matched enemy, never steals target, and preserves progress on hardcore typo', () => {
    const engine = new GameEngine(undefined, { seed: 'INPUT-TEST' });
    engine.startNewRun('INPUT-TEST');
    expect(engine.phase).toBe('playing');
    expect(engine.enemies.length).toBeGreaterThanOrEqual(2);

    const target = engine.enemies[0];
    const firstChar = target.word[0];
    const secondChar = target.word[1];

    handleKeyInput(engine, { key: firstChar });
    expect(engine.lockedEnemyId).toBe(target.id);
    expect(target.typedIndex).toBe(1);

    engine.streakMult = 4.0;
    const oldDist = target.distance;

    const wrongChar = secondChar === 'z' ? 'q' : 'z';
    handleKeyInput(engine, { key: wrongChar });

    expect(engine.lockedEnemyId).toBe(target.id);
    expect(target.typedIndex).toBe(1);
    expect(engine.streakMult).toBe(2.0);
    expect(target.distance).toBeLessThan(oldDist);
    expect(engine.stats.typos).toBe(1);
  });

  it('removes Space shortcut for command mode and ignores stray Space between words', () => {
    const engine = new GameEngine(undefined, { seed: 'SPACE-TEST' });
    engine.startNewRun('SPACE-TEST');
    expect(engine.lockedEnemyId).toBeNull();

    // Pressing Space unlocked must NOT enter command mode and must NOT count as a typo
    handleKeyInput(engine, { key: ' ' });
    expect(engine.commandMode).toBe(false);
    expect(engine.stats.typos).toBe(0);

    // Pressing Space on title screen must NOT start the game
    engine.returnToTitle();
    handleKeyInput(engine, { key: ' ' });
    expect(engine.phase).toBe('title');
  });

  it('still accepts Space inside multi-word phrases', () => {
    const engine = new GameEngine(undefined, { seed: 'PHRASE-SPACE' });
    engine.startNewRun('PHRASE-SPACE');
    engine.enemies = [
      {
        id: 77,
        kind: 'boss',
        word: 'a b',
        typedIndex: 0,
        angle: 0,
        distance: 0.7,
        speed: 0.01,
        maxHp: 1,
        hp: 1,
        basePoints: 200,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        bossArchetype: 'deadline',
        bossName: 'TEST',
        spawnTime: 0,
        hitShake: 0,
      },
    ];
    handleKeyInput(engine, { key: 'a' });
    handleKeyInput(engine, { key: ' ' });
    expect(engine.enemies[0].typedIndex).toBe(2);
    expect(engine.stats.typos).toBe(0);
  });

  it('enters command mode via "/" mid-word without losing locked progress and auto-fires /pulse', () => {
    const engine = new GameEngine(undefined, { seed: 'CMD-TEST' });
    engine.startNewRun('CMD-TEST');
    const target = engine.enemies[0];

    handleKeyInput(engine, { key: target.word[0] });
    expect(engine.lockedEnemyId).toBe(target.id);

    handleKeyInput(engine, { key: '/' });
    expect(engine.commandMode).toBe(true);
    expect(engine.lockedEnemyId).toBe(target.id);

    const pulse = engine.commands.find((c) => c.id === 'pulse')!;
    expect(pulse.cooldownLeft).toBe(0);

    for (const ch of 'pulse') {
      handleKeyInput(engine, { key: ch });
    }
    expect(engine.commandMode).toBe(false);
    expect(pulse.cooldownLeft).toBeGreaterThan(0);
  });

  it('handles Tab+Enter instant restart and cancels cleanly on other keys', () => {
    const engine = new GameEngine(undefined, { seed: 'RESTART-TEST' });
    engine.startNewRun('RESTART-TEST');
    engine.score = 9999;

    handleKeyInput(engine, { key: 'Tab' });
    expect(engine.restartArmed).toBe(true);

    handleKeyInput(engine, { key: 'a' });
    expect(engine.restartArmed).toBe(false);
    expect(engine.score).toBe(9999);

    handleKeyInput(engine, { key: 'Tab' });
    handleKeyInput(engine, { key: 'Enter' });
    expect(engine.restartArmed).toBe(false);
    expect(engine.score).toBe(0);
    expect(engine.phase).toBe('playing');
  });
});
