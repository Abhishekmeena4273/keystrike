import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { handleKeyInput } from '../src/input/keyHandler';

function typeWord(engine: GameEngine, word: string): void {
  for (const ch of word) {
    handleKeyInput(engine, { key: ch });
  }
}

describe('GameEngine endless loop & bug-fix regressions', () => {
  it('releases focus when two-stage Juggernaut armor cracks so other enemies can be typed', () => {
    const engine = new GameEngine(undefined, { seed: 'JUGG-FOCUS' });
    engine.startNewRun('JUGG-FOCUS');
    engine.enemies = [
      {
        id: 1,
        kind: 'juggernaut',
        word: 'armor',
        typedIndex: 0,
        angle: 0,
        distance: 0.65,
        speed: 0.02,
        maxHp: 1,
        hp: 1,
        basePoints: 95,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        armorLayers: 1,
        spawnTime: 0,
        hitShake: 0,
      },
      {
        id: 2,
        kind: 'grunt',
        word: 'cat',
        typedIndex: 0,
        angle: Math.PI,
        distance: 0.55,
        speed: 0.03,
        maxHp: 1,
        hp: 1,
        basePoints: 20,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        spawnTime: 0,
        hitShake: 0,
      },
    ];

    let armorPopEmitted = false;
    engine.bus.on('score:pop', (p) => {
      if (p.text === 'ARMOR CRACK!') {
        armorPopEmitted = true;
        expect(p.enemyId).toBe(1);
      }
    });

    typeWord(engine, 'armor');
    expect(armorPopEmitted).toBe(true);
    expect(engine.enemies[0].armorLayers).toBe(0);
    // CRITICAL BUG FIX: lockedEnemyId must be released after stage 1 cracks!
    expect(engine.lockedEnemyId).toBeNull();

    // Typing another enemy immediately must NOT count as a typo
    const typosBefore = engine.stats.typos;
    typeWord(engine, 'cat');
    expect(engine.stats.typos).toBe(typosBefore);
    expect(engine.enemies.some((e) => e.id === 2)).toBe(false);
  });

  it('levels up continuously without pausing or entering wave shops', () => {
    const engine = new GameEngine(undefined, { seed: 'ENDLESS-LV' });
    engine.startNewRun('ENDLESS-LV');
    expect(engine.level).toBe(1);

    let guard = 0;
    while (engine.level < 2 && guard < 200) {
      guard++;
      if (engine.enemies.length === 0) {
        engine.step(0.05);
        continue;
      }
      const target = engine.getLockedEnemy() ?? engine.enemies[0];
      typeWord(engine, target.word.slice(target.typedIndex));
    }

    expect(engine.phase).toBe('playing');
    expect(engine.level).toBeGreaterThanOrEqual(2);
  });

  it('triggers core damage & invulnerability properly on enemy impact', () => {
    const engine = new GameEngine(undefined, { seed: 'CORE-HIT' });
    engine.startNewRun('CORE-HIT');
    const hpBefore = engine.coreHp;

    engine.enemies[0].distance = 0.05;
    engine.step(0.02);
    expect(engine.coreHp).toBe(hpBefore - 1);

    if (engine.enemies.length > 0) {
      engine.enemies[0].distance = 0.05;
      engine.step(0.02);
      expect(engine.coreHp).toBe(hpBefore - 1);
    }
  });

  it('supports strict case mode for code word pack when enabled', () => {
    const engine = new GameEngine(undefined, {
      seed: 'STRICT-CASE',
      wordPack: 'code',
      strictCase: true,
    });
    engine.startNewRun('STRICT-CASE');
    engine.enemies = [
      {
        id: 99,
        kind: 'grunt',
        word: 'isNaN',
        typedIndex: 0,
        angle: 0,
        distance: 0.7,
        speed: 0.02,
        maxHp: 1,
        hp: 1,
        basePoints: 20,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        spawnTime: 0,
        hitShake: 0,
      },
    ];
    handleKeyInput(engine, { key: 'i' });
    handleKeyInput(engine, { key: 's' });
    handleKeyInput(engine, { key: 'n' });
    expect(engine.stats.typos).toBe(1);
    handleKeyInput(engine, { key: 'N' });
    expect(engine.enemies[0].typedIndex).toBe(3);
  });

  it('damages core when spamming unmatched wrong keys instead of pinning enemies outside core', () => {
    const engine = new GameEngine(undefined, { seed: 'TYPO-SPAM-DEATH' });
    engine.startNewRun('TYPO-SPAM-DEATH');
    engine.enemies = [
      {
        id: 1,
        kind: 'grunt',
        word: 'alpha',
        typedIndex: 0,
        angle: 0,
        distance: 0.14,
        speed: 0.03,
        maxHp: 1,
        hp: 1,
        basePoints: 20,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        spawnTime: 0,
        hitShake: 0,
      },
    ];

    const hpBefore = engine.coreHp;
    handleKeyInput(engine, { key: 'z' });
    expect(engine.stats.typos).toBe(1);
    expect(engine.coreHp).toBe(hpBefore - 1);
  });

  it('depletes health for each enemy slammed into core by rapid typo spam (never eaten by invuln)', () => {
    const engine = new GameEngine(undefined, { seed: 'RAPID-TYPO-HP' });
    engine.startNewRun('RAPID-TYPO-HP');
    engine.enemies = [
      { id: 1, kind: 'grunt', word: 'alpha', typedIndex: 0, angle: 0, distance: 0.14, speed: 0.03, maxHp: 1, hp: 1, basePoints: 20, stunTimer: 0, flashTimer: 0, hadTypo: false, spawnTime: 0, hitShake: 0 },
      { id: 2, kind: 'grunt', word: 'beta', typedIndex: 0, angle: 2, distance: 0.15, speed: 0.03, maxHp: 1, hp: 1, basePoints: 20, stunTimer: 0, flashTimer: 0, hadTypo: false, spawnTime: 0, hitShake: 0 },
      { id: 3, kind: 'grunt', word: 'gamma', typedIndex: 0, angle: 4, distance: 0.16, speed: 0.03, maxHp: 1, hp: 1, basePoints: 20, stunTimer: 0, flashTimer: 0, hadTypo: false, spawnTime: 0, hitShake: 0 },
    ];

    expect(engine.coreHp).toBe(3);

    // Spam unmatched 'z' rapidly with zero time passing (all inside 0.5s invuln window)
    for (let i = 0; i < 20 && engine.phase === 'playing'; i++) {
      handleKeyInput(engine, { key: 'z' });
    }

    expect(engine.coreHp).toBe(0);
    expect(engine.phase).toBe('summary');
  });
});
