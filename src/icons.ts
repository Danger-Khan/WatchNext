// Author::ImaadUllahKhanYameen
// Labelled pictures for buttons and headings: Lucide icons (ISC licence, src/assets/icons/LICENSE.txt).
const files = import.meta.glob('./assets/icons/*.svg', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const icons = new Map(Object.entries(files).map(([path, svg]) =>
  [path.split('/').pop()!.replace('.svg', ''), svg.replace(/<!--.*?-->/gs, '').replace(/class="[^"]*"/, 'class="ico" aria-hidden="true"').replace(/\s+/g, ' ').trim()]));

export const ic = (name: string): string => icons.get(name) ?? '';
