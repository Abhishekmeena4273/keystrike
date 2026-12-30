import { CONFIG } from './config';
import { TypedEventBus } from './events';
import { createRandomSeedString, getDailySeedString, SeededRng } from './rng';
import type {
  ActiveCommandState,
  ActiveWeaponState,
  BetweenWaveState,
  CommandId,
  Enemy,
  GamePhase,
  GameSnapshot,
  RunSettings,
  RunStats,
  SoundPreset,
  WeaponId,
  WordPackId,
} from './types';
import { WordPicker, WORD_PACK_ORDER } from '../content/wordPicker';
import { COMMAND_MAP, getCommandCooldown } from '../content/commands';
import { BOSS_BLUEPRINTS } from '../content/bosses';
import { rollWaveMutator, WAVE_MUTATORS } from '../content/mutators';
import { CORE_MAP, CORE_ORDER } from '../content/cores';
import { getAscensionDef } from '../content/ascensions';
import { getActiveSynergies } from '../content/synergies';
import { rollBossPacts } from '../content/pacts';
import type { CoreId, PactId, WaveMutatorId } from './types';
import { DifficultyTracker } from '../systems/difficulty';
import {
  calculateKillScore,
  getMaxStreakMult,
  getStreakGainPerChar,
  getTypoMultFactor,
  getTypoSurgeDistance,
  hasDoubleLetter,
} from '../systems/scoring';
import { WaveSpawner } from '../systems/spawner';
import { WeaponsSystem } from '../systems/weaponsSystem';
import { buildBetweenWave, rerollShop } from '../systems/shopSystem';
import { getCommandMatches, isCommandReady, resolveCommand } from '../input/commandParser';

export interface EngineCallbacks {
  onRunFinished?: (settings: RunSettings, stats: RunStats, netWpm: number, accuracy: number) => {
    isNewBest: boolean;
    previousBestScore: number;
  };
  onSettingsChanged?: (settings: RunSettings) => void;
}

const SOUND_PRESET_ORDER: readonly SoundPreset[] = ['thock_synth', 'thock_only', 'mute'];

export class GameEngine {
  readonly bus: TypedEventBus;
  private rng: SeededRng;
  private wordPicker: WordPicker;
  private spawner: WaveSpawner;
  private difficulty = new DifficultyTracker();
  private weaponsSystem = new WeaponsSystem();
  private callbacks: EngineCallbacks;

  phase: GamePhase = 'title';
  settings: RunSettings;

  sector = 1;
  wave = 1;
  waveKills = 0;
  waveTargetKills = 9;
  waveSpawnedCount = 0;

  coreHp: number = CONFIG.startingCoreHp;
  maxCoreHp: number = CONFIG.startingCoreHp;
  coreInvulnTimer = 0;

  gold: number = CONFIG.startingGold;
  score = 0;
  cleanStreak = 0;
  streakMult = 1.0;

  lockedEnemyId: number | null = null;
  commandMode = false;
  commandBuffer = '';

  restartArmed = false;
  private restartArmTimer = 0;

  enemies: Enemy[] = [];
  perks: Record<string, number> = {};
  commands: ActiveCommandState[] = [];
  weapons: ActiveWeaponState[] = [];

  iceTimer = 0;
  overdriveTimer = 0;
  timeSlowTimer = 0;
  typoAlchemistArmed = false;
  safetyLatchReady = false;
  private typoAlchemistUsedThisWave = false;
  waveMutator: WaveMutatorId | null = null;
  commandsJammedTimer = 0;
  hitstopTimer = 0;
  shakeMag = 0;
  scarTissueStacks = 0;
  activePacts: PactId[] = [];
  private announcedSynergies = new Set<string>();
  private lastClearedBoss = false;

  betweenWave: BetweenWaveState | null = null;

