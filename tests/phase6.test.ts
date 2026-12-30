import { describe, it, expect } from 'vitest';
import { WordPicker, WORD_PACKS, WORD_PACK_ORDER } from '../src/content/wordPicker';
import { SeededRng } from '../src/core/rng';

describe('Phase 6 word packs, weak-key drill & custom pack', () => {
  it('ensures every static word pack has clean typable ASCII entries and decent pool size', () => {
    for (const id of WORD_PACK_ORDER) {
      const pack = WORD_PACKS[id];
      const all = pack.tiers.flat();
      expect(all.length).toBeGreaterThan(20);
      for (const w of all) {
        expect(w.trim().length).toBeGreaterThanOrEqual(2);
        // Only printable ASCII characters so every standard keyboard can type them
        expect(/^[\x20-\x7E]+$/.test(w)).toBe(true);
      }
    }
  });

  it('biases weak_keys drill heavily toward configured weak keys', () => {
    const picker = new WordPicker(new SeededRng('WEAK-1'));
    picker.setWeakKeyTargets(['z', 'q']);
    let hits = 0;
    for (let i = 0; i < 20; i++) {
      const w = picker.pick('weak_keys', 1, new Set());
      if (/[zq]/i.test(w)) hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(16);
  });

  it('supports custom word pack lists and falls back cleanly when too short', () => {
    const picker = new WordPicker(new SeededRng('CUSTOM-1'));
    picker.setCustomWords(['one', 'two']);
    const fallback = picker.pick('custom', 0, new Set());
    expect(fallback.length).toBeGreaterThanOrEqual(2);

    const custom = [
      'alpha', 'bravo', 'cobalt', 'dynamo', 'ember',
      'fluxor', 'glitch', 'helium', 'indigo', 'jigsaw',
    ];
    picker.setCustomWords(custom);
    const chosen = picker.pick('custom', 0, new Set());
    expect(custom).toContain(chosen);
  });
});
