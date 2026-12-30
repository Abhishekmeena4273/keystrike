export type GamePhase =
  | 'title'
  | 'playing'
  | 'between_wave'
  | 'paused'
  | 'sector_victory'
  | 'summary';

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

export type PactId = 'blood_bargain' | 'golden_greed' | 'overclocked_fate' | 'glass_crown';

export type WaveMutatorId = 'gold_rush' | 'blitz' | 'overclock' | 'cryo_drift' | 'volatile';

export type WordPackId = 'english' | 'arcade' | 'scifi' | 'code' | 'gaming' | 'quotes' | 'weak_keys' | 'custom';

export type SoundPreset = 'thock_synth' | 'thock_only' | 'mute';

export type PerkRarity = 'common' | 'rare' | 'epic';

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

export type WeaponId = 'sentry' | 'blade' | 'coil' | 'mortar' | 'rail' | 'drone' | 'mines';

export type CoreId = 'striker' | 'overclocker' | 'architect' | 'high_roller' | 'purist';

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
  goldValue: number;
  stunTimer: number;
  flashTimer: number;
  hadTypo: boolean;
  isShielded?: boolean;
  isShieldMinion?: boolean;
  isSpark?: boolean;
  armorLayers?: number;
  bossArchetype?: BossArchetype;
  bossName?: string;
  bossPhases?: string[];
  bossPhaseIndex?: number;
  isBonusCharge?: boolean;
  chargeTimeMax?: number;
  chargeTimeLeft?: number;
  spawnTime: number;
  hitShake: number;
}

export interface PerkDef {
  id: string;
  name: string;
  rarity: PerkRarity;
  tag: 'CHIPS' | 'MULT' | 'xMULT' | 'PROC' | 'ECON' | 'DEF';
  description: string;
  stackable: boolean;
  maxStacks?: number;
}

export interface CommandDef {
  id: CommandId;
  keyword: string;
  name: string;
  description: (level: number) => string;
  baseCooldown: number; // seconds, 0 for per-wave
  perWaveLimit?: number;
  baseCost: number;
  upgradeCosts: [number, number]; // lv1->2, lv2->3
  maxLevel: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  description: (level: number) => string;
  baseCost: number;
  upgradeCosts: [number, number];
  maxLevel: number;
}

export interface ShopOffer {
  id: string;
  slotKey: string; // '4' | '5' | '6'
  kind: 'command_unlock' | 'command_upgrade' | 'weapon_unlock' | 'weapon_upgrade' | 'repair';
  targetId: string;
  name: string;
  tag: string;
  description: string;
  cost: number;
  purchased: boolean;
  levelAfter?: number;
}

export interface DraftCard {
  perk: PerkDef;
  slotKey: string; // '1' | '2' | '3'
  picked: boolean;
}

export interface BetweenWaveState {
  draftCards: DraftCard[];
  draftPicked: boolean;
  shopOffers: ShopOffer[];
  rerollCost: number;
  rerollsUsed: number;
  interestEarned: number;
  waveGoldBonus: number;
  waveLabel: string;
  bossPacts?: Array<{ id: PactId; name: string; boon: string; curse: string; color: string; taken: boolean }>;
}

export interface ScoreBreakdown {
  basePoints: number;
  flatChips: number;
  streakMult: number;
  perkXMults: Array<{ id: string; name: string; value: number }>;
  wordTypeBonus: number;
  total: number;
  goldEarned: number;
  tags: string[];
}

export interface RunSettings {
  wordPack: WordPackId;
  adaptiveEnabled: boolean;
  isDaily: boolean;
  seed: string;
  soundPreset: SoundPreset;
  strictCase?: boolean;
  coreId?: CoreId;
  ascensionLevel?: number;
}

export interface RunStats {
  seed: string;
  isDaily: boolean;
  wordPack: WordPackId;
  adaptiveEnabled: boolean;
  score: number;
  sector: number;
  wave: number;
  kills: number;
  correctChars: number;
  totalKeystrokes: number;
  typos: number;
  maxStreak: number;
  peakMultiplier: number;
  biggestHit: number;
  elapsedSec: number;
  wpmHistory: number[];
  keyErrorCounts: Record<string, number>;
  keyTotalCounts: Record<string, number>;
  victory: boolean;
}

export interface PersonalBest {
  score: number;
  wpm: number;
  accuracy: number;
  wave: number;
  date: string;
}

export interface PersistenceData {
  version: 1;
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
  usesLeftThisWave: number;
}

export interface ActiveWeaponState {
  id: WeaponId;
  level: number;
  counter: number; // keystrokes / kills / timer progress
  pulseTimer: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  settings: RunSettings;
  sector: number;
  wave: number;
  waveKills: number;
  waveTargetKills: number;
  coreHp: number;
  maxCoreHp: number;
  gold: number;
  score: number;
  cleanStreak: number;
  streakMult: number;
  maxStreakMult: number;
  lockedEnemyId: number | null;
  commandMode: boolean;
  commandBuffer: string;
  restartArmed: boolean;
  enemies: Enemy[];
  perks: Record<string, number>; // perkId -> stacks
  commands: ActiveCommandState[];
  weapons: ActiveWeaponState[];
  iceTimer: number;
  overdriveTimer: number;
  timeSlowTimer: number;
  typoAlchemistArmed: boolean;
  safetyLatchReady: boolean;
  waveMutator: WaveMutatorId | null;
  commandsJammedTimer: number;
  hitstopTimer: number;
  shakeMag: number;
  rollingWpm: number;
  accuracy: number;
  rawWpm: number;
  netWpm: number;
  betweenWave: BetweenWaveState | null;
  stats: RunStats;
  scarTissueStacks: number;
  activePacts: PactId[];
  isNewBest: boolean;
  previousBestScore: number;
}

export interface TracerEvent {
  fromX: number;
  fromY: number;
  toAngle: number;
  toDist: number;
  color: string;
  heavy?: boolean;
}
