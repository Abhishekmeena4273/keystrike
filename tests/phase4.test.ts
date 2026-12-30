import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { handleKeyInput } from '../src/input/keyHandler';
import { rollWaveMutator } from '../src/content/mutators';
import { SeededRng } from '../src/core/rng';
import { getBossForSector } from '../src/content/bosses';

function typeWord(engine: GameEngine, w: string): void {
  for (const ch of w) handleKeyInput(engine, { key: ch });
}

describe('Phase 4 enemies, bosses & mutators', () => {
  it('splits a splitter enemy into two sparks on kill', () => {
    const engine = new GameEngine(undefined, { seed: 'SPLIT-TEST' });
    engine.startNewRun('SPLIT-TEST');
    engine.enemies = [
      {
        id: 1,
        kind: 'splitter',
        word: 'split',
        typedIndex: 0,
        angle: 0,
        distance: 0.6,
        speed: 0.04,
        maxHp: 1,
        hp: 1,
        basePoints: 40,
        goldValue: 8,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        spawnTime: 0,
        hitShake: 0,
      },
    ];
    typeWord(engine, 'split');
    expect(engine.enemies.length).toBe(2);
    expect(engine.enemies.every((e) => e.isSpark)).toBe(true);
  });

  it('triggers AoE knockback & stun when killing a bomber', () => {
    const engine = new GameEngine(undefined, { seed: 'BOMB-TEST' });
    engine.startNewRun('BOMB-TEST');
    engine.enemies = [
      {
        id: 1,
        kind: 'bomber',
        word: 'boom',
        typedIndex: 0,
        angle: 0,
        distance: 0.5,
        speed: 0.04,
        maxHp: 1,
        hp: 1,
        basePoints: 55,
        goldValue: 10,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        spawnTime: 0,
        hitShake: 0,
      },
      {
        id: 2,
        kind: 'grunt',
        word: 'apple',
        typedIndex: 0,
        angle: 1,
        distance: 0.35,
        speed: 0.04,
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
    typeWord(engine, 'boom');
    const survivor = engine.enemies.find((e) => e.id === 2)!;
    expect(survivor.distance).toBeGreaterThan(0.5);
    expect(survivor.stunTimer).toBeGreaterThan(1.0);
  });

  it('requires cracking juggernaut armor before kill', () => {
    const engine = new GameEngine(undefined, { seed: 'JUGG-TEST' });
    engine.startNewRun('JUGG-TEST');
    engine.enemies = [
      {
        id: 1,
        kind: 'juggernaut',
        word: 'armor',
        typedIndex: 0,
        angle: 0,
        distance: 0.6,
        speed: 0.02,
        maxHp: 1,
        hp: 1,
        basePoints: 95,
        goldValue: 22,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        armorLayers: 1,
        spawnTime: 0,
        hitShake: 0,
      },
    ];
    typeWord(engine, 'armor');
    expect(engine.enemies).toHaveLength(1);
    expect(engine.enemies[0].armorLayers).toBe(0);
    typeWord(engine, engine.enemies[0].word);
    expect(engine.stats.kills).toBe(1);
  });

  it('slows command cooldown recovery while a siphon is alive', () => {
    const engine = new GameEngine(undefined, { seed: 'SIPHON-TEST' });
    engine.startNewRun('SIPHON-TEST');
    engine.enemies = [
      {
        id: 1,
        kind: 'siphon',
        word: 'drain',
        typedIndex: 0,
        angle: 0,
        distance: 0.7,
        speed: 0.01,
        maxHp: 1,
        hp: 1,
        basePoints: 60,
        goldValue: 14,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        spawnTime: 0,
        hitShake: 0,
      },
    ];
    engine.commands[0].cooldownLeft = 10;
    engine.step(0.05);
    expect(engine.commands[0].cooldownLeft).toBeCloseTo(9.975, 2);
  });

  it('rotates through all 5 bosses and rolls mutators appropriately', () => {
    expect([1, 2, 3, 4, 5].map(getBossForSector)).toEqual([
      'mimic',
      'scrambler',
      'deadline',
      'hydra',
      'overlord',
    ]);
    const rng = new SeededRng('MUT');
    expect(rollWaveMutator(rng, 1, 1)).toBeNull();
    expect(rollWaveMutator(rng, 1, 3)).toBe('gold_rush');
    expect(rollWaveMutator(rng, 2, 5)).toBeNull();
    expect(rollWaveMutator(rng, 2, 2)).not.toBeNull();
  });
});
