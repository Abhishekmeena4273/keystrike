import { describe, it, expect } from 'vitest';
import { WeaponsSystem } from '../src/systems/weaponsSystem';
import type { ActiveWeaponState, Enemy } from '../src/core/types';

function makeEnemy(id: number, overrides: Partial<Enemy> = {}): Enemy {
  return {
    id,
    kind: 'grunt',
    word: 'test',
    typedIndex: 0,
    angle: 0,
    distance: 0.4,
    speed: 0.05,
    maxHp: 1,
    hp: 1,
    basePoints: 20,
    goldValue: 5,
    stunTimer: 0,
    flashTimer: 0,
    hadTypo: false,
    spawnTime: 0,
    hitShake: 0,
    ...overrides,
  };
}

describe('WeaponsSystem triggers', () => {
  it('fires Sentry Turret on the configured clean keystroke cadence', () => {
    const sys = new WeaponsSystem();
    const weapons: ActiveWeaponState[] = [{ id: 'sentry', level: 1, counter: 0, pulseTimer: 0 }];
    const e1 = makeEnemy(1, { distance: 0.25 });
    const e2 = makeEnemy(2, { distance: 0.6 });

    for (let i = 0; i < 11; i++) {
      expect(sys.onCleanKey(weapons, [e1, e2])).toHaveLength(0);
    }
    const fired = sys.onCleanKey(weapons, [e1, e2]);
    expect(fired).toHaveLength(1);
    expect(fired[0].result.targets[0].id).toBe(1);
    expect(weapons[0].counter).toBe(0);
  });

  it('triggers Blade Ring on kill cadence and ignores decoys/far enemies', () => {
    const sys = new WeaponsSystem();
    const weapons: ActiveWeaponState[] = [{ id: 'blade', level: 1, counter: 3, pulseTimer: 0 }];
    const killed = makeEnemy(1, { distance: 0.3 });
    const close = makeEnemy(2, { distance: 0.3 });
    const decoy = makeEnemy(3, { kind: 'decoy', distance: 0.2 });
    const far = makeEnemy(4, { distance: 0.85 });

    const out = sys.onKill(weapons, killed, [killed, close, decoy, far]);
    expect(out).toHaveLength(1);
    expect(out[0].result.targets.map((t) => t.id)).toEqual([2]);
  });

  it('triggers Chain Coil when killing brute or risk enemies', () => {
    const sys = new WeaponsSystem();
    const weapons: ActiveWeaponState[] = [{ id: 'coil', level: 2, counter: 0, pulseTimer: 0 }];
    const brute = makeEnemy(1, { kind: 'brute' });
    const others = [makeEnemy(2, { distance: 0.3 }), makeEnemy(3, { distance: 0.4 }), makeEnemy(4, { distance: 0.5 })];

    const out = sys.onKill(weapons, brute, [brute, ...others]);
    expect(out).toHaveLength(1);
    expect(out[0].result.targets).toHaveLength(3); // level + 1
  });

  it('ticks Plasma Mortar faster at higher rolling WPM', () => {
    const sys = new WeaponsSystem();
    const weapons: ActiveWeaponState[] = [{ id: 'mortar', level: 1, counter: 0, pulseTimer: 0 }];
    const enemies = [makeEnemy(1, { distance: 0.3 }), makeEnemy(2, { distance: 0.4 })];

    // At 140 WPM boost is 1.8x, so 9s of real time -> 16.2s counter >= 16s
    const out = sys.tick(9.1, weapons, enemies, 140);
    expect(out).toHaveLength(1);
    expect(out[0].result.targets).toHaveLength(2);
  });
});
