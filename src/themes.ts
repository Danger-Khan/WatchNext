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
  icon: string;
}

export const THEMES: Theme[] = [
  { id: 'neon', name: 'Neon Grid', about: 'Cyber city', bg: '#0b0720', card: '#1a1240', line: '#4b2f9a', ink: '#f2eeff', muted: '#b3a6e0', accent: '#22e5ff', second: '#ff3ec8', icon: 'zap' },
  { id: 'galaxy', name: 'Galaxy', about: 'Deep space', bg: '#050a1c', card: '#101b3d', line: '#2c4079', ink: '#eef4ff', muted: '#9fb2de', accent: '#ffd166', second: '#7aa2ff', icon: 'moon-star' },
  { id: 'lava', name: 'Lava Arcade', about: 'Boss level', bg: '#170806', card: '#2c100b', line: '#6e2a1a', ink: '#fff1ea', muted: '#dca695', accent: '#ff8a1f', second: '#ff3b3b', icon: 'flame' },
  { id: 'forest', name: 'Forest Quest', about: 'Adventure map', bg: '#05130c', card: '#0d2619', line: '#245c3c', ink: '#eafff2', muted: '#98c9ab', accent: '#7dff6b', second: '#ffd54a', icon: 'trees' },
  // Worlds from AdsWatcher and the shared Assets folder; their pictures are in src/assets/backgrounds.
  { id: 'space', name: 'Space', about: 'Star map', bg: '#02030c', card: '#0c1030', line: '#3d478f', ink: '#f4f6fb', muted: '#b0b8d8', accent: '#9db2ff', second: '#e58bff', icon: 'rocket' },
  { id: 'aurora', name: 'Dark Aurora', about: 'Northern lights', bg: '#0b1220', card: '#151f30', line: '#2f4460', ink: '#f1f5f9', muted: '#a3b3c8', accent: '#2fe0f5', second: '#8ef0b0', icon: 'sparkles' },
  { id: 'blueprint', name: 'Blueprint', about: 'Master plan', bg: '#0b2f5c', card: '#0e3970', line: '#4f80b8', ink: '#f4f9ff', muted: '#c3d6ee', accent: '#e8f4ff', second: '#8fd0ff', icon: 'ruler' },
  { id: 'city', name: 'Live City', about: 'Night streets', bg: '#17301f', card: '#263042', line: '#55658a', ink: '#f4f6fb', muted: '#c0c8dc', accent: '#b9b4ff', second: '#ffd166', icon: 'building-2' },
  { id: 'factory', name: 'Factory Floor', about: 'Steel and sparks', bg: '#23272c', card: '#333941', line: '#69737e', ink: '#f7f8fa', muted: '#cdd3da', accent: '#ffc247', second: '#ff9a4d', icon: 'factory' },
  { id: 'neuron', name: 'Neurons', about: 'Inside the mind', bg: '#1c0710', card: '#3a1220', line: '#85344e', ink: '#fff1f5', muted: '#e2b4c2', accent: '#ff9ab5', second: '#ffb86b', icon: 'brain' },
  { id: 'pcb', name: 'PCB Board', about: 'Circuit run', bg: '#07301f', card: '#121817', line: '#4a5c55', ink: '#f2fbf7', muted: '#b3c7be', accent: '#5fe3a1', second: '#f4cf5c', icon: 'cpu' },
  { id: 'river', name: 'Forest River', about: 'Pine valley', bg: '#0c2415', card: '#17331f', line: '#4a7a3f', ink: '#f1fbf3', muted: '#b2d0b8', accent: '#7fd4ff', second: '#a8ec7a', icon: 'sprout' },
  { id: 'tree', name: 'Tree Roots', about: 'Underground quest', bg: '#2a1b10', card: '#3b2817', line: '#86603c', ink: '#fff6ec', muted: '#dcc3a8', accent: '#b6e26b', second: '#ffc078', icon: 'toy-brick' },
];

export const currentTheme = (): Theme => THEMES.find((t) => t.id === localStorage.getItem('wn.theme')) ?? THEMES[0]!;

export function applyTheme(id?: string): void {
  if (id) localStorage.setItem('wn.theme', id);
  const t = currentTheme();
  const root = document.documentElement;
  root.dataset.theme = t.id;
  for (const k of ['bg', 'card', 'line', 'ink', 'muted', 'accent', 'second'] as const) root.style.setProperty(`--${k}`, t[k]);
}
