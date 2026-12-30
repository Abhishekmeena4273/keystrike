import type { ActiveWeaponState, Enemy } from '../core/types';

export interface WeaponTriggerResult {
  fired: boolean;
  targets: Enemy[];
  knockback: number;
  stunSec: number;
}

export class WeaponsSystem {
  onCleanKey(
    weapons: ActiveWeaponState[],
    enemies: Enemy[]
  ): Array<{ weapon: ActiveWeaponState; result: WeaponTriggerResult }> {
    const out: Array<{ weapon: ActiveWeaponState; result: WeaponTriggerResult }> = [];
    const sentry = weapons.find((w) => w.id === 'sentry');
    if (sentry) {
      sentry.counter += 1;
      const req = sentry.level === 1 ? 12 : sentry.level === 2 ? 9 : 7;
      if (sentry.counter >= req) {
        sentry.counter = 0;
        const target = this.closestNonDecoy(enemies);
        if (target) {
          sentry.pulseTimer = 0.4;
          out.push({
            weapon: sentry,
            result: {
              fired: true,
              targets: [target],
              knockback: 0.1 + sentry.level * 0.03,
              stunSec: 0.5 + sentry.level * 0.2,
            },
          });
        }
      }
    }
    return out;
  }

  onKill(
    weapons: ActiveWeaponState[],
    killed: Enemy,
    enemies: Enemy[]
  ): Array<{ weapon: ActiveWeaponState; result: WeaponTriggerResult }> {
    const out: Array<{ weapon: ActiveWeaponState; result: WeaponTriggerResult }> = [];

    const blade = weapons.find((w) => w.id === 'blade');
    if (blade) {
      blade.counter += 1;
      const req = blade.level === 1 ? 4 : blade.level === 2 ? 3 : 2;
      if (blade.counter >= req) {
        blade.counter = 0;
        const close = enemies
          .filter((e) => e.id !== killed.id && e.kind !== 'decoy' && e.distance < 0.52)
          .slice(0, 3);
        if (close.length > 0) {
          blade.pulseTimer = 0.45;
          out.push({
            weapon: blade,
            result: {
              fired: true,
              targets: close,
              knockback: 0.16 + blade.level * 0.04,
              stunSec: 0.45 + blade.level * 0.2,
            },
          });
        }
      }
    }

    const coil = weapons.find((w) => w.id === 'coil');
    if (coil && (killed.kind === 'brute' || killed.kind === 'risk' || killed.kind === 'boss')) {
      const count = coil.level + 1;
      const candidates = enemies
        .filter((e) => e.id !== killed.id && e.kind !== 'decoy' && !e.isShielded)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, count);
      if (candidates.length > 0) {
        coil.pulseTimer = 0.45;
        out.push({
          weapon: coil,
          result: {
            fired: true,
            targets: candidates,
            knockback: 0.08 + coil.level * 0.03,
            stunSec: 0.8 + coil.level * 0.3,
          },
        });
      }
    }

    const rail = weapons.find((w) => w.id === 'rail');
    if (rail) {
      rail.counter += 1;
      const req = rail.level === 1 ? 3 : 2;
      if (rail.counter >= req) {
        rail.counter = 0;
        const targets = enemies
          .filter((e) => e.id !== killed.id && e.kind !== 'decoy')
          .sort((a, b) => a.distance - b.distance)
          .slice(0, rail.level + 1);
        if (targets.length > 0) {
          rail.pulseTimer = 0.45;
          out.push({
            weapon: rail,
            result: {
              fired: true,
              targets,
              knockback: 0.14 + rail.level * 0.04,
              stunSec: 0.65 + rail.level * 0.25,
            },
          });
        }
      }
    }

    return out;
  }

  tick(
    dt: number,
    weapons: ActiveWeaponState[],
    enemies: Enemy[],
    rollingWpm: number
  ): Array<{ weapon: ActiveWeaponState; result: WeaponTriggerResult }> {
    const out: Array<{ weapon: ActiveWeaponState; result: WeaponTriggerResult }> = [];
    for (const w of weapons) {
      if (w.pulseTimer > 0) w.pulseTimer = Math.max(0, w.pulseTimer - dt);
    }

    const mortar = weapons.find((w) => w.id === 'mortar');
    if (mortar) {
      const wpmBoost = 0.8 + Math.min(1.0, Math.max(0, (rollingWpm - 40) / 100));
      mortar.counter += dt * wpmBoost;
      const cd = mortar.level === 1 ? 16 : mortar.level === 2 ? 12 : 9;
      if (mortar.counter >= cd) {
        mortar.counter = 0;
        const pool = enemies
          .filter((e) => e.kind !== 'decoy')
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 2);
        if (pool.length > 0) {
          mortar.pulseTimer = 0.5;
          out.push({
            weapon: mortar,
            result: {
              fired: true,
              targets: pool,
              knockback: 0.18 + mortar.level * 0.04,
              stunSec: 0.9 + mortar.level * 0.35,
            },
          });
        }
      }
    }

    const drone = weapons.find((w) => w.id === 'drone');
    if (drone) {
      drone.counter += dt;
      const cd = drone.level === 1 ? 6 : drone.level === 2 ? 4.5 : 3.5;
      if (drone.counter >= cd) {
        const fast = enemies
          .filter((e) => e.kind !== 'decoy' && !e.isShielded)
          .sort((a, b) => b.speed - a.speed || a.distance - b.distance)[0];
        if (fast) {
          drone.counter = 0;
          drone.pulseTimer = 0.35;
          out.push({
            weapon: drone,
            result: {
              fired: true,
              targets: [fast],
              knockback: 0.1 + drone.level * 0.03,
              stunSec: 0.9 + drone.level * 0.3,
            },
          });
        }
      }
    }

    const mines = weapons.find((w) => w.id === 'mines');
    if (mines) {
      mines.counter += dt;
      const cd = mines.level === 1 ? 14 : mines.level === 2 ? 11 : 8;
      if (mines.counter >= cd) {
        const breacher = enemies.find(
          (e) => e.kind !== 'decoy' && e.kind !== 'boss' && e.distance < 0.24
        );
        if (breacher) {
          mines.counter = 0;
          mines.pulseTimer = 0.5;
          out.push({
            weapon: mines,
            result: {
              fired: true,
              targets: [breacher],
              knockback: 0.35 + mines.level * 0.05,
              stunSec: 1.1 + mines.level * 0.3,
            },
          });
        }
      }
    }

    return out;
  }

  private closestNonDecoy(enemies: Enemy[]): Enemy | undefined {
    return enemies
      .filter((e) => e.kind !== 'decoy' && !e.isShielded)
      .sort((a, b) => a.distance - b.distance)[0];
  }
}
