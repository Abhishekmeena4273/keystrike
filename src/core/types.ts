export type GamePhase = 'title' | 'playing' | 'paused' | 'summary';

export type EnemyKind =
  | 'grunt'
  | 'sprinter'
  | 'brute'
  | 'risk'
  | 'decoy'
  | 'splitter'
  | 'bomber'
  | 'juggernaut'
  | 'siphon'
  | 'jammer'
  | 'boss';

export type WordPackId =
  | 'english'
  | 'arcade'
  | 'scifi'
  | 'code'
  | 'gaming'
  | 'quotes'
  | 'weak_keys'
  | 'custom';

export type SoundPreset = 'thock_synth' | 'thock_only' | 'mute';

export type CommandId =
  | 'nova'
  | 'ice'
  | 'zap'
  | 'echo'
  | 'over'
  | 'heal'
  | 'pulse'
  | 'time'
  | 'mark'
  | 'dash';

export type BossArchetype = 'mimic' | 'scrambler' | 'deadline' | 'hydra' | 'overlord';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  word: string;
  typedIndex: number;
  angle: number;
  distance: number; // 1.0 = outer edge, 0.0 = core impact
  speed: number; // distance units per second
  maxHp: number; // for bosses: total phrases remaining
  hp: number;
  basePoints: number;
  stunTimer: number;
  flashTimer: number;
  hadTypo: boolean;
  isShielded?: boolean;
  isShieldMinion?: boolean;
  shieldOwnerId?: number;
  isSpark?: boolean;
  armorLayers?: number;
  bossArchetype?: BossArchetype;
  bossName?: string;
  bossPhases?: string[];
  bossPhaseIndex?: number;
  isBonusCharge?: boolean;
  chargeTimeMax?: number;
  chargeTimeLeft?: number;
  bossAbilityTimer?: number;
  bossSpawnedMinionsOnPhase?: boolean;
  spawnTime: number;
  hitShake: number;
}

export interface CommandDef {
  id: CommandId;
  keyword: string;
  name: string;
  description: (level: number) => string;
  baseCooldown: number; // seconds
  maxLevel: number;
}

export interface ScoreBreakdown {
  basePoints: number;
  streakMult: number;
  commandMult: number;
  levelMult: number;
  wordTypeBonus: number;
  total: number;
  tags: string[];
}

export interface RunSettings {
  wordPack: WordPackId;
  adaptiveEnabled: boolean;
  isDaily: boolean;
  seed: string;
  soundPreset: SoundPreset;
  strictCase?: boolean;
}

export interface RunStats {
  seed: string;
  isDaily: boolean;
  wordPack: WordPackId;
  adaptiveEnabled: boolean;
  score: number;
  levelReached: number;
  kills: number;
  bossesDefeated: number;
  correctChars: number;
  totalKeystrokes: number;
  typos: number;
  maxStreak: number;
  peakMultiplier: number;
  peakWpm: number;
  biggestHit: number;
  elapsedSec: number;
  xpEarned: number;
  skillPointsEarned: number;
  wpmHistory: number[];
  keyErrorCounts: Record<string, number>;
  keyTotalCounts: Record<string, number>;
  maxSimultaneousBosses: number;
}

export interface PersonalBest {
  score: number;
  wpm: number;
  accuracy: number;
  level: number;
  date: string;
}

export interface PersistenceData {
  version: 2;
  settings: {
    wordPack: WordPackId;
    adaptiveEnabled: boolean;
    soundPreset: SoundPreset;
  };
  bestByKey: Record<string, PersonalBest>;
  history: RunStats[];
  lifetimeKeyErrors: Record<string, number>;
  lifetimeKeyTotals: Record<string, number>;
}

export interface ActiveCommandState {
  id: CommandId;
  level: number;
  cooldownLeft: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  settings: RunSettings;
  level: number;
  levelProgress: number;
  levelTarget: number;
  bossesDefeated: number;
  bossCooldownTimer: number;
  coreHp: number;
  maxCoreHp: number;
  score: number;
  cleanStreak: number;
  streakMult: number;
  maxStreakMult: number;
  lockedEnemyId: number | null;
  commandMode: boolean;
  commandBuffer: string;
  restartArmed: boolean;
  enemies: Enemy[];
  commands: ActiveCommandState[];
  iceTimer: number;
  overdriveTimer: number;
  timeSlowTimer: number;
  commandsJammedTimer: number;
  hitstopTimer: number;
  shakeMag: number;
  rollingWpm: number;
  accuracy: number;
  rawWpm: number;
  netWpm: number;
  stats: RunStats;
  isNewBest: boolean;
  previousBestScore: number;
}
