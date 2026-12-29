import { describe, it, expect } from 'vitest';
import { SeededRng } from '../src/core/rng';
import { buildBetweenWave, rerollShop } from '../src/systems/shopSystem';

describe('shopSystem draft & reroll logic', () => {
  it('offers 3 unique perk draft cards and respects Reroll Addict free first reroll', () => {
    const rng = new SeededRng('SHOP-1');
    const bw = buildBetweenWave({
      rng,
      sector: 1,
      wave: 1,
      gold: 100,
      perks: { reroll_addict: 1, compound_interest: 1 },
      commands: [{ id: 'nova', level: 1, cooldownLeft: 0, usesLeftThisWave: 99 }],
      weapons: [],
      coreHp: 2,
      maxCoreHp: 3,
    });

    expect(bw.draftCards.length).toBe(3);
    const ids = new Set(bw.draftCards.map((c) => c.perk.id));
    expect(ids.size).toBe(3);
    expect(bw.rerollCost).toBe(0);
    expect(bw.interestEarned).toBe(15);
    expect(bw.shopOffers.some((o) => o.kind === 'repair')).toBe(true);

    const afterReroll = rerollShop(
      bw,
      rng,
      [{ id: 'nova', level: 1, cooldownLeft: 0, usesLeftThisWave: 99 }],
      [],
      2,
      3
    );
    expect(afterReroll.rerollsUsed).toBe(1);
    expect(afterReroll.rerollCost).toBe(25);
  });
});
