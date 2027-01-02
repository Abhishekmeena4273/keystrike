import { CONFIG } from '../core/config';
import { SeededRng } from '../core/rng';
import type { BossArchetype, Enemy, EnemyKind, WordPackId } from '../core/types';
import { BOSS_BLUEPRINTS } from '../content/bosses';
import { WordPicker } from '../content/wordPicker';

const BOSS_ARCHETYPE_ORDER: readonly BossArchetype[] = [
  'mimic',
  'scrambler',
  'deadline',
  'hydra',
  'overlord',
];

export class EndlessSpawner {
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

  getSpawnInterval(paceFactor: number, level: number): number {
    const raw = 2.4 - (level - 1) * 0.11;
    return Math.max(0.58, raw / Math.max(0.68, paceFactor * 0.92));
  }

  getMaxActive(level: number): number {
    return Math.min(CONFIG.maxActiveEnemiesCap, CONFIG.maxActiveEnemiesBase + Math.floor((level - 1) * 0.75));
  }

  getWordLengthBounds(level: number, kind: EnemyKind, isSpark = false): { min: number; max: number } {
    if (isSpark) return { min: 2, max: 3 };
    if (kind === 'sprinter') {
      const bonus = Math.min(4, Math.floor((level - 1) / 3));
      return { min: 3 + Math.min(2, Math.floor(bonus / 2)), max: 4 + bonus };
    }
    if (kind === 'brute') {
      const grow = Math.min(9, Math.floor((level - 1) * 0.8));
      return { min: 6 + Math.min(5, Math.floor(grow / 2)), max: 9 + grow };
    }
    if (kind === 'juggernaut') {
      const grow = Math.min(6, Math.floor((level - 1) * 0.6));
      return { min: 5 + Math.min(3, Math.floor(grow / 2)), max: 7 + grow };
    }
    if (kind === 'risk') {
      const grow = Math.min(7, Math.floor((level - 1) * 0.7));
      return { min: 6 + Math.min(4, Math.floor(grow / 2)), max: 9 + grow };
    }
    if (kind === 'decoy') {
      return { min: 4, max: 6 + Math.min(3, Math.floor((level - 1) / 4)) };
    }
    // Grunt, splitter, bomber, siphon, jammer grow smoothly with level
    const min = Math.min(10, 3 + Math.floor((level - 1) * 0.55));
    const max = Math.min(18, 5 + Math.floor((level - 1) * 0.95));
    return { min, max: Math.max(min + 2, max) };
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
    level: number;
    targetTier: number;
    paceFactor: number;
    activeEnemies: Enemy[];
    nowSec: number;
    forceKind?: EnemyKind;
    isShieldMinion?: boolean;
    shieldOwnerId?: number;
    isSpark?: boolean;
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

    const kind = opts.forceKind ?? this.rollEnemyKind(opts.level);
    const bounds = this.getWordLengthBounds(opts.level, kind, opts.isSpark);
    const speedScale = 0.78 + opts.paceFactor * 0.34;

    let word: string;
    let speed: number;
    let basePoints: number;
    let armorLayers = 0;

    if (opts.isSpark) {
      word = this.wordPicker.pick(opts.packId, 0, activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseSprinterSpeed * 0.85 * speedScale;
      basePoints = 18;
    } else if (kind === 'sprinter') {
      word = this.wordPicker.pick(opts.packId, Math.max(0, opts.targetTier - 1), activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseSprinterSpeed * speedScale;
      basePoints = 35;
    } else if (kind === 'brute') {
      word = this.wordPicker.pick(opts.packId, Math.min(4, opts.targetTier + 1), activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseBruteSpeed * speedScale;
      basePoints = 65;
    } else if (kind === 'juggernaut') {
      word = this.wordPicker.pick(opts.packId, Math.min(4, opts.targetTier), activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseBruteSpeed * 0.84 * speedScale;
      basePoints = 95;
      armorLayers = 1;
    } else if (kind === 'splitter') {
      word = this.wordPicker.pick(opts.packId, Math.min(3, opts.targetTier), activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * 0.96 * speedScale;
      basePoints = 40;
    } else if (kind === 'bomber') {
      word = this.wordPicker.pick(opts.packId, Math.min(3, opts.targetTier), activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * 0.88 * speedScale;
      basePoints = 55;
    } else if (kind === 'siphon') {
      word = this.wordPicker.pick(opts.packId, Math.min(4, opts.targetTier + 1), activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * 0.78 * speedScale;
      basePoints = 60;
    } else if (kind === 'jammer') {
      word = this.wordPicker.pick(opts.packId, Math.min(4, opts.targetTier + 1), activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * 0.85 * speedScale;
      basePoints = 68;
    } else if (kind === 'risk') {
      word = this.wordPicker.pick(opts.packId, Math.min(4, opts.targetTier + 1), activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        preferRareLetters: true,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseRiskSpeed * speedScale;
      basePoints = 100;
    } else if (kind === 'decoy') {
      word = this.wordPicker.pickDecoy(opts.packId, activeFirst);
      speed = CONFIG.baseDecoySpeed * speedScale;
      basePoints = 5;
    } else {
      word = this.wordPicker.pick(opts.packId, opts.targetTier, activeFirst, {
        minLength: bounds.min,
        maxLength: bounds.max,
        fallbackFurthestOrder: furthestOrder,
      });
      speed = CONFIG.baseGruntSpeed * speedScale;
      basePoints = 20;
    }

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
      stunTimer: 0,
      flashTimer: 0,
      hadTypo: false,
      isShieldMinion: opts.isShieldMinion,
      shieldOwnerId: opts.shieldOwnerId,
      isSpark: opts.isSpark,
      armorLayers,
      spawnTime: opts.nowSec,
      hitShake: 0,
    };
  }

  pickFollowupWord(packId: WordPackId, activeEnemies: Enemy[], excludeEnemyId?: number): string {
    const activeFirst = new Set<string>();
    for (const e of activeEnemies) {
      if (excludeEnemyId !== undefined && e.id === excludeEnemyId) continue;
      const ch = e.word[e.typedIndex];
      if (ch) activeFirst.add(ch.toLowerCase());
    }
    return this.wordPicker.pick(packId, 0, activeFirst, { minLength: 3, maxLength: 5 });
  }

  /**
   * Spawns a boss seamlessly from the outer arena edge at a clean angle.
   */
  spawnBoss(opts: {
    level: number;
    paceFactor: number;
    nowSec: number;
    activeEnemies: Enemy[];
    preferredArchetype?: BossArchetype;
    avoidArchetypes?: Set<BossArchetype>;
  }): Enemy {
    let archetype = opts.preferredArchetype;
    if (!archetype) {
      const candidates = BOSS_ARCHETYPE_ORDER.filter((a) => !opts.avoidArchetypes?.has(a));
      archetype =
        candidates.length > 0
          ? this.rng.pick(candidates)
          : this.rng.pick(BOSS_ARCHETYPE_ORDER);
    }

    const bp = BOSS_BLUEPRINTS[archetype];
    const extraPhases = Math.min(2, Math.floor((opts.level - 1) / 6));
    const phaseCount = Math.min(bp.basePhrases.length, 3 + extraPhases);
    const shuffled = this.rng.shuffle(bp.basePhrases).slice(0, phaseCount);

    const isDeadline = archetype === 'deadline';
    const chargeMax = isDeadline
      ? Math.max(7.5, 13.5 / Math.max(0.75, opts.paceFactor * 0.85))
      : undefined;
    const firstPhrase = isDeadline ? this.rng.pick(bp.chargePhrases) : shuffled[0];

    const angle = this.pickCleanAngle(opts.activeEnemies);
    const tierLabel = opts.level >= 12 ? ` MK.${Math.floor(opts.level / 6)}` : '';

    return {
      id: this.nextId++,
      kind: 'boss',
      word: firstPhrase,
      typedIndex: 0,
      angle,
      distance: CONFIG.spawnDistance,
      speed: CONFIG.baseBossSpeed * Math.min(1.65, 0.85 + opts.level * 0.06),
      maxHp: phaseCount,
      hp: phaseCount,
      basePoints: 260 + opts.level * 45,
      stunTimer: 0,
      flashTimer: 0,
      hadTypo: false,
      bossArchetype: archetype,
      bossName: `${bp.name}${tierLabel}`,
      bossPhases: isDeadline
        ? Array.from({ length: phaseCount }, (_, i) =>
            i === 0 ? firstPhrase : bp.chargePhrases[i % bp.chargePhrases.length]
          )
        : shuffled,
      bossPhaseIndex: 0,
      isBonusCharge: isDeadline,
      chargeTimeMax: chargeMax,
      chargeTimeLeft: chargeMax,
      bossAbilityTimer:
        archetype === 'scrambler' ? 2.5 : archetype === 'hydra' ? 3.5 : archetype === 'overlord' ? 5.5 : undefined,
      spawnTime: opts.nowSec,
      hitShake: 0,
    };
  }

  private rollEnemyKind(level: number): EnemyKind {
    const riskChance = Math.min(0.22, 0.08 + level * 0.01);
    const r = this.rng.next();
    if (r < riskChance) return 'risk';
    if (r < riskChance + 0.16) return 'sprinter';
    if (level >= 2 && r < riskChance + 0.27) return 'splitter';
    if (level >= 2 && r < riskChance + 0.36) return 'bomber';
    if (level >= 3 && r < riskChance + 0.44) return 'juggernaut';
    if (level >= 4 && r < riskChance + 0.51) return 'siphon';
    if (level >= 5 && r < riskChance + 0.57) return 'jammer';
    if (level >= 2 && r < riskChance + 0.67) return 'brute';
    return 'grunt';
  }

  pickCleanAngle(active: Enemy[]): number {
    if (active.length === 0) return this.rng.range(0, Math.PI * 2);
    let bestAngle = this.rng.range(0, Math.PI * 2);
    let bestMinDist = -1;
    for (let attempt = 0; attempt < 14; attempt++) {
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
