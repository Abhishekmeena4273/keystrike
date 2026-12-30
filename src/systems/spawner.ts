import { CONFIG } from '../core/config';
import { SeededRng } from '../core/rng';
import type { Enemy, EnemyKind, WaveMutatorId, WordPackId } from '../core/types';
import { BOSS_BLUEPRINTS, getBossForSector } from '../content/bosses';
import { WordPicker } from '../content/wordPicker';

export class WaveSpawner {
  private nextId = 1;
  private spawnTimer = 0;

  constructor(
    private rng: SeededRng,
    private wordPicker: WordPicker
  ) {}

  reset(rng: SeededRng): void {
    this.rng = rng;
    this.wordPicker.setRng(rng);
    this.nextId = 1;
    this.spawnTimer = 0.35;
  }

  getWaveTargetKills(sector: number, waveInSector: number): number {
    if (waveInSector === CONFIG.wavesPerSector) return 1; // Boss wave
    return 7 + (sector - 1) * 3 + waveInSector * 2;
  }

  getWaveSpawnInterval(paceFactor: number, sector: number, waveInSector: number): number {
    const raw = 2.55 - (sector - 1) * 0.22 - (waveInSector - 1) * 0.14;
    return Math.max(0.75, raw / Math.max(0.65, paceFactor));
  }

  getMaxActive(sector: number, waveInSector: number): number {
    return Math.min(CONFIG.maxActiveEnemiesCap, CONFIG.maxActiveEnemiesBase + (sector - 1) + Math.floor(waveInSector / 2));
  }

  resetSpawnTimer(delay = 0.45): void {
    this.spawnTimer = delay;
  }

