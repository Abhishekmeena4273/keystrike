import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { handleKeyInput } from '../src/input/keyHandler';
import { CONFIG } from '../src/core/config';

describe('Seamless random & multi-boss spawning and threat', () => {
  it('strictly enforces the 60s no-spawn grace period at run start', () => {
    const engine = new GameEngine(undefined, { seed: 'BOSS-GRACE' });
    engine.startNewRun('BOSS-GRACE');

    // Keep player alive while simulating 58 seconds
    for (let i = 0; i < 58 * 20; i++) {
      engine.coreHp = 3;
      engine.step(0.05);
    }
    expect(engine.enemies.some((e) => e.kind === 'boss')).toBe(false);
    expect(engine.bossCooldownTimer).toBeGreaterThan(0);
  });

  it('spawns bosses seamlessly after 60s and progresses into multi-bosses at higher levels', () => {
    const engine = new GameEngine(undefined, { seed: 'BOSS-MULTI' });
    engine.startNewRun('BOSS-MULTI');
    engine.level = 12;

    const spawned = engine.triggerBossSpawnEvent(2);
    expect(spawned).toHaveLength(2);
    expect(engine.enemies.filter((e) => e.kind === 'boss')).toHaveLength(2);
    // Bosses spawn at distinct angles at the outer ring seamlessly
    expect(spawned[0].distance).toBeCloseTo(CONFIG.spawnDistance, 2);
    expect(spawned[0].angle).not.toBeCloseTo(spawned[1].angle, 2);
    expect(engine.bossCooldownTimer).toBe(CONFIG.bossNoSpawnSec);
    expect(engine.stats.maxSimultaneousBosses).toBeGreaterThanOrEqual(2);
  });

  it('makes bosses genuinely advance toward the core and deal damage instead of parking at 0.52', () => {
    const engine = new GameEngine(undefined, { seed: 'BOSS-THREAT' });
    engine.startNewRun('BOSS-THREAT');
    engine.enemies = [];
    const [boss] = engine.triggerBossSpawnEvent(1);
    engine.enemies = [boss];
    boss.isShielded = false;
    boss.distance = 0.2;
    boss.speed = 0.25;
    boss.bossArchetype = 'hydra';

    const hpBefore = engine.coreHp;
    engine.step(0.05);
    engine.step(0.05);
    engine.step(0.05);
    engine.step(0.05);
    engine.step(0.05);
    engine.step(0.05);
    engine.step(0.05);
    engine.step(0.05);
    engine.step(0.05);

    expect(engine.coreHp).toBeLessThan(hpBefore);
    expect(boss.distance).toBeGreaterThanOrEqual(CONFIG.bossCoreReboundDistance - 0.05);
  });

  it('locks Mimic boss behind its own shield minions until all of them are defeated', () => {
    const engine = new GameEngine(undefined, { seed: 'MIMIC-SHIELD' });
    engine.startNewRun('MIMIC-SHIELD');
    engine.enemies = [
      {
        id: 10,
        kind: 'boss',
        word: 'break',
        typedIndex: 0,
        angle: 0,
        distance: 0.7,
        speed: 0.01,
        maxHp: 3,
        hp: 3,
        basePoints: 300,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        bossArchetype: 'mimic',
        bossName: 'THE MIMIC',
        isShielded: true,
        spawnTime: 0,
        hitShake: 0,
      },
      {
        id: 11,
        kind: 'grunt',
        word: 'go',
        typedIndex: 0,
        angle: 1,
        distance: 0.6,
        speed: 0.02,
        maxHp: 1,
        hp: 1,
        basePoints: 20,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        isShieldMinion: true,
        shieldOwnerId: 10,
        spawnTime: 0,
        hitShake: 0,
      },
    ];

    // Boss cannot be targeted while shielded
    handleKeyInput(engine, { key: 'b' });
    expect(engine.lockedEnemyId).toBeNull();

    // Clear minion -> shield breaks immediately!
    handleKeyInput(engine, { key: 'g' });
    handleKeyInput(engine, { key: 'o' });
    expect(engine.enemies.find((e) => e.id === 10)?.isShielded).toBe(false);
  });

  it('releases focus after a boss phase break so closer enemies can be typed without typos', () => {
    const engine = new GameEngine(undefined, { seed: 'BOSS-UNFOCUS' });
    engine.startNewRun('BOSS-UNFOCUS');
    engine.enemies = [
      {
        id: 20,
        kind: 'boss',
        word: 'first',
        typedIndex: 0,
        angle: -Math.PI / 2,
        distance: 0.72,
        speed: 0.01,
        maxHp: 3,
        hp: 3,
        basePoints: 300,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        bossArchetype: 'hydra',
        bossName: 'THE HYDRA',
        bossPhases: ['first', 'second', 'third'],
        bossPhaseIndex: 0,
        spawnTime: 0,
        hitShake: 0,
      },
      {
        id: 21,
        kind: 'sprinter',
        word: 'near',
        typedIndex: 0,
        angle: 0,
        distance: 0.35,
        speed: 0.05,
        maxHp: 1,
        hp: 1,
        basePoints: 35,
        stunTimer: 0,
        flashTimer: 0,
        hadTypo: false,
        spawnTime: 0,
        hitShake: 0,
      },
    ];

    for (const ch of 'first') handleKeyInput(engine, { key: ch });
    expect(engine.enemies.find((e) => e.id === 20)?.hp).toBe(2);
    expect(engine.lockedEnemyId).toBeNull();

    const typosBefore = engine.stats.typos;
    for (const ch of 'near') handleKeyInput(engine, { key: ch });
    expect(engine.stats.typos).toBe(typosBefore);
    expect(engine.enemies.some((e) => e.id === 21)).toBe(false);
  });
});
