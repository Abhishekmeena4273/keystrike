import type { WordPackId } from '../core/types';
import { SeededRng } from '../core/rng';
import { ENGLISH_TIERS } from './words/english';
import { ARCADE_TIERS } from './words/arcade';
import { SCIFI_TIERS } from './words/scifi';
import { CODE_TIERS } from './words/code';

export const WORD_PACKS: Record<WordPackId, { label: string; desc: string; tiers: readonly (readonly string[])[] }> = {
  english: { label: 'ENGLISH 1K/5K', desc: 'Clean real-world frequency words', tiers: ENGLISH_TIERS },
  arcade: { label: 'ARCADE / MEME', desc: 'Punchy chaos & funny phrases', tiers: ARCADE_TIERS },
  scifi: { label: 'SCI-FI / CYBER', desc: 'Space, neural & reactor jargon', tiers: SCIFI_TIERS },
  code: { label: 'CODE / DEV', desc: 'Keywords, tokens & symbols', tiers: CODE_TIERS },
};

export const WORD_PACK_ORDER: readonly WordPackId[] = ['english', 'arcade', 'scifi', 'code'];

export class WordPicker {
  private recent: string[] = [];
  private readonly maxRecent = 28;

  constructor(private rng: SeededRng) {}

  setRng(rng: SeededRng): void {
    this.rng = rng;
    this.recent = [];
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
    const pack = WORD_PACKS[packId];
    const clampedTier = Math.max(0, Math.min(pack.tiers.length - 1, tierIndex));

    // Build candidate pool starting at requested tier, expanding to neighbors if tight
    const pool: string[] = [];
    const pushUnique = (list: readonly string[]) => {
      for (const w of list) {
        if (!w || w.length === 0) continue;
        if (opts?.minLength && w.length < opts.minLength) continue;
        if (opts?.maxLength && w.length > opts.maxLength) continue;
        pool.push(w);
      }
    };

    pushUnique(pack.tiers[clampedTier]);
    if (pool.length < 18 && clampedTier > 0) pushUnique(pack.tiers[clampedTier - 1]);
    if (pool.length < 18 && clampedTier + 1 < pack.tiers.length) pushUnique(pack.tiers[clampedTier + 1]);
    if (pool.length < 10) {
      for (const t of pack.tiers) pushUnique(t);
    }
    // Ultimate safety: ignore length bounds
    if (pool.length === 0) {
      for (const t of pack.tiers) {
        for (const w of t) pool.push(w);
      }
    }

    const recentSet = new Set(this.recent);

    // 1. Ideal: unique first char AND not recent
    let candidates = pool.filter((w) => {
      const ch = w[0].toLowerCase();
      return !activeFirstChars.has(ch) && !recentSet.has(w);
    });

    // 2. Next best: unique first char (allow recent repeat)
    if (candidates.length === 0) {
      candidates = pool.filter((w) => !activeFirstChars.has(w[0].toLowerCase()));
    }

    // 3. Extreme late-game fallback: pick letter belonging to furthest-away enemy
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

    // Optional bias toward rare letters (e.g., Risk/Gold words)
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
