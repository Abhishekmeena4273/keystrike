import type {
  CommandId,
  PersistenceData,
  PersonalBest,
  RunSettings,
  RunStats,
  SoundPreset,
  WordPackId,
} from '../core/types';
import { CONFIG } from '../core/config';
import { evaluateNewAchievements } from '../content/achievements';
import {
  canUnlockNode,
  canUpgradeNode,
  getRankForXp,
  SKILL_NODE_MAP,
} from '../content/skillTree';

const STORAGE_KEY = 'keystrike_v1';

export interface ExtendedPersistenceData extends PersistenceData {
  settings: PersistenceData['settings'] & {
    strictCase?: boolean;
    themeId?: string;
    switchProfile?: string;
    musicEnabled?: boolean;
    fontScale?: number;
    shakeMode?: 'full' | 'low' | 'off';
  };
  unlockedAchievements: string[];
  dailyStreak: number;
  lastDailyDate: string | null;
  customWords: string[];
  xp: number;
  skillPoints: number;
  commandRanks: Partial<Record<CommandId, number>>;
  equippedCommands: CommandId[];
}

function createDefaultData(): ExtendedPersistenceData {
  return {
    version: 2,
    settings: {
      wordPack: 'english',
      adaptiveEnabled: true,
      soundPreset: 'thock_synth',
      strictCase: false,
      themeId: 'midnight',
      switchProfile: 'thock',
      musicEnabled: false,
      fontScale: 1,
      shakeMode: 'full',
    },
    bestByKey: {},
    history: [],
    lifetimeKeyErrors: {},
    lifetimeKeyTotals: {},
    unlockedAchievements: [],
    dailyStreak: 0,
    lastDailyDate: null,
    customWords: [],
    xp: 0,
    skillPoints: CONFIG.starterSkillPoints,
    commandRanks: { pulse: 1 },
    equippedCommands: ['pulse'],
  };
}

export function loadPersistence(): ExtendedPersistenceData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultData();
    const parsed = JSON.parse(raw) as Record<string, any>;
    if (!parsed || (parsed.version !== 1 && parsed.version !== 2)) {
      return createDefaultData();
    }

    const commandRanks: Partial<Record<CommandId, number>> = {
      pulse: 1,
      ...(parsed.commandRanks && typeof parsed.commandRanks === 'object' ? parsed.commandRanks : {}),
    };
    const equippedRaw: CommandId[] = Array.isArray(parsed.equippedCommands)
      ? parsed.equippedCommands.filter((id: string) => (commandRanks[id as CommandId] ?? 0) > 0)
      : ['pulse'];
    const equippedCommands = Array.from(new Set(equippedRaw)).slice(0, CONFIG.maxEquippedCommands);
    if (equippedCommands.length === 0) equippedCommands.push('pulse');

    // Migrate v1 bestByKey entries (wave -> level) cleanly
    const bestByKey: Record<string, PersonalBest> = {};
    if (parsed.bestByKey && typeof parsed.bestByKey === 'object') {
      for (const [k, v] of Object.entries(parsed.bestByKey as Record<string, any>)) {
        if (!v || typeof v.score !== 'number') continue;
        bestByKey[k] = {
          score: v.score,
          wpm: v.wpm ?? 0,
          accuracy: v.accuracy ?? 0,
          level: v.level ?? v.wave ?? 1,
          date: v.date ?? '',
        };
      }
    }

    return {
      version: 2,
      settings: {
        wordPack: (parsed.settings?.wordPack as WordPackId) ?? 'english',
        adaptiveEnabled: parsed.settings?.adaptiveEnabled ?? true,
        soundPreset: (parsed.settings?.soundPreset as SoundPreset) ?? 'thock_synth',
        strictCase: parsed.settings?.strictCase ?? false,
        themeId: parsed.settings?.themeId ?? 'midnight',
        switchProfile: parsed.settings?.switchProfile ?? 'thock',
        musicEnabled: parsed.settings?.musicEnabled ?? false,
        fontScale: parsed.settings?.fontScale ?? 1,
        shakeMode: parsed.settings?.shakeMode ?? 'full',
      },
      bestByKey,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 20) : [],
      lifetimeKeyErrors: parsed.lifetimeKeyErrors ?? {},
      lifetimeKeyTotals: parsed.lifetimeKeyTotals ?? {},
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      dailyStreak: parsed.dailyStreak ?? 0,
      lastDailyDate: parsed.lastDailyDate ?? null,
      customWords: Array.isArray(parsed.customWords) ? parsed.customWords : [],
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      skillPoints: typeof parsed.skillPoints === 'number' ? parsed.skillPoints : CONFIG.starterSkillPoints,
      commandRanks,
      equippedCommands,
    };
  } catch {
    return createDefaultData();
  }
}

export function savePersistence(data: ExtendedPersistenceData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}

export function getBestKey(settings: RunSettings): string {
  const mode = settings.isDaily ? `daily_${settings.seed}` : settings.adaptiveEnabled ? 'adaptive' : 'fixed';
  return `${settings.wordPack}__${mode}`;
}

export function getPersonalBest(data: PersistenceData, settings: RunSettings): PersonalBest | null {
  return data.bestByKey[getBestKey(settings)] ?? null;
}

