// Author::ImaadUllahKhanYameen
// Pure logic: titles, the watch list, TMDB queries, parsing and backup.

export type Kind = 'movie' | 'tv';
export type Status = 'want' | 'watching' | 'watched';
export type Section = 'movie' | 'tv' | 'anim';
export type View = 'coming' | 'popular' | 'top';

export interface Title {
  key: string; // "movie:12", "tv:7" or "own:abc"
  kind: Kind;
  id: number; // TMDB id, 0 for titles typed by hand
  name: string;
  date: string; // YYYY-MM-DD release or first air date, '' if unknown
  poster: string; // TMDB path, a full address on a known server, or ''
  overview: string;
  genres: number[];
  score: number; // audience score 0-10, 0 if none
  nextDate?: string; // next episode of a show
  nextLabel?: string;
}

export interface Entry extends Title {
  status: Status;
  watchedOn?: string;
  myRating?: number; // 1-10
  note?: string;
  checked?: number; // when details were last refreshed (ms)
}

export const ANIMATION = 16;
export const FAMILY = 10751;
export const KIDS = 10762;

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const text = (s: unknown, max = 2000) => (typeof s === 'string' ? s.slice(0, max) : '');
const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
/** Pictures are accepted only from the four known picture servers. */
const PICTURE = /^(\/[A-Za-z0-9_-]+|https:\/\/(static\.tvmaze\.com|s4\.anilist\.co)(\/[A-Za-z0-9_-]+)+)\.(jpg|jpeg|png)$/;
const WIKI_PICTURE = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/(en|commons)(\/[\w.,%()!~+-]+)+\.(jpe?g|png|webp)$/i;
export const posterPath = (s: unknown) => (typeof s === 'string' && s.length < 600 && (PICTURE.test(s) || WIKI_PICTURE.test(s)) ? s : '');

export const posterUrl = (poster: string) => (poster.startsWith('/') ? `https://image.tmdb.org/t/p/w342${poster}` : poster);

