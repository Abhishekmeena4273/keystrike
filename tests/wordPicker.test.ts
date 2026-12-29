import { describe, it, expect } from 'vitest';
import { SeededRng } from '../src/core/rng';
import { WordPicker } from '../src/content/wordPicker';

describe('WordPicker anti-collision & determinism', () => {
  it('never duplicates starting letters across 18 consecutive active words', () => {
    const picker = new WordPicker(new SeededRng('TEST-SEED-1'));
    const activeFirst = new Set<string>();
    for (let i = 0; i < 18; i++) {
      const word = picker.pick('english', i % 3, activeFirst);
      const first = word[0].toLowerCase();
      expect(activeFirst.has(first)).toBe(false);
      activeFirst.add(first);
    }
  });

  it('produces identical sequences for identical seeds', () => {
    const a = new WordPicker(new SeededRng('DAILY-2026-12-29'));
    const b = new WordPicker(new SeededRng('DAILY-2026-12-29'));
    const seqA = Array.from({ length: 12 }, () => a.pick('english', 1, new Set()));
    const seqB = Array.from({ length: 12 }, () => b.pick('english', 1, new Set()));
    expect(seqA).toEqual(seqB);
  });

  it('supports switching packs cleanly including arcade phrases and code tokens', () => {
    const picker = new WordPicker(new SeededRng('PACKS'));
    const arcade = picker.pick('arcade', 2, new Set());
    const code = picker.pick('code', 2, new Set());
    expect(arcade.length).toBeGreaterThan(2);
    expect(code.length).toBeGreaterThan(2);
  });
});