export function getWeakKeys(data: PersistenceData, limit = 5): string[] {
  return Object.entries(data.lifetimeKeyErrors)
    .filter(([k, errs]) => errs > 0 && k.length === 1 && /[a-z]/.test(k))
    .sort((a, b) => {
      const rateA = a[1] / Math.max(1, data.lifetimeKeyTotals[a[0]] ?? a[1]);
      const rateB = b[1] / Math.max(1, data.lifetimeKeyTotals[b[0]] ?? b[1]);
      return rateB * Math.log2(b[1] + 2) - rateA * Math.log2(a[1] + 2) || b[1] - a[1];
    })
    .slice(0, limit)
    .map(([k]) => k);
}

export function getEquippedLoadout(data: ExtendedPersistenceData): Array<{ id: CommandId; level: number }> {
  return data.equippedCommands
    .filter((id) => (data.commandRanks[id] ?? 0) > 0)
    .slice(0, CONFIG.maxEquippedCommands)
    .map((id) => ({ id, level: data.commandRanks[id] ?? 1 }));
}

export function unlockCommandNode(data: ExtendedPersistenceData, id: CommandId): boolean {
  if (!canUnlockNode(id, data.commandRanks, data.skillPoints)) return false;
  const node = SKILL_NODE_MAP[id];
  data.skillPoints -= node.unlockCost;
  data.commandRanks[id] = 1;
  if (data.equippedCommands.length < CONFIG.maxEquippedCommands && !data.equippedCommands.includes(id)) {
    data.equippedCommands.push(id);
  }
  savePersistence(data);
  return true;
}

export function upgradeCommandNode(data: ExtendedPersistenceData, id: CommandId): boolean {
  if (!canUpgradeNode(id, data.commandRanks, data.skillPoints)) return false;
  const cur = data.commandRanks[id] ?? 1;
  const node = SKILL_NODE_MAP[id];
  data.skillPoints -= node.upgradeCosts[cur - 1];
  data.commandRanks[id] = cur + 1;
  savePersistence(data);
  return true;
}

export function toggleEquipCommand(data: ExtendedPersistenceData, id: CommandId): boolean {
  if ((data.commandRanks[id] ?? 0) < 1) return false;
  const idx = data.equippedCommands.indexOf(id);
  if (idx !== -1) {
    if (data.equippedCommands.length <= 1) return false; // Always keep at least 1 command equipped
    data.equippedCommands.splice(idx, 1);
    savePersistence(data);
    return true;
  }
  if (data.equippedCommands.length >= CONFIG.maxEquippedCommands) return false;
  data.equippedCommands.push(id);
  savePersistence(data);
  return true;
}

export function recordRun(
  data: ExtendedPersistenceData,
  settings: RunSettings,
  stats: RunStats,
  wpm: number,
  accuracy: number
): {
  isNewBest: boolean;
  previousBestScore: number;
  newAchievements: string[];
  xpEarned: number;
  skillPointsEarned: number;
} {
  const key = getBestKey(settings);
  const prev = data.bestByKey[key];
  const previousBestScore = prev?.score ?? 0;
  const isNewBest = stats.score > previousBestScore;

  if (isNewBest) {
    data.bestByKey[key] = {
      score: stats.score,
      wpm,
      accuracy,
      level: stats.levelReached,
      date: new Date().toISOString().slice(0, 10),
    };
  }

  // Daily streak tracking
  if (settings.isDaily) {
    const today = new Date().toISOString().slice(0, 10);
    if (data.lastDailyDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      data.dailyStreak = data.lastDailyDate === yesterday ? data.dailyStreak + 1 : 1;
      data.lastDailyDate = today;
    }
  }

  // Award persistent Typing XP & Skill Points on rank-up
  const xpEarned = Math.max(
    10,
    Math.round(stats.kills * 6 + stats.correctChars * 0.4 + stats.bossesDefeated * 45 + (wpm >= 70 ? 20 : 0))
  );
  const rankBefore = getRankForXp(data.xp).rank;
  data.xp += xpEarned;
  const rankAfter = getRankForXp(data.xp).rank;
  const skillPointsEarned = Math.max(0, rankAfter - rankBefore);
  data.skillPoints += skillPointsEarned;
  stats.xpEarned = xpEarned;
  stats.skillPointsEarned = skillPointsEarned;

  for (const [k, v] of Object.entries(stats.keyErrorCounts)) {
    data.lifetimeKeyErrors[k] = (data.lifetimeKeyErrors[k] ?? 0) + v;
  }
  for (const [k, v] of Object.entries(stats.keyTotalCounts)) {
    data.lifetimeKeyTotals[k] = (data.lifetimeKeyTotals[k] ?? 0) + v;
  }

  const newAchievements = evaluateNewAchievements(
    new Set(data.unlockedAchievements),
    stats,
    wpm,
    accuracy,
    data.dailyStreak
  );
  if (newAchievements.length > 0) {
    data.unlockedAchievements.push(...newAchievements);
  }

  data.history.unshift(stats);
  data.history = data.history.slice(0, 10);
  savePersistence(data);

  return { isNewBest, previousBestScore, newAchievements, xpEarned, skillPointsEarned };
}
