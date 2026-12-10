// Author::ImaadUllahKhanYameen
// Key-free sources: TVmaze (shows), AniList (animation) and Wikidata (movies).
// Pure functions only: queries and the reading of answers.
import { type Title, addDays, posterPath } from './core.ts';
import { type Service, type Watch, watchLink, watchList } from './services.ts';

const day = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '');
const str = (s: unknown, max = 200) => (typeof s === 'string' ? s.slice(0, max) : '');
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };

/** Their summaries contain markup: keep the words only. */
export const plain = (s: unknown) =>
  str(s, 4000).replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e: string) => ENTITIES[e]!).replace(/\s+/g, ' ').trim().slice(0, 2000);

// ---------- TVmaze ----------

export function tvmazeShow(raw: any): Title | null {
  if (!Number.isInteger(raw?.id) || !str(raw.name)) return null;
  return {
    key: `tvm:${raw.id}`, kind: 'tv', id: raw.id, name: str(raw.name),
    date: day(raw.premiered),
    poster: posterPath(raw.image?.medium),
    overview: plain(raw.summary),
    genres: [],
    score: typeof raw.rating?.average === 'number' ? raw.rating.average : 0,
  };
}

const isCartoon = (s: any) => s?.type === 'Animation' || (Array.isArray(s?.genres) && s.genres.includes('Anime'));
const isAdultShow = (s: any) => Array.isArray(s?.genres) && s.genres.includes('Adult');

/** A page of shows, best known first (or best rated). Animation has its own section. */
export function tvmazeShows(rows: unknown, order: 'popular' | 'top'): Title[] {
  const list = (Array.isArray(rows) ? rows : []).filter((s: any) => !isCartoon(s) && !isAdultShow(s));
  list.sort((a: any, b: any) => order === 'top' ? (b.rating?.average ?? 0) - (a.rating?.average ?? 0) : (b.weight ?? 0) - (a.weight ?? 0));
  return list.slice(0, 60).map(tvmazeShow).filter((t): t is Title => t !== null);
}

const channelOf = (show: any): string => str(show?.webChannel?.name || show?.network?.name, 60);
export const tvmazeWatch = (show: any): Watch[] => watchList([watchLink(channelOf(show), show?.officialSite)]);

/** Shows looked up one by one for a service; the database must agree that the show is the service's own. */
export const tvmazeOwn = (shows: unknown[], service: Service): Title[] =>
  shows.filter((s: any) => service.channel.test(str(s?.webChannel?.name)) && !isCartoon(s) && !isAdultShow(s)).map(tvmazeShow).filter((t): t is Title => t !== null);

/** Episodes from the schedule, one per well-known show (or every show of one service), soonest first. */
export function tvmazeSchedule(episodes: unknown, today: string, service?: Service): Title[] {
  const seen = new Map<string, Title>();
  const rows = (Array.isArray(episodes) ? episodes : [])
    .filter((e: any) => day(e?.airdate) >= today)
    .sort((a: any, b: any) => String(a.airdate).localeCompare(String(b.airdate)));
  for (const e of rows as any[]) {
    const show = e.show ?? e._embedded?.show;
    if (!show || (service ? !service.channel.test(str(show.webChannel?.name)) : (show.weight ?? 0) < 80) || isCartoon(show) || isAdultShow(show)) continue;
    const title = tvmazeShow(show);
    if (title && !seen.has(title.key)) {
      seen.set(title.key, { ...title, nextDate: day(e.airdate), nextLabel: `Season ${Number(e.season) || 1}, episode ${Number(e.number) || 1}` });
    }
  }
  return [...seen.values()];
}

// ---------- AniList ----------

const ANI_FIELDS = 'id isAdult title{english romaji} startDate{year month day} coverImage{large} averageScore description(asHtml:false)';

export function anilistQuery(o: { view: 'coming' | 'popular' | 'top'; movie: boolean; kids: boolean; page: number; search?: string; service?: Service }) {
  const filters = [
    'type:ANIME', 'isAdult:false',
    o.movie ? 'format_in:[MOVIE]' : 'format_in:[TV,ONA,TV_SHORT]',
    o.kids ? 'tag_in:["Kids"]' : '',
    o.service?.anilist ? `licensedBy_in:[${JSON.stringify(o.service.anilist)}]` : '',
    o.search ? 'search:$search' : '',
    o.search ? 'sort:SEARCH_MATCH' : o.view === 'top' ? 'sort:SCORE_DESC' : 'sort:POPULARITY_DESC',
    !o.search && o.view === 'coming' ? 'status:NOT_YET_RELEASED' : '',
  ].filter(Boolean).join(',');
  const params = o.search ? '($page:Int,$search:String)' : '($page:Int)';
  return {
    query: `query${params}{Page(page:$page,perPage:30){media(${filters}){${ANI_FIELDS}}}}`,
    variables: o.search ? { page: o.page, search: o.search } : { page: o.page },
  };
}

