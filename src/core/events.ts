import type { CommandId, Enemy, GamePhase, ScoreBreakdown, WeaponId } from './types';

export interface GameEvents {
  'key:hit': {
    enemy: Enemy;
    char: string;
    streak: number;
    streakMult: number;
    killed: boolean;
  };
  'key:typo': {
    expected: string | null;
    got: string;
    enemy: Enemy | null;
    oldMult: number;
    newMult: number;
    surged: boolean;
    absorbedByLatch: boolean;
  };
  'enemy:spawn': { enemy: Enemy };
  'enemy:kill': { enemy: Enemy; breakdown: ScoreBreakdown; doubleKill: boolean };
  'enemy:hitCore': { enemy: Enemy; hpLeft: number };
  'enemy:trimmed': { enemy: Enemy; lettersRemoved: number; killed: boolean; source: string };
  'command:mode': { active: boolean; buffer: string };
  'command:cast': { id: CommandId; level: number; label: string };
  'command:fail': { reason: string };
  'weapon:fire': { id: WeaponId; targets: Enemy[] };
  'wave:start': { sector: number; wave: number; isBoss: boolean; bossName?: string };
  'wave:clear': { sector: number; wave: number };
  'boss:phase': { enemy: Enemy; phaseIndex: number; totalPhases: number };
  'boss:chargeFail': { enemy: Enemy };
  'perk:trigger': { id: string };
  'score:pop': { angle: number; distance: number; text: string; sub?: string; color: string; big?: boolean };
  'phase:change': { from: GamePhase; to: GamePhase };
  'run:restart': { seed: string };
  'fx:shockwave': { color: string; maxRadius?: number };
  'toast': { text: string; color?: string };
  'ui:dirty': void;
}

type Listener<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;

export class TypedEventBus {
  private listeners = new Map<keyof GameEvents, Set<Function>>();

  on<K extends keyof GameEvents>(event: K, listener: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener);
    return () => set!.delete(listener);
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
