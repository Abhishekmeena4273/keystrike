import { CONFIG, RARE_LETTERS, VOWELS } from '../core/config';
import type { ActiveCommandState, Enemy, ScoreBreakdown } from '../core/types';

export interface ScoringContext {
  perks: Record<string, number>;
  gold: number;
  streakMult: number;
  coreHp: number;
  scarTissueStacks: number;
  overdriveTimer: number;
  iceTimer: number;
  iceLevel: number;
  overdriveLevel: number;
  commands: ActiveCommandState[];
  doubleKill: boolean;
}

export function getMaxStreakMult(perks: Record<string, number>): number {
  return CONFIG.baseMaxStreakMult + (perks['flow_state'] ?? 0) * 1.0;
}

export function getStreakGainPerChar(perks: Record<string, number>, typedIndex: number): number {
  let gain = CONFIG.streakMultPerChar;
  const flowStacks = perks['flow_state'] ?? 0;
  if (flowStacks > 0) {
    gain *= 1 + flowStacks * 0.5;
  }
  if ((perks['sharp_focus'] ?? 0) > 0 && typedIndex < 3) {
    gain *= 2.0;
  }
  return gain;
}

export function getTypoMultFactor(perks: Record<string, number>): number {
  return (perks['second_wind'] ?? 0) > 0
    ? CONFIG.secondWindTypoFactor
    : CONFIG.typoMultFactor;
}

export function getTypoSurgeDistance(perks: Record<string, number>): number {
  const base = CONFIG.typoSurgeDistance;
  return (perks['glass_keyboard'] ?? 0) > 0
    ? base * CONFIG.glassKeyboardSurgeBonus
    : base;
}

export function countVowels(word: string): number {
  let count = 0;
  for (const ch of word.toLowerCase()) {
    if (VOWELS.has(ch)) count++;
  }
  return count;
}

export function hasRareLetter(word: string): boolean {
  for (const ch of word.toLowerCase()) {
    if (RARE_LETTERS.has(ch)) return true;
  }
  return false;
}

export function hasDoubleLetter(word: string): boolean {
  const s = word.toLowerCase();
  for (let i = 1; i < s.length; i++) {
    if (s[i] === s[i - 1] && /[a-z]/.test(s[i])) return true;
  }
  return false;
}

/**
 * Transparent Balatro-style scoring pipeline:
 * Total = (BasePoints + FlatChips) * StreakMult * Product(PerkXMults) * WordTypeBonus
 */
export function calculateKillScore(enemy: Enemy, ctx: ScoringContext): ScoreBreakdown {
  const basePoints = enemy.basePoints + enemy.word.length * CONFIG.basePointsPerChar;
  let flatChips = 0;
  const tags: string[] = [];

  // Flat Chip Perks
  const heavy = ctx.perks['heavy_keys'] ?? 0;
  if (heavy > 0) {
    const val = heavy * 20;
    flatChips += val;
    tags.push(`+${val} HEAVY`);
  }

  const longshot = ctx.perks['longshot'] ?? 0;
  if (longshot > 0 && enemy.word.length > 5) {
    const val = (enemy.word.length - 5) * 8 * longshot;
    flatChips += val;
    tags.push(`+${val} LONG`);
  }

  const goldTooth = ctx.perks['gold_tooth'] ?? 0;
  if (goldTooth > 0 && ctx.gold >= 25) {
    const val = Math.floor(ctx.gold / 25) * 15 * goldTooth;
    flatChips += val;
    tags.push(`+${val} GOLD`);
  }

  if ((ctx.perks['scar_tissue'] ?? 0) > 0 && ctx.scarTissueStacks > 0) {
    const val = ctx.scarTissueStacks * 12;
    flatChips += val;
    tags.push(`+${val} SCAR`);
  }

  // Multiplicative xMult Perks
  const perkXMults: Array<{ id: string; name: string; value: number }> = [];
  let goldBonus = 0;

  const perf = ctx.perks['perfectionist'] ?? 0;
  if (perf > 0 && !enemy.hadTypo) {
    const v = Math.pow(1.5, perf);
    perkXMults.push({ id: 'perfectionist', name: 'PERFECTIONIST', value: round2(v) });
    tags.push(`x${round2(v)} PERFECT`);
  }

  if ((ctx.perks['glass_keyboard'] ?? 0) > 0) {
    perkXMults.push({ id: 'glass_keyboard', name: 'GLASS', value: 1.8 });
    tags.push('x1.8 GLASS');
  }

  const vampire = ctx.perks['vowel_vampire'] ?? 0;
  if (vampire > 0 && countVowels(enemy.word) >= 3) {
    const v = Math.pow(1.35, vampire);
    perkXMults.push({ id: 'vowel_vampire', name: 'VOWELS', value: round2(v) });
    tags.push(`x${round2(v)} VOWELS`);
  }

  if ((ctx.perks['rare_letter_bounty'] ?? 0) > 0 && hasRareLetter(enemy.word)) {
    perkXMults.push({ id: 'rare_letter_bounty', name: 'RARE', value: 2.0 });
    goldBonus += 10;
    tags.push('x2.0 RARE');
  }

  if ((ctx.perks['last_stand'] ?? 0) > 0 && ctx.coreHp === 1) {
    perkXMults.push({ id: 'last_stand', name: 'LAST STAND', value: 2.2 });
    tags.push('x2.2 CLUTCH');
  }

  const anyOnCd = ctx.commands.some((c) => c.cooldownLeft > 0);
  if ((ctx.perks['overclocked'] ?? 0) > 0 && anyOnCd) {
    perkXMults.push({ id: 'overclocked', name: 'OVERCLOCK', value: 1.4 });
    tags.push('x1.4 OC');
  }

  if (ctx.overdriveTimer > 0) {
    const om = ctx.overdriveLevel >= 3 ? 2.5 : ctx.overdriveLevel === 2 ? 2.25 : 2.0;
    perkXMults.push({ id: 'overdrive', name: 'OVERDRIVE', value: om });
    tags.push(`x${om} OVER`);
  }

  if (ctx.iceTimer > 0 && ctx.iceLevel >= 2) {
    perkXMults.push({ id: 'cryo_shatter', name: 'SHATTER', value: 1.3 });
    tags.push('x1.3 SHATTER');
  }

  if (ctx.doubleKill) {
    perkXMults.push({ id: 'double_kill', name: 'DOUBLE', value: CONFIG.doubleKillMult });
    goldBonus += CONFIG.doubleKillGold;
    tags.push(`x${CONFIG.doubleKillMult} DOUBLE!`);
  }

  // Word-type bonus (Risk/Gold vs Clean)
  let wordTypeBonus = 1.0;
  if (enemy.kind === 'risk') {
    wordTypeBonus = CONFIG.riskWordBonus;
    goldBonus += (ctx.perks['bounty_magnet'] ?? 0) * 12;
    tags.push(`x${CONFIG.riskWordBonus} BOUNTY`);
  } else if (!enemy.hadTypo) {
    wordTypeBonus = CONFIG.cleanWordBonus;
  }

  const streakMult = round2(ctx.streakMult);
  let xProduct = 1;
  for (const m of perkXMults) xProduct *= m.value;

  const total = Math.max(1, Math.round((basePoints + flatChips) * streakMult * xProduct * wordTypeBonus));
  const goldEarned = enemy.goldValue + goldBonus;

  return {
    basePoints,
    flatChips,
    streakMult,
    perkXMults,
    wordTypeBonus,
    total,
    goldEarned,
    tags,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
