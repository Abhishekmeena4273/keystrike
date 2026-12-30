import { describe, it, expect } from 'vitest';
import { PERKS } from '../src/content/perks';
import { COMMANDS } from '../src/content/commands';
import { WEAPONS } from '../src/content/weapons';
import { CORES } from '../src/content/cores';
import { BOSS_BLUEPRINTS } from '../src/content/bosses';
import { WAVE_MUTATORS } from '../src/content/mutators';
import { ACHIEVEMENTS } from '../src/content/achievements';
import { ASCENSIONS } from '../src/content/ascensions';
import { THEMES } from '../src/render/themes';
import { SWITCH_PROFILES } from '../src/audio/switchProfiles';

function assertUniqueIds(items: ReadonlyArray<{ id: string }>, label: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    expect(item.id.length, `${label} empty id`).toBeGreaterThan(0);
    expect(seen.has(item.id), `${label} duplicate id: ${item.id}`).toBe(false);
    seen.add(item.id);
  }
}

describe('Content integrity & uniqueness', () => {
  it('validates unique IDs and non-empty metadata across all registries', () => {
    assertUniqueIds(PERKS, 'perks');
    assertUniqueIds(COMMANDS, 'commands');
    assertUniqueIds(WEAPONS, 'weapons');
    assertUniqueIds(CORES, 'cores');
    assertUniqueIds(ACHIEVEMENTS, 'achievements');
    assertUniqueIds(THEMES, 'themes');
    assertUniqueIds(SWITCH_PROFILES, 'switchProfiles');

    expect(PERKS.length).toBeGreaterThanOrEqual(38);
    expect(COMMANDS.length).toBeGreaterThanOrEqual(10);
    expect(WEAPONS.length).toBeGreaterThanOrEqual(7);
    expect(CORES.length).toBe(5);
    expect(Object.keys(BOSS_BLUEPRINTS).length).toBe(5);
    expect(Object.keys(WAVE_MUTATORS).length).toBe(5);
    expect(ASCENSIONS.length).toBe(6);

    // Every command keyword must have a unique starting letter for instant typing UX
    const firstLetters = new Set(COMMANDS.map((c) => c.keyword[0]));
    expect(firstLetters.size).toBe(COMMANDS.length);
  });
});
