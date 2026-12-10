// Author::ImaadUllahKhanYameen
// Streaming services. Netflix, Prime Video and the others have no open data for apps and forbid copying their pages,
// so the lists come from the open databases, which know what each service made or carries. The app only links to the services.
import type { Section } from './core.ts';

export interface Service {
  id: string;
  name: string;
  wikidata: number; // item number
  channel: RegExp; // its name on TVmaze
  anilist: string; // its name on AniList, '' when not listed there
  tmdb: string; // watch provider numbers; some services have another one in other countries
  films: boolean; // the free film list for it is good enough to show
}

export const SERVICES: Service[] = [
  { id: 'netflix', name: 'Netflix', wikidata: 907311, channel: /^Netflix$/, anilist: 'Netflix', tmdb: '8', films: true },
  { id: 'prime', name: 'Prime Video', wikidata: 4740856, channel: /^(Amazon )?Prime Video$/, anilist: 'Amazon Prime Video', tmdb: '9|119', films: true },
  { id: 'crunchyroll', name: 'Crunchyroll', wikidata: 1142035, channel: /^Crunchyroll$/, anilist: 'Crunchyroll', tmdb: '283', films: false },
  { id: 'disney', name: 'Disney+', wikidata: 54958752, channel: /^Disney\+$/, anilist: 'Disney Plus', tmdb: '337', films: false },
  { id: 'apple', name: 'Apple TV', wikidata: 62446736, channel: /^Apple TV\+?$/, anilist: '', tmdb: '350', films: true },
  { id: 'hbo', name: 'HBO Max', wikidata: 65359104, channel: /^(HBO )?Max$/, anilist: '', tmdb: '1899', films: false },
  { id: 'hulu', name: 'Hulu', wikidata: 1630304, channel: /^Hulu$/, anilist: 'Hulu', tmdb: '15', films: false },
  { id: 'paramount', name: 'Paramount+', wikidata: 27903045, channel: /^Paramount\+$/, anilist: '', tmdb: '2303|2616|531', films: false },
];

/** Only the services a section can really list. */
export const servicesFor = (section: Section, tmdb: boolean): Service[] => SERVICES.filter((s) =>
  section === 'anim' ? tmdb || s.anilist !== '' : s.id !== 'crunchyroll' && (section === 'tv' || tmdb || s.films));

export interface Watch { name: string; url: string } // url is '' when only the name is known

/** Pages the app may link to. Anything else from a database is ignored. */
const SITES = ['netflix.com', 'crunchyroll.com', 'primevideo.com', 'amazon.com', 'disneyplus.com', 'tv.apple.com', 'hbomax.com', 'max.com', 'hbo.com', 'hulu.com', 'paramountplus.com',
  'hidive.com', 'tubitv.com', 'youtube.com', 'adultswim.com', 'peacocktv.com', 'bbc.co.uk', 'iq.com', 'bilibili.tv', 'themoviedb.org'];

export function watchLink(name: unknown, address: unknown): Watch | null {
  const label = typeof name === 'string' ? name.slice(0, 40) : '';
  if (!label) return null;
  try {
    const u = new URL(String(address));
    const host = u.hostname.replace(/^www\./, '');
    const ok = /^https?:$/.test(u.protocol) && !u.username && !u.port && SITES.some((s) => host === s || host.endsWith(`.${s}`));
    u.protocol = 'https:';
    return { name: label, url: ok ? u.href : '' };
  } catch {
    return { name: label, url: '' };
  }
}

/** One entry for each service; the first with a link wins. */
export function watchList(found: (Watch | null)[]): Watch[] {
  const out = new Map<string, Watch>();
  for (const w of found) if (w && !out.get(w.name)?.url) out.set(w.name, w);
  return [...out.values()].slice(0, 8);
}

/** Country for TMDB's "where to watch", from the phone's language setting. */
export const region = (language: string) => /-([A-Z]{2})\b/.exec(language)?.[1] ?? 'US';
