import type {
  CoreId,
  PersistenceData,
  PersonalBest,
  RunSettings,
  RunStats,
  SoundPreset,
  WordPackId,
} from '../core/types';
import { evaluateNewAchievements } from '../content/achievements';

const STORAGE_KEY = 'keystrike_v1';

export interface ExtendedPersistenceData extends PersistenceData {
  settings: PersistenceData['settings'] & {
    strictCase?: boolean;
    coreId?: CoreId;
    ascensionLevel?: number;
    themeId?: string;
    switchProfile?: string;
    musicEnabled?: boolean;
    fontScale?: number;
    shakeMode?: 'full' | 'low' | 'off';
  };
  unlockedAchievements: string[];
  dailyStreak: number;
  lastDailyDate: string | null;
  ascensionMaxCleared: number;
  customWords: string[];
}

const DEFAULT_DATA: ExtendedPersistenceData = {
  version: 1,
  settings: {
    wordPack: 'english',
    adaptiveEnabled: true,
    soundPreset: 'thock_synth',
    strictCase: false,
    coreId: 'striker',
    ascensionLevel: 0,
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
  ascensionMaxCleared: 0,
  customWords: [],
};

export function loadPersistence(): ExtendedPersistenceData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    const parsed = JSON.parse(raw) as Partial<ExtendedPersistenceData>;
    if (parsed.version !== 1) return structuredClone(DEFAULT_DATA);
    return {
      version: 1,
      settings: {
        wordPack: (parsed.settings?.wordPack as WordPackId) ?? 'english',
        adaptiveEnabled: parsed.settings?.adaptiveEnabled ?? true,
        soundPreset: (parsed.settings?.soundPreset as SoundPreset) ?? 'thock_synth',
        strictCase: parsed.settings?.strictCase ?? false,
        coreId: (parsed.settings?.coreId as CoreId) ?? 'striker',
        ascensionLevel: parsed.settings?.ascensionLevel ?? 0,
        themeId: parsed.settings?.themeId ?? 'midnight',
        switchProfile: parsed.settings?.switchProfile ?? 'thock',
        musicEnabled: parsed.settings?.musicEnabled ?? false,
        fontScale: parsed.settings?.fontScale ?? 1,
        shakeMode: parsed.settings?.shakeMode ?? 'full',
      },
      bestByKey: parsed.bestByKey ?? {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 20) : [],
      lifetimeKeyErrors: parsed.lifetimeKeyErrors ?? {},
      lifetimeKeyTotals: parsed.lifetimeKeyTotals ?? {},
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      dailyStreak: parsed.dailyStreak ?? 0,
      lastDailyDate: parsed.lastDailyDate ?? null,
      ascensionMaxCleared: parsed.ascensionMaxCleared ?? 0,
      customWords: Array.isArray(parsed.customWords) ? parsed.customWords : [],
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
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

export function recordRun(
  data: ExtendedPersistenceData,
  settings: RunSettings,
  stats: RunStats,
  wpm: number,
  accuracy: number
): { isNewBest: boolean; previousBestScore: number; newAchievements: string[] } {
  const key = getBestKey(settings);
  const prev = data.bestByKey[key];
  const previousBestScore = prev?.score ?? 0;
  const isNewBest = stats.score > previousBestScore;

  if (isNewBest) {
    data.bestByKey[key] = {
      score: stats.score,
      wpm,
      accuracy,
      wave: stats.wave,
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

  return { isNewBest, previousBestScore, newAchievements };
}
