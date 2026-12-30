import type { PactId } from '../core/types';
import { SeededRng } from '../core/rng';

export interface BossPactDef {
  id: PactId;
  name: string;
  boon: string;
  curse: string;
  color: string;
}

export const BOSS_PACTS: readonly BossPactDef[] = [
  {
    id: 'blood_bargain',
    name: 'BLOOD BARGAIN',
    boon: '×1.50 ALL score forever',
    curse: '-1 Max Core HP',
    color: '#f43f5e',
  },
  {
    id: 'golden_greed',
    name: 'GOLDEN GREED',
    boon: '+110g immediately',
    curse: '+10% enemy speed',
    color: '#f59e0b',
  },
  {
    id: 'overclocked_fate',
    name: 'OVERCLOCKED FATE',
    boon: '+1 LV to a random Command',
    curse: '+20% typo surge distance',
    color: '#a78bfa',
  },
  {
    id: 'glass_crown',
    name: 'GLASS CROWN',
    boon: '+0.8× max streak cap',
    curse: '+15% enemy speed',
    color: '#38bdf8',
  },
];

export const BOSS_PACT_MAP: Record<PactId, BossPactDef> = Object.fromEntries(
  BOSS_PACTS.map((p) => [p.id, p])
) as Record<PactId, BossPactDef>;

export function rollBossPacts(rng: SeededRng, maxCoreHp: number): BossPactDef[] {
  const pool = BOSS_PACTS.filter((p) => (p.id === 'blood_bargain' ? maxCoreHp > 1 : true));
  return rng.shuffle(pool).slice(0, 2);
}