export const anilistOne = (id: number) => ({
  query: `query($id:Int){Media(id:$id,type:ANIME){${ANI_FIELDS} format episodes duration status genres idMal externalLinks{site url type} nextAiringEpisode{airingAt episode}}}`,
  variables: { id },
});

export const anilistWatch = (raw: any): Watch[] => watchList((Array.isArray(raw?.externalLinks) ? raw.externalLinks : [])
  .filter((l: any) => l?.type === 'STREAMING').map((l: any) => watchLink(l.site, l.url)).filter((w: Watch | null) => w?.url));

export function anilistTitle(raw: any, movie: boolean): Title | null {
  const name = str(raw?.title?.english || raw?.title?.romaji);
  if (!Number.isInteger(raw?.id) || raw.isAdult !== false || !name) return null;
  const d = raw.startDate ?? {};
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    key: `ani:${raw.id}`, kind: movie ? 'movie' : 'tv', id: raw.id, name,
    date: d.year && d.month && d.day ? `${d.year}-${pad(d.month)}-${pad(d.day)}` : '',
    poster: posterPath(raw.coverImage?.large),
    overview: plain(raw.description),
    genres: [16],
    score: typeof raw.averageScore === 'number' ? raw.averageScore / 10 : 0,
  };
}

// ---------- Wikidata (films; no scores; pictures come from the film's Wikipedia page) ----------

const QID = /^Q\d+$/;

function filmQuery(where: string, tail: string) {
  return `SELECT ?f ?fLabel ?fDescription (MIN(?d) AS ?date) (SAMPLE(?i) AS ?imdb) (SAMPLE(?m) AS ?mins) (SAMPLE(?w1) AS ?netflix) (SAMPLE(?w2) AS ?prime) (SAMPLE(?w3) AS ?apple) ?n WHERE {
    ${where}
    OPTIONAL { ?f wdt:P345 ?i. } OPTIONAL { ?f wdt:P2047 ?m. }
    OPTIONAL { ?f wdt:P1874 ?w1. } OPTIONAL { ?f wdt:P8055 ?w2. } OPTIONAL { ?f wdt:P9586 ?w3. }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
  } GROUP BY ?f ?fLabel ?fDescription ?n ${tail}`;
}

/** Films due in the next 120 days, or first released in the last 90, best known first.
 *  The hints make Wikidata read by date first: about 3 s instead of timing out. */
export function wikidataList(view: 'coming' | 'popular', today: string): string {
  const [from, to] = view === 'coming' ? [addDays(today, 1), addDays(today, 120)] : [addDays(today, -90), today];
  return `SELECT ?f ?fLabel ?fDescription ?date ?imdb ?n WHERE {
    { SELECT ?f ?n (MIN(?d) AS ?date) WHERE {
        hint:Query hint:optimizer "None".
        ?f wdt:P577 ?d. hint:Prior hint:rangeSafe true.
        FILTER(?d >= "${from}T00:00:00Z"^^xsd:dateTime && ?d <= "${to}T00:00:00Z"^^xsd:dateTime)
        ?f wdt:P31 wd:Q11424; wikibase:sitelinks ?n. FILTER(?n > ${view === 'coming' ? 1 : 4}) # upcoming films have few pages yet
        FILTER NOT EXISTS { ?f wdt:P577 ?earlier. FILTER(?earlier < "${from}T00:00:00Z"^^xsd:dateTime) }
      } GROUP BY ?f ?n ORDER BY DESC(?n) LIMIT 40 }
    OPTIONAL { ?f wdt:P345 ?imdb. }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
  }`;
}

/** Films only this service has released, best known first; or those still to come. */
export function wikidataService(service: Service, view: 'coming' | 'popular', today: string): string {
  const item = `wd:Q${service.wikidata}`;
  const when = view === 'coming' ? `>= "${addDays(today, 1)}T00:00:00Z"` : `>= "2015-01-01T00:00:00Z"`;
  return `SELECT ?f ?fLabel ?fDescription ?date ?imdb ?n WHERE {
    { SELECT ?f ?n (MIN(?d) AS ?date) WHERE {
        ?f wdt:P750 ${item}; wdt:P31 wd:Q11424; wdt:P577 ?d; wikibase:sitelinks ?n.
        FILTER NOT EXISTS { ?f wdt:P750 ?other. FILTER(?other != ${item}) }
      } GROUP BY ?f ?n HAVING(MIN(?d) ${when}^^xsd:dateTime ${view === 'coming' ? '' : `&& MIN(?d) <= "${today}T23:59:59Z"^^xsd:dateTime`}) ORDER BY DESC(?n) LIMIT 40 }
    OPTIONAL { ?f wdt:P345 ?imdb. }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
  }`;
}

