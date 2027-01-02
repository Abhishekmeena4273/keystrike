import type { RunStats } from '../core/types';

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  color: string;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first_blood', name: 'First Blood', desc: 'Defeat 10 enemies in a run.', icon: '✦', color: '#3fb950' },
  { id: 'level_5', name: 'Rising Pace', desc: 'Reach Level 5 in Endless.', icon: '◈', color: '#38bdf8' },
  { id: 'level_10', name: 'Speed Demon', desc: 'Reach Level 10 in Endless.', icon: '★', color: '#f59e0b' },
  { id: 'level_15', name: 'Void Runner', desc: 'Reach Level 15 in Endless.', icon: '⬢', color: '#a78bfa' },
  { id: 'boss_1', name: 'Boss Slayer', desc: 'Defeat your first Boss.', icon: '☠', color: '#f43f5e' },
  { id: 'multi_boss', name: 'Dual Threat', desc: 'Face 2+ bosses at the same time.', icon: '⚔', color: '#fb923c' },
  { id: 'wpm_80', name: 'Turbo Fingers', desc: 'Finish a run at ≥80 net WPM.', icon: '⚡', color: '#38bdf8' },
  { id: 'wpm_100', name: 'Century Club', desc: 'Finish a run at ≥100 net WPM.', icon: '⚡', color: '#f59e0b' },
  { id: 'wpm_120', name: 'Keyboard Legend', desc: 'Finish a run at ≥120 net WPM.', icon: '🔥', color: '#f43f5e' },
  { id: 'acc_98', name: 'Surgical', desc: 'Finish with ≥98% accuracy (20+ kills).', icon: '◎', color: '#3fb950' },
  { id: 'zero_typos', name: 'Flawless', desc: 'Finish with 0 typos (15+ kills).', icon: '◇', color: '#67e8f9' },
  { id: 'score_10k', name: 'Five Figures', desc: 'Score 10,000+ in a single run.', icon: '▲', color: '#3fb950' },
  { id: 'score_50k', name: 'Score Reactor', desc: 'Score 50,000+ in a single run.', icon: '▲', color: '#f59e0b' },
  { id: 'big_hit_2k', name: 'Heavy Impact', desc: 'Land a single kill worth ≥2,000 pts.', icon: '💥', color: '#fb923c' },
  { id: 'streak_50', name: 'In The Zone', desc: 'Hit a 50+ clean keystroke streak.', icon: '≈', color: '#38bdf8' },
  { id: 'streak_120', name: 'Unstoppable', desc: 'Hit a 120+ clean keystroke streak.', icon: '∞', color: '#a78bfa' },
  { id: 'mult_5', name: 'Peak Flow', desc: 'Reach a ×5.00 streak multiplier.', icon: '×', color: '#facc15' },
  { id: 'daily_3', name: 'Daily Habit', desc: 'Play Daily Seed 3 days in a row.', icon: '📅', color: '#f59e0b' },
];

export const ACHIEVEMENT_MAP: Record<string, AchievementDef> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, a])
);

export function evaluateNewAchievements(
  alreadyUnlocked: Set<string>,
  stats: RunStats,
  netWpm: number,
  accuracy: number,
  dailyStreak: number
): string[] {
  const fresh: string[] = [];
  const unlock = (id: string, cond: boolean) => {
    if (cond && !alreadyUnlocked.has(id)) {
      fresh.push(id);
    }
  };

  unlock('first_blood', stats.kills >= 10);
  unlock('level_5', stats.levelReached >= 5);
  unlock('level_10', stats.levelReached >= 10);
  unlock('level_15', stats.levelReached >= 15);
  unlock('boss_1', stats.bossesDefeated >= 1);
  unlock('multi_boss', stats.maxSimultaneousBosses >= 2);
  unlock('wpm_80', stats.kills >= 5 && netWpm >= 80);
  unlock('wpm_100', stats.kills >= 5 && netWpm >= 100);
  unlock('wpm_120', stats.kills >= 5 && netWpm >= 120);
  unlock('acc_98', stats.kills >= 20 && accuracy >= 98);
  unlock('zero_typos', stats.kills >= 15 && stats.typos === 0);
  unlock('score_10k', stats.score >= 10000);
  unlock('score_50k', stats.score >= 50000);
  unlock('big_hit_2k', stats.biggestHit >= 2000);
  unlock('streak_50', stats.maxStreak >= 50);
  unlock('streak_120', stats.maxStreak >= 120);
  unlock('mult_5', stats.peakMultiplier >= 5.0);
  unlock('daily_3', dailyStreak >= 3);

  return fresh;
}
