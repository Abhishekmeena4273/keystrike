export interface ThemeDef {
  id: string;
  name: string;
  vars: Record<string, string>;
}

export const THEMES: readonly ThemeDef[] = [
  {
    id: 'midnight',
    name: 'MIDNIGHT',
    vars: {
      '--bg': '#0f1117',
      '--surface': '#161b22',
      '--surface-2': '#1f2630',
      '--border': '#30363d',
      '--text': '#e6edf3',
      '--muted': '#8b949e',
      '--green': '#3fb950',
      '--cyan': '#38bdf8',
      '--gold': '#f59e0b',
      '--red': '#f43f5e',
      '--purple': '#a78bfa',
    },
  },
  {
    id: 'terminal',
    name: 'TERMINAL CRT',
    vars: {
      '--bg': '#06100a',
      '--surface': '#0a1c11',
      '--surface-2': '#112a1a',
      '--border': '#1f5432',
      '--text': '#b7f7c9',
      '--muted': '#5ea373',
      '--green': '#4ade80',
      '--cyan': '#2dd4bf',
      '--gold': '#facc15',
      '--red': '#fb7185',
      '--purple': '#86efac',
    },
  },
  {
    id: 'amber_crt',
    name: 'AMBER CRT',
    vars: {
      '--bg': '#120d06',
      '--surface': '#1d150a',
      '--surface-2': '#2a1f10',
      '--border': '#5c411c',
      '--text': '#fde68a',
      '--muted': '#b58d50',
      '--green': '#fcd34d',
      '--cyan': '#fb923c',
      '--gold': '#f59e0b',
      '--red': '#ef4444',
      '--purple': '#fdba74',
    },
  },
  {
    id: 'solarized',
    name: 'SOLARIZED',
    vars: {
      '--bg': '#002b36',
      '--surface': '#073642',
      '--surface-2': '#0d4655',
      '--border': '#2b5f6d',
      '--text': '#eee8d5',
      '--muted': '#93a1a1',
      '--green': '#859900',
      '--cyan': '#2aa198',
      '--gold': '#b58900',
      '--red': '#dc322f',
      '--purple': '#6c71c4',
    },
  },
  {
    id: 'colorblind',
    name: 'HIGH CONTRAST',
    vars: {
      '--bg': '#0b0d12',
      '--surface': '#141923',
      '--surface-2': '#1f2736',
      '--border': '#4b5563',
      '--text': '#ffffff',
      '--muted': '#b8c0cc',
      '--green': '#56b4e9',
      '--cyan': '#0072b2',
      '--gold': '#f0e442',
      '--red': '#d55e00',
      '--purple': '#cc79a7',
    },
  },
];

export const THEME_MAP: Record<string, ThemeDef> = Object.fromEntries(
  THEMES.map((t) => [t.id, t])
);

export function applyTheme(themeId: string): void {
  if (typeof document === 'undefined') return;
  const theme = THEME_MAP[themeId] ?? THEMES[0];
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.vars)) {
    root.style.setProperty(k, v);
  }
}
