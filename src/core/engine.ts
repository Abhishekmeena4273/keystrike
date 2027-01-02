import { CONFIG } from './config';
import { TypedEventBus } from './events';
import { createRandomSeedString, getDailySeedString, SeededRng } from './rng';
import type {
  ActiveCommandState,
  BossArchetype,
  CommandId,
  Enemy,
  GamePhase,
  GameSnapshot,
  RunSettings,
  RunStats,
  SoundPreset,
  WordPackId,
} from './types';
import { WordPicker, WORD_PACK_ORDER } from '../content/wordPicker';
import { COMMAND_MAP, getCommandCooldown } from '../content/commands';
import { BOSS_BLUEPRINTS } from '../content/bosses';
import { DifficultyTracker } from '../systems/difficulty';
import { calculateKillScore, getMaxStreakMult } from '../systems/scoring';
import { EndlessSpawner } from '../systems/spawner';
import { getCommandMatches, isCommandReady, resolveCommand } from '../input/commandParser';

export interface EngineCallbacks {
  onRunFinished?: (
    settings: RunSettings,
    stats: RunStats,
    netWpm: number,
    accuracy: number
  ) => {
    isNewBest: boolean;
    previousBestScore: number;
    xpEarned: number;
    skillPointsEarned: number;
  };
  onSettingsChanged?: (settings: RunSettings) => void;
  getLoadout?: () => Array<{ id: CommandId; level: number }>;
}

const SOUND_PRESET_ORDER: readonly SoundPreset[] = ['thock_synth', 'thock_only', 'mute'];

export class GameEngine {
  readonly bus: TypedEventBus;
  private rng: SeededRng;
  private wordPicker: WordPicker;
  private spawner: EndlessSpawner;
  private difficulty = new DifficultyTracker();
  private callbacks: EngineCallbacks;

  phase: GamePhase = 'title';
  settings: RunSettings;

  level = 1;
  levelProgress = 0;
  levelTarget = 10;
  bossesDefeated = 0;
  bossCooldownTimer: number = CONFIG.bossNoSpawnSec;
  private bossEligibleElapsed = 0;

  coreHp: number = CONFIG.startingCoreHp;
  maxCoreHp: number = CONFIG.startingCoreHp;
  coreInvulnTimer = 0;

  score = 0;
  cleanStreak = 0;
  streakMult = 1.0;

  lockedEnemyId: number | null = null;
  commandMode = false;
  commandBuffer = '';

  restartArmed = false;
  private restartArmTimer = 0;

  enemies: Enemy[] = [];
  commands: ActiveCommandState[] = [];

  iceTimer = 0;
  overdriveTimer = 0;
  timeSlowTimer = 0;
  commandsJammedTimer = 0;
  hitstopTimer = 0;
  shakeMag = 0;

  private combatElapsed = 0;
  private wpmSampleAccum = 0;

  private isNewBest = false;
  private previousBestScore = 0;

  stats: RunStats;

  constructor(
    bus?: TypedEventBus,
    initialSettings?: Partial<RunSettings>,
    callbacks?: EngineCallbacks
  ) {
    this.bus = bus ?? new TypedEventBus();
    this.callbacks = callbacks ?? {};
    this.settings = {
      wordPack: initialSettings?.wordPack ?? 'english',
      adaptiveEnabled: initialSettings?.adaptiveEnabled ?? true,
      isDaily: initialSettings?.isDaily ?? false,
      seed: initialSettings?.seed ?? createRandomSeedString(),
      soundPreset: initialSettings?.soundPreset ?? 'thock_synth',
      strictCase: initialSettings?.strictCase ?? false,
    };
    this.rng = new SeededRng(this.settings.seed);
    this.wordPicker = new WordPicker(this.rng);
    this.spawner = new EndlessSpawner(this.rng, this.wordPicker);
    this.stats = this.createEmptyStats();
  }

  // ===== TITLE & SETTINGS =====

  cycleWordPack(): void {
    const idx = WORD_PACK_ORDER.indexOf(this.settings.wordPack);
    this.settings.wordPack = WORD_PACK_ORDER[(idx + 1) % WORD_PACK_ORDER.length];
    this.callbacks.onSettingsChanged?.(this.settings);
    this.bus.emit('ui:dirty', undefined);
  }

  toggleAdaptive(): void {
    if (this.settings.isDaily) {
      this.bus.emit('toast', { text: 'Daily Seed uses fixed pacing', color: '#f59e0b' });
      return;
    }
    this.settings.adaptiveEnabled = !this.settings.adaptiveEnabled;
    this.callbacks.onSettingsChanged?.(this.settings);
    this.bus.emit('ui:dirty', undefined);
  }

  toggleDaily(): void {
    this.settings.isDaily = !this.settings.isDaily;
    if (this.settings.isDaily) {
      this.settings.seed = getDailySeedString();
      this.settings.adaptiveEnabled = false;
    } else {
      this.settings.seed = createRandomSeedString();
      this.settings.adaptiveEnabled = true;
    }
    this.callbacks.onSettingsChanged?.(this.settings);
    this.bus.emit('ui:dirty', undefined);
  }

  cycleSoundPreset(): void {
    const idx = SOUND_PRESET_ORDER.indexOf(this.settings.soundPreset);
    this.settings.soundPreset = SOUND_PRESET_ORDER[(idx + 1) % SOUND_PRESET_ORDER.length];
    this.callbacks.onSettingsChanged?.(this.settings);
    this.bus.emit('ui:dirty', undefined);
  }

  setWordPack(pack: WordPackId): void {
    this.settings.wordPack = pack;
    this.callbacks.onSettingsChanged?.(this.settings);
    this.bus.emit('ui:dirty', undefined);
  }

  setWeakKeyTargets(keys: string[]): void {
    this.wordPicker.setWeakKeyTargets(keys);
  }

  setCustomWords(words: string[]): void {
    this.wordPicker.setCustomWords(words);
  }

  // ===== RUN LIFECYCLE =====

