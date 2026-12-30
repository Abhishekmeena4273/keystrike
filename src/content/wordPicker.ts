import type { WordPackId } from '../core/types';
import { SeededRng } from '../core/rng';
import { ENGLISH_TIERS } from './words/english';
import { ARCADE_TIERS } from './words/arcade';
import { SCIFI_TIERS } from './words/scifi';
import { CODE_TIERS } from './words/code';
import { GAMING_TIERS } from './words/gaming';
import { QUOTES_TIERS } from './words/quotes';

export const WORD_PACKS: Record<
  WordPackId,
  { label: string; desc: string; tiers: readonly (readonly string[])[] }
> = {
  english: { label: 'ENGLISH 1K/5K', desc: 'Clean real-world frequency words', tiers: ENGLISH_TIERS },
  arcade: { label: 'ARCADE / MEME', desc: 'Punchy chaos & funny phrases', tiers: ARCADE_TIERS },
  scifi: { label: 'SCI-FI / CYBER', desc: 'Space, neural & reactor jargon', tiers: SCIFI_TIERS },
  code: { label: 'CODE / DEV', desc: 'Keywords, tokens & symbols', tiers: CODE_TIERS },
  gaming: { label: 'GAMING / META', desc: 'Roguelite, FPS & esports lingo', tiers: GAMING_TIERS },
  quotes: { label: 'QUOTES / FLOW', desc: 'Short phrases & palindrome gems', tiers: QUOTES_TIERS },
  weak_keys: { label: 'WEAK-KEY DRILL', desc: 'Targets your most-missed keys', tiers: ENGLISH_TIERS },
  custom: { label: 'CUSTOM PACK', desc: 'Your pasted words & phrases', tiers: ENGLISH_TIERS },
};

export const WORD_PACK_ORDER: readonly WordPackId[] = [
  'english',
  'arcade',
  'scifi',
  'code',
  'gaming',
  'quotes',
  'weak_keys',
  'custom',
];

export const DEFAULT_CUSTOM_WORDS: readonly string[] = [
  'alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel',
  'keystrike', 'keyboard', 'velocity', 'precision', 'marathon', 'synergy',
  'overclock', 'terminal', 'compile', 'optimize', 'refactor', 'algorithm',
];

export class WordPicker {
  private recent: string[] = [];
  private readonly maxRecent = 28;
  private weakKeyTargets: string[] = ['q', 'x', 'z', 'j', 'k'];
  private customWords: string[] = [];

  constructor(private rng: SeededRng) {}

  setRng(rng: SeededRng): void {
    this.rng = rng;
    this.recent = [];
  }

  setWeakKeyTargets(keys: string[]): void {
    const clean = keys
      .map((k) => k.toLowerCase())
      .filter((k) => k.length === 1 && /[a-z0-9]/.test(k));
    if (clean.length > 0) {
      this.weakKeyTargets = clean.slice(0, 6);
    }
  }

  setCustomWords(words: string[]): void {
    this.customWords = words
      .map((w) => w.trim())
      .filter((w) => w.length >= 2 && w.length <= 42);
  }

  private getTiersForPack(packId: WordPackId): readonly (readonly string[])[] {
    if (packId === 'custom') {
      const src = this.customWords.length >= 8 ? this.customWords : DEFAULT_CUSTOM_WORDS;
      const t0 = src.filter((w) => w.length <= 5);
      const t1 = src.filter((w) => w.length >= 4 && w.length <= 9);
      const t2 = src.filter((w) => w.length >= 7);
      return [
        t0.length >= 4 ? t0 : src,
        t1.length >= 4 ? t1 : src,
        t2.length >= 4 ? t2 : src,
        src,
      ];
    }
    return WORD_PACKS[packId].tiers;
  }

  /**
   * Smart anti-collision word picker:
   * Guarantees unique first letter against `activeFirstChars` whenever possible,
   * and avoids repeating words in the recent spawn window.
   */
  pick(
    packId: WordPackId,
    tierIndex: number,
    activeFirstChars: Set<string>,
    opts?: {
      minLength?: number;
      maxLength?: number;
      preferRareLetters?: boolean;
      fallbackFurthestOrder?: string[]; // sorted furthest->closest first chars
    }
  ): string {
    const tiers = this.getTiersForPack(packId);
    const clampedTier = Math.max(0, Math.min(tiers.length - 1, tierIndex));

    const pool: string[] = [];
    const pushUnique = (list: readonly string[]) => {
      for (const w of list) {
        if (!w || w.length === 0) continue;
        if (opts?.minLength && w.length < opts.minLength) continue;
        if (opts?.maxLength && w.length > opts.maxLength) continue;
        pool.push(w);
      }
    };

    pushUnique(tiers[clampedTier]);
    if (pool.length < 18 && clampedTier > 0) pushUnique(tiers[clampedTier - 1]);
    if (pool.length < 18 && clampedTier + 1 < tiers.length) pushUnique(tiers[clampedTier + 1]);
    if (pool.length < 10 || packId === 'weak_keys') {
      for (const t of tiers) pushUnique(t);
    }
    if (pool.length === 0) {
      for (const t of tiers) {
        for (const w of t) pool.push(w);
      }
    }

    const recentSet = new Set(this.recent);

    let candidates = pool.filter((w) => {
      const ch = w[0].toLowerCase();
      return !activeFirstChars.has(ch) && !recentSet.has(w);
    });

    if (candidates.length === 0) {
      candidates = pool.filter((w) => !activeFirstChars.has(w[0].toLowerCase()));
    }

    if (candidates.length === 0 && opts?.fallbackFurthestOrder?.length) {
      for (const fallbackChar of opts.fallbackFurthestOrder) {
        const match = pool.filter((w) => w[0].toLowerCase() === fallbackChar.toLowerCase());
        if (match.length > 0) {
          candidates = match;
          break;
        }
      }
    }

    if (candidates.length === 0) {
      candidates = pool;
    }

    // Weak-key drill strongly biases toward the player's top missed keys
    if (packId === 'weak_keys' && this.weakKeyTargets.length > 0) {
      const weakSet = new Set(this.weakKeyTargets);
      const targeted = candidates.filter((w) => {
        for (const ch of w.toLowerCase()) {
          if (weakSet.has(ch)) return true;
        }
        return false;
      });
      if (targeted.length > 0) {
        candidates = targeted;
      }
    }

    if (opts?.preferRareLetters) {
      const rare = candidates.filter((w) => /[qxzjk]/i.test(w));
      if (rare.length > 0) {
        candidates = rare;
      }
    }

    const chosen = this.rng.pick(candidates);
    this.recent.push(chosen);
    if (this.recent.length > this.maxRecent) {
      this.recent.shift();
    }
    return chosen;
  }

  /** Pick a guaranteed non-colliding short decoy mirage word. */
  pickDecoy(packId: WordPackId, activeFirstChars: Set<string>): string {
    return this.pick(packId, 0, activeFirstChars, { minLength: 4, maxLength: 6 });
  }
}
