// Author::ImaadUllahKhanYameen
// All network use. With a TMDB key it serves everything; without one the key-free
// sources do: TVmaze (shows), AniList (animation), Wikidata (movies, with pictures from Wikipedia).
import {
  type Kind, type Section, type Title, type View,
  ANIMATION, addDays, discoverQuery, parseList, parseOmdb, parseTitle, todayKey,
} from './core.ts';
import { type Service, type Watch, region, watchLink, watchList } from './services.ts';
import * as src from './sources.ts';

/** The user's answer to the online-access pop-up. Nothing is sent without a yes. */
export const online = {
  get answered() { return localStorage.getItem('wn.online') !== null; },
  get allowed() { return localStorage.getItem('wn.online') === 'yes'; },
  set(yes: boolean) { localStorage.setItem('wn.online', yes ? 'yes' : 'no'); },
};

/** A key put into the build from the git-ignored .env.local, so users need none of their own. */
const BUILT_IN = String(import.meta.env.VITE_TMDB_KEY ?? '');

export const keys = {
  get builtIn() { return BUILT_IN !== ''; },
  get own() { return localStorage.getItem('wn.tmdb') ?? ''; },
  get tmdb() { return this.own || BUILT_IN; },
  get omdb() { return localStorage.getItem('wn.omdb') ?? ''; },
  set(tmdb: string, omdb: string) {
    localStorage.setItem('wn.tmdb', tmdb.trim());
    localStorage.setItem('wn.omdb', omdb.trim());
  },
};

export const sourceName = (section: Section) =>
  keys.tmdb ? 'TMDB' : section === 'movie' ? 'Wikidata' : section === 'tv' ? 'TVmaze' : 'AniList';

/** Every request goes through here: permission first, no cookies, no referrer, 60 s limit. */
async function getJson(url: URL | string, init: RequestInit = {}): Promise<any> {
  if (!online.allowed) throw new Error('Online access is off. Turn it on in Settings.');
  let res: Response;
  try {
    res = await fetch(url, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(60000) });
  } catch {
    throw new Error('No connection. Your saved list still works.');
  }
  if (res.status === 401) throw new Error('The key was not accepted. Check it in Settings.');
  if (res.status === 429) throw new Error('Too many requests just now. Wait a minute and try again.');
  if (!res.ok) throw new Error(`The service answered ${res.status}. Try again.`);
  return res.json();
}

async function tmdb(path: string, params: Record<string, string> = {}): Promise<any> {
  const key = keys.tmdb;
  if (!key) throw new Error('This title came from TMDB. Add a TMDB key in Settings to open it.');
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const token = key.startsWith('eyJ'); // long "read access token" or short "API key"
  if (!token) url.searchParams.set('api_key', key);
  return getJson(url, token ? { headers: { Authorization: `Bearer ${key}` } } : {});
}

const tvmaze = (path: string) => getJson(`https://api.tvmaze.com${path}`);