  startNewRun(seedOverride?: string): void {
    if (seedOverride) {
      this.settings.seed = seedOverride;
    } else if (this.settings.isDaily) {
      this.settings.seed = getDailySeedString();
    } else {
      this.settings.seed = createRandomSeedString();
    }

    this.rng = new SeededRng(this.settings.seed);
    this.spawner.reset(this.rng);
    this.difficulty.reset();

    this.level = 1;
    this.levelProgress = 0;
    this.levelTarget = this.calcLevelTarget(1);
    this.bossesDefeated = 0;
    this.bossCooldownTimer = CONFIG.bossNoSpawnSec;
    this.bossEligibleElapsed = 0;

    this.coreHp = CONFIG.startingCoreHp;
    this.maxCoreHp = CONFIG.startingCoreHp;
    this.coreInvulnTimer = 0;

    this.score = 0;
    this.cleanStreak = 0;
    this.streakMult = 1.0;

    this.lockedEnemyId = null;
    this.commandMode = false;
    this.commandBuffer = '';
    this.restartArmed = false;
    this.restartArmTimer = 0;

    this.enemies = [];
    const loadout = this.callbacks.getLoadout?.() ?? [{ id: 'pulse', level: 1 }];
    this.commands = loadout.slice(0, CONFIG.maxEquippedCommands).map((c) => ({
      id: c.id,
      level: Math.max(1, Math.min(3, c.level)),
      cooldownLeft: 0,
    }));

    this.iceTimer = 0;
    this.overdriveTimer = 0;
    this.timeSlowTimer = 0;
    this.commandsJammedTimer = 0;
    this.hitstopTimer = 0;
    this.shakeMag = 0;

    this.combatElapsed = 0;
    this.wpmSampleAccum = 0;
    this.isNewBest = false;
    this.previousBestScore = 0;

    this.stats = this.createEmptyStats();
    this.setPhase('playing');

    this.spawner.resetSpawnTimer(0.35);
    this.spawnRegularEnemy();
    this.spawnRegularEnemy();
    this.bus.emit('run:restart', { seed: this.settings.seed });
  }

  restartRun(): void {
    this.startNewRun(this.settings.isDaily ? getDailySeedString() : undefined);
  }

  armRestart(): void {
    this.restartArmed = true;
    this.restartArmTimer = CONFIG.restartArmTimeoutSec;
    this.bus.emit('ui:dirty', undefined);
  }

