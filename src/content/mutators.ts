import type { WaveMutatorId } from '../core/types';
import { SeededRng } from '../core/rng';

export interface WaveMutatorDef {
  id: WaveMutatorId;
  name: string;
  tag: string;
  description: string;
  color: string;
  speedMult: number;
  scoreMult: number;
  goldMult: number;
  typoSurgeMult: number;
}

export const WAVE_MUTATORS: Record<WaveMutatorId, WaveMutatorDef> = {
  gold_rush: {
    id: 'gold_rush',
    name: 'GOLD RUSH',
    tag: '×1.5 GOLD',
    description: 'High Risk/Gold word rate & +50% gold drops.',
    color: '#f59e0b',
    speedMult: 1.0,
    scoreMult: 1.1,
    goldMult: 1.5,
    typoSurgeMult: 1.0,
  },
  blitz: {
    id: 'blitz',
    name: 'SPRINTER BLITZ',
    tag: '×1.25 SCORE',
    description: 'Swarm of fast Sprinters & Splitters.',
    color: '#38bdf8',
    speedMult: 1.08,
    scoreMult: 1.25,
    goldMult: 1.0,
    typoSurgeMult: 1.0,
  },
  overclock: {
    id: 'overclock',
    name: 'TYPO FEVER',
    tag: '×1.45 SCORE',
    description: 'Massive score bonus, but typos surge harder!',
    color: '#f43f5e',
    speedMult: 1.02,
    scoreMult: 1.45,
    goldMult: 1.1,
    typoSurgeMult: 1.35,
  },
  cryo_drift: {
    id: 'cryo_drift',
    name: 'HEAVY ARMOR',
    tag: 'SLOW · TANKY',
    description: 'Enemies drift 20% slower, with more Brutes & Juggernauts.',
    color: '#a78bfa',
    speedMult: 0.8,
    scoreMult: 1.2,
    goldMult: 1.15,
    typoSurgeMult: 0.9,
  },
  volatile: {
    id: 'volatile',
    name: 'VOLATILE SWARM',
    tag: 'BOMBERS+',
    description: 'Packed with Bombers & Splitters for chain blasts.',
    color: '#fb923c',
    speedMult: 1.0,
    scoreMult: 1.25,
    goldMult: 1.1,
    typoSurgeMult: 1.0,
  },
};

export const MUTATOR_LIST: readonly WaveMutatorId[] = [
  'gold_rush',
  'blitz',
  'overclock',
  'cryo_drift',
  'volatile',
];

export function rollWaveMutator(
  rng: SeededRng,
  sector: number,
  waveInSector: number
): WaveMutatorId | null {
  if (waveInSector === 5) return null; // Boss waves stay focused on boss mechanics
  if (sector === 1 && waveInSector < 3) return null;
  if (sector === 1 && waveInSector === 3) return 'gold_rush';
  if (sector === 1 && waveInSector === 4) return rng.pick(['blitz', 'volatile']);
  return rng.pick(MUTATOR_LIST);
}