export function todayKey(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

export function countdown(date: string, today: string): string {
  const n = daysBetween(today, date);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 1 ? `in ${n} days` : '';
}

/** One TMDB result (list or details) as a Title; null when it is not a movie or show. */
export function parseTitle(raw: any, kind?: Kind): Title | null {
  const k: unknown = kind ?? raw?.media_type;
  if ((k !== 'movie' && k !== 'tv') || !Number.isInteger(raw?.id) || raw.adult === true) return null;
  const name = text(k === 'movie' ? raw.title : raw.name, 200);
  if (!name) return null;
  const date = k === 'movie' ? raw.release_date : raw.first_air_date;
  const genres: unknown[] = Array.isArray(raw.genre_ids)
    ? raw.genre_ids
    : Array.isArray(raw.genres) ? raw.genres.map((g: any) => g?.id) : [];
  return {
    key: `${k}:${raw.id}`,
    kind: k,
    id: raw.id,
    name,
    date: isDate(date) ? date : '',
    poster: posterPath(raw.poster_path),
    overview: text(raw.overview),
    genres: genres.filter((g): g is number => Number.isInteger(g)),
    score: Math.round(num(raw.vote_average) * 10) / 10,
  };
}

export function parseList(json: any, kind?: Kind): Title[] {
  const rows: any[] = Array.isArray(json?.results) ? json.results : [];
  return rows.map((r) => parseTitle(r, kind)).filter((t): t is Title => t !== null);
}

/** The TMDB "discover" request behind each section and tab. */
export function discoverQuery(section: Section, view: View, kind: Kind, kidsOnly: boolean, today: string, page = 1) {
  const params: Record<string, string> = { include_adult: 'false', page: String(page) };
  const dateField = kind === 'movie' ? 'primary_release_date' : 'first_air_date';
  if (view === 'coming') {
    params.sort_by = 'popularity.desc';
    params[`${dateField}.gte`] = addDays(today, 1);
    params[`${dateField}.lte`] = addDays(today, 365);
  } else if (view === 'top') {
    params.sort_by = 'vote_average.desc';
    params['vote_count.gte'] = '300';
  } else {
    params.sort_by = 'popularity.desc';
    params[`${dateField}.lte`] = today;
  }
  if (section !== 'anim') {
    params.without_genres = kind === 'movie' ? String(ANIMATION) : `${ANIMATION},${KIDS}`;
  } else if (!kidsOnly) {
    params.with_genres = String(ANIMATION);
  } else if (kind === 'movie') {
    params.with_genres = `${ANIMATION}|${FAMILY}`; // either genre
    params.certification_country = 'US';
    params['certification.lte'] = 'PG';
  } else {
    params.with_genres = String(KIDS);
  }
  return { path: `/discover/${kind}`, params };
}

/** IMDb and Rotten Tomatoes scores from an OMDb answer. */
export function parseOmdb(json: any): { imdb: string; rt: string } {
  const ratings: any[] = Array.isArray(json?.Ratings) ? json.Ratings : [];
  const rt = ratings.find((r) => r?.Source === 'Rotten Tomatoes')?.Value;
  const imdb = json?.imdbRating;
  return {
    imdb: typeof imdb === 'string' && /^\d+(\.\d)?$/.test(imdb) ? imdb : '',
    rt: typeof rt === 'string' && /^\d{1,3}%$/.test(rt) ? rt : '',
  };
}

function sourcePage(t: Title): [string, string][] {
  const source = t.key.split(':')[0];
  if (!t.id || source === 'own') return [];
  if (source === 'tvm') return [['TVmaze', `https://www.tvmaze.com/shows/${t.id}`]];
  if (source === 'ani') return [['AniList', `https://anilist.co/anime/${t.id}`]];
  if (source === 'wd') return [['Wikidata', `https://www.wikidata.org/wiki/Q${t.id}`]];
  return [['TMDB', `https://www.themoviedb.org/${t.kind}/${t.id}`]];
}

export const SITE = 'https://danger-khan.github.io/watchnext';

/** The title's own pages. The app only links to them; it never reads or copies them. */
export function links(t: Title, imdbId: string): [string, string][] {
  const name = encodeURIComponent(t.name);
  return [
    ['IMDb', /^tt\d+$/.test(imdbId) ? `https://www.imdb.com/title/${imdbId}/` : `https://www.imdb.com/find/?q=${name}`],
    ['Rotten Tomatoes', `https://www.rottentomatoes.com/search?search=${name}`],
    ...sourcePage(t),
  ];
}

// ---------- the watch list (array order is the "watch next" order) ----------

export function setStatus(list: Entry[], title: Title, status: Status | null, today: string): Entry[] {
  const old = list.find((e) => e.key === title.key);
  if (status === null) return list.filter((e) => e.key !== title.key);
  const entry: Entry = { ...old, ...title, status };
  if (status === 'watched') entry.watchedOn = old?.watchedOn ?? today;
  else delete entry.watchedOn;
  return old ? list.map((e) => (e.key === title.key ? entry : e)) : [...list, entry];
}

export const patch = (list: Entry[], key: string, change: Partial<Entry>) =>
  list.map((e) => (e.key === key ? { ...e, ...change } : e));

/** Wanted and already out, in your order. */
export const upNext = (list: Entry[], today: string) => list.filter((e) => e.status === 'want' && !(e.date > today));

export const watching = (list: Entry[]) => list.filter((e) => e.status === 'watching');

/** Saved titles and episodes still to come, soonest first. */
export function coming(list: Entry[], today: string): { entry: Entry; date: string; label: string }[] {
  const out: { entry: Entry; date: string; label: string }[] = [];
  for (const e of list) {
    if (e.date > today && e.status !== 'watched') {
      out.push({ entry: e, date: e.date, label: e.kind === 'tv' ? 'First episode' : 'Release' });
    } else if (e.nextDate && e.nextDate >= today) {
      out.push({ entry: e, date: e.nextDate, label: e.nextLabel || 'New episode' });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export const watched = (list: Entry[]) =>
  list.filter((e) => e.status === 'watched').sort((a, b) => (b.watchedOn ?? '').localeCompare(a.watchedOn ?? ''));

/** Moves a title up (-1) or down (1) within "up next"; "top" puts it first. */
export function move(list: Entry[], key: string, how: -1 | 1 | 'top', today: string): Entry[] {
  const queue = upNext(list, today);
  const from = queue.findIndex((e) => e.key === key);
  if (from < 0) return list;
  const to = how === 'top' ? 0 : from + how;
  if (to < 0 || to >= queue.length || to === from) return list;
  const inQueue = new Set(queue.map((e) => e.key));
  const [item] = queue.splice(from, 1);
  queue.splice(to, 0, item!);
  let i = 0;
  return list.map((e) => (inQueue.has(e.key) ? queue[i++]! : e));
}

// ---------- saving and backup (API keys are never part of it) ----------

export function parseEntry(raw: any): Entry | null {
  if (!raw || typeof raw !== 'object') return null;
  const kind = raw.kind === 'movie' || raw.kind === 'tv' ? (raw.kind as Kind) : null;
  const status = ['want', 'watching', 'watched'].includes(raw.status) ? (raw.status as Status) : null;
  const key = text(raw.key, 60);
  const name = text(raw.name, 200);
  if (!kind || !status || !name || !/^((movie|tv|tvm|ani):\d+|wd:Q\d+|own:[a-z0-9]+)$/.test(key)) return null;
  const e: Entry = {
    key, kind, status, name,
    id: Number.isInteger(raw.id) ? raw.id : 0,
    date: isDate(raw.date) ? raw.date : '',
    poster: posterPath(raw.poster),
    overview: text(raw.overview),
    genres: Array.isArray(raw.genres) ? raw.genres.filter((g: unknown) => Number.isInteger(g)) : [],
    score: num(raw.score),
  };
  if (isDate(raw.watchedOn)) e.watchedOn = raw.watchedOn;
  if (Number.isInteger(raw.myRating) && raw.myRating >= 1 && raw.myRating <= 10) e.myRating = raw.myRating;
  if (raw.note) e.note = text(raw.note, 1000);
  if (isDate(raw.nextDate)) e.nextDate = raw.nextDate;
  if (raw.nextLabel) e.nextLabel = text(raw.nextLabel, 60);
  return e;
}

export const toBackup = (list: Entry[]) => JSON.stringify({ app: 'watchnext', v: 1, entries: list });

export function fromBackup(json: string): Entry[] {
  const data = JSON.parse(json);
  if (data?.app !== 'watchnext' || !Array.isArray(data.entries)) throw new Error('Not a WatchNext backup');
  const seen = new Set<string>();
  const out: Entry[] = [];
  for (const raw of data.entries as unknown[]) {
    const e = parseEntry(raw);
    if (e && !seen.has(e.key)) {
      seen.add(e.key);
      out.push(e);
    }
  }
  return out;
}
