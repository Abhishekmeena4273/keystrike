import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { handleKeyInput } from '../src/input/keyHandler';

function typeWord(engine: GameEngine, word: string): void {
  for (const ch of word) {
    handleKeyInput(engine, { key: ch });
  }
}

describe('GameEngine wave & boss simulations', () => {
  it('clears wave 1, enters between_wave with draft + shop, and advances to wave 2', () => {
    const engine = new GameEngine(undefined, { seed: 'WAVE-LOOP' });
    engine.startNewRun('WAVE-LOOP');
    expect(engine.wave).toBe(1);

    let safety = 0;
    while (engine.phase === 'playing' && safety < 200) {
      safety++;
      if (engine.enemies.length === 0) {
        engine.step(0.05);
        continue;
      }
      const target = engine.getLockedEnemy() ?? engine.enemies[0];
      typeWord(engine, target.word.slice(target.typedIndex));
    }

    expect(engine.phase).toBe('between_wave');
    expect(engine.betweenWave).not.toBeNull();
    expect(engine.betweenWave!.draftCards.length).toBe(3);

    // Pick first perk and start wave 2
    handleKeyInput(engine, { key: '1' });
    expect(engine.betweenWave!.draftPicked).toBe(true);
    handleKeyInput(engine, { key: 'Enter' });

    expect(engine.phase).toBe('playing');
    expect(engine.wave).toBe(2);
    expect(engine.enemies.length).toBeGreaterThanOrEqual(2);
  });

  it('triggers core damage, invulnerability, and scar tissue stacking properly', () => {
    const engine = new GameEngine(undefined, { seed: 'CORE-HIT' });
    engine.startNewRun('CORE-HIT');
    engine.perks['scar_tissue'] = 1;
    const hpBefore = engine.coreHp;

    // Move first enemy into the core
    const e1 = engine.enemies[0];
    e1.distance = 0.05;
    engine.step(0.02);

    expect(engine.coreHp).toBe(hpBefore - 1);
    expect(engine.scarTissueStacks).toBe(1);

    // Immediate second hit should be absorbed by coreInvulnTimer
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
        goldValue: 5,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        spawnTime: 0,
        hitShake: 0,
      },
    ];
    handleKeyInput(engine, { key: 'i' });
    handleKeyInput(engine, { key: 's' });
    // Lowercase 'n' must trigger typo when strictCase is true
    handleKeyInput(engine, { key: 'n' });
    expect(engine.stats.typos).toBe(1);
    // Correct uppercase 'N' advances cleanly
    handleKeyInput(engine, { key: 'N' });
    expect(engine.enemies[0].typedIndex).toBe(3);
  });

  it('absorbs first typo per wave with Safety Latch perk', () => {
    const engine = new GameEngine(undefined, { seed: 'LATCH-TEST' });
    engine.startNewRun('LATCH-TEST');
    engine.perks['safety_latch'] = 1;
    engine.safetyLatchReady = true;
    engine.streakMult = 3.0;

    const target = engine.enemies[0];
    handleKeyInput(engine, { key: target.word[0] });
    const wrong = target.word[1] === 'z' ? 'q' : 'z';
    handleKeyInput(engine, { key: wrong });

    expect(engine.safetyLatchReady).toBe(false);
    expect(engine.streakMult).toBeGreaterThanOrEqual(3.0);
  });

  it('reaches deterministic shop offers for identical seeds', () => {
    const a = new GameEngine(undefined, { seed: 'DET-SHOP' });
    const b = new GameEngine(undefined, { seed: 'DET-SHOP' });
    a.startNewRun('DET-SHOP');
    b.startNewRun('DET-SHOP');
    a.coreHp = 2;
    b.coreHp = 2;

    const finishWave = (eng: GameEngine) => {
      let guard = 0;
      while (eng.phase === 'playing' && guard < 200) {
        guard++;
        if (eng.enemies.length === 0) {
          eng.step(0.05);
          continue;
        }
        const t = eng.getLockedEnemy() ?? eng.enemies[0];
        typeWord(eng, t.word.slice(t.typedIndex));
      }
    };
    finishWave(a);
    finishWave(b);

    expect(a.betweenWave!.shopOffers.map((o) => o.id)).toEqual(
      b.betweenWave!.shopOffers.map((o) => o.id)
    );
  });
});
