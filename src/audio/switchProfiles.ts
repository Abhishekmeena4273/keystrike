export type SwitchProfileId = 'thock' | 'clicky' | 'tactile' | 'typewriter' | 'linear';

export interface SwitchProfileDef {
  id: SwitchProfileId;
  name: string;
  clickFreq: number;
  clickQ: number;
  clickGain: number;
  clickDur: number;
  bodyStartHz: number;
  bodyEndHz: number;
  bodyGain: number;
  bodyDur: number;
  bodyWave: OscillatorType;
}

export const SWITCH_PROFILES: readonly SwitchProfileDef[] = [
  {
    id: 'thock',
    name: 'PBT THOCK',
    clickFreq: 2800,
    clickQ: 2.4,
    clickGain: 0.11,
    clickDur: 0.016,
    bodyStartHz: 195,
    bodyEndHz: 86,
    bodyGain: 0.14,
    bodyDur: 0.032,
    bodyWave: 'triangle',
  },
  {
    id: 'clicky',
    name: 'CLICKY BLUE',
    clickFreq: 4600,
    clickQ: 4.5,
    clickGain: 0.16,
    clickDur: 0.012,
    bodyStartHz: 340,
    bodyEndHz: 130,
    bodyGain: 0.09,
    bodyDur: 0.022,
    bodyWave: 'square',
  },
  {
    id: 'tactile',
    name: 'TACTILE BROWN',
    clickFreq: 3100,
    clickQ: 3.0,
    clickGain: 0.09,
    clickDur: 0.014,
    bodyStartHz: 230,
    bodyEndHz: 105,
    bodyGain: 0.11,
    bodyDur: 0.026,
    bodyWave: 'triangle',
  },
  {
    id: 'typewriter',
    name: 'TYPEWRITER',
    clickFreq: 5200,
    clickQ: 5.5,
    clickGain: 0.18,
    clickDur: 0.02,
    bodyStartHz: 420,
    bodyEndHz: 110,
    bodyGain: 0.13,
    bodyDur: 0.04,
    bodyWave: 'sawtooth',
  },
  {
    id: 'linear',
    name: 'SILKY LINEAR',
    clickFreq: 2100,
    clickQ: 1.6,
    clickGain: 0.06,
    clickDur: 0.014,
    bodyStartHz: 165,
    bodyEndHz: 78,
    bodyGain: 0.09,
    bodyDur: 0.028,
    bodyWave: 'sine',
  },
];

export const SWITCH_PROFILE_MAP: Record<SwitchProfileId, SwitchProfileDef> = Object.fromEntries(
  SWITCH_PROFILES.map((s) => [s.id, s])
) as Record<SwitchProfileId, SwitchProfileDef>;
