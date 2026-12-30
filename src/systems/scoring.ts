import { CONFIG, RARE_LETTERS, VOWELS } from '../core/config';
import type { ActiveCommandState, ActiveWeaponState, Enemy, ScoreBreakdown } from '../core/types';
import { getActiveSynergies } from '../content/synergies';

const HOME_ROW = new Set(['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l']);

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
  mutatorScoreMult?: number;
  mutatorGoldMult?: number;
  weapons?: ActiveWeaponState[];
  wave?: number;
  nowSec?: number;
  coreCleanXMult?: number;
  typoAlchemistArmed?: boolean;
  synergyExtraCap?: number;
  pactScoreMult?: number;
  pactStreakCapBonus?: number;
}

export function isPalindrome(word: string): boolean {
  const clean = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (clean.length < 3) return false;
  for (let i = 0; i < Math.floor(clean.length / 2); i++) {
    if (clean[i] !== clean[clean.length - 1 - i]) return false;
  }
  return true;
}

export function isHomeRowHeavy(word: string): boolean {
  const letters = word.toLowerCase().replace(/[^a-z]/g, '');
  if (letters.length === 0) return false;
  let hits = 0;
  for (const ch of letters) {
    if (HOME_ROW.has(ch)) hits++;
  }
  return hits / letters.length >= 0.6;
}

export function getMaxStreakMult(
  perks: Record<string, number>,
  commands: ActiveCommandState[] = [],
  weapons: ActiveWeaponState[] = [],
  pactCapBonus = 0
): number {
  const syns = getActiveSynergies(perks, commands, weapons);
  const synCap = syns.some((s) => s.id === 'runaway') ? 0.75 : 0;
  return CONFIG.baseMaxStreakMult + (perks['flow_state'] ?? 0) * 1.0 + synCap + pactCapBonus;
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

  const escalation = ctx.perks['escalation'] ?? 0;
  if (escalation > 0 && (ctx.wave ?? 1) > 1) {
    const val = escalation * 6 * ((ctx.wave ?? 1) - 1);
    flatChips += val;
    tags.push(`+${val} ESC`);
  }

  const quickdraw = ctx.perks['precision_rhythm'] ?? 0;
  if (quickdraw > 0 && !enemy.hadTypo && ctx.nowSec !== undefined && ctx.nowSec - enemy.spawnTime <= 3.5) {
    const val = quickdraw * 35;
    flatChips += val;
    tags.push(`+${val} QUICK`);
  }

  const syns = getActiveSynergies(ctx.perks, ctx.commands, ctx.weapons ?? []);
  const synIds = new Set(syns.map((s) => s.id));
  if (synIds.has('railgun_words') && enemy.word.length >= 6) {
    flatChips += 25;
    tags.push('+25 RAILGUN');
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

  // Phase 5 xMULT perks & synergies
  if ((ctx.perks['palindrome_bounty'] ?? 0) > 0 && isPalindrome(enemy.word)) {
    perkXMults.push({ id: 'palindrome_bounty', name: 'MIRROR', value: 2.0 });
    tags.push('x2.0 MIRROR');
  }

  if ((ctx.perks['home_row_hero'] ?? 0) > 0 && isHomeRowHeavy(enemy.word)) {
    perkXMults.push({ id: 'home_row_hero', name: 'HOME ROW', value: 1.45 });
    tags.push('x1.45 HOME');
  }

  const bossHunter = ctx.perks['boss_hunter'] ?? 0;
  if (bossHunter > 0 && (enemy.kind === 'boss' || enemy.kind === 'juggernaut')) {
    const v = round2(Math.pow(1.6, bossHunter));
    perkXMults.push({ id: 'boss_hunter', name: 'HUNTER', value: v });
    tags.push(`x${v} HUNTER`);
  }

  if ((ctx.perks['minimalist'] ?? 0) > 0) {
    const emptySlots = Math.max(0, 4 - (ctx.weapons?.length ?? 0));
    if (emptySlots > 0) {
      const v = round2(Math.pow(1.18, emptySlots));
      perkXMults.push({ id: 'minimalist', name: 'MINIMAL', value: v });
      tags.push(`x${v} MIN`);
    }
  }

  if ((ctx.perks['lucky_seven'] ?? 0) > 0 && enemy.word.length === 7) {
    perkXMults.push({ id: 'lucky_seven', name: 'SEVEN', value: 1.55 });
    goldBonus += 8;
    tags.push('x1.55 7-LTR');
  }

  if ((ctx.perks['zero_hour'] ?? 0) > 0 && enemy.distance < 0.34) {
    perkXMults.push({ id: 'zero_hour', name: 'ZERO HOUR', value: 1.9 });
    tags.push('x1.9 CLOSE');
  }

  if (ctx.typoAlchemistArmed) {
    perkXMults.push({ id: 'typo_alchemist', name: 'ALCHEMIST', value: 1.75 });
    goldBonus += 15;
    tags.push('x1.75 ALCH');
  }

  if ((ctx.perks['combo_vault'] ?? 0) > 0 && enemy.kind === 'risk' && ctx.streakMult >= 3.0) {
    goldBonus += 18;
    tags.push('+18g VAULT');
  }

  if (synIds.has('shatter_arc') && ctx.iceTimer > 0) {
    perkXMults.push({ id: 'shatter_arc', name: 'SHATTER ARC', value: 1.25 });
    tags.push('x1.25 ARC');
  }

  if (synIds.has('golden_overload') && ctx.gold >= 100) {
    perkXMults.push({ id: 'golden_overload', name: 'GOLD OVERLOAD', value: 1.35 });
    tags.push('x1.35 GOLD');
  }

  if ((ctx.coreCleanXMult ?? 1.0) > 1.0 && !enemy.hadTypo) {
    perkXMults.push({ id: 'purist', name: 'PURIST', value: ctx.coreCleanXMult! });
    tags.push(`x${ctx.coreCleanXMult} PURIST`);
  }

  if ((ctx.pactScoreMult ?? 1.0) > 1.0) {
    perkXMults.push({ id: 'blood_bargain', name: 'PACT', value: ctx.pactScoreMult! });
    tags.push(`x${ctx.pactScoreMult} PACT`);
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

  const mutScore = ctx.mutatorScoreMult ?? 1.0;
  const mutGold = ctx.mutatorGoldMult ?? 1.0;
  if (mutScore > 1.01) {
    tags.push(`×${mutScore.toFixed(2)} MUT`);
  }

  const total = Math.max(1, Math.round((basePoints + flatChips) * streakMult * xProduct * wordTypeBonus * mutScore));
  const goldEarned = Math.round((enemy.goldValue + goldBonus) * mutGold);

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
