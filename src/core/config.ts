export const CONFIG = {
  // Core integrity
  startingCoreHp: 3,
  maxCoreHpCap: 5,

  // Scoring & Hardcore Typo Risk
  basePointsPerChar: 15,
  streakMultPerChar: 0.05,
  baseMaxStreakMult: 5.0,
  typoMultFactor: 0.5,
  typoSurgeDistance: 0.05,
  cleanWordBonus: 1.5,
  riskWordBonus: 2.5,
  levelScoreStep: 0.08,

  // Enemy geometry & speeds (normalized radial distance 1.0 -> 0.0)
  spawnDistance: 0.96,
  coreRadiusNorm: 0.11,
  baseGruntSpeed: 0.044,
  baseSprinterSpeed: 0.072,
  baseBruteSpeed: 0.029,
  baseRiskSpeed: 0.036,
  baseDecoySpeed: 0.046,
  baseBossSpeed: 0.017,
  bossCoreReboundDistance: 0.66,

  // Endless progression & spawning
  maxActiveEnemiesBase: 5,
  maxActiveEnemiesCap: 12,
  bossNoSpawnSec: 60,
  bossMaxSimultaneousCap: 4,
  maxEquippedCommands: 4,

  // Skill Tree XP progression
  starterSkillPoints: 2,
  rankXpBase: 150,
  rankXpStep: 90,

  // Adaptive WPM scaling (Epistory-style)
  wpmWindowSec: 20,
  minAdaptiveWpm: 30,
  maxAdaptiveWpm: 150,
  defaultSeedWpm: 58,

  // Feel & timing
  restartArmTimeoutSec: 2.2,
  hitstopKillSec: 0.018,
  hitstopBigKillSec: 0.042,
  wpmSampleIntervalSec: 5,
  coreInvulnAfterHitSec: 0.5,
} as const;

export const RARE_LETTERS = new Set(['q', 'x', 'z', 'j', 'k']);
export const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
