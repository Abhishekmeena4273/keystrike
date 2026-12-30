import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { handleKeyInput } from '../src/input/keyHandler';
import { getActiveSynergies } from '../src/content/synergies';
import { calculateKillScore, isPalindrome, isHomeRowHeavy, getMaxStreakMult } from '../src/systems/scoring';
import { rollShopOffers } from '../src/systems/shopSystem';
import { SeededRng } from '../src/core/rng';
import { COMMANDS } from '../src/content/commands';
import { WeaponsSystem } from '../src/systems/weaponsSystem';

describe('Phase 5 cores, synergies, perks & arsenal', () => {
  it('ensures all command keywords have unique starting letters for instant typing', () => {
    const firsts = new Set(COMMANDS.map((c) => c.keyword[0]));
    expect(firsts.size).toBe(COMMANDS.length);
  });

  it('applies starter core loadouts correctly (Architect, Overclocker, Purist)', () => {
    const arch = new GameEngine(undefined, { seed: 'C1', coreId: 'architect' });
    arch.startNewRun('C1');
    expect(arch.weapons.some((w) => w.id === 'sentry')).toBe(true);

    const oc = new GameEngine(undefined, { seed: 'C2', coreId: 'overclocker' });
    oc.startNewRun('C2');
    expect(oc.maxCoreHp).toBe(2);
    expect(oc.commands.some((c) => c.id === 'over')).toBe(true);

    const puristOffers = rollShopOffers(new SeededRng('P1'), [], [], 3, 3, false);
    expect(puristOffers.every((o) => !o.kind.startsWith('weapon'))).toBe(true);
  });

  it('activates set and duo synergies and lifts max streak cap', () => {
    const syns = getActiveSynergies(
      {
        heavy_keys: 1,
        longshot: 1,
        gold_tooth: 1,
        compound_interest: 1,
        bounty_magnet: 1,
        perfectionist: 1,
        glass_keyboard: 1,
        lucky_seven: 1,
      },
      [{ id: 'ice', level: 1, cooldownLeft: 0, usesLeftThisWave: 99 }],
      [{ id: 'coil', level: 1, counter: 0, pulseTimer: 0 }]
    );
    const ids = new Set(syns.map((s) => s.id));
    expect(ids.has('wholesale')).toBe(true);
    expect(ids.has('runaway')).toBe(true);
    expect(ids.has('railgun_words')).toBe(true);
    expect(ids.has('shatter_arc')).toBe(true);
    expect(ids.has('golden_overload')).toBe(true);
    expect(getMaxStreakMult({ perfectionist: 1, glass_keyboard: 1, lucky_seven: 1 })).toBeGreaterThan(5.0);
  });

  it('scores palindromes, home-row words, lucky seven, and zero hour accurately', () => {
    expect(isPalindrome('radar')).toBe(true);
    expect(isPalindrome('apple')).toBe(false);
    expect(isHomeRowHeavy('flash')).toBe(true);
    const res = calculateKillScore(
      {
        id: 1,
        kind: 'grunt',
        word: 'racecar', // 7-letter palindrome!
        typedIndex: 7,
        angle: 0,
        distance: 0.25,
        speed: 0.05,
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
      {
        perks: { palindrome_bounty: 1, lucky_seven: 1, zero_hour: 1 },
        gold: 0,
        streakMult: 1.0,
        coreHp: 3,
        scarTissueStacks: 0,
        overdriveTimer: 0,
        iceTimer: 0,
        iceLevel: 0,
        overdriveLevel: 0,
        commands: [],
        doubleKill: false,
      }
    );
    expect(res.perkXMults.map((m) => m.id)).toEqual(
      expect.arrayContaining(['palindrome_bounty', 'lucky_seven', 'zero_hour'])
    );
    expect(res.goldEarned).toBe(13);
  });

  it('executes /mark and /dash and /time commands properly', () => {
    const engine = new GameEngine(undefined, { seed: 'CMD-P5' });
    engine.startNewRun('CMD-P5');
    engine.commands = [
      { id: 'mark', level: 2, cooldownLeft: 0, usesLeftThisWave: 99 },
      { id: 'dash', level: 1, cooldownLeft: 0, usesLeftThisWave: 99 },
      { id: 'time', level: 1, cooldownLeft: 0, usesLeftThisWave: 99 },
    ];
    for (const ch of '/mark') handleKeyInput(engine, { key: ch });
    expect(engine.enemies.some((e) => e.kind === 'risk')).toBe(true);

    for (const ch of '/time') handleKeyInput(engine, { key: ch });
    expect(engine.timeSlowTimer).toBeGreaterThan(4.0);

    const beforeKills = engine.stats.kills;
    for (const ch of '/dash') handleKeyInput(engine, { key: ch });
    expect(engine.stats.kills).toBe(beforeKills + 1);
  });

  it('fires new auto-weapons (rail, drone, mines)', () => {
    const ws = new WeaponsSystem();
    const e1 = {
      id: 1,
      kind: 'sprinter' as const,
      word: 'fast',
      typedIndex: 0,
      angle: 0,
      distance: 0.2,
      speed: 0.08,
      maxHp: 1,
      hp: 1,
      basePoints: 20,
      goldValue: 5,
      stunTimer: 0,
      flashTimer: 0,
      hadTypo: false,
      spawnTime: 0,
      hitShake: 0,
    };
    const e2 = { ...e1, id: 2, distance: 0.5 };
    const railOut = ws.onKill([{ id: 'rail', level: 1, counter: 2, pulseTimer: 0 }], e1, [e2]);
    expect(railOut).toHaveLength(1);

    const tickOut = ws.tick(
      14.5,
      [
        { id: 'drone', level: 1, counter: 0, pulseTimer: 0 },
        { id: 'mines', level: 1, counter: 0, pulseTimer: 0 },
      ],
      [e1],
      60
    );
    expect(tickOut).toHaveLength(2);
  });
});
