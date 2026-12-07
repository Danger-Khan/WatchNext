// Author::ImaadUllahKhanYameen
// Sends the lists to the Android home-screen widgets. Widgets show text only: no ads, no network.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { type Entry, coming, todayKey, upNext, watching } from './core.ts';
import { currentTheme } from './themes.ts';

interface Row { name: string; date: string; note: string }
interface WidgetsPlugin {
  update(data: { data: string }): Promise<void>;
  pin(options: { kind: 'next' | 'coming' }): Promise<{ asked: boolean }>;
}

const plugin = registerPlugin<WidgetsPlugin>('Widgets');
export const widgetsAvailable = () => Capacitor.getPlatform() === 'android';

export function widgetData(list: Entry[], today: string) {
  const next: Row[] = [...watching(list).map((e) => ({ name: e.name, date: '', note: 'Watching' })),
    ...upNext(list, today).map((e) => ({ name: e.name, date: '', note: '' }))].slice(0, 5);
  const soon: Row[] = coming(list, today).slice(0, 5).map((c) => ({ name: c.entry.name, date: c.date, note: c.label }));
  return { next, coming: soon };
}

export function updateWidgets(list: Entry[]): void {
  if (!widgetsAvailable()) return;
  const t = currentTheme();
  const data = JSON.stringify({ ...widgetData(list, todayKey()), bg: t.card, ink: t.ink, accent: t.accent });
  plugin.update({ data }).catch(() => { /* a widget is a convenience; the app works without it */ });
}

export const pinWidget = (kind: 'next' | 'coming') => plugin.pin({ kind });