async function anilist(body: object): Promise<any> {
  return (await getJson('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  })).data;
}

const sparql = (query: string) =>
  getJson(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`);

/** Film posters on Wikipedia are copyrighted and shown there as fair use, so the Play build leaves them out
 *  (scripts/build-release.ps1) and needs a TMDB key instead. */
export const WIKI_PICTURES = import.meta.env.VITE_WIKI_PICTURES !== 'off';

const wikiApi = (host: string, params: Record<string, string>) =>
  getJson(`https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`);

/** Adds the missing film pictures. Without them the list still works, so a failure is quiet. */
async function withPictures(titles: Title[]): Promise<{ titles: Title[]; ok: boolean }> {
  const missing = titles.filter((t) => t.key.startsWith('wd:') && !t.poster).slice(0, 50); // 50 is their limit
  if (!WIKI_PICTURES || !missing.length) return { titles, ok: true };
  try {
    const pages = src.wikiPages(await wikiApi('www.wikidata.org', { action: 'wbgetentities', ids: missing.map((t) => t.key.slice(3)).join('|'), props: 'sitelinks', sitefilter: 'enwiki' }));
    if (!pages.size) return { titles, ok: true };
    const found = src.wikiPictures(await wikiApi('en.wikipedia.org', {
      action: 'query', prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '330', pilicense: 'any', pilimit: '50', titles: [...pages.keys()].join('|'),
    }), pages);
    return { titles: titles.map((t) => (found.has(t.key) ? { ...t, poster: found.get(t.key)! } : t)), ok: true };
  } catch {
    return { titles, ok: false };
  }
}

/** Wikidata is slow, so its lists are kept for six hours. */
async function wikidataCached(view: 'coming' | 'popular', service?: Service): Promise<Title[]> {
  const slot = `wn.cache.wd3.${view}${service ? `.${service.id}` : ''}`;
  try {
    const saved = JSON.parse(localStorage.getItem(slot) ?? 'null');
    if (saved && online.allowed && Date.now() - saved.at < 6 * 3600e3) return saved.titles;
  } catch { /* fetch again */ }
  const films = src.wikidataFilms(await sparql(service ? src.wikidataService(service, view, todayKey()) : src.wikidataList(view, todayKey()))).map((f) => f.title);
  const { titles, ok } = await withPictures(films);
  if (!service || view === 'coming') titles.sort((a, b) => (view === 'coming' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
  if (ok) localStorage.setItem(slot, JSON.stringify({ at: Date.now(), titles }));
  return titles;
}

export interface Page { titles: Title[]; more: boolean; country?: string }

const animeTitles = (data: any, movie: boolean) =>
  ((data?.Page?.media ?? []) as unknown[]).map((m) => src.anilistTitle(m, movie)).filter((t): t is Title => t !== null);

const PER_PAGE = 18; // TVmaze allows about 20 questions in ten seconds

/** A service's own shows: Wikidata names them, TVmaze describes them. */
async function ownShows(service: Service, page: number): Promise<Page> {
  const slot = `wn.cache.shows.${service.id}`;
  let numbers: number[] = [];
  try {
    const saved = JSON.parse(sessionStorage.getItem(slot) ?? 'null');
    if (Array.isArray(saved) && online.allowed) numbers = saved;
  } catch { /* ask again */ }
  if (!numbers.length) {
    numbers = src.showNumbers(await sparql(src.wikidataShows(service)));
    sessionStorage.setItem(slot, JSON.stringify(numbers));
  }
  const answers = await Promise.allSettled(numbers.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((n) => tvmaze(`/shows/${n}`)));
  const shows = answers.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (answers.length && !shows.length) throw (answers[0] as PromiseRejectedResult).reason;
  return { titles: src.tvmazeOwn(shows, service), more: numbers.length > page * PER_PAGE };
}

let shownFor = 'US'; // the country of the list on screen, for its next pages

export async function browse(section: Section, view: View, kind: Kind, kidsOnly: boolean, page: number, service?: Service): Promise<Page> {
  const today = todayKey();
  if (keys.tmdb) {
    const q = discoverQuery(section, view, kind, kidsOnly, today, page);
    const ask = async (country: string) => parseList(await tmdb(q.path, service ? { ...q.params, with_watch_providers: service.tmdb, watch_region: country } : q.params), kind);
    const home = region(navigator.language);
    let country = page > 1 ? shownFor : home;
    let titles = await ask(country);
    if (service && page === 1 && !titles.length && home !== 'US') { // not offered at home: show what it has elsewhere
      country = 'US';
      titles = await ask(country);
    }
    shownFor = country;
    return { titles, more: titles.length >= 20 && page < 5, country: service && country };
  }
  if (section === 'movie') return { titles: await wikidataCached(view === 'coming' ? 'coming' : 'popular', service), more: false };
  if (section === 'tv') {
    if (view !== 'coming' && service) {
      const own = await ownShows(service, page);
      if (view === 'top') own.titles.sort((x, y) => y.score - x.score);
      return own;
    }
    if (view !== 'coming') return { titles: src.tvmazeShows(await tvmaze(`/shows?page=${page - 1}`), view), more: page < 4 };
    const days = Array.from({ length: service ? 14 : 5 }, (_, n) => addDays(today, n));
    const answers = await Promise.all(days.flatMap((d) => [tvmaze(`/schedule/web?date=${d}`), ...(service ? [] : [tvmaze(`/schedule?country=US&date=${d}`)])]));
    return { titles: src.tvmazeSchedule(answers.flat(), today, service), more: false };
  }
  const titles = animeTitles(await anilist(src.anilistQuery({ view, movie: kind === 'movie', kids: kidsOnly, page, service })), kind === 'movie');
  return { titles, more: titles.length >= 30 && page < 5 };
}

export async function search(section: Section, kind: Kind, query: string): Promise<Title[]> {
  if (keys.tmdb) {
    const found = parseList(await tmdb(`/search/${kind}`, { query, include_adult: 'false' }), kind);
    return section === 'anim' ? found.filter((t) => t.genres.includes(ANIMATION)) : found;
  }
  if (section === 'movie') {
    const url = new URL('https://www.wikidata.org/w/api.php');
    url.search = new URLSearchParams({ action: 'wbsearchentities', search: query, language: 'en', type: 'item', limit: '40', format: 'json', origin: '*' }).toString();
    return (await withPictures(src.wikidataSearch(await getJson(url)))).titles;
  }
  if (section === 'tv') {
    const rows = await tvmaze(`/search/shows?q=${encodeURIComponent(query)}`);
    return ((Array.isArray(rows) ? rows : []) as any[]).map((r) => src.tvmazeShow(r.show)).filter((t): t is Title => t !== null);
  }
  const movie = kind === 'movie';
  return animeTitles(await anilist(src.anilistQuery({ view: 'popular', movie, kids: false, page: 1, search: query })), movie);
}

export interface Details {
  title: Title;
  facts: string[];
  cast: string[];
  imdbId: string;
  nextDate: string;
  nextLabel: string;
  watch: Watch[]; // where it can be seen, as far as the database knows
}

const isoDay = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '');
const imdb = (s: unknown) => (typeof s === 'string' && /^tt\d+$/.test(s) ? s : '');
const gone = () => new Error('This title has no details.');

export async function details(of: Title): Promise<Details> {
  const source = of.key.split(':')[0];
  if (source === 'tvm') {
    const d = await tvmaze(`/shows/${of.id}?embed[]=cast&embed[]=nextepisode`);
    const title = src.tvmazeShow(d);
    if (!title) throw gone();
    const next = d._embedded?.nextepisode;
    return {
      title,
      facts: [(d.genres ?? []).join(', '), d.averageRuntime ? `${d.averageRuntime} min` : '', String(d.status ?? '')].filter(Boolean),
      cast: (d._embedded?.cast ?? []).slice(0, 8).map((c: any) => String(c.person?.name ?? '')),
      imdbId: imdb(d.externals?.imdb),
      nextDate: isoDay(next?.airdate),
      nextLabel: next ? `Season ${Number(next.season)}, episode ${Number(next.number)}` : '',
      watch: src.tvmazeWatch(d),
    };
  }
  if (source === 'ani') {
    const m = (await anilist(src.anilistOne(of.id)))?.Media;
    const title = src.anilistTitle(m, m?.format === 'MOVIE');
    if (!title) throw gone();
    const next = m.nextAiringEpisode;
    return {
      title,
      facts: [(m.genres ?? []).join(', '), m.duration ? `${m.duration} min` : '', m.episodes > 1 ? `${m.episodes} episodes` : ''].filter(Boolean),
      cast: [],
      imdbId: '',
      nextDate: next ? todayKey(new Date(next.airingAt * 1000)) : '',
      nextLabel: next ? `Episode ${Number(next.episode)}` : '',
      watch: src.anilistWatch(m),
    };
  }
  if (source === 'wd') {
    const film = src.wikidataFilms(await sparql(src.wikidataOne(of.id)))[0];
    if (!film) throw gone();
    const [title] = (await withPictures([film.title])).titles;
    return { title: title!, facts: film.minutes ? [`${film.minutes} min`] : [], cast: [], imdbId: film.imdbId, nextDate: '', nextLabel: '', watch: film.watch };
  }
  const d = await tmdb(`/${of.kind}/${of.id}`, { append_to_response: 'external_ids,credits,watch/providers' });
  const title = parseTitle(d, of.kind);
  if (!title) throw gone();
  const next = d.next_episode_to_air;
  const seasons = Number(d.number_of_seasons) || 0;
  const offers = d['watch/providers']?.results?.[region(navigator.language)];
  return {
    title,
    facts: [
      Array.isArray(d.genres) ? d.genres.map((g: any) => g.name).join(', ') : '',
      d.runtime ? `${d.runtime} min` : '',
      seasons ? `${seasons} season${seasons > 1 ? 's' : ''}` : '',
      String(d.status || ''),
    ].filter(Boolean),
    cast: (d.credits?.cast ?? []).slice(0, 8).map((c: any) => String(c.name)),
    imdbId: imdb(String(d.imdb_id || d.external_ids?.imdb_id || '')),
    nextDate: isoDay(next?.air_date),
    nextLabel: next ? `Season ${Number(next.season_number)}, episode ${Number(next.episode_number)}` : '',
    watch: watchList((Array.isArray(offers?.flatrate) ? offers.flatrate : []).map((p: any) => watchLink(p?.provider_name, offers.link))),
  };
}

/** IMDb and Rotten Tomatoes scores; empty without an OMDb key or an answer. */
export async function scores(imdbId: string): Promise<{ imdb: string; rt: string }> {
  if (!keys.omdb || !imdbId) return { imdb: '', rt: '' };
  try {
    const url = new URL('https://www.omdbapi.com/');
    url.searchParams.set('apikey', keys.omdb);
    url.searchParams.set('i', imdbId);
    return parseOmdb(await getJson(url));
  } catch {
    return { imdb: '', rt: '' };
  }
}
