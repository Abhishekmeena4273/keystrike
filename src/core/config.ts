export const CONFIG = {
  // Core integrity
  startingCoreHp: 3,
  maxCoreHpCap: 6,

  // Scoring & Hardcore Typo Risk
  basePointsPerChar: 15,
  streakMultPerChar: 0.05,
  baseMaxStreakMult: 5.0,
  typoMultFactor: 0.5,
  secondWindTypoFactor: 0.7,
  typoSurgeDistance: 0.055,
  glassKeyboardSurgeBonus: 1.4,
  cleanWordBonus: 1.5,
  riskWordBonus: 2.5,
  doubleKillWindowSec: 1.6,
  doubleKillGold: 50,
  doubleKillMult: 1.5,

  // Enemy geometry & speeds (normalized radial distance 1.0 -> 0.0)
  spawnDistance: 0.96,
  coreRadiusNorm: 0.11,
  baseGruntSpeed: 0.044,
  baseSprinterSpeed: 0.072,
  baseBruteSpeed: 0.029,
  baseRiskSpeed: 0.036,
  baseDecoySpeed: 0.046,
  baseBossSpeed: 0.011,
  bossHoldDistance: 0.52,

  // Wave progression
  wavesPerSector: 5,
  normalVictorySector: 3,
  maxActiveEnemiesBase: 5,
  maxActiveEnemiesCap: 10,

  // Economy & shop
  startingGold: 20,
  baseRerollCost: 15,
  rerollCostStep: 10,
  repairCost: 45,
  waveClearGoldBase: 18,
  waveClearGoldPerWave: 4,

  // Adaptive WPM scaling (Epistory-style)
  wpmWindowSec: 20,
  minAdaptiveWpm: 30,
  maxAdaptiveWpm: 150,
  defaultSeedWpm: 58,

  // Feel & timing
  restartArmTimeoutSec: 2.2,
  hitstopKillSec: 0.02,
  hitstopBigKillSec: 0.045,
  wpmSampleIntervalSec: 5,
  coreInvulnAfterHitSec: 0.45,
} as const;

export const RARE_LETTERS = new Set(['q', 'x', 'z', 'j', 'k']);
export const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
