import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  getEquippedLoadout,
  loadPersistence,
  toggleEquipCommand,
  unlockCommandNode,
  upgradeCommandNode,
} from '../src/storage/persistence';
import { getRankForXp } from '../src/content/skillTree';

describe('Command Skill Tree progression & loadout', () => {
  const store = new Map<string, string>();
  const orig = (globalThis as { localStorage?: Storage }).localStorage;

  beforeEach(() => {
    store.clear();
    (globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    } as Storage;
  });

  afterEach(() => {
    (globalThis as { localStorage?: Storage }).localStorage = orig;
  });

  it('starts with /pulse unlocked and starter Skill Points for immediate tree unlocks', () => {
    const data = loadPersistence();
    expect(data.commandRanks.pulse).toBe(1);
    expect(data.skillPoints).toBeGreaterThanOrEqual(2);
    expect(data.equippedCommands).toContain('pulse');
  });

  it('enforces prerequisites, upgrades ranks, and caps equipped commands at 4', () => {
    const data = loadPersistence();
    data.skillPoints = 20;

    // Cannot unlock /ice before /nova
    expect(unlockCommandNode(data, 'ice')).toBe(false);
    // Unlock /nova -> /ice -> /time
    expect(unlockCommandNode(data, 'nova')).toBe(true);
    expect(unlockCommandNode(data, 'ice')).toBe(true);
    expect(unlockCommandNode(data, 'time')).toBe(true);
    expect(data.equippedCommands).toHaveLength(4);

    // Unlock a 5th command (/over) — unlocked, but auto-equip stops at 4
    expect(unlockCommandNode(data, 'over')).toBe(true);
    expect(data.equippedCommands).toHaveLength(4);
    expect(toggleEquipCommand(data, 'over')).toBe(false);

    // Unequip one -> equip /over
    expect(toggleEquipCommand(data, 'pulse')).toBe(true);
    expect(toggleEquipCommand(data, 'over')).toBe(true);
    expect(data.equippedCommands).toContain('over');

    // Upgrade /nova to Lv2 then Lv3
    expect(upgradeCommandNode(data, 'nova')).toBe(true);
    expect(upgradeCommandNode(data, 'nova')).toBe(true);
    expect(upgradeCommandNode(data, 'nova')).toBe(false);
    expect(getEquippedLoadout(data).find((c) => c.id === 'nova')?.level).toBe(3);
  });

  it('computes profile rank progression from XP cleanly', () => {
    expect(getRankForXp(0).rank).toBe(1);
    expect(getRankForXp(150).rank).toBe(2);
    expect(getRankForXp(400).rank).toBeGreaterThanOrEqual(3);
  });
});