  private simTime = 0;
  private combatElapsed = 0;
  private wpmSampleAccum = 0;
  private lastKillTime = -999;
  private killCountForEcho = 0;
  private bossMinionSpawned = false;
  private bossDecoyTimer = 0;
  private bossOverlordTimer = 0;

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
      coreId: initialSettings?.coreId ?? 'striker',
      ascensionLevel: initialSettings?.ascensionLevel ?? 0,
    };
    this.rng = new SeededRng(this.settings.seed);
    this.wordPicker = new WordPicker(this.rng);
    this.spawner = new WaveSpawner(this.rng, this.wordPicker);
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

  cycleCore(): void {
    const cur = this.settings.coreId ?? 'striker';
    const idx = CORE_ORDER.indexOf(cur);
    this.settings.coreId = CORE_ORDER[(idx + 1) % CORE_ORDER.length];
    this.callbacks.onSettingsChanged?.(this.settings);
    this.bus.emit('ui:dirty', undefined);
  }

  setCore(coreId: CoreId): void {
    this.settings.coreId = coreId;
    this.callbacks.onSettingsChanged?.(this.settings);
    this.bus.emit('ui:dirty', undefined);
  }

  setWeakKeyTargets(keys: string[]): void {
    this.wordPicker.setWeakKeyTargets(keys);
  }

  setCustomWords(words: string[]): void {
    this.wordPicker.setCustomWords(words);
  }

  cycleAscension(): void {
    const cur = this.settings.ascensionLevel ?? 0;
    this.settings.ascensionLevel = (cur + 1) % 6;
    this.callbacks.onSettingsChanged?.(this.settings);
    this.bus.emit('ui:dirty', undefined);
  }

  private getCoreDef() {
    return CORE_MAP[this.settings.coreId ?? 'striker'];
  }

  private getAscension() {
    return getAscensionDef(this.settings.ascensionLevel ?? 0);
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

    const core = this.getCoreDef();
    this.sector = 1;
    this.wave = 1;
    this.coreHp = core.startingHp;
    this.maxCoreHp = core.startingHp;
    this.coreInvulnTimer = 0;

    this.gold = core.startingGold;
    this.score = 0;
    this.cleanStreak = 0;
    this.streakMult = 1.0;

    this.lockedEnemyId = null;
    this.commandMode = false;
    this.commandBuffer = '';
    this.restartArmed = false;
    this.restartArmTimer = 0;

    this.enemies = [];
    this.perks = { ...core.startingPerks };
    this.commands = core.startingCommands.map((id) => ({
      id,
      level: 1,
      cooldownLeft: 0,
      usesLeftThisWave: 99,
    }));
    this.weapons = core.startingWeapons.map((id) => ({
      id,
      level: 1,
      counter: 0,
      pulseTimer: 0,
    }));

    this.iceTimer = 0;
    this.overdriveTimer = 0;
    this.timeSlowTimer = 0;
    this.typoAlchemistArmed = false;
    this.typoAlchemistUsedThisWave = false;
    this.safetyLatchReady = false;
    this.waveMutator = null;
    this.commandsJammedTimer = 0;
    this.hitstopTimer = 0;
    this.shakeMag = 0;
    this.scarTissueStacks = 0;
    this.activePacts = [];
    this.announcedSynergies.clear();
    this.lastClearedBoss = false;
    this.betweenWave = null;

    this.simTime = 0;
    this.combatElapsed = 0;
    this.wpmSampleAccum = 0;
    this.lastKillTime = -999;
    this.killCountForEcho = 0;
    this.isNewBest = false;
    this.previousBestScore = 0;

    this.stats = this.createEmptyStats();
    this.setPhase('playing');
    this.startWave(1, 1);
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
    this.betweenWave = null;
    this.setPhase('title');
  }

  continueEndless(): void {
    if (this.phase !== 'sector_victory') return;
    this.enterBetweenWave();
  }

  finishRunToSummary(victory: boolean): void {
    this.stats.victory = victory;
    this.stats.score = this.score;
    this.stats.sector = this.sector;
    this.stats.wave = this.wave;
    this.stats.elapsedSec = Math.max(0.1, this.combatElapsed);
    const { netWpm, accuracy } = this.computeLiveMetrics();
    if (this.callbacks.onRunFinished) {
      const res = this.callbacks.onRunFinished(this.settings, structuredClone(this.stats), netWpm, accuracy);
      this.isNewBest = res.isNewBest;
      this.previousBestScore = res.previousBestScore;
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

  // ===== WAVE MANAGEMENT =====

  private startWave(sector: number, wave: number): void {
    this.sector = sector;
    this.wave = wave;
    const waveInSector = ((wave - 1) % CONFIG.wavesPerSector) + 1;
    const isBoss = waveInSector === CONFIG.wavesPerSector;

    this.waveKills = 0;
    this.waveSpawnedCount = 0;
    this.waveTargetKills = this.spawner.getWaveTargetKills(sector, waveInSector);
    this.enemies = [];
    this.lockedEnemyId = null;
    this.commandMode = false;
    this.commandBuffer = '';
    this.betweenWave = null;
    this.bossMinionSpawned = false;
    this.bossDecoyTimer = 2.0;
    this.bossOverlordTimer = 4.0;
    this.commandsJammedTimer = 0;
    this.waveMutator = rollWaveMutator(this.rng, sector, waveInSector);

    // Per-wave resets
    this.safetyLatchReady = (this.perks['safety_latch'] ?? 0) > 0;
    this.typoAlchemistUsedThisWave = false;
    this.typoAlchemistArmed = false;
    const tactician = (this.perks['tactician'] ?? 0) > 0;
    for (const c of this.commands) {
      const def = COMMAND_MAP[c.id];
      if (def.perWaveLimit !== undefined) {
        c.usesLeftThisWave = def.perWaveLimit;
      }
      c.cooldownLeft = tactician ? 0 : Math.max(0, c.cooldownLeft * 0.5);
    }

    if (isBoss) {
      const pace = this.difficulty.getPaceFactor(this.combatElapsed, this.settings.adaptiveEnabled, wave);
      const boss = this.spawner.spawnBoss(sector, pace, this.combatElapsed);
      this.enemies.push(boss);
      this.waveSpawnedCount = 1;
      if (boss.bossArchetype === 'hydra') {
        this.spawnRegularEnemy('sprinter');
        this.spawnRegularEnemy('sprinter');
      }
      this.bus.emit('enemy:spawn', { enemy: boss });
      this.bus.emit('wave:start', { sector, wave, isBoss: true, bossName: boss.bossName });
      this.bus.emit('toast', { text: `BOSS: ${boss.bossName}`, color: '#f43f5e' });
    } else {
      this.spawner.resetSpawnTimer(0.25);
      // Spawn 2 initial threats immediately so action starts frame 1!
      this.spawnRegularEnemy();
      this.spawnRegularEnemy();
      this.bus.emit('wave:start', { sector, wave, isBoss: false });
      if (this.waveMutator) {
        const mut = WAVE_MUTATORS[this.waveMutator];
        this.bus.emit('toast', { text: `MUTATOR: ${mut.name}`, color: mut.color });
      }
    }
    this.bus.emit('ui:dirty', undefined);
  }

  private enterBetweenWave(): void {
    this.bus.emit('wave:clear', { sector: this.sector, wave: this.wave });
    const core = this.getCoreDef();
    const bw = buildBetweenWave({
      rng: this.rng,
      sector: this.sector,
      wave: this.wave,
      gold: this.gold,
      perks: this.perks,
      commands: this.commands,
      weapons: this.weapons,
      coreHp: this.coreHp,
      maxCoreHp: this.maxCoreHp,
      allowWeapons: core.allowWeapons,
      extraShopSlots: core.extraShopSlots,
    });
    if (this.lastClearedBoss) {
      bw.bossPacts = rollBossPacts(this.rng, this.maxCoreHp).map((p) => ({ ...p, taken: false }));
      this.lastClearedBoss = false;
    }
    this.gold += bw.waveGoldBonus + bw.interestEarned;
    this.betweenWave = bw;
    this.setPhase('between_wave');
  }

  // ===== SHOP & DRAFT ACTIONS =====

  pickDraftCard(index: number): void {
    if (this.phase !== 'between_wave' || !this.betweenWave) return;
    if (this.betweenWave.draftPicked) return;
    const card = this.betweenWave.draftCards[index];
    if (!card) return;

    card.picked = true;
    this.betweenWave.draftPicked = true;
    this.perks[card.perk.id] = (this.perks[card.perk.id] ?? 0) + 1;

    if (card.perk.id === 'core_plating') {
      this.maxCoreHp = Math.min(CONFIG.maxCoreHpCap, this.maxCoreHp + 1);
      this.coreHp = Math.min(this.maxCoreHp, this.coreHp + 1);
    }
    if (card.perk.id === 'safety_latch') {
      this.safetyLatchReady = true;
    }

    this.bus.emit('perk:trigger', { id: card.perk.id });
    this.bus.emit('toast', { text: `EQUIPPED: ${card.perk.name}`, color: '#3fb950' });
    this.checkNewSynergies();
    this.bus.emit('ui:dirty', undefined);
  }

  takeBossPact(index: number): void {
    if (this.phase !== 'between_wave' || !this.betweenWave?.bossPacts) return;
    const pact = this.betweenWave.bossPacts[index];
    if (!pact || pact.taken) return;
    if (pact.id === 'blood_bargain' && this.maxCoreHp <= 1) return;

    pact.taken = true;
    this.activePacts.push(pact.id);

    if (pact.id === 'blood_bargain') {
      this.maxCoreHp = Math.max(1, this.maxCoreHp - 1);
      this.coreHp = Math.min(this.coreHp, this.maxCoreHp);
    } else if (pact.id === 'golden_greed') {
      this.gold += 110;
    } else if (pact.id === 'overclocked_fate') {
      const upgradeable = this.commands.filter((c) => c.level < 3);
      if (upgradeable.length > 0) {
        const chosen = this.rng.pick(upgradeable);
        chosen.level += 1;
      } else {
        this.gold += 60;
      }
    }

    this.bus.emit('toast', { text: `PACT SEALED: ${pact.name}`, color: pact.color });
    this.bus.emit('ui:dirty', undefined);
  }

  private checkNewSynergies(): void {
    const syns = getActiveSynergies(this.perks, this.commands, this.weapons);
    for (const s of syns) {
      if (!this.announcedSynergies.has(s.id)) {
        this.announcedSynergies.add(s.id);
        this.bus.emit('toast', { text: `★ SYNERGY: ${s.name}!`, color: s.color });
      }
    }
  }

  private getPactBonuses() {
    let scoreMult = 1.0;
    let speedMult = 1.0;
    let surgeMult = 1.0;
    let capBonus = 0;
    for (const p of this.activePacts) {
      if (p === 'blood_bargain') scoreMult *= 1.5;
      if (p === 'golden_greed') speedMult *= 1.1;
      if (p === 'overclocked_fate') surgeMult *= 1.2;
      if (p === 'glass_crown') {
        capBonus += 0.8;
        speedMult *= 1.15;
      }
    }
    return { scoreMult, speedMult, surgeMult, capBonus };
  }

  buyShopOffer(index: number): void {
    if (this.phase !== 'between_wave' || !this.betweenWave) return;
    const offer = this.betweenWave.shopOffers[index];
    if (!offer || offer.purchased) return;
    if (this.gold < offer.cost) {
      this.bus.emit('command:fail', { reason: 'Not enough Gold' });
      this.bus.emit('toast', { text: `Need ${offer.cost}g`, color: '#f43f5e' });
      return;
    }

    this.gold -= offer.cost;
    offer.purchased = true;

    if (offer.kind === 'repair') {
      if (this.coreHp < this.maxCoreHp) this.coreHp += 1;
      this.bus.emit('toast', { text: '+1 CORE HP', color: '#3fb950' });
    } else if (offer.kind === 'command_unlock') {
      const id = offer.targetId as CommandId;
      this.commands.push({ id, level: 1, cooldownLeft: 0, usesLeftThisWave: 1 });
      this.bus.emit('toast', { text: `UNLOCKED ${offer.name}`, color: '#38bdf8' });
    } else if (offer.kind === 'command_upgrade') {
      const cmd = this.commands.find((c) => c.id === offer.targetId);
      if (cmd) cmd.level = Math.min(3, cmd.level + 1);
      this.bus.emit('toast', { text: `UPGRADED ${offer.name}`, color: '#38bdf8' });
    } else if (offer.kind === 'weapon_unlock') {
      const id = offer.targetId as WeaponId;
      this.weapons.push({ id, level: 1, counter: 0, pulseTimer: 0 });
      this.bus.emit('toast', { text: `EQUIPPED ${offer.name}`, color: '#f59e0b' });
    } else if (offer.kind === 'weapon_upgrade') {
      const w = this.weapons.find((wp) => wp.id === offer.targetId);
      if (w) w.level = Math.min(3, w.level + 1);
      this.bus.emit('toast', { text: `UPGRADED ${offer.name}`, color: '#f59e0b' });
    }

    this.checkNewSynergies();
    this.bus.emit('ui:dirty', undefined);
  }

  rerollCurrentShop(): void {
    if (this.phase !== 'between_wave' || !this.betweenWave) return;
    if (this.gold < this.betweenWave.rerollCost) {
      this.bus.emit('command:fail', { reason: 'Not enough Gold to reroll' });
      this.bus.emit('toast', { text: `Need ${this.betweenWave.rerollCost}g to reroll`, color: '#f43f5e' });
      return;
    }
    this.gold -= this.betweenWave.rerollCost;
    const core = this.getCoreDef();
    this.betweenWave = rerollShop(
      this.betweenWave,
      this.rng,
      this.commands,
      this.weapons,
      this.coreHp,
      this.maxCoreHp,
      this.perks,
      core.allowWeapons,
      core.extraShopSlots
    );
    this.bus.emit('ui:dirty', undefined);
  }

  startNextWave(): void {
    if (this.phase !== 'between_wave') return;
    const nextWave = this.wave + 1;
    const nextSector = Math.floor((nextWave - 1) / CONFIG.wavesPerSector) + 1;
    this.setPhase('playing');
    this.startWave(nextSector, nextWave);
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
      // Soft fail flash & exit if gibberish? Keep buffer so player can backspace!
      this.bus.emit('command:fail', { reason: `Unknown /${this.commandBuffer}` });
      this.bus.emit('command:mode', { active: true, buffer: this.commandBuffer });
      this.bus.emit('ui:dirty', undefined);
      return;
    }

    // Auto-fire exact unique command match for blistering hacker flow!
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

    // Execute command!
    this.exitCommandMode();
    if (def.perWaveLimit !== undefined) {
      cmd.usesLeftThisWave -= 1;
    } else {
      cmd.cooldownLeft = getCommandCooldown(cmd.id, cmd.level);
    }

    this.executeCommandEffect(cmd);
    this.bus.emit('command:cast', { id: cmd.id, level: cmd.level, label: `/${def.keyword.toUpperCase()}` });
    this.bus.emit('ui:dirty', undefined);
  }

  private executeCommandEffect(cmd: ActiveCommandState): void {
    if (cmd.id === 'nova') {
      const push = 0.24 + (cmd.level - 1) * 0.06;
      const stun = 0.6 + cmd.level * 0.6;
      this.shakeMag = Math.max(this.shakeMag, 9);
      this.bus.emit('fx:shockwave', { color: '#38bdf8', maxRadius: 0.95 });
      this.bus.emit('toast', { text: '/NOVA!', color: '#38bdf8' });

      const snapshot = this.enemies.slice();
      for (const e of snapshot) {
        if (e.kind === 'decoy') {
          this.removeEnemy(e.id);
          continue;
        }
        e.distance = Math.min(0.95, e.distance + (e.kind === 'boss' ? 0.1 : push));
        e.stunTimer = Math.max(e.stunTimer, stun);
        e.flashTimer = Math.max(e.flashTimer, 0.16);
      }
    } else if (cmd.id === 'ice') {
      const dur = cmd.level === 1 ? 4.0 : cmd.level === 2 ? 5.5 : 7.0;
      this.iceTimer = Math.max(this.iceTimer, dur);
      this.bus.emit('fx:shockwave', { color: '#67e8f9', maxRadius: 0.98 });
      this.bus.emit('toast', { text: `/ICE (${dur}s)`, color: '#67e8f9' });
    } else if (cmd.id === 'zap') {
      const count = cmd.level;
      const targets = this.enemies
        .filter((e) => e.kind !== 'boss' && e.kind !== 'decoy')
        .sort((a, b) => a.distance - b.distance)
        .slice(0, count);
      if (targets.length === 0) {
        const boss = this.enemies.find((e) => e.kind === 'boss');
        if (boss) {
          boss.distance = Math.min(0.9, boss.distance + 0.12);
          boss.stunTimer = Math.max(boss.stunTimer, 1.5 + cmd.level);
          boss.flashTimer = Math.max(boss.flashTimer, 0.2);
          this.bus.emit('weapon:fire', { id: 'coil', targets: [boss] });
        }
      } else {
        for (const t of targets) {
          this.killEnemy(t, false, '/ZAP');
        }
        this.bus.emit('weapon:fire', { id: 'coil', targets });
      }
      this.bus.emit('toast', { text: `/ZAP x${Math.max(1, targets.length)}`, color: '#a78bfa' });
      this.checkMimicShield();
    } else if (cmd.id === 'echo') {
      const targets = this.enemies
        .filter((e) => e.kind !== 'decoy')
        .sort((a, b) => a.distance - b.distance)
        .slice(0, cmd.level);
      const stun = 1.5 + cmd.level;
      for (const t of targets) {
        t.distance = Math.min(0.95, t.distance + (t.kind === 'boss' ? 0.1 : 0.22));
        t.stunTimer = Math.max(t.stunTimer, stun);
        t.flashTimer = Math.max(t.flashTimer, 0.18);
      }
      if (targets.length > 0) {
        this.bus.emit('weapon:fire', { id: 'sentry', targets });
        this.bus.emit('toast', { text: `/ECHO STUN ${stun}s`, color: '#38bdf8' });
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
          e.distance = Math.min(0.95, e.distance + 0.16);
        }
        this.bus.emit('fx:shockwave', { color: '#3fb950', maxRadius: 0.8 });
      }
      this.bus.emit('toast', { text: '+1 CORE INTEGRITY', color: '#3fb950' });
    } else if (cmd.id === 'pulse') {
      const stun = cmd.level === 1 ? 0.8 : cmd.level === 2 ? 1.3 : 1.8;
      this.bus.emit('fx:shockwave', { color: '#22d3ee', maxRadius: 0.72 });
      for (const e of this.enemies.slice()) {
        if (e.kind === 'decoy') {
          this.removeEnemy(e.id);
          continue;
        }
        e.distance = Math.min(0.95, e.distance + (e.kind === 'boss' ? 0.06 : 0.14));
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
        t.goldValue = Math.max(24, t.goldValue + 18);
        t.basePoints = Math.max(85, t.basePoints);
        t.flashTimer = 0.22;
      }
      if (targets.length > 0) {
        this.bus.emit('fx:shockwave', { color: '#f59e0b', maxRadius: 0.65 });
        this.bus.emit('toast', { text: `MARKED ${targets.length} GOLD!`, color: '#f59e0b' });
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
            getMaxStreakMult(this.perks, this.commands, this.weapons),
            Math.round((this.streakMult + 0.2) * 100) / 100
          );
        }
        this.bus.emit('weapon:fire', { id: 'rail', targets: [target] });
        this.killEnemy(target, false, '/DASH');
        this.bus.emit('toast', { text: '/DASH EXECUTE!', color: '#3fb950' });
      } else if (target && target.kind === 'boss' && !target.isShielded) {
        this.advanceBossPhase(target);
      }
    }
  }

  /**
   * Core combat typing handler:
   * - Zero target stealing once locked
   * - Hardcore Typo Risk: halves multiplier & surges enemies forward, while preserving typedIndex!
   */
  processCombatChar(rawKey: string): void {
    if (this.phase !== 'playing') return;

    this.stats.totalKeystrokes += 1;
    let target = this.getLockedEnemy();

    if (!target) {
      // Acquire new target: prefer non-decoy non-shielded matches, closest first
      const lower = rawKey.toLowerCase();
      const matching = this.enemies
        .filter((e) => !e.isShielded && e.typedIndex < e.word.length && e.word[e.typedIndex].toLowerCase() === lower)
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

    // Track per-key accuracy stats
    if (expected) {
      const ek = expected.toLowerCase();
      this.stats.keyTotalCounts[ek] = (this.stats.keyTotalCounts[ek] ?? 0) + 1;
    }

    if (!isMatch) {
      target.hadTypo = true;
      this.triggerHardcoreTypo(target, expected ?? null, rawKey);
      return;
    }

    // Decoy Mirage check (Sector 2 boss): finishing a decoy triggers minor penalty & spawns Sprinter!
    // Handle hit normally so player sees feedback immediately.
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

    const maxMult = getMaxStreakMult(this.perks, this.commands, this.weapons, this.getPactBonuses().capBonus);
    const gain = getStreakGainPerChar(this.perks, target.typedIndex - 1) * this.getCoreDef().streakGainMult;
    this.streakMult = Math.min(maxMult, Math.round((this.streakMult + gain) * 100) / 100);
    if (this.streakMult > this.stats.peakMultiplier) {
      this.stats.peakMultiplier = this.streakMult;
    }

    this.difficulty.recordCleanKey(this.combatElapsed);

    // Auto-weapon clean key triggers (e.g., Sentry Turret)
    const wEvents = this.weaponsSystem.onCleanKey(this.weapons, this.enemies);
    this.applyWeaponResults(wEvents);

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
        // Juggernaut outer armor cracked -> reveal core word!
        target.armorLayers = (target.armorLayers ?? 1) - 1;
        target.word = this.spawner.pickFollowupWord(this.settings.wordPack, this.enemies);
        target.typedIndex = 0;
        target.distance = Math.min(0.92, target.distance + 0.14);
        target.stunTimer = Math.max(target.stunTimer, 0.7);
        target.flashTimer = 0.25;
        this.shakeMag = Math.max(this.shakeMag, 6);
        this.bus.emit('score:pop', {
          angle: target.angle,
          distance: target.distance,
          text: 'ARMOR CRACK!',
          color: '#f59e0b',
        });
      } else {
        this.killEnemy(target, false, 'type');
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

    // Safety Latch perk absorbs first typo per wave!
    if (this.safetyLatchReady) {
      this.safetyLatchReady = false;
      this.bus.emit('toast', { text: 'LATCH ABSORBED TYPO!', color: '#38bdf8' });
      this.bus.emit('key:typo', {
        expected,
        got,
        enemy,
        oldMult: this.streakMult,
        newMult: this.streakMult,
        surged: false,
        absorbedByLatch: true,
      });
      this.bus.emit('ui:dirty', undefined);
      return;
    }

    const oldMult = this.streakMult;
    const factor = getTypoMultFactor(this.perks);
    const newMult = Math.max(1.0, Math.round(oldMult * factor * 100) / 100);
    this.streakMult = newMult;
    this.cleanStreak = 0;

    if ((this.perks['typo_alchemist'] ?? 0) > 0 && !this.typoAlchemistUsedThisWave) {
      this.typoAlchemistUsedThisWave = true;
      this.typoAlchemistArmed = true;
      this.bus.emit('toast', { text: 'ALCHEMIST CHARGED!', color: '#a78bfa' });
    }

    // Hardcore Surge: push active enemies closer (unless frozen by /ice or immune via /over!)
    const canSurge = this.iceTimer <= 0 && this.overdriveTimer <= 0;
    if (canSurge) {
      const mutSurge = this.waveMutator ? WAVE_MUTATORS[this.waveMutator].typoSurgeMult : 1.0;
      const surge =
        getTypoSurgeDistance(this.perks) *
        mutSurge *
        this.getAscension().surgeMult *
        this.getPactBonuses().surgeMult;
      for (const e of this.enemies) {
        if (e.kind === 'boss') {
          e.distance = Math.max(CONFIG.coreRadiusNorm + 0.14, e.distance - surge * 0.25);
        } else {
          e.distance = Math.max(CONFIG.coreRadiusNorm + 0.015, e.distance - surge);
        }
        e.flashTimer = Math.max(e.flashTimer, 0.18);
      }
      this.shakeMag = Math.max(this.shakeMag, 6.5);
    } else {
      this.shakeMag = Math.max(this.shakeMag, 3.0);
    }

    // Scrambler boss punishes typos with a surprise decoy!
    const scrambler = this.enemies.find((e) => e.kind === 'boss' && e.bossArchetype === 'scrambler');
    if (scrambler && this.enemies.length < 7 && this.rng.next() < 0.45) {
      this.spawnRegularEnemy('decoy');
    }

    this.bus.emit('key:typo', {
      expected,
      got,
      enemy,
      oldMult,
      newMult,
      surged: canSurge,
      absorbedByLatch: false,
    });
    this.bus.emit('ui:dirty', undefined);
  }

  private advanceBossPhase(boss: Enemy): void {
    boss.hp -= 1;
    boss.bossPhaseIndex = (boss.bossPhaseIndex ?? 0) + 1;
    boss.distance = Math.min(0.78, boss.distance + 0.12);
    boss.flashTimer = 0.25;
    this.hitstopTimer = CONFIG.hitstopBigKillSec;
    this.shakeMag = Math.max(this.shakeMag, 10);

    // Clear remaining decoys on Scrambler phase break!
    if (boss.bossArchetype === 'scrambler') {
      for (const e of this.enemies.slice()) {
        if (e.kind === 'decoy') this.removeEnemy(e.id);
      }
      this.gold += 15;
    }

    if (boss.hp <= 0) {
      this.killEnemy(boss, true, 'boss_kill');
      return;
    }

    // Partial phase score reward
    const phaseBreakdown = calculateKillScore(boss, this.buildScoringCtx(false));
    const phasePoints = Math.round(phaseBreakdown.total * 0.55);
    this.score += phasePoints;
    this.gold += 15;
    if (phasePoints > this.stats.biggestHit) this.stats.biggestHit = phasePoints;
    this.bus.emit('score:pop', {
      angle: boss.angle,
      distance: boss.distance,
      text: `+${phasePoints}`,
      sub: 'PHASE BREAK!',
      color: '#f43f5e',
      big: true,
    });

    // Next phrase
    const phases = boss.bossPhases ?? ['finish him'];
    boss.word = phases[boss.bossPhaseIndex % phases.length];
    boss.typedIndex = 0;
    boss.hadTypo = false;

    if (boss.bossArchetype === 'deadline' && boss.chargeTimeMax) {
      boss.chargeTimeLeft = boss.chargeTimeMax;
      boss.isBonusCharge = true;
    }

    // Sector 1 Mimic spawns shield minions on phase 2!
    if (boss.bossArchetype === 'mimic' && boss.bossPhaseIndex === 1 && !this.bossMinionSpawned) {
      this.bossMinionSpawned = true;
      boss.isShielded = true;
      this.lockedEnemyId = null;
      this.spawnRegularEnemy('grunt', true);
      this.spawnRegularEnemy('grunt', true);
      this.bus.emit('toast', { text: 'SHIELDED! Clear minions first!', color: '#f59e0b' });
    }

    this.bus.emit('boss:phase', {
      enemy: boss,
      phaseIndex: boss.bossPhaseIndex,
      totalPhases: boss.maxHp,
    });
  }

  private checkMimicShield(): void {
    const boss = this.enemies.find((e) => e.kind === 'boss' && e.isShielded);
    if (!boss) return;
    const anyMinions = this.enemies.some((e) => e.isShieldMinion);
    if (!anyMinions) {
      boss.isShielded = false;
      this.bus.emit('fx:shockwave', { color: '#f59e0b', maxRadius: 0.7 });
      this.bus.emit('toast', { text: 'SHIELD BROKEN!', color: '#3fb950' });
    }
  }

  private killEnemy(enemy: Enemy, isBossKill: boolean, _source: string): void {
    if (!this.enemies.some((e) => e.id === enemy.id)) return;
    this.removeEnemy(enemy.id);
    if (this.lockedEnemyId === enemy.id) this.lockedEnemyId = null;

    const doubleKill =
      !isBossKill &&
      (this.perks['fast_hands'] ?? 0) > 0 &&
      this.combatElapsed - this.lastKillTime <= CONFIG.doubleKillWindowSec;
    this.lastKillTime = this.combatElapsed;

    const breakdown = calculateKillScore(enemy, this.buildScoringCtx(doubleKill));
    if (this.typoAlchemistArmed) {
      this.typoAlchemistArmed = false;
    }
    this.score += breakdown.total;
    this.gold += breakdown.goldEarned;
    this.stats.kills += 1;
    this.waveKills += 1;
    if (breakdown.total > this.stats.biggestHit) {
      this.stats.biggestHit = breakdown.total;
    }

    const syns = getActiveSynergies(this.perks, this.commands, this.weapons);
    const synIds = new Set(syns.map((s) => s.id));
    const stunBoost = synIds.has('catalyst') ? 1.3 : 1.0;

    // No Mercy perk: Sprinter kill grants instant streak surge
    const noMercy = this.perks['no_mercy'] ?? 0;
    if (noMercy > 0 && enemy.kind === 'sprinter') {
      this.streakMult = Math.min(getMaxStreakMult(this.perks, this.commands, this.weapons), Math.round((this.streakMult + 0.4 * noMercy) * 100) / 100);
    }

    // Momentum perk: every 10th kill grants +0.5x mult boost
    if ((this.perks['kinetic_momentum'] ?? 0) > 0 && this.stats.kills % 10 === 0) {
      this.streakMult = Math.min(getMaxStreakMult(this.perks, this.commands, this.weapons), Math.round((this.streakMult + 0.5) * 100) / 100);
      this.bus.emit('toast', { text: 'MOMENTUM +0.5×!', color: '#3fb950' });
    }

    // Command Battery perk (+ Static Storm synergy): shave cooldowns on kill
    const battery = this.perks['command_battery'] ?? 0;
    if (battery > 0) {
      const shave = 1.2 * battery + (synIds.has('static_storm') ? 0.6 : 0);
      for (const c of this.commands) {
        if (c.cooldownLeft > 0) c.cooldownLeft = Math.max(0, c.cooldownLeft - shave);
      }
    }

    // Greedy Shrapnel perk: Risk kills shove & stun 2 nearby threats
    if ((this.perks['greedy_shrapnel'] ?? 0) > 0 && enemy.kind === 'risk') {
      const near = this.enemies
        .filter((e) => e.kind !== 'decoy')
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 2);
      for (const n of near) {
        n.distance = Math.min(0.95, n.distance + (n.kind === 'boss' ? 0.06 : 0.14));
        n.stunTimer = Math.max(n.stunTimer, 0.9 * stunBoost);
      }
    }

    // Whirlwind synergy: double kills stun closest threat
    if (doubleKill && synIds.has('whirlwind')) {
      const closest = this.enemies
        .filter((e) => e.kind !== 'decoy')
        .sort((a, b) => a.distance - b.distance)[0];
      if (closest) {
        closest.stunTimer = Math.max(closest.stunTimer, 1.4 * stunBoost);
      }
    }

    // Twin-Key perk: double letters push nearby enemies back
    if ((this.perks['twin_key'] ?? 0) > 0 && hasDoubleLetter(enemy.word)) {
      for (const other of this.enemies) {
        if (other.kind !== 'boss') other.distance = Math.min(0.95, other.distance + 0.08);
      }
    }

    // Echo Chamber perk: every 5th kill blasts & stuns the closest threat back
    if ((this.perks['echo_chamber'] ?? 0) > 0) {
      this.killCountForEcho += 1;
      if (this.killCountForEcho >= 5) {
        this.killCountForEcho = 0;
        const target = this.enemies
          .filter((e) => e.kind !== 'decoy')
          .sort((a, b) => a.distance - b.distance)[0];
        if (target) {
          target.distance = Math.min(0.95, target.distance + (target.kind === 'boss' ? 0.08 : 0.22));
          target.stunTimer = Math.max(target.stunTimer, 1.2 * stunBoost);
          target.flashTimer = Math.max(target.flashTimer, 0.16);
          this.bus.emit('weapon:fire', { id: 'coil', targets: [target] });
        }
      }
    }

    // Hitstop & micro-shake
    this.hitstopTimer =
      isBossKill || enemy.kind === 'risk' || enemy.kind === 'brute'
        ? CONFIG.hitstopBigKillSec
        : CONFIG.hitstopKillSec;
    this.shakeMag = Math.max(this.shakeMag, isBossKill ? 14 : enemy.kind === 'risk' ? 7 : 3.5);

    this.bus.emit('enemy:kill', { enemy, breakdown, doubleKill });
    this.bus.emit('score:pop', {
      angle: enemy.angle,
      distance: enemy.distance,
      text: `+${breakdown.total}`,
      sub: breakdown.tags.slice(0, 2).join(' · ') || (enemy.goldValue > 0 ? `+${breakdown.goldEarned}g` : undefined),
      color: isBossKill ? '#f43f5e' : enemy.kind === 'risk' ? '#f59e0b' : doubleKill ? '#38bdf8' : '#3fb950',
      big: isBossKill || enemy.kind === 'risk' || doubleKill,
    });

    // Special archetype on-kill effects
    if (!isBossKill && enemy.kind === 'splitter' && !enemy.isSpark && this.enemies.length < 11) {
      for (let i = 0; i < 2; i++) {
        const spark = this.spawner.spawnEnemy({
          packId: this.settings.wordPack,
          sector: this.sector,
          waveInSector: ((this.wave - 1) % CONFIG.wavesPerSector) + 1,
          targetTier: 0,
          paceFactor: this.difficulty.getPaceFactor(this.combatElapsed, this.settings.adaptiveEnabled, this.wave),
          activeEnemies: this.enemies,
          perks: this.perks,
          nowSec: this.combatElapsed,
          forceKind: 'sprinter',
          isSpark: true,
          mutator: this.waveMutator,
          speedMult: this.waveMutator ? WAVE_MUTATORS[this.waveMutator].speedMult : 1.0,
        });
        spark.distance = Math.min(0.92, Math.max(0.32, enemy.distance + 0.05));
        spark.angle = enemy.angle + (i === 0 ? -0.32 : 0.32);
        this.enemies.push(spark);
        this.bus.emit('enemy:spawn', { enemy: spark });
      }
      this.bus.emit('toast', { text: 'SPLIT ×2!', color: '#38bdf8' });
    } else if (!isBossKill && enemy.kind === 'bomber') {
      const chainBonus = (this.perks['chain_detonation'] ?? 0) > 0;
      if (chainBonus) this.gold += 12;
      this.bus.emit('fx:shockwave', { color: '#fb923c', maxRadius: 0.65 });
      this.shakeMag = Math.max(this.shakeMag, 9);
      for (const other of this.enemies) {
        if (other.kind === 'decoy') continue;
        other.distance = Math.min(0.95, other.distance + (other.kind === 'boss' ? 0.08 : 0.22));
        other.stunTimer = Math.max(other.stunTimer, (chainBonus ? 2.4 : 1.35) * stunBoost);
        other.flashTimer = Math.max(other.flashTimer, 0.18);
      }
      this.bus.emit('toast', { text: chainBonus ? 'CHAIN BLAST +12g!' : 'BOOM! SHOCKWAVE', color: '#fb923c' });
    }

    // Auto-weapon kill triggers
    const wEvents = this.weaponsSystem.onKill(this.weapons, enemy, this.enemies);
    this.applyWeaponResults(wEvents);

    this.checkMimicShield();

    // Check wave completion!
    if (isBossKill) {
      this.lastClearedBoss = true;
      if ((this.perks['vampire_core'] ?? 0) > 0 && this.coreHp < this.maxCoreHp) {
        this.coreHp += 1;
        this.bus.emit('toast', { text: 'VAMPIRE CORE +1 HP', color: '#3fb950' });
      }
      this.enemies = [];
      this.lockedEnemyId = null;
      if (this.sector === CONFIG.normalVictorySector) {
        this.setPhase('sector_victory');
      } else {
        this.enterBetweenWave();
      }
      return;
    }

    if (this.waveKills >= this.waveTargetKills && !this.enemies.some((e) => e.kind === 'boss')) {
      this.enemies = [];
      this.lockedEnemyId = null;
      this.enterBetweenWave();
    }
  }

  private applyWeaponResults(
    events: ReturnType<WeaponsSystem['onKill']>
  ): void {
    for (const ev of events) {
      this.bus.emit('weapon:fire', { id: ev.weapon.id, targets: ev.result.targets });
      for (const t of ev.result.targets) {
        if (!this.enemies.some((e) => e.id === t.id)) continue;
        if (ev.result.knockback > 0 && t.kind !== 'boss') {
          t.distance = Math.min(0.95, t.distance + ev.result.knockback);
        }
        if (ev.result.stunSec > 0) {
          t.stunTimer = Math.max(t.stunTimer, ev.result.stunSec);
          t.flashTimer = Math.max(t.flashTimer, 0.14);
        }
      }
    }
  }

  private removeEnemy(id: number): void {
    const idx = this.enemies.findIndex((e) => e.id === id);
    if (idx !== -1) this.enemies.splice(idx, 1);
  }

  private buildScoringCtx(doubleKill: boolean) {
    const ice = this.commands.find((c) => c.id === 'ice');
    const over = this.commands.find((c) => c.id === 'over');
    const mut = this.waveMutator ? WAVE_MUTATORS[this.waveMutator] : null;
    const core = this.getCoreDef();
    return {
      perks: this.perks,
      gold: this.gold,
      streakMult: this.streakMult,
      coreHp: this.coreHp,
      scarTissueStacks: this.scarTissueStacks,
      overdriveTimer: this.overdriveTimer,
      iceTimer: this.iceTimer,
      iceLevel: ice?.level ?? 0,
      overdriveLevel: over?.level ?? 0,
      commands: this.commands,
      doubleKill,
      mutatorScoreMult: (mut?.scoreMult ?? 1.0) * this.getAscension().scoreMult,
      mutatorGoldMult: mut?.goldMult ?? 1.0,
      weapons: this.weapons,
      wave: this.wave,
      nowSec: this.combatElapsed,
      coreCleanXMult: core.cleanXMult,
      typoAlchemistArmed: this.typoAlchemistArmed,
      pactScoreMult: this.getPactBonuses().scoreMult,
      pactStreakCapBonus: this.getPactBonuses().capBonus,
    };
  }

  private spawnRegularEnemy(forceKind?: Enemy['kind'], isShieldMinion = false): void {
    const waveInSector = ((this.wave - 1) % CONFIG.wavesPerSector) + 1;
    const pace = this.difficulty.getPaceFactor(this.combatElapsed, this.settings.adaptiveEnabled, this.wave);
    const tier = this.difficulty.getTargetTier(this.combatElapsed, this.settings.adaptiveEnabled, this.sector, waveInSector);
    const mutSpeed = this.waveMutator ? WAVE_MUTATORS[this.waveMutator].speedMult : 1.0;
    const e = this.spawner.spawnEnemy({
      packId: this.settings.wordPack,
      sector: this.sector,
      waveInSector,
      targetTier: tier,
      paceFactor: pace,
      activeEnemies: this.enemies,
      perks: this.perks,
      nowSec: this.combatElapsed,
      forceKind,
      isShieldMinion,
      mutator: this.waveMutator,
      speedMult:
        mutSpeed *
        this.getCoreDef().enemySpeedMult *
        this.getAscension().enemySpeedMult *
        this.getPactBonuses().speedMult,
    });
    this.enemies.push(e);
    this.waveSpawnedCount += 1;
    this.bus.emit('enemy:spawn', { enemy: e });
  }

  // ===== FIXED-TIMESTEP SIMULATION TICK =====

  step(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.simTime += dt;

    if (this.restartArmed) {
      this.restartArmTimer -= dt;
      if (this.restartArmTimer <= 0) {
        this.restartArmed = false;
        this.bus.emit('ui:dirty', undefined);
      }
    }

    // Decay screen shake smoothly even in hitstop
    this.shakeMag = Math.max(0, this.shakeMag - dt * 36);

    if (this.phase !== 'playing') return;

    // Brief crunchy hitstop on kills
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
    if (this.commandsJammedTimer > 0) this.commandsJammedTimer = Math.max(0, this.commandsJammedTimer - dt);

    // Command cooldowns (tick faster during Overdrive, slowed by active Siphon enemy!)
    const hasSiphon = this.enemies.some((e) => e.kind === 'siphon');
    const cdTick = (this.overdriveTimer > 0 ? dt * 1.6 : dt) * (hasSiphon ? 0.5 : 1.0);
    for (const c of this.commands) {
      if (c.cooldownLeft > 0) c.cooldownLeft = Math.max(0, c.cooldownLeft - cdTick);
    }

    // Periodic WPM sparkline sampling
    this.wpmSampleAccum += dt;
    if (this.wpmSampleAccum >= CONFIG.wpmSampleIntervalSec) {
      this.wpmSampleAccum = 0;
      const { netWpm } = this.computeLiveMetrics();
      this.stats.wpmHistory.push(netWpm);
    }

    // Auto-weapons tick (e.g., Plasma Mortar)
    const wEvents = this.weaponsSystem.tick(
      dt,
      this.weapons,
      this.enemies,
      this.difficulty.getRollingWpm(this.combatElapsed)
    );
    this.applyWeaponResults(wEvents);

    // Wave spawning
    const waveInSector = ((this.wave - 1) % CONFIG.wavesPerSector) + 1;
    const isBossWave = waveInSector === CONFIG.wavesPerSector;
    if (!isBossWave) {
      const remainingToSpawn = this.waveTargetKills - this.waveSpawnedCount;
      const maxActive = this.spawner.getMaxActive(this.sector, waveInSector);
      const pace = this.difficulty.getPaceFactor(this.combatElapsed, this.settings.adaptiveEnabled, this.wave);
      const interval = this.spawner.getWaveSpawnInterval(pace, this.sector, waveInSector);
      if (remainingToSpawn > 0 && this.enemies.length < maxActive && this.spawner.tickSpawn(dt, interval)) {
        this.spawnRegularEnemy();
      } else if (this.enemies.length === 0 && remainingToSpawn > 0) {
        this.spawnRegularEnemy();
        this.spawner.resetSpawnTimer(interval);
      }
    } else {
      // Boss wave behaviors
      const boss = this.enemies.find((e) => e.kind === 'boss');
      if (boss && boss.bossArchetype === 'scrambler') {
        this.bossDecoyTimer -= dt;
        const decoyCount = this.enemies.filter((e) => e.kind === 'decoy').length;
        if (this.bossDecoyTimer <= 0 && decoyCount < 2) {
          this.bossDecoyTimer = 5.5;
          this.spawnRegularEnemy('decoy');
        }
      }
      if (boss && boss.bossArchetype === 'overlord') {
        this.bossOverlordTimer -= dt;
        if (this.bossOverlordTimer <= 0) {
          this.bossOverlordTimer = 9.0;
          this.commandsJammedTimer = 3.2;
          this.spawnRegularEnemy('sprinter');
          this.bus.emit('toast', { text: 'OVERLORD JAMMED COMMANDS!', color: '#f43f5e' });
        }
      }
      if (boss && boss.bossArchetype === 'hydra') {
        this.bossDecoyTimer -= dt;
        if (this.bossDecoyTimer <= 0 && this.enemies.length < 4) {
          this.bossDecoyTimer = 6.5;
          this.spawnRegularEnemy('sprinter');
        }
      }
      if (boss && boss.bossArchetype === 'deadline' && boss.chargeTimeLeft !== undefined) {
        boss.chargeTimeLeft -= this.iceTimer > 0 ? dt * 0.25 : dt;
        if (boss.chargeTimeLeft <= 0) {
          // Sudden death bell rung!
          boss.chargeTimeLeft = boss.chargeTimeMax;
          this.shakeMag = Math.max(this.shakeMag, 12);
          this.streakMult = Math.max(1, Math.round(this.streakMult * 0.5 * 100) / 100);
          const bp = BOSS_BLUEPRINTS.deadline;
          boss.word = this.rng.pick(bp.chargePhrases);
          boss.typedIndex = 0;
          this.spawnRegularEnemy('sprinter');
          this.bus.emit('boss:chargeFail', { enemy: boss });
          this.bus.emit('toast', { text: 'BELL RUNG! SURGE!', color: '#f43f5e' });
        }
      }
    }

    // Move enemies inward
    const frozen = this.iceTimer > 0;
    const speedTimeFactor = this.timeSlowTimer > 0 ? 0.35 : 1.0;
    for (const e of this.enemies.slice()) {
      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.hitShake > 0) e.hitShake = Math.max(0, e.hitShake - dt * 8);

      if (frozen || e.stunTimer > 0) continue;

      if (e.kind === 'boss') {
        if (e.distance > CONFIG.bossHoldDistance) {
          e.distance = Math.max(CONFIG.bossHoldDistance, e.distance - e.speed * speedTimeFactor * dt);
        }
        continue;
      }

      e.distance -= e.speed * speedTimeFactor * dt;
      if (e.distance <= CONFIG.coreRadiusNorm) {
        this.handleEnemyCoreImpact(e);
      }
    }
  }

  private handleEnemyCoreImpact(enemy: Enemy): void {
    this.removeEnemy(enemy.id);
    if (this.lockedEnemyId === enemy.id) this.lockedEnemyId = null;

    if (enemy.kind === 'decoy') {
      // Decoys vanish harmlessly at core
      return;
    }

    this.checkMimicShield();

    if (this.coreInvulnTimer > 0) {
      return;
    }

    this.coreHp -= 1;
    this.coreInvulnTimer = CONFIG.coreInvulnAfterHitSec;
    this.streakMult = Math.max(1.0, Math.round(this.streakMult * 0.5 * 100) / 100);
    this.cleanStreak = 0;
    this.shakeMag = Math.max(this.shakeMag, 16);

    if ((this.perks['scar_tissue'] ?? 0) > 0 && this.coreHp > 0) {
      this.scarTissueStacks += 1;
    }

    // Knock remaining nearby enemies slightly back for fair breathing room
    for (const other of this.enemies) {
      if (other.kind !== 'boss') {
        other.distance = Math.min(0.95, other.distance + 0.14);
      }
    }

    this.bus.emit('enemy:hitCore', { enemy, hpLeft: this.coreHp });
    this.bus.emit('fx:shockwave', { color: '#f43f5e', maxRadius: 0.75 });

    if (this.coreHp <= 0) {
      this.finishRunToSummary(false);
    } else {
      // Still advance wave counter so a leaked enemy can't soft-lock the wave
      this.waveKills += 1;
      if (this.waveKills >= this.waveTargetKills && !this.enemies.some((e) => e.kind === 'boss')) {
        this.enemies = [];
        this.enterBetweenWave();
      }
    }
    this.bus.emit('ui:dirty', undefined);
  }

  private computeLiveMetrics(): { rawWpm: number; netWpm: number; accuracy: number } {
    const mins = Math.max(1 / 60, this.combatElapsed / 60);
    const rawWpm = Math.round((this.stats.totalKeystrokes / 5) / mins);
    const netWpm = Math.round((this.stats.correctChars / 5) / mins);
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
      sector: this.sector,
      wave: this.wave,
      waveKills: this.waveKills,
      waveTargetKills: this.waveTargetKills,
      coreHp: this.coreHp,
      maxCoreHp: this.maxCoreHp,
      gold: this.gold,
      score: this.score,
      cleanStreak: this.cleanStreak,
      streakMult: this.streakMult,
      maxStreakMult: getMaxStreakMult(this.perks, this.commands, this.weapons, this.getPactBonuses().capBonus),
      lockedEnemyId: this.lockedEnemyId,
      commandMode: this.commandMode,
      commandBuffer: this.commandBuffer,
      restartArmed: this.restartArmed,
      enemies: this.enemies,
      perks: this.perks,
      commands: this.commands,
      weapons: this.weapons,
      iceTimer: this.iceTimer,
      overdriveTimer: this.overdriveTimer,
      timeSlowTimer: this.timeSlowTimer,
      typoAlchemistArmed: this.typoAlchemistArmed,
      safetyLatchReady: this.safetyLatchReady,
      waveMutator: this.waveMutator,
      commandsJammedTimer: this.commandsJammedTimer,
      hitstopTimer: this.hitstopTimer,
      shakeMag: this.shakeMag,
      rollingWpm: this.difficulty.getRollingWpm(this.combatElapsed),
      accuracy,
      rawWpm,
      netWpm,
      betweenWave: this.betweenWave,
      stats: this.stats,
      scarTissueStacks: this.scarTissueStacks,
      activePacts: this.activePacts,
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
      sector: 1,
      wave: 1,
      kills: 0,
      correctChars: 0,
      totalKeystrokes: 0,
      typos: 0,
      maxStreak: 0,
      peakMultiplier: 1.0,
      biggestHit: 0,
      elapsedSec: 0,
      wpmHistory: [],
      keyErrorCounts: {},
      keyTotalCounts: {},
      victory: false,
    };
  }
}
