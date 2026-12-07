// Author::ImaadUllahKhanYameen
// Key-free sources: TVmaze (shows), AniList (animation) and Wikidata (movies).
// Pure functions only: queries and the reading of answers.
import { type Title, addDays, posterPath } from './core.ts';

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

/** Episodes from the schedule, one per well-known show, soonest first. */
export function tvmazeSchedule(episodes: unknown, today: string): Title[] {
  const seen = new Map<string, Title>();
  const rows = (Array.isArray(episodes) ? episodes : [])
    .filter((e: any) => day(e?.airdate) >= today)
    .sort((a: any, b: any) => String(a.airdate).localeCompare(String(b.airdate)));
  for (const e of rows as any[]) {
    const show = e.show ?? e._embedded?.show;
    if (!show || (show.weight ?? 0) < 80 || isCartoon(show) || isAdultShow(show)) continue;
    const title = tvmazeShow(show);
    if (title && !seen.has(title.key)) {
      seen.set(title.key, { ...title, nextDate: day(e.airdate), nextLabel: `Season ${Number(e.season) || 1}, episode ${Number(e.number) || 1}` });
    }
  }
  return [...seen.values()];
}

// ---------- AniList ----------

const ANI_FIELDS = 'id isAdult title{english romaji} startDate{year month day} coverImage{large} averageScore description(asHtml:false)';

export function anilistQuery(o: { view: 'coming' | 'popular' | 'top'; movie: boolean; kids: boolean; page: number; search?: string }) {
  const filters = [
    'type:ANIME', 'isAdult:false',
    o.movie ? 'format_in:[MOVIE]' : 'format_in:[TV,ONA,TV_SHORT]',
    o.kids ? 'tag_in:["Kids"]' : '',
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
  query: `query($id:Int){Media(id:$id,type:ANIME){${ANI_FIELDS} format episodes duration status genres idMal nextAiringEpisode{airingAt episode}}}`,
  variables: { id },
});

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

// ---------- Wikidata (films; no pictures or scores) ----------

const QID = /^Q\d+$/;

function filmQuery(where: string, tail: string) {
  return `SELECT ?f ?fLabel ?fDescription (MIN(?d) AS ?date) (SAMPLE(?i) AS ?imdb) (SAMPLE(?m) AS ?mins) ?n WHERE {
    ${where}
    OPTIONAL { ?f wdt:P345 ?i. } OPTIONAL { ?f wdt:P2047 ?m. }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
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
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  }`;
}

export function wikidataOne(id: number): string {
  return filmQuery(`BIND(wd:Q${Math.trunc(id)} AS ?f) ?f wikibase:sitelinks ?n. OPTIONAL { ?f wdt:P577 ?d. }`, 'LIMIT 1');
}

export interface Film { title: Title; imdbId: string; minutes: number }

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
