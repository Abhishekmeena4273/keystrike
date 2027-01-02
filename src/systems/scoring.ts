import { CONFIG } from '../core/config';
import type { Enemy, ScoreBreakdown } from '../core/types';

export interface ScoringContext {
  streakMult: number;
  level: number;
  overdriveTimer: number;
  overdriveLevel: number;
  iceTimer: number;
  iceLevel: number;
}

export function getMaxStreakMult(): number {
  return CONFIG.baseMaxStreakMult;
}

export function calculateKillScore(enemy: Enemy, ctx: ScoringContext): ScoreBreakdown {
  const basePoints = enemy.basePoints + enemy.word.length * CONFIG.basePointsPerChar;
  const tags: string[] = [];

  let commandMult = 1.0;
  if (ctx.overdriveTimer > 0) {
    const om = ctx.overdriveLevel >= 3 ? 2.5 : ctx.overdriveLevel === 2 ? 2.25 : 2.0;
    commandMult *= om;
    tags.push(`×${om} OVER`);
  }
  if (ctx.iceTimer > 0 && ctx.iceLevel >= 2) {
    commandMult *= 1.3;
    tags.push('×1.3 SHATTER');
  }

  let wordTypeBonus = 1.0;
  if (enemy.kind === 'risk') {
    wordTypeBonus = CONFIG.riskWordBonus;
    tags.push(`×${CONFIG.riskWordBonus} BONUS`);
  } else if (!enemy.hadTypo) {
    wordTypeBonus = CONFIG.cleanWordBonus;
    tags.push('CLEAN');
  }

  const streakMult = round2(ctx.streakMult);
  const levelMult = round2(1 + Math.max(0, ctx.level - 1) * CONFIG.levelScoreStep);
  const total = Math.max(1, Math.round(basePoints * streakMult * commandMult * levelMult * wordTypeBonus));

  return {
    basePoints,
    streakMult,
    commandMult: round2(commandMult),
    levelMult,
    wordTypeBonus,
    total,
    tags,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
