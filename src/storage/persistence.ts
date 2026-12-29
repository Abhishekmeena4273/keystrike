import type {
  PersistenceData,
  PersonalBest,
  RunSettings,
  RunStats,
  SoundPreset,
  WordPackId,
} from '../core/types';

const STORAGE_KEY = 'keystrike_v1';

const DEFAULT_DATA: PersistenceData = {
  version: 1,
  settings: {
    wordPack: 'english',
    adaptiveEnabled: true,
    soundPreset: 'thock_synth',
  },
  bestByKey: {},
  history: [],
  lifetimeKeyErrors: {},
  lifetimeKeyTotals: {},
};

export function loadPersistence(): PersistenceData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    const parsed = JSON.parse(raw) as Partial<PersistenceData>;
    if (parsed.version !== 1) return structuredClone(DEFAULT_DATA);
    return {
      version: 1,
      settings: {
        wordPack: (parsed.settings?.wordPack as WordPackId) ?? 'english',
        adaptiveEnabled: parsed.settings?.adaptiveEnabled ?? true,
        soundPreset: (parsed.settings?.soundPreset as SoundPreset) ?? 'thock_synth',
      },
      bestByKey: parsed.bestByKey ?? {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 10) : [],
      lifetimeKeyErrors: parsed.lifetimeKeyErrors ?? {},
      lifetimeKeyTotals: parsed.lifetimeKeyTotals ?? {},
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

export function savePersistence(data: PersistenceData): void {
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

export function recordRun(
  data: PersistenceData,
  settings: RunSettings,
  stats: RunStats,
  wpm: number,
  accuracy: number
): { isNewBest: boolean; previousBestScore: number } {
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

  for (const [k, v] of Object.entries(stats.keyErrorCounts)) {
    data.lifetimeKeyErrors[k] = (data.lifetimeKeyErrors[k] ?? 0) + v;
  }
  for (const [k, v] of Object.entries(stats.keyTotalCounts)) {
    data.lifetimeKeyTotals[k] = (data.lifetimeKeyTotals[k] ?? 0) + v;
  }

  data.history.unshift(stats);
  data.history = data.history.slice(0, 10);
  savePersistence(data);

  return { isNewBest, previousBestScore };
}
