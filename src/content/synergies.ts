import type { ActiveCommandState, ActiveWeaponState } from '../core/types';
import { PERK_MAP } from './perks';

export interface ActiveSynergy {
  id: string;
  name: string;
  description: string;
  color: string;
}

export function getActiveSynergies(
  perks: Record<string, number>,
  commands: ActiveCommandState[],
  weapons: ActiveWeaponState[]
): ActiveSynergy[] {
  const out: ActiveSynergy[] = [];
  const hasPerk = (id: string) => (perks[id] ?? 0) > 0;
  const hasCmd = (id: string) => commands.some((c) => c.id === id);
  const hasWpn = (id: string) => weapons.some((w) => w.id === id);

  let econCount = 0;
  let xMultCount = 0;
  let procCount = 0;
  for (const [id, count] of Object.entries(perks)) {
    if (count <= 0) continue;
    const def = PERK_MAP[id];
    if (!def) continue;
    if (def.tag === 'ECON') econCount += count;
    if (def.tag === 'xMULT') xMultCount += count;
    if (def.tag === 'PROC') procCount += count;
  }

  if (econCount >= 2) {
    out.push({
      id: 'wholesale',
      name: 'WHOLESALE',
      description: '2+ ECON perks: -15% all shop & reroll costs.',
      color: '#f59e0b',
    });
  }
  if (xMultCount >= 3) {
    out.push({
      id: 'runaway',
      name: 'RUNAWAY ENGINE',
      description: '3+ xMULT perks: +0.75× max streak cap.',
      color: '#a78bfa',
    });
  }
  if (procCount >= 2) {
    out.push({
      id: 'catalyst',
      name: 'CATALYST',
      description: '2+ PROC perks: +30% weapon & proc stun duration.',
      color: '#38bdf8',
    });
  }
  if (hasPerk('heavy_keys') && hasPerk('longshot')) {
    out.push({
      id: 'railgun_words',
      name: 'RAILGUN WORDS',
      description: 'Heavy + Longshot: +25 flat chips on 6+ letter kills.',
      color: '#facc15',
    });
  }
  if (hasCmd('ice') && hasWpn('coil')) {
    out.push({
      id: 'shatter_arc',
      name: 'SHATTER ARC',
      description: '/ice + Chain Coil: ×1.25 score while Cryo Lock is active.',
      color: '#67e8f9',
    });
  }
  if (hasPerk('fast_hands') && hasWpn('blade')) {
    out.push({
      id: 'whirlwind',
      name: 'WHIRLWIND',
      description: 'Fast Hands + Blade Ring: Double kills stun closest threat.',
      color: '#38bdf8',
    });
  }
  if (hasPerk('gold_tooth') && hasPerk('compound_interest')) {
    out.push({
      id: 'golden_overload',
      name: 'GOLDEN OVERLOAD',
      description: 'Gold Tooth + Interest: ×1.35 score while holding ≥100g.',
      color: '#f59e0b',
    });
  }
  if (hasPerk('overclocked') && hasPerk('command_battery')) {
    out.push({
      id: 'static_storm',
      name: 'STATIC STORM',
      description: 'Overclocked + Battery: extra -0.6s CD shave per kill.',
      color: '#c084fc',
    });
  }

  return out;
}
