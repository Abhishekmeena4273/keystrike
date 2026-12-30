import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/core/engine';
import { rollBossPacts, BOSS_PACTS } from '../src/content/pacts';
import { SeededRng } from '../src/core/rng';
import { THEMES } from '../src/render/themes';

describe('Phase 11 boss pacts, synergy announcements & themes', () => {
  it('filters blood_bargain out when maxCoreHp is 1', () => {
    const rng = new SeededRng('PACT-1');
    const pacts = rollBossPacts(rng, 1);
    expect(pacts).toHaveLength(2);
    expect(pacts.some((p) => p.id === 'blood_bargain')).toBe(false);
    expect(BOSS_PACTS.length).toBeGreaterThanOrEqual(4);
  });

  it('applies blood_bargain and golden_greed pacts properly in between_wave', () => {
    const engine = new GameEngine(undefined, { seed: 'PACT-RUN' });
    engine.startNewRun('PACT-RUN');
    engine.phase = 'between_wave';
    engine.betweenWave = {
      draftCards: [],
      draftPicked: false,
      shopOffers: [],
      rerollCost: 15,
      rerollsUsed: 0,
      interestEarned: 0,
      waveGoldBonus: 20,
      waveLabel: 'BOSS CLEARED',
      bossPacts: [
        { id: 'blood_bargain', name: 'BLOOD BARGAIN', boon: 'x1.5', curse: '-1 HP', color: '#f43f5e', taken: false },
        { id: 'golden_greed', name: 'GOLDEN GREED', boon: '+110g', curse: '+10% spd', color: '#f59e0b', taken: false },
      ],
    };

    const goldBefore = engine.gold;
    const hpBefore = engine.maxCoreHp;
    engine.takeBossPact(0);
    engine.takeBossPact(1);

    expect(engine.maxCoreHp).toBe(hpBefore - 1);
    expect(engine.gold).toBe(goldBefore + 110);
    expect(engine.activePacts).toEqual(['blood_bargain', 'golden_greed']);
  });

  it('provides valid CSS variables across all 5 visual themes', () => {
    expect(THEMES.length).toBe(5);
    for (const t of THEMES) {
      expect(t.vars['--bg']).toMatch(/^#/);
      expect(t.vars['--text']).toMatch(/^#/);
      expect(t.vars['--green']).toMatch(/^#/);
    }
  });
});