  cancelRestartArm(): void {
    if (!this.restartArmed) return;
    this.restartArmed = false;
    this.restartArmTimer = 0;
    this.bus.emit('ui:dirty', undefined);
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
    } else if (this.phase === 'paused') {
      this.setPhase('playing');
    }
  }

  returnToTitle(): void {
    this.lockedEnemyId = null;
    this.commandMode = false;
    this.commandBuffer = '';
    this.restartArmed = false;
    this.enemies = [];
    this.setPhase('title');
  }

  finishRunToSummary(): void {
    this.stats.score = this.score;
    this.stats.levelReached = this.level;
    this.stats.bossesDefeated = this.bossesDefeated;
    this.stats.elapsedSec = Math.max(0.1, this.combatElapsed);
    const { netWpm, accuracy } = this.computeLiveMetrics();
    if (netWpm > this.stats.peakWpm) this.stats.peakWpm = netWpm;
    if (this.callbacks.onRunFinished) {
      const res = this.callbacks.onRunFinished(
        this.settings,
        structuredClone(this.stats),
        netWpm,
        accuracy
      );
      this.isNewBest = res.isNewBest;
      this.previousBestScore = res.previousBestScore;
      this.stats.xpEarned = res.xpEarned;
      this.stats.skillPointsEarned = res.skillPointsEarned;
    }
    this.setPhase('summary');
  }

  private setPhase(next: GamePhase): void {
    const from = this.phase;
    if (from === next) return;
    this.phase = next;
    this.bus.emit('phase:change', { from, to: next });
    this.bus.emit('ui:dirty', undefined);
  }

  private calcLevelTarget(level: number): number {
    return 10 + (level - 1) * 4;
  }

  private grantLevelProgress(amount: number): void {
    this.levelProgress += amount;
    while (this.levelProgress >= this.levelTarget) {
      this.levelProgress -= this.levelTarget;
      this.level += 1;
      this.levelTarget = this.calcLevelTarget(this.level);
      this.bus.emit('level:up', { level: this.level });
      this.bus.emit('fx:shockwave', { color: '#38bdf8', maxRadius: 0.78 });
      this.bus.emit('toast', { text: `LEVEL ${this.level}!`, color: '#38bdf8' });
    }
  }

  // ===== COMBAT INPUT =====

  getLockedEnemy(): Enemy | null {
    if (this.lockedEnemyId === null) return null;
    const found = this.enemies.find((e) => e.id === this.lockedEnemyId);
    if (!found) {
      this.lockedEnemyId = null;
      return null;
    }
    return found;
  }

  unlockTarget(): void {
    if (this.lockedEnemyId !== null) {
      this.lockedEnemyId = null;
      this.bus.emit('ui:dirty', undefined);
    }
  }

  enterCommandMode(): void {
    if (this.commandsJammedTimer > 0) {
      this.bus.emit('command:fail', { reason: 'Commands jammed by Overlord' });
      this.bus.emit('toast', { text: 'SIGNAL JAMMED!', color: '#f43f5e' });
      return;
    }
    this.commandMode = true;
    this.commandBuffer = '';
    this.bus.emit('command:mode', { active: true, buffer: '' });
    this.bus.emit('ui:dirty', undefined);
  }

  exitCommandMode(): void {
    this.commandMode = false;
    this.commandBuffer = '';
    this.bus.emit('command:mode', { active: false, buffer: '' });
    this.bus.emit('ui:dirty', undefined);
  }

  backspaceCommand(): void {
    if (this.commandBuffer.length === 0) {
      this.exitCommandMode();
      return;
    }
    this.commandBuffer = this.commandBuffer.slice(0, -1);
    this.bus.emit('command:mode', { active: true, buffer: this.commandBuffer });
    this.bus.emit('ui:dirty', undefined);
  }

  appendCommandChar(ch: string): void {
    this.commandBuffer += ch;
    const matches = getCommandMatches(this.commandBuffer, this.commands);
    if (matches.length === 0) {
      this.bus.emit('command:fail', { reason: `Unknown /${this.commandBuffer}` });
      this.bus.emit('command:mode', { active: true, buffer: this.commandBuffer });
      this.bus.emit('ui:dirty', undefined);
      return;
    }

    const exact = matches.find((m) => m.exact);
    if (exact && matches.length === 1) {
      this.submitCommand(true);
      return;
    }

    this.bus.emit('command:mode', { active: true, buffer: this.commandBuffer });
    this.bus.emit('ui:dirty', undefined);
  }

  submitCommand(autoTriggered: boolean): void {
    const resolved = resolveCommand(this.commandBuffer, this.commands, autoTriggered);
    if (!resolved) {
      this.bus.emit('command:fail', { reason: 'Unknown command' });
      this.exitCommandMode();
      return;
    }

    const cmd = this.commands.find((c) => c.id === resolved.id);
    if (!cmd) {
      this.exitCommandMode();
      return;
    }

    const def = COMMAND_MAP[cmd.id];
    if (!isCommandReady(cmd, def)) {
      this.bus.emit('command:fail', { reason: `${def.name} cooling down` });
      this.bus.emit('toast', { text: `/${def.keyword} ON COOLDOWN`, color: '#f59e0b' });
      this.exitCommandMode();
      return;
    }

    this.exitCommandMode();
    cmd.cooldownLeft = getCommandCooldown(cmd.id, cmd.level);
    this.executeCommandEffect(cmd);
    this.bus.emit('command:cast', {
      id: cmd.id,
      level: cmd.level,
      label: `/${def.keyword.toUpperCase()}`,
    });
    this.bus.emit('ui:dirty', undefined);
  }

  private executeCommandEffect(cmd: ActiveCommandState): void {
    if (cmd.id === 'nova') {
      const push = 0.24 + (cmd.level - 1) * 0.06;
      const stun = 0.8 + cmd.level * 0.6;
      this.shakeMag = Math.max(this.shakeMag, 9);
      this.bus.emit('fx:shockwave', { color: '#38bdf8', maxRadius: 0.95 });
      this.bus.emit('toast', { text: '/NOVA!', color: '#38bdf8' });

      for (const e of this.enemies.slice()) {
        if (e.kind === 'decoy') {
          this.removeEnemy(e.id);
          continue;
        }
        e.distance = Math.min(0.95, e.distance + (e.kind === 'boss' ? 0.14 : push));
        e.stunTimer = Math.max(e.stunTimer, stun);
        e.flashTimer = Math.max(e.flashTimer, 0.16);
      }
    } else if (cmd.id === 'ice') {
      const dur = cmd.level === 1 ? 4.0 : cmd.level === 2 ? 5.5 : 7.0;
      this.iceTimer = Math.max(this.iceTimer, dur);
      this.bus.emit('fx:shockwave', { color: '#67e8f9', maxRadius: 0.98 });
      this.bus.emit('toast', { text: `/ICE (${dur}s)`, color: '#67e8f9' });
    } else if (cmd.id === 'zap') {
      const targets = this.enemies
        .filter((e) => e.kind !== 'boss' && e.kind !== 'decoy')
        .sort((a, b) => a.distance - b.distance)
        .slice(0, cmd.level);
      if (targets.length === 0) {
        const boss = this.enemies.find((e) => e.kind === 'boss');
        if (boss) {
          boss.distance = Math.min(0.92, boss.distance + 0.14);
          boss.stunTimer = Math.max(boss.stunTimer, 1.5 + cmd.level);
          boss.flashTimer = Math.max(boss.flashTimer, 0.2);
          this.bus.emit('fx:beam', { color: '#a78bfa', targets: [boss], width: 3.5 });
        }
      } else {
        this.bus.emit('fx:beam', { color: '#a78bfa', targets, width: 3.5 });
        for (const t of targets) {
          this.killEnemy(t, false);
        }
      }
      this.bus.emit('toast', { text: `/ZAP ×${Math.max(1, targets.length)}`, color: '#a78bfa' });
      this.checkMimicShields();
    } else if (cmd.id === 'echo') {
      const targets = this.enemies
        .filter((e) => e.kind !== 'decoy')
        .sort((a, b) => a.distance - b.distance)
        .slice(0, cmd.level);
      const stun = 1.5 + cmd.level;
      for (const t of targets) {
        t.distance = Math.min(0.95, t.distance + (t.kind === 'boss' ? 0.12 : 0.22));
        t.stunTimer = Math.max(t.stunTimer, stun);
        t.flashTimer = Math.max(t.flashTimer, 0.18);
      }
      if (targets.length > 0) {
        this.bus.emit('fx:beam', { color: '#818cf8', targets, width: 2.8 });
        this.bus.emit('toast', { text: `/ECHO STUN ${stun}s`, color: '#818cf8' });
      }
    } else if (cmd.id === 'over') {
      const dur = cmd.level === 1 ? 6 : cmd.level === 2 ? 8 : 10;
      this.overdriveTimer = Math.max(this.overdriveTimer, dur);
      this.shakeMag = Math.max(this.shakeMag, 6);
      this.bus.emit('fx:shockwave', { color: '#f59e0b', maxRadius: 0.9 });
      this.bus.emit('toast', { text: `OVERDRIVE (${dur}s)`, color: '#f59e0b' });
    } else if (cmd.id === 'heal') {
      this.coreHp = Math.min(this.maxCoreHp, this.coreHp + 1);
      if (cmd.level >= 2) {
        for (const e of this.enemies) {
          e.distance = Math.min(0.95, e.distance + (e.kind === 'boss' ? 0.1 : 0.18));
          if (cmd.level >= 3) e.stunTimer = Math.max(e.stunTimer, 1.2);
        }
        this.bus.emit('fx:shockwave', { color: '#3fb950', maxRadius: 0.85 });
      }
      this.bus.emit('toast', { text: '+1 CORE INTEGRITY', color: '#3fb950' });
    } else if (cmd.id === 'pulse') {
      const stun = cmd.level === 1 ? 0.9 : cmd.level === 2 ? 1.4 : 2.0;
      this.bus.emit('fx:shockwave', { color: '#22d3ee', maxRadius: 0.72 });
      for (const e of this.enemies.slice()) {
        if (e.kind === 'decoy') {
          this.removeEnemy(e.id);
          continue;
        }
        e.distance = Math.min(0.95, e.distance + (e.kind === 'boss' ? 0.08 : 0.15));
        e.stunTimer = Math.max(e.stunTimer, stun);
      }
      this.bus.emit('toast', { text: '/PULSE!', color: '#22d3ee' });
    } else if (cmd.id === 'time') {
      const dur = cmd.level === 1 ? 5.0 : cmd.level === 2 ? 6.5 : 8.0;
      this.timeSlowTimer = Math.max(this.timeSlowTimer, dur);
      this.bus.emit('fx:shockwave', { color: '#c084fc', maxRadius: 0.92 });
      this.bus.emit('toast', { text: `/TIME (${dur}s)`, color: '#c084fc' });
    } else if (cmd.id === 'mark') {
      const targets = this.enemies
        .filter((e) => e.kind !== 'boss' && e.kind !== 'decoy' && e.kind !== 'risk')
        .sort((a, b) => a.distance - b.distance)
        .slice(0, cmd.level);
      for (const t of targets) {
        t.kind = 'risk';
        t.basePoints = Math.max(100, t.basePoints);
        t.flashTimer = 0.22;
      }
      if (targets.length > 0) {
        this.bus.emit('fx:shockwave', { color: '#facc15', maxRadius: 0.65 });
        this.bus.emit('toast', { text: `MARKED ${targets.length} BONUS!`, color: '#facc15' });
      }
    } else if (cmd.id === 'dash') {
      const target =
        this.getLockedEnemy() ??
        this.enemies
          .filter((e) => e.kind !== 'boss' && e.kind !== 'decoy' && !e.isShielded)
          .sort((a, b) => a.distance - b.distance)[0];
      if (target && target.kind !== 'boss') {
        if (cmd.level >= 2) {
          this.streakMult = Math.min(
            getMaxStreakMult(),
            Math.round((this.streakMult + 0.25) * 100) / 100
          );
        }
        this.bus.emit('fx:beam', { color: '#3fb950', targets: [target], width: 4 });
        this.killEnemy(target, false);
        this.bus.emit('toast', { text: '/DASH EXECUTE!', color: '#3fb950' });
      } else if (target && target.kind === 'boss' && !target.isShielded) {
        this.bus.emit('fx:beam', { color: '#3fb950', targets: [target], width: 4 });
        this.advanceBossPhase(target);
      }
    }
  }

  processCombatChar(rawKey: string): void {
    if (this.phase !== 'playing') return;

    this.stats.totalKeystrokes += 1;
    let target = this.getLockedEnemy();

    if (!target) {
      const lower = rawKey.toLowerCase();
      const matching = this.enemies
        .filter(
          (e) =>
            !e.isShielded &&
            e.typedIndex < e.word.length &&
            e.word[e.typedIndex].toLowerCase() === lower
        )
        .sort((a, b) => {
          if (a.kind === 'decoy' && b.kind !== 'decoy') return 1;
          if (b.kind === 'decoy' && a.kind !== 'decoy') return -1;
          return a.distance - b.distance;
        });

      if (matching.length === 0) {
        this.triggerHardcoreTypo(null, null, rawKey);
        return;
      }

      target = matching[0];
      this.lockedEnemyId = target.id;
    }

    if (target.isShielded) {
      this.bus.emit('toast', { text: 'SHIELDED — Clear minions first!', color: '#f59e0b' });
      this.triggerHardcoreTypo(target, null, rawKey);
      return;
    }

    const expected = target.word[target.typedIndex];
    const isMatch = expected !== undefined && this.charsMatch(expected, rawKey);

    if (expected) {
      const ek = expected.toLowerCase();
      this.stats.keyTotalCounts[ek] = (this.stats.keyTotalCounts[ek] ?? 0) + 1;
    }

    if (!isMatch) {
      target.hadTypo = true;
      this.triggerHardcoreTypo(target, expected ?? null, rawKey);
      return;
    }

    target.typedIndex += 1;
    target.flashTimer = 0.14;
    target.hitShake = 1.0;

    this.stats.correctChars += 1;
    this.cleanStreak += 1;
    if (this.cleanStreak > this.stats.maxStreak) {
      this.stats.maxStreak = this.cleanStreak;
    }
    if (
      this.cleanStreak === 25 ||
      this.cleanStreak === 50 ||
      this.cleanStreak === 100 ||
      this.cleanStreak === 150 ||
      this.cleanStreak === 200
    ) {
      this.bus.emit('toast', {
        text: `⚡ ${this.cleanStreak} KEY STREAK!`,
        color: this.cleanStreak >= 100 ? '#a78bfa' : '#38bdf8',
      });
    }

    this.streakMult = Math.min(
      getMaxStreakMult(),
      Math.round((this.streakMult + CONFIG.streakMultPerChar) * 100) / 100
    );
    if (this.streakMult > this.stats.peakMultiplier) {
      this.stats.peakMultiplier = this.streakMult;
    }

    this.difficulty.recordCleanKey(this.combatElapsed);

    const completed = target.typedIndex >= target.word.length;
    this.bus.emit('key:hit', {
      enemy: target,
      char: expected,
      streak: this.cleanStreak,
      streakMult: this.streakMult,
      killed: completed,
    });

    if (completed) {
      if (target.kind === 'decoy') {
        this.removeEnemy(target.id);
        this.lockedEnemyId = null;
        this.streakMult = Math.max(1, Math.round(this.streakMult * 0.75 * 100) / 100);
        this.bus.emit('toast', { text: 'DECOY MIRAGE!', color: '#f43f5e' });
        this.spawnRegularEnemy('sprinter');
      } else if (target.kind === 'boss') {
        this.advanceBossPhase(target);
      } else if ((target.armorLayers ?? 0) > 0) {
        // Juggernaut armor cracked -> shrink to core word AND RELEASE FOCUS!
        target.armorLayers = (target.armorLayers ?? 1) - 1;
        target.word = this.spawner.pickFollowupWord(this.settings.wordPack, this.enemies, target.id);
        target.typedIndex = 0;
        target.distance = Math.min(0.92, target.distance + 0.14);
        target.stunTimer = Math.max(target.stunTimer, 0.7);
        target.flashTimer = 0.25;
        this.lockedEnemyId = null; // FIX: Never auto-focus stage 2!
        this.shakeMag = Math.max(this.shakeMag, 6);
        this.bus.emit('score:pop', {
          enemyId: target.id,
          angle: target.angle,
          distance: target.distance,
          text: 'ARMOR CRACK!',
          color: '#f59e0b',
        });
      } else {
        this.killEnemy(target, false);
      }
    }

    this.bus.emit('ui:dirty', undefined);
  }

  private charsMatch(expected: string, got: string): boolean {
    if (this.settings.wordPack === 'code' && this.settings.strictCase) {
      return expected === got;
    }
    if (this.settings.wordPack === 'code') {
      if (/[A-Z]/.test(expected) && got !== expected) return expected.toLowerCase() === got.toLowerCase();
      return expected === got;
    }
    return expected.toLowerCase() === got.toLowerCase();
  }

  private triggerHardcoreTypo(enemy: Enemy | null, expected: string | null, got: string): void {
    this.stats.typos += 1;
    if (expected) {
      const ek = expected.toLowerCase();
      this.stats.keyErrorCounts[ek] = (this.stats.keyErrorCounts[ek] ?? 0) + 1;
    }

    const oldMult = this.streakMult;
    const newMult = Math.max(1.0, Math.round(oldMult * CONFIG.typoMultFactor * 100) / 100);
    this.streakMult = newMult;
    this.cleanStreak = 0;

    const canSurge = this.iceTimer <= 0 && this.overdriveTimer <= 0;
    if (canSurge) {
      const surge = CONFIG.typoSurgeDistance;
      for (const e of this.enemies.slice()) {
        if (e.kind === 'boss') {
          e.distance = Math.max(0, e.distance - surge * 0.35);
        } else {
          e.distance = Math.max(0, e.distance - surge);
        }
        e.flashTimer = Math.max(e.flashTimer, 0.16);
      }
      this.shakeMag = Math.max(this.shakeMag, 6.5);
    } else {
      this.shakeMag = Math.max(this.shakeMag, 2.8);
    }

    // Scrambler boss punishes typos with a surprise fake decoy
    const scrambler = this.enemies.find((e) => e.kind === 'boss' && e.bossArchetype === 'scrambler');
    if (scrambler && this.enemies.length < 14 && this.rng.next() < 0.5) {
      this.spawnRegularEnemy('decoy');
    }

    this.bus.emit('key:typo', {
      expected,
      got,
      enemy,
      oldMult,
      newMult,
      surged: canSurge,
    });

    if (canSurge) {
      for (const e of this.enemies.slice()) {
        if (e.distance <= CONFIG.coreRadiusNorm) {
          this.handleEnemyCoreImpact(e, true);
          break;
        }
      }
    }
    this.bus.emit('ui:dirty', undefined);
  }

  private advanceBossPhase(boss: Enemy): void {
    boss.hp -= 1;
    boss.bossPhaseIndex = (boss.bossPhaseIndex ?? 0) + 1;
    boss.distance = Math.min(0.84, boss.distance + 0.12);
    boss.flashTimer = 0.25;
    this.hitstopTimer = CONFIG.hitstopBigKillSec;
    this.shakeMag = Math.max(this.shakeMag, 10);

    // Clear remaining decoys on Scrambler phase break
    if (boss.bossArchetype === 'scrambler') {
      for (const e of this.enemies.slice()) {
        if (e.kind === 'decoy') this.removeEnemy(e.id);
      }
    }

    if (boss.hp <= 0) {
      this.killEnemy(boss, true);
      return;
    }

    const phaseBreakdown = calculateKillScore(boss, this.buildScoringCtx());
    const phasePoints = Math.round(phaseBreakdown.total * 0.55);
    this.score += phasePoints;
    if (phasePoints > this.stats.biggestHit) this.stats.biggestHit = phasePoints;
    this.bus.emit('score:pop', {
      enemyId: boss.id,
      isBoss: true,
      angle: boss.angle,
      distance: boss.distance,
      text: `+${phasePoints}`,
      sub: 'PHASE BREAK!',
      color: '#f43f5e',
      big: true,
    });

    const phases = boss.bossPhases ?? ['finish him'];
    boss.word = phases[boss.bossPhaseIndex % phases.length];
    boss.typedIndex = 0;
    boss.hadTypo = false;
    if (this.lockedEnemyId === boss.id) {
      this.lockedEnemyId = null; // Release focus so closer threats can be typed immediately
    }

    if (boss.bossArchetype === 'deadline' && boss.chargeTimeMax) {
      boss.chargeTimeLeft = boss.chargeTimeMax;
      boss.isBonusCharge = true;
    }

    // Mimic re-raises shield with 2 fresh minions on phase 2
    if (boss.bossArchetype === 'mimic' && boss.bossPhaseIndex === 1) {
      this.summonMimicShield(boss);
    }

    this.bus.emit('boss:phase', {
      enemy: boss,
      phaseIndex: boss.bossPhaseIndex,
      totalPhases: boss.maxHp,
    });
  }

  private summonMimicShield(boss: Enemy): void {
    boss.isShielded = true;
    if (this.lockedEnemyId === boss.id) {
      this.lockedEnemyId = null;
    }
    this.spawnRegularEnemy('grunt', true, boss.id);
    this.spawnRegularEnemy('grunt', true, boss.id);
    this.bus.emit('toast', { text: `${boss.bossName}: SHIELDED! Clear minions!`, color: '#f59e0b' });
  }

  private checkMimicShields(): void {
    for (const boss of this.enemies) {
      if (boss.kind !== 'boss' || !boss.isShielded) continue;
      const hasMinion = this.enemies.some((e) => e.isShieldMinion && e.shieldOwnerId === boss.id);
      if (!hasMinion) {
        boss.isShielded = false;
        this.bus.emit('fx:shockwave', { color: '#f59e0b', maxRadius: 0.72 });
        this.bus.emit('toast', { text: `${boss.bossName}: SHIELD BROKEN!`, color: '#3fb950' });
      }
    }
  }

  private killEnemy(enemy: Enemy, isBossKill: boolean): void {
    if (!this.enemies.some((e) => e.id === enemy.id)) return;
    this.removeEnemy(enemy.id);
    if (this.lockedEnemyId === enemy.id) this.lockedEnemyId = null;

    const breakdown = calculateKillScore(enemy, this.buildScoringCtx());
    this.score += breakdown.total;
    this.stats.kills += 1;
    if (isBossKill) {
      this.bossesDefeated += 1;
      this.stats.bossesDefeated = this.bossesDefeated;
    }
    if (breakdown.total > this.stats.biggestHit) {
      this.stats.biggestHit = breakdown.total;
    }

    this.grantLevelProgress(
      isBossKill ? 6 : Math.max(1, Math.round(enemy.word.length / 4))
    );

    this.hitstopTimer =
      isBossKill || enemy.kind === 'risk' || enemy.kind === 'brute'
        ? CONFIG.hitstopBigKillSec
        : CONFIG.hitstopKillSec;
    this.shakeMag = Math.max(this.shakeMag, isBossKill ? 14 : enemy.kind === 'risk' ? 7 : 3.2);

    this.bus.emit('enemy:kill', { enemy, breakdown });
    this.bus.emit('score:pop', {
      enemyId: enemy.id,
      isBoss: isBossKill,
      angle: enemy.angle,
      distance: enemy.distance,
      text: `+${breakdown.total}`,
      sub: breakdown.tags.slice(0, 2).join(' · ') || undefined,
      color: isBossKill ? '#f43f5e' : enemy.kind === 'risk' ? '#f59e0b' : '#3fb950',
      big: isBossKill || enemy.kind === 'risk',
    });

    // Special archetype on-kill effects
    if (!isBossKill && enemy.kind === 'splitter' && !enemy.isSpark && this.enemies.length < 13) {
      for (let i = 0; i < 2; i++) {
        const spark = this.spawner.spawnEnemy({
          packId: this.settings.wordPack,
          level: this.level,
          targetTier: 0,
          paceFactor: this.difficulty.getPaceFactor(this.combatElapsed, this.settings.adaptiveEnabled, this.level),
          activeEnemies: this.enemies,
          nowSec: this.combatElapsed,
          forceKind: 'sprinter',
          isSpark: true,
        });
        spark.distance = Math.min(0.92, Math.max(0.32, enemy.distance + 0.06));
        spark.angle = enemy.angle + (i === 0 ? -0.34 : 0.34);
        this.enemies.push(spark);
        this.bus.emit('enemy:spawn', { enemy: spark });
      }
      this.bus.emit('toast', { text: 'SPLIT ×2!', color: '#22d3ee' });
    } else if (!isBossKill && enemy.kind === 'bomber') {
      this.bus.emit('fx:shockwave', { color: '#fb923c', maxRadius: 0.65 });
      this.shakeMag = Math.max(this.shakeMag, 9);
      for (const other of this.enemies) {
        if (other.kind === 'decoy') continue;
        other.distance = Math.min(0.95, other.distance + (other.kind === 'boss' ? 0.1 : 0.22));
        other.stunTimer = Math.max(other.stunTimer, 1.35);
        other.flashTimer = Math.max(other.flashTimer, 0.18);
      }
      this.bus.emit('toast', { text: 'BOOM! SHOCKWAVE', color: '#fb923c' });
    }

    // If a Mimic boss dies, drop its remaining shield minions too
    if (isBossKill && enemy.bossArchetype === 'mimic') {
      for (const m of this.enemies.slice()) {
        if (m.isShieldMinion && m.shieldOwnerId === enemy.id) {
          m.isShieldMinion = false;
          m.shieldOwnerId = undefined;
        }
      }
    }

    this.checkMimicShields();
  }

  private removeEnemy(id: number): void {
    const idx = this.enemies.findIndex((e) => e.id === id);
    if (idx !== -1) this.enemies.splice(idx, 1);
  }

  private buildScoringCtx() {
    const ice = this.commands.find((c) => c.id === 'ice');
    const over = this.commands.find((c) => c.id === 'over');
    return {
      streakMult: this.streakMult,
      level: this.level,
      overdriveTimer: this.overdriveTimer,
      overdriveLevel: over?.level ?? 0,
      iceTimer: this.iceTimer,
      iceLevel: ice?.level ?? 0,
    };
  }

  private spawnRegularEnemy(
    forceKind?: Enemy['kind'],
    isShieldMinion = false,
    shieldOwnerId?: number
  ): void {
    const pace = this.difficulty.getPaceFactor(
      this.combatElapsed,
      this.settings.adaptiveEnabled,
      this.level
    );
    const tier = this.difficulty.getTargetTier(
      this.combatElapsed,
      this.settings.adaptiveEnabled,
      this.level
    );
    const e = this.spawner.spawnEnemy({
      packId: this.settings.wordPack,
      level: this.level,
      targetTier: tier,
      paceFactor: pace,
      activeEnemies: this.enemies,
      nowSec: this.combatElapsed,
      forceKind,
      isShieldMinion,
      shieldOwnerId,
    });
    this.enemies.push(e);
    this.bus.emit('enemy:spawn', { enemy: e });
  }

  /**
   * Seamless random multi-boss spawner:
   * - 60s no-spawn grace period at run start and after each boss spawn event
   * - Progressive random probability after 60s
   * - Escalating odds for 2+ simultaneous bosses at higher levels
   */
  private tickBossSpawner(dt: number): void {
    if (this.bossCooldownTimer > 0) {
      this.bossCooldownTimer = Math.max(0, this.bossCooldownTimer - dt);
      return;
    }

    const activeBosses = this.enemies.filter((e) => e.kind === 'boss');
    if (activeBosses.length >= CONFIG.bossMaxSimultaneousCap) return;

    this.bossEligibleElapsed += dt;
    const hazardPerSec = Math.min(
      0.22,
      0.018 + this.bossEligibleElapsed * 0.003 + Math.max(0, this.level - 1) * 0.0035
    );
    if (this.rng.next() < hazardPerSec * dt) {
      this.triggerBossSpawnEvent();
    }
  }

  triggerBossSpawnEvent(countOverride?: number): Enemy[] {
    const activeBosses = this.enemies.filter((e) => e.kind === 'boss');
    const availableSlots = Math.max(0, CONFIG.bossMaxSimultaneousCap - activeBosses.length);
    if (availableSlots <= 0) return [];

    let count = countOverride ?? 1;
    if (countOverride === undefined) {
      const r = this.rng.next();
      if (this.level >= 14) {
        count = r < 0.35 ? 3 : r < 0.85 ? 2 : 1;
      } else if (this.level >= 9) {
        count = r < 0.2 ? 3 : r < 0.72 ? 2 : 1;
      } else if (this.level >= 5) {
        const twoChance = Math.min(0.5, 0.2 + (this.level - 5) * 0.08);
        count = r < twoChance ? 2 : 1;
      } else {
        count = 1;
      }
    }
    count = Math.min(count, availableSlots);

    const pace = this.difficulty.getPaceFactor(
      this.combatElapsed,
      this.settings.adaptiveEnabled,
      this.level
    );
    const usedArchetypes = new Set<BossArchetype>(
      activeBosses.map((b) => b.bossArchetype).filter((a): a is BossArchetype => !!a)
    );

    const spawned: Enemy[] = [];
    for (let i = 0; i < count; i++) {
      const boss = this.spawner.spawnBoss({
        level: this.level,
        paceFactor: pace,
        nowSec: this.combatElapsed,
        activeEnemies: this.enemies,
        avoidArchetypes: usedArchetypes,
      });
      if (boss.bossArchetype) usedArchetypes.add(boss.bossArchetype);
      this.enemies.push(boss);
      spawned.push(boss);

      if (boss.bossArchetype === 'mimic') {
        this.summonMimicShield(boss);
      } else if (boss.bossArchetype === 'hydra') {
        this.spawnRegularEnemy('sprinter');
        this.spawnRegularEnemy('sprinter');
      }

      this.bus.emit('enemy:spawn', { enemy: boss });
    }

    const totalBosses = this.enemies.filter((e) => e.kind === 'boss').length;
    if (totalBosses > this.stats.maxSimultaneousBosses) {
      this.stats.maxSimultaneousBosses = totalBosses;
    }

    this.bossCooldownTimer = CONFIG.bossNoSpawnSec;
    this.bossEligibleElapsed = 0;
    this.shakeMag = Math.max(this.shakeMag, 8);
    this.bus.emit('fx:shockwave', { color: '#f43f5e', maxRadius: 0.96 });
    this.bus.emit('boss:spawn', { enemies: spawned });

    const names = spawned.map((b) => b.bossName).join(' & ');
    this.bus.emit('toast', {
      text: spawned.length > 1 ? `⚠ MULTI-BOSS: ${names}` : `⚠ BOSS: ${names}`,
      color: '#f43f5e',
    });
    this.bus.emit('ui:dirty', undefined);
    return spawned;
  }

  // ===== FIXED-TIMESTEP SIMULATION TICK =====

  step(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));

    if (this.restartArmed) {
      this.restartArmTimer -= dt;
      if (this.restartArmTimer <= 0) {
        this.restartArmed = false;
        this.bus.emit('ui:dirty', undefined);
      }
    }

    this.shakeMag = Math.max(0, this.shakeMag - dt * 36);
    if (this.phase !== 'playing') return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.combatElapsed += dt;
    this.stats.elapsedSec = this.combatElapsed;
    if (this.coreInvulnTimer > 0) this.coreInvulnTimer = Math.max(0, this.coreInvulnTimer - dt);
    if (this.iceTimer > 0) this.iceTimer = Math.max(0, this.iceTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.timeSlowTimer > 0) this.timeSlowTimer = Math.max(0, this.timeSlowTimer - dt);
    if (this.commandsJammedTimer > 0) {
      this.commandsJammedTimer = Math.max(0, this.commandsJammedTimer - dt);
    }

    // Command cooldowns (accelerated by /over, slowed by Siphon)
    const hasSiphon = this.enemies.some((e) => e.kind === 'siphon');
    const cdTick = (this.overdriveTimer > 0 ? dt * 1.6 : dt) * (hasSiphon ? 0.5 : 1.0);
    for (const c of this.commands) {
      if (c.cooldownLeft > 0) c.cooldownLeft = Math.max(0, c.cooldownLeft - cdTick);
    }

    // WPM sparkline sampling
    this.wpmSampleAccum += dt;
    if (this.wpmSampleAccum >= CONFIG.wpmSampleIntervalSec) {
      this.wpmSampleAccum = 0;
      const { netWpm } = this.computeLiveMetrics();
      this.stats.wpmHistory.push(netWpm);
      if (netWpm > this.stats.peakWpm) this.stats.peakWpm = netWpm;
    }

    // Continuous endless spawning
    const maxActive = this.spawner.getMaxActive(this.level);
    const pace = this.difficulty.getPaceFactor(
      this.combatElapsed,
      this.settings.adaptiveEnabled,
      this.level
    );
    const interval = this.spawner.getSpawnInterval(pace, this.level);
    const nonBossCount = this.enemies.filter((e) => e.kind !== 'boss' && e.kind !== 'decoy').length;
    if (nonBossCount < maxActive && this.spawner.tickSpawn(dt, interval)) {
      this.spawnRegularEnemy();
    } else if (this.enemies.length === 0) {
      this.spawnRegularEnemy();
      this.spawner.resetSpawnTimer(interval);
    }

    // Seamless random multi-boss spawner (60s grace period)
    this.tickBossSpawner(dt);

    // Boss active abilities
    for (const boss of this.enemies.slice()) {
      if (boss.kind !== 'boss') continue;
      if (boss.bossArchetype === 'scrambler') {
        boss.bossAbilityTimer = (boss.bossAbilityTimer ?? 5.0) - dt;
        const decoyCount = this.enemies.filter((e) => e.kind === 'decoy').length;
        if (boss.bossAbilityTimer <= 0 && decoyCount < 3) {
          boss.bossAbilityTimer = 4.8;
          this.spawnRegularEnemy('decoy');
        }
      } else if (boss.bossArchetype === 'overlord') {
        boss.bossAbilityTimer = (boss.bossAbilityTimer ?? 8.5) - dt;
        if (boss.bossAbilityTimer <= 0) {
          boss.bossAbilityTimer = 9.0;
          this.commandsJammedTimer = 3.0;
          this.spawnRegularEnemy(this.rng.next() < 0.5 ? 'jammer' : 'sprinter');
          this.bus.emit('toast', { text: 'OVERLORD JAMMED COMMANDS!', color: '#f43f5e' });
        }
      } else if (boss.bossArchetype === 'hydra') {
        boss.bossAbilityTimer = (boss.bossAbilityTimer ?? 5.5) - dt;
        if (boss.bossAbilityTimer <= 0 && this.enemies.length < maxActive + 3) {
          boss.bossAbilityTimer = 6.0;
          this.spawnRegularEnemy(this.rng.next() < 0.4 ? 'splitter' : 'sprinter');
        }
      } else if (boss.bossArchetype === 'deadline' && boss.chargeTimeLeft !== undefined) {
        boss.chargeTimeLeft -= this.iceTimer > 0 ? dt * 0.25 : dt;
        if (boss.chargeTimeLeft <= 0) {
          boss.chargeTimeLeft = boss.chargeTimeMax;
          this.shakeMag = Math.max(this.shakeMag, 12);
          this.streakMult = Math.max(1, Math.round(this.streakMult * 0.5 * 100) / 100);
          const bp = BOSS_BLUEPRINTS.deadline;
          boss.word = this.rng.pick(bp.chargePhrases);
          boss.typedIndex = 0;
          if (this.lockedEnemyId === boss.id) {
            this.lockedEnemyId = null;
          }
          this.spawnRegularEnemy('sprinter');
          this.spawnRegularEnemy('sprinter');
          this.bus.emit('boss:chargeFail', { enemy: boss });
          this.bus.emit('toast', { text: 'BELL RUNG! SURGE!', color: '#f43f5e' });
        }
      }
    }

    // Move ALL enemies inward (including bosses — no more harmless parking at 0.52!)
    const frozen = this.iceTimer > 0;
    const speedTimeFactor = this.timeSlowTimer > 0 ? 0.35 : 1.0;
    for (const e of this.enemies.slice()) {
      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.hitShake > 0) e.hitShake = Math.max(0, e.hitShake - dt * 8);

      if (frozen || e.stunTimer > 0) continue;

      e.distance -= e.speed * speedTimeFactor * dt;
      if (e.distance <= CONFIG.coreRadiusNorm) {
        this.handleEnemyCoreImpact(e);
      }
    }
  }

  private handleEnemyCoreImpact(enemy: Enemy, ignoreInvuln = false): void {
    const isBoss = enemy.kind === 'boss';
    if (!isBoss) {
      this.removeEnemy(enemy.id);
      if (this.lockedEnemyId === enemy.id) this.lockedEnemyId = null;
    }

    if (enemy.kind === 'decoy') {
      return;
    }

    this.checkMimicShields();

    if (!ignoreInvuln && this.coreInvulnTimer > 0) {
      if (isBoss) {
        enemy.distance = CONFIG.bossCoreReboundDistance;
        enemy.stunTimer = 0.6;
      }
      return;
    }

    this.coreHp -= 1;
    this.coreInvulnTimer = CONFIG.coreInvulnAfterHitSec;
    this.streakMult = Math.max(1.0, Math.round(this.streakMult * 0.5 * 100) / 100);
    this.cleanStreak = 0;
    this.shakeMag = Math.max(this.shakeMag, isBoss ? 20 : 16);

    if (isBoss) {
      enemy.distance = CONFIG.bossCoreReboundDistance;
      enemy.stunTimer = 0.75;
      this.bus.emit('toast', { text: `${enemy.bossName} HIT CORE!`, color: '#f43f5e' });
    }

    // Breathing room knockback
    for (const other of this.enemies) {
      if (other.id !== enemy.id && other.kind !== 'boss') {
        other.distance = Math.min(0.95, other.distance + 0.14);
      }
    }

    this.bus.emit('enemy:hitCore', { enemy, hpLeft: this.coreHp });
    this.bus.emit('fx:shockwave', { color: '#f43f5e', maxRadius: 0.78 });

    if (this.coreHp <= 0) {
      this.finishRunToSummary();
    }
    this.bus.emit('ui:dirty', undefined);
  }

  private computeLiveMetrics(): { rawWpm: number; netWpm: number; accuracy: number } {
    const mins = Math.max(1 / 60, this.combatElapsed / 60);
    const rawWpm = Math.round(this.stats.totalKeystrokes / 5 / mins);
    const netWpm = Math.round(this.stats.correctChars / 5 / mins);
    const accuracy =
      this.stats.totalKeystrokes === 0
        ? 100
        : Math.round((this.stats.correctChars / this.stats.totalKeystrokes) * 1000) / 10;
    return { rawWpm, netWpm, accuracy };
  }

  getSnapshot(): GameSnapshot {
    const { rawWpm, netWpm, accuracy } = this.computeLiveMetrics();
    return {
      phase: this.phase,
      settings: { ...this.settings },
      level: this.level,
      levelProgress: this.levelProgress,
      levelTarget: this.levelTarget,
      bossesDefeated: this.bossesDefeated,
      bossCooldownTimer: this.bossCooldownTimer,
      coreHp: this.coreHp,
      maxCoreHp: this.maxCoreHp,
      score: this.score,
      cleanStreak: this.cleanStreak,
      streakMult: this.streakMult,
      maxStreakMult: getMaxStreakMult(),
      lockedEnemyId: this.lockedEnemyId,
      commandMode: this.commandMode,
      commandBuffer: this.commandBuffer,
      restartArmed: this.restartArmed,
      enemies: this.enemies,
      commands: this.commands,
      iceTimer: this.iceTimer,
      overdriveTimer: this.overdriveTimer,
      timeSlowTimer: this.timeSlowTimer,
      commandsJammedTimer: this.commandsJammedTimer,
      hitstopTimer: this.hitstopTimer,
      shakeMag: this.shakeMag,
      rollingWpm: this.difficulty.getRollingWpm(this.combatElapsed),
      accuracy,
      rawWpm,
      netWpm,
      stats: this.stats,
      isNewBest: this.isNewBest,
      previousBestScore: this.previousBestScore,
    };
  }

  private createEmptyStats(): RunStats {
    return {
      seed: this.settings.seed,
      isDaily: this.settings.isDaily,
      wordPack: this.settings.wordPack,
      adaptiveEnabled: this.settings.adaptiveEnabled,
      score: 0,
      levelReached: 1,
      kills: 0,
      bossesDefeated: 0,
      correctChars: 0,
      totalKeystrokes: 0,
      typos: 0,
      maxStreak: 0,
      peakMultiplier: 1.0,
      peakWpm: 0,
      biggestHit: 0,
      elapsedSec: 0,
      xpEarned: 0,
      skillPointsEarned: 0,
      wpmHistory: [],
      keyErrorCounts: {},
      keyTotalCounts: {},
      maxSimultaneousBosses: 0,
    };
  }
}
