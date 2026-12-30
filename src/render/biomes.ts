export interface SectorBiome {
  name: string;
  bg: string;
  ringRgb: string;
  starColor: string;
  radarColor: string;
  accent: string;
  vignetteRgb: string;
}

const BIOMES: readonly SectorBiome[] = [
  {
    name: 'NEON GRID',
    bg: '#0f1117',
    ringRgb: '139, 148, 158',
    starColor: 'rgba(56, 189, 248, 0.28)',
    radarColor: 'rgba(56, 189, 248, 0.08)',
    accent: '#38bdf8',
    vignetteRgb: '15, 23, 42',
  },
  {
    name: 'CRIMSON RELAY',
    bg: '#130f17',
    ringRgb: '244, 63, 94',
    starColor: 'rgba(251, 113, 133, 0.26)',
    radarColor: 'rgba(244, 63, 94, 0.08)',
    accent: '#f43f5e',
    vignetteRgb: '40, 12, 24',
  },
  {
    name: 'SOLAR DEADLINE',
    bg: '#14110c',
    ringRgb: '245, 158, 11',
    starColor: 'rgba(252, 211, 77, 0.24)',
    radarColor: 'rgba(245, 158, 11, 0.09)',
    accent: '#f59e0b',
    vignetteRgb: '42, 28, 10',
  },
  {
    name: 'VOID OVERCLOCK',
    bg: '#100c1a',
    ringRgb: '167, 139, 250',
    starColor: 'rgba(196, 181, 253, 0.30)',
    radarColor: 'rgba(167, 139, 250, 0.10)',
    accent: '#a78bfa',
    vignetteRgb: '28, 16, 48',
  },
];

export function getSectorBiome(sector: number): SectorBiome {
  if (sector <= 1) return BIOMES[0];
  if (sector === 2) return BIOMES[1];
  if (sector === 3) return BIOMES[2];
  return BIOMES[3];
}
