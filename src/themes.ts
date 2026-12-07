// Author::ImaadUllahKhanYameen
// Gaming-style themes. Colours are applied as CSS variables; the widgets use them too.

export interface Theme {
  id: string;
  name: string;
  about: string;
  bg: string;
  card: string;
  line: string;
  ink: string;
  muted: string;
  accent: string;
  second: string;
}

export const THEMES: Theme[] = [
  { id: 'neon', name: 'Neon Grid', about: 'Cyber city', bg: '#0b0720', card: '#1a1240', line: '#4b2f9a', ink: '#f2eeff', muted: '#b3a6e0', accent: '#22e5ff', second: '#ff3ec8' },
  { id: 'galaxy', name: 'Galaxy', about: 'Deep space', bg: '#050a1c', card: '#101b3d', line: '#2c4079', ink: '#eef4ff', muted: '#9fb2de', accent: '#ffd166', second: '#7aa2ff' },
  { id: 'lava', name: 'Lava Arcade', about: 'Boss level', bg: '#170806', card: '#2c100b', line: '#6e2a1a', ink: '#fff1ea', muted: '#dca695', accent: '#ff8a1f', second: '#ff3b3b' },
  { id: 'forest', name: 'Forest Quest', about: 'Adventure map', bg: '#05130c', card: '#0d2619', line: '#245c3c', ink: '#eafff2', muted: '#98c9ab', accent: '#7dff6b', second: '#ffd54a' },
];

export const currentTheme = (): Theme => THEMES.find((t) => t.id === localStorage.getItem('wn.theme')) ?? THEMES[0]!;

export function applyTheme(id?: string): void {
  if (id) localStorage.setItem('wn.theme', id);
  const t = currentTheme();
  const root = document.documentElement;
  root.dataset.theme = t.id;
  for (const k of ['bg', 'card', 'line', 'ink', 'muted', 'accent', 'second'] as const) root.style.setProperty(`--${k}`, t[k]);
}
