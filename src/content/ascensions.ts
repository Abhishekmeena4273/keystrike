export interface AscensionDef {
  level: number;
  name: string;
  desc: string;
  enemySpeedMult: number;
  scoreMult: number;
  surgeMult: number;
  color: string;
}

export const ASCENSIONS: readonly AscensionDef[] = [
  { level: 0, name: 'STANDARD', desc: 'Baseline KEYSTRIKE pacing', enemySpeedMult: 1.0, scoreMult: 1.0, surgeMult: 1.0, color: '#8b949e' },
  { level: 1, name: 'HEAT I', desc: '+10% enemy speed · ×1.15 score', enemySpeedMult: 1.1, scoreMult: 1.15, surgeMult: 1.0, color: '#38bdf8' },
  { level: 2, name: 'HEAT II', desc: '+15% speed & typo surge · ×1.30 score', enemySpeedMult: 1.15, scoreMult: 1.3, surgeMult: 1.15, color: '#3fb950' },
  { level: 3, name: 'HEAT III', desc: '+22% speed · ×1.50 score', enemySpeedMult: 1.22, scoreMult: 1.5, surgeMult: 1.2, color: '#f59e0b' },
  { level: 4, name: 'HEAT IV', desc: '+30% speed · +30% surge · ×1.75 score', enemySpeedMult: 1.3, scoreMult: 1.75, surgeMult: 1.3, color: '#fb923c' },
  { level: 5, name: 'APEX HEAT', desc: '+40% speed · +45% surge · ×2.10 score', enemySpeedMult: 1.4, scoreMult: 2.1, surgeMult: 1.45, color: '#f43f5e' },
];

export function getAscensionDef(level: number): AscensionDef {
  return ASCENSIONS[Math.max(0, Math.min(ASCENSIONS.length - 1, level))];
}