/** TVmaze numbers of the service's own shows, best known first. */
export const wikidataShows = (service: Service) =>
  `SELECT DISTINCT ?tvm ?n WHERE { ?f wdt:P449 wd:Q${service.wikidata}; wdt:P8600 ?tvm; wikibase:sitelinks ?n. } ORDER BY DESC(?n) LIMIT 90`;
export const showNumbers = (json: any): number[] =>
  [...new Set(((json?.results?.bindings ?? []) as any[]).map((r) => Number(r?.tvm?.value)).filter((n) => Number.isInteger(n) && n > 0))];

export function wikidataOne(id: number): string {
  return filmQuery(`BIND(wd:Q${Math.trunc(id)} AS ?f) ?f wikibase:sitelinks ?n. OPTIONAL { ?f wdt:P577 ?d. }`, 'LIMIT 1');
}

export interface Film { title: Title; imdbId: string; minutes: number; watch: Watch[] }
const code = (v: any) => (/^[\w.]{3,60}$/.test(v?.value ?? '') ? v.value as string : '');

export function wikidataFilms(json: any): Film[] {
  const rows: any[] = Array.isArray(json?.results?.bindings) ? json.results.bindings : [];
  const out: Film[] = [];
  for (const r of rows) {
    const q = str(r.f?.value, 100).split('/').pop() ?? '';
    const name = str(r.fLabel?.value);
    if (!QID.test(q) || !name || QID.test(name) || out.some((x) => x.title.key === `wd:${q}`)) continue;
    const imdb = str(r.imdb?.value, 20);
    out.push({
      title: { key: `wd:${q}`, kind: 'movie', id: Number(q.slice(1)), name, date: day(r.date?.value), poster: '', overview: str(r.fDescription?.value, 500), genres: [], score: 0 },
      imdbId: /^tt\d+$/.test(imdb) ? imdb : '',
      minutes: Math.round(Number(r.mins?.value)) || 0,
      watch: watchList([
        code(r.netflix) ? watchLink('Netflix', `https://www.netflix.com/title/${code(r.netflix)}`) : null,
        code(r.prime) ? watchLink('Prime Video', `https://www.amazon.com/gp/video/detail/${code(r.prime)}`) : null,
        code(r.apple) ? watchLink('Apple TV', `https://tv.apple.com/movie/${code(r.apple)}`) : null,
      ]),
    });
  }
  return out;
}

/** Search answers cover everything on Wikidata; keep descriptions such as "2010 film by ..." */
const FILM = /^(upcoming |\d{4} ).{0,60}\bfilm\b|\bfilm (directed )?by\b/i;
export function wikidataSearch(json: any): Title[] {
  const rows: any[] = Array.isArray(json?.search) ? json.search : [];
  return rows
    .filter((r) => QID.test(r?.id) && FILM.test(r.description ?? '') && !/\b(series|festival|director|producer|score|soundtrack)\b/i.test(r.description) && str(r.label))
    .map((r) => ({ key: `wd:${r.id}`, kind: 'movie' as const, id: Number(r.id.slice(1)), name: str(r.label), date: '', poster: '', overview: str(r.description, 500), genres: [], score: 0 }));
}

/** Which English Wikipedia page belongs to each film: page name -> film key. */
export function wikiPages(json: any): Map<string, string> {
  const out = new Map<string, string>();
  for (const [id, e] of Object.entries<any>(json?.entities ?? {})) {
    const page = str(e?.sitelinks?.enwiki?.title, 300);
    if (QID.test(id) && page) out.set(page, `wd:${id}`);
  }
  return out;
}

/** The lead picture of each page: film key -> address. Only upright ones: a wide picture is a logo or a person, not a poster. */
export function wikiPictures(json: any, pages: Map<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  const found: any[] = Array.isArray(json?.query?.pages) ? json.query.pages : [];
  for (const p of found) {
    const key = pages.get(p?.title);
    const t = p?.thumbnail;
    const address = posterPath(str(t?.source, 900).split('?')[0]);
    if (key && address && t.height > t.width * 1.15) out.set(key, address);
  }
  return out;
}