  tickSpawn(dt: number, interval: number): boolean {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = interval;
      return true;
    }
    return false;
  }

  spawnEnemy(opts: {
    packId: WordPackId;
    sector: number;
    waveInSector: number;
    targetTier: number;
    paceFactor: number;
    activeEnemies: Enemy[];
    perks: Record<string, number>;
    nowSec: number;
    forceKind?: EnemyKind;
    isShieldMinion?: boolean;
    isSpark?: boolean;
    mutator?: WaveMutatorId | null;
    speedMult?: number;
  }): Enemy {
    const activeFirst = new Set<string>();
    const furthestOrder = opts.activeEnemies
      .slice()
      .sort((a, b) => b.distance - a.distance)
      .map((e) => e.word[e.typedIndex]?.toLowerCase() ?? '')
      .filter(Boolean);

    for (const e of opts.activeEnemies) {
      const nextChar = e.word[e.typedIndex];
      if (nextChar) activeFirst.add(nextChar.toLowerCase());
    }

    const kind = opts.forceKind ?? this.rollEnemyKind(opts.sector, opts.waveInSector, opts.perks, opts.mutator ?? null);

    let word: string;
    let speed: number;
    let basePoints: number;
    let goldValue: number;
    let armorLayers = 0;

    const speedScale = (0.8 + opts.paceFactor * 0.32) * (opts.speedMult ?? 1.0);

    if (opts.isSpark) {
      word = this.wordPicker.pick(opts.packId, 0, activeFirst, {
        minLength: 2,
        maxLength: 3,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseSprinterSpeed * 0.85 * speedScale;
      basePoints = 18;
      goldValue = 3;
    } else if (kind === 'sprinter') {
      word = this.wordPicker.pick(opts.packId, 0, activeFirst, {
        minLength: 3,
        maxLength: 4,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseSprinterSpeed * speedScale;
      basePoints = 35;
      goldValue = 6;
    } else if (kind === 'brute') {
      word = this.wordPicker.pick(opts.packId, Math.min(3, opts.targetTier + 1), activeFirst, {
        minLength: 7,
        maxLength: 13,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseBruteSpeed * speedScale;
      basePoints = 65;
      goldValue = 12;
    } else if (kind === 'juggernaut') {
      word = this.wordPicker.pick(opts.packId, Math.min(3, opts.targetTier), activeFirst, {
        minLength: 5,
        maxLength: 8,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseBruteSpeed * 0.82 * speedScale;
      basePoints = 95;
      goldValue = 22;
      armorLayers = 1;
    } else if (kind === 'splitter') {
      word = this.wordPicker.pick(opts.packId, Math.min(2, opts.targetTier), activeFirst, {
        minLength: 4,
        maxLength: 6,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * 0.96 * speedScale;
      basePoints = 40;
      goldValue = 8;
    } else if (kind === 'bomber') {
      word = this.wordPicker.pick(opts.packId, Math.min(2, opts.targetTier), activeFirst, {
        minLength: 4,
        maxLength: 7,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * 0.88 * speedScale;
      basePoints = 55;
      goldValue = 10;
  } else if (kind === 'siphon') {
      word = this.wordPicker.pick(opts.packId, Math.min(2, opts.targetTier + 1), activeFirst, {
        minLength: 5,
        maxLength: 8,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * 0.78 * speedScale;
      basePoints = 60;
      goldValue = 14;
    } else if (kind === 'jammer') {
      word = this.wordPicker.pick(opts.packId, Math.min(2, opts.targetTier + 1), activeFirst, {
        minLength: 5,
        maxLength: 8,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * 0.85 * speedScale;
      basePoints = 68;
      goldValue = 16;
    } else if (kind === 'risk') {
      word = this.wordPicker.pick(opts.packId, Math.min(3, opts.targetTier + 1), activeFirst, {
        minLength: 6,
        maxLength: 12,
        preferRareLetters: true,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseRiskSpeed * speedScale;
      basePoints = 100;
      goldValue = 28;
    } else if (kind === 'decoy') {
      word = this.wordPicker.pickDecoy(opts.packId, activeFirst);
      speed = CONFIG.baseDecoySpeed * speedScale;
      basePoints = 5;
      goldValue = 0;
    } else {
      word = this.wordPicker.pick(opts.packId, opts.targetTier, activeFirst, {
        minLength: 3,
        maxLength: 8,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * speedScale;
      basePoints = 20;
      goldValue = 5;
    }

    // Spread spawn angle away from existing active enemies for maximum readability
    const angle = this.pickCleanAngle(opts.activeEnemies);

    return {
      id: this.nextId++,
      kind,
      word,
      typedIndex: 0,
      angle,
      distance: CONFIG.spawnDistance,
      speed,
      maxHp: 1,
      hp: 1,
      basePoints,
      goldValue,
      stunTimer: 0,
      flashTimer: 0,
      hadTypo: false,
      isShieldMinion: opts.isShieldMinion,
      isSpark: opts.isSpark,
      armorLayers,
      spawnTime: opts.nowSec,
      hitShake: 0,
    };
  }

  pickFollowupWord(packId: WordPackId, activeEnemies: Enemy[]): string {
    const activeFirst = new Set<string>();
    for (const e of activeEnemies) {
      const ch = e.word[e.typedIndex];
      if (ch) activeFirst.add(ch.toLowerCase());
    }
    return this.wordPicker.pick(packId, 0, activeFirst, { minLength: 3, maxLength: 5 });
  }

  spawnBoss(sector: number, paceFactor: number, nowSec: number): Enemy {
    const archetype = getBossForSector(sector);
    const bp = BOSS_BLUEPRINTS[archetype];
    const extraPhases = Math.min(2, Math.floor((sector - 1) / 3));
    const phaseCount = Math.min(bp.basePhrases.length, 3 + extraPhases);
    const shuffled = this.rng.shuffle(bp.basePhrases).slice(0, phaseCount);

    // Sector 3 / Deadline uses timed charge phrases for peak Final Sentence tension
    const isDeadline = archetype === 'deadline';
    const chargeMax = isDeadline ? Math.max(7.5, 13.5 / Math.max(0.75, paceFactor * 0.85)) : undefined;
    const firstPhrase = isDeadline ? this.rng.pick(bp.chargePhrases) : shuffled[0];

    return {
      id: this.nextId++,
      kind: 'boss',
      word: firstPhrase,
      typedIndex: 0,
      angle: -Math.PI / 2, // top-center dramatic boss position
      distance: 0.72,
      speed: CONFIG.baseBossSpeed * Math.min(1.5, 0.8 + sector * 0.12),
      maxHp: phaseCount,
      hp: phaseCount,
      basePoints: 260 + sector * 80,
      goldValue: 55 + sector * 20,
      stunTimer: 0,
      flashTimer: 0,
      hadTypo: false,
      bossArchetype: archetype,
      bossName: sector > 5 ? `${bp.name} MK.${Math.ceil(sector / 5)}` : bp.name,
      bossPhases: isDeadline
        ? Array.from({ length: phaseCount }, (_, i) =>
            i === 0 ? firstPhrase : bp.chargePhrases[i % bp.chargePhrases.length]
          )
        : shuffled,
      bossPhaseIndex: 0,
      isBonusCharge: isDeadline,
      chargeTimeMax: chargeMax,
      chargeTimeLeft: chargeMax,
      spawnTime: nowSec,
      hitShake: 0,
    };
  }

  private rollEnemyKind(
    sector: number,
    waveInSector: number,
    perks: Record<string, number>,
    mutator: WaveMutatorId | null
  ): EnemyKind {
    const magnetBonus = (perks['bounty_magnet'] ?? 0) * 0.06;
    const riskChance = Math.min(
      mutator === 'gold_rush' ? 0.45 : 0.28,
      (mutator === 'gold_rush' ? 0.28 : 0.1) + sector * 0.02 + magnetBonus
    );
    const r = this.rng.next();
    if (r < riskChance) return 'risk';

    if (mutator === 'blitz') {
      if (r < riskChance + 0.5) return 'sprinter';
      if (r < riskChance + 0.72) return 'splitter';
    }
    if (mutator === 'volatile') {
      if (r < riskChance + 0.32) return 'bomber';
      if (r < riskChance + 0.58) return 'splitter';
    }
    if (mutator === 'cryo_drift') {
      if (r < riskChance + 0.32) return 'brute';
      if (r < riskChance + 0.52) return 'juggernaut';
    }

    if (r < riskChance + 0.16 + waveInSector * 0.02) return 'sprinter';
    if (waveInSector >= 2 && r < riskChance + 0.28) return 'splitter';
    if (waveInSector >= 2 && r < riskChance + 0.37) return 'bomber';
    if (sector >= 2 && waveInSector >= 2 && r < riskChance + 0.45) return 'siphon';
    if (sector >= 2 && waveInSector >= 3 && r < riskChance + 0.51) return 'jammer';
    if ((sector >= 2 || waveInSector >= 4) && r < riskChance + 0.56) return 'juggernaut';
    if (waveInSector >= 2 && r < riskChance + 0.65 + sector * 0.03) return 'brute';
    return 'grunt';
  }

  private pickCleanAngle(active: Enemy[]): number {
    if (active.length === 0) return this.rng.range(0, Math.PI * 2);
    let bestAngle = this.rng.range(0, Math.PI * 2);
    let bestMinDist = -1;
    for (let attempt = 0; attempt < 12; attempt++) {
      const cand = this.rng.range(0, Math.PI * 2);
      let minSep = Math.PI * 2;
      for (const e of active) {
        const diff = Math.abs(Math.atan2(Math.sin(cand - e.angle), Math.cos(cand - e.angle)));
        if (diff < minSep) minSep = diff;
      }
      if (minSep > bestMinDist) {
        bestMinDist = minSep;
        bestAngle = cand;
      }
    }
    return bestAngle;
  }
}
