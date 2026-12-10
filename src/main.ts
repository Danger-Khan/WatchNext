// Author::ImaadUllahKhanYameen
// Screens: Movies, TV, Animation & Kids, My list, plus a detail page and Settings.
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import './style.css';
import * as api from './api.ts';
import { THEMES, applyTheme, currentTheme } from './themes.ts';
import { pinWidget, updateWidgets, widgetsAvailable } from './widgets.ts';
import adBar from './assets/under-construction.png';
import { PRIVACY, TERMS } from './legal.ts';
import { ic } from './icons.ts';
import { servicesFor } from './services.ts';
import {
  type Entry, type Kind, type Section, type Status, type Title, type View,
  SITE, coming, countdown, fromBackup, links, move, posterUrl, patch, setStatus, toBackup, todayKey, upNext, watched, watching,
} from './core.ts';

type Tab = Section | 'list';

/** The web version, for iPhones and computers (npm run build:web). */
const WEB = import.meta.env.MODE === 'web';
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

// The official TMDB logo, shown once the file src/assets/tmdb-logo.svg is added.
const TMDB_LOGO = Object.values(import.meta.glob('./assets/tmdb-logo.svg', { eager: true, query: '?url', import: 'default' }))[0] as string | undefined;

const TABS: [Tab, string, string][] = [['movie', 'clapperboard', 'Movies'], ['tv', 'tv', 'TV'], ['anim', 'toy-brick', 'Animation & Kids'], ['list', 'star', 'My list']];
const STATUS: [Status, string][] = [['want', 'Want to watch'], ['watching', 'Watching'], ['watched', 'Watched']];

const app = document.getElementById('app')!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function load(): Entry[] {
  const saved = localStorage.getItem('wn.list');
  if (!saved) return [];
  try {
    return fromBackup(saved);
  } catch {
    localStorage.setItem('wn.list.damaged', saved); // keep it rather than overwrite it
    return [];
  }
}

let list = load();
let tab: Tab = 'list';
let view: View = 'coming';
let animKind: Kind = 'movie';
let kidsOnly = localStorage.getItem('wn.kids') !== 'off';
let serviceId = '';
let country = '';
let query = '';
let results: Title[] = [];
let page = 1;
let hasMore = false;
let message = '';
let request = 0;
const known = new Map<string, Title>(); // every title currently on screen

function save(next: Entry[]) {
  list = next;
  try {
    localStorage.setItem('wn.list', toBackup(list));
    updateWidgets(list);
  } catch {
    alert('Could not save: phone storage is full.');
  }
}

/** A drawn cover for titles without a picture, in the colours of the theme. */
const cover = (name: string, kind: string, cls: string) => `<span class="poster none ${cls}">${ic(kind === 'tv' ? 'tv' : 'film')}<i>${esc(name)}</i></span>`;
const poster = (t: Title, cls = '') =>
  t.poster && api.online.allowed
    ? `<img class="poster ${cls}" src="${esc(posterUrl(t.poster))}" alt="" loading="lazy" data-name="${esc(t.name)}" data-kind-of="${t.kind}" data-cls="${cls}">`
    : cover(t.name, t.kind, cls);
// A picture that cannot be loaded becomes a drawn cover instead of an empty box.
document.addEventListener('error', (e) => {
  const img = e.target as HTMLElement;
  if (img instanceof HTMLImageElement && img.dataset.name) img.outerHTML = cover(img.dataset.name, img.dataset.kindOf!, img.dataset.cls!);
}, true);

const dateText = (d: string) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date not set';

const kindName = (k: Kind) => (k === 'movie' ? 'Movie' : 'Show');

const badge = (key: string) => {
  const e = list.find((x) => x.key === key);
  return e ? `<span class="badge ${e.status}">${STATUS.find((s) => s[0] === e.status)![1]}</span>` : '';
};

function card(t: Title): string {
  known.set(t.key, t);
  const when = t.nextDate || t.date;
  const soon = countdown(when, todayKey());
  const line = t.nextDate ? `${t.nextLabel} · ${soon || dateText(when)}` : `${t.date ? dateText(t.date) : ''}${soon ? ` · ${soon}` : t.score ? ` · ★ ${t.score}` : ''}`;
  return `<button class="card" data-open="${t.key}">${poster(t)}${badge(t.key)}<b>${esc(t.name)}</b>
    <small>${esc(line)}</small></button>`;
}

function row(e: Entry, sub: string, extra = ''): string {
  known.set(e.key, e);
  return `<li class="row"><button class="open" data-open="${e.key}">${poster(e, 'small')}<span><b>${esc(e.name)}</b><small>${esc(sub)}</small></span></button>${extra}</li>`;
}

const block = (icon: string, title: string, rows: string[], empty: string) =>
  `<h2>${ic(icon)}${title} <em>${rows.length}</em></h2>${rows.length ? `<ul>${rows.join('')}</ul>` : `<p class="hint">${empty}</p>`}`;

const webNote = () => (!WEB || installed() || localStorage.getItem('wn.webnote') ? '' : `<div class="note"><b>${ic('globe')}Web version</b>
    <p>On iPhone, tap <b>Share</b>, then <b>Add to Home Screen</b>, and open WatchNext from that icon. Your list then stays safe in Safari and opens without internet. It lives only in this browser, so copy a backup in Settings now and then.</p>
    <button class="ghost" data-act="webnote">${ic('check')}Got it</button></div>`);

function myList(): string {
  const today = todayKey();
  const queue = upNext(list, today);
  const arrows = (e: Entry, i: number) => `<span class="moves">${
    i ? `<button data-move="top" data-key="${e.key}" aria-label="Watch first">${ic('chevrons-up')}</button><button data-move="-1" data-key="${e.key}" aria-label="Move up">${ic('chevron-up')}</button>` : ''
  }${i < queue.length - 1 ? `<button data-move="1" data-key="${e.key}" aria-label="Move down">${ic('chevron-down')}</button>` : ''}</span>`;
  return `${block('list-video', 'Up next', queue.map((e, i) => row(e, `${i + 1}. ${kindName(e.kind)}`, arrows(e, i))), 'Mark a title "Want to watch" and it appears here.')}
    ${block('play', 'Watching now', watching(list).map((e) => row(e, e.nextDate && e.nextDate >= today ? `${e.nextLabel} · ${countdown(e.nextDate, today)}` : kindName(e.kind))), 'Nothing in progress.')}
    ${block('calendar-clock', 'Coming', coming(list, today).map((c) => row(c.entry, `${c.label} · ${dateText(c.date)} · ${countdown(c.date, today)}`)), 'Save an unreleased title to count down to it.')}
    ${block('check', 'Watched', watched(list).map((e) => row(e, [e.watchedOn ? dateText(e.watchedOn) : '', e.myRating ? `my rating ${e.myRating}/10` : ''].filter(Boolean).join(' · '))), 'Nothing marked as watched yet.')}
    <button class="wide ghost" data-act="own">${ic('plus')}Add a title by hand</button>`;
}

const CHIP: Record<string, string> = { coming: 'calendar-clock', popular: 'flame', top: 'trophy', movie: 'film', tv: 'tv', want: 'bookmark', watching: 'play', watched: 'check' };
const chips = (items: [string, string][], active: string, attr: string) =>
  `<div class="chips">${items.map(([v, n]) => `<button ${attr}="${v}" aria-pressed="${v === active}">${ic(CHIP[v] ?? '')}${n}</button>`).join('')}</div>`;

/** Wikidata has no ratings, so key-free movies have no "Top rated". */
const views = (): [string, string][] => (!api.keys.tmdb && tab === 'movie'
  ? [['coming', 'Coming soon'], ['popular', service() ? 'Popular' : 'Recently out']]
  : [['coming', 'Coming soon'], ['popular', 'Popular'], ['top', 'Top rated']]);

const service = () => (tab === 'list' ? undefined : servicesFor(tab, !!api.keys.tmdb).find((s) => s.id === serviceId));

function browse(): string {
  const anim = tab === 'anim';
  return `${anim ? `${chips([['movie', 'Movies'], ['tv', 'Shows']], animKind, 'data-kind')}
      <label class="switch"><input type="checkbox" id="kids" ${kidsOnly ? 'checked' : ''}> Kids only</label>
      <p class="hint">${kidsOnly ? `${api.keys.tmdb ? 'Movies rated up to PG in the US, and shows listed as Kids.' : 'Anime tagged Kids on AniList.'} This is a filter, not a parental control.` : 'All animation, including titles made for adults.'}</p>` : ''}
    ${anim && kidsOnly ? '' : `<form id="find"><input id="q" type="search" placeholder="Search ${anim ? 'animation' : tab === 'tv' ? 'shows' : 'movies'}" value="${esc(query)}"><button>${ic('search')}Search</button></form>`}
    ${query ? `<p class="hint">Results for "${esc(query)}" <button class="link" data-act="clear">${ic('x')}Clear</button></p>` : chips(views(), view, 'data-view')}
    ${query ? '' : `<label class="fld pick"><span>${ic('monitor-play')}Streaming service</span><select id="service"><option value="">Any service</option>${servicesFor(tab as Section, !!api.keys.tmdb).map((s) => `<option value="${s.id}" ${s.id === service()?.id ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>`}
    ${service() && !query ? `<p class="hint">${anim || api.keys.tmdb ? `Listed for ${service()!.name}${country ? ` in ${new Intl.DisplayNames(['en'], { type: 'region' }).of(country)}` : ''}. What you can watch differs by country.${country ? ' Availability by JustWatch.' : ''}` : `Made or released by ${service()!.name}. It may carry many more.`}</p>` : ''}
    <p class="hint">Data from ${api.sourceName(tab as Section)}${!api.keys.tmdb && tab === 'movie' ? (api.WIKI_PICTURES ? ', pictures from Wikipedia. A TMDB key adds scores and more posters.' : '. A TMDB key adds posters and scores.') : ''}</p>
    ${message ? `<p class="note">${esc(message)}</p>` : ''}
    <div class="grid">${results.map(card).join('')}</div>
    ${hasMore ? `<button class="wide ghost" data-act="more">${ic('arrow-down')}Show more</button>` : ''}`;
}

function render() {
  known.clear();
  const y = window.scrollY;
  const box = document.getElementById('q') as HTMLInputElement | null;
  const typing = box && document.activeElement === box ? { text: box.value, at: box.selectionStart, tab: box.placeholder } : null;
  app.innerHTML = `<div class="adbar"><img src="${adBar}" alt="Advertising space under construction"></div><header><h1>WatchNext</h1><span class="tools"><button data-act="themes" aria-label="Themes">${ic('palette')}</button><button data-act="settings" aria-label="Settings">${ic('settings')}</button></span></header>
    <main>${tab === 'list' ? webNote() + myList() : browse()}</main>
    <nav>${TABS.map(([t, i, n]) => `<button data-tab="${t}" aria-current="${t === tab}">${ic(i)}${n}</button>`).join('')}</nav>`;
  const now = document.getElementById('q') as HTMLInputElement | null;
  if (typing && now && now.placeholder === typing.tab) { // a list that arrives must not wipe a search being typed
    now.value = typing.text;
    now.focus({ preventScroll: true });
    now.setSelectionRange(typing.at, typing.at);
  }
  window.scrollTo(0, y);
}

async function fetchResults(more = false) {
  if (tab === 'list') return render();
  const mine = ++request;
  const wanted = more ? page + 1 : 1;
  if (!more) results = [];
  hasMore = false;
  message = 'Loading…';
  render();
  try {
    const kind: Kind = tab === 'anim' ? animKind : tab;
    const answer = query
      ? { titles: await api.search(tab, kind, query), more: false }
      : await api.browse(tab, views().some(([v]) => v === view) ? view : 'popular', kind, kidsOnly, wanted, service());
    const found = answer.titles;
    if (mine === request) country = ('country' in answer && answer.country) || '';
    if (mine !== request) return;
    page = wanted;
    results = more ? [...results, ...found.filter((t) => !results.some((r) => r.key === t.key))] : found;
    hasMore = answer.more;
    message = results.length ? '' : service() && !query ? `Nothing listed for ${service()!.name} here. Try Popular, or another service.` : 'Nothing found.';
  } catch (e) {
    if (mine !== request) return;
    message = (e as Error).message;
  }
  render();
}

// ---------- pop-up pages ----------

function sheet(html: string): HTMLDialogElement {
  closeSheet();
  const d = document.createElement('dialog');
  d.innerHTML = `<button class="close" aria-label="Close">${ic('x')}</button>${html}`;
  document.body.appendChild(d);
  d.addEventListener('close', () => { d.remove(); render(); });
  d.querySelector('.close')!.addEventListener('click', () => d.close());
  d.showModal();
  return d;
}

function closeSheet() {
  const d = document.querySelector('dialog');
  if (d) { d.close(); d.remove(); }
}

function openTitle(title: Title) {
  let current = title;
  let info: api.Details | null = null;
  let extra = { imdb: '', rt: '' };
  let problem = title.id ? 'Loading details…' : '';
  const body = sheet('<div class="body"></div>').querySelector('.body')!;

  const draw = () => {
    const mine = list.find((e) => e.key === current.key);
    const today = todayKey();
    body.innerHTML = `<div class="head">${poster(current)}<div><h2>${esc(current.name)}</h2>
        <p class="hint">${kindName(current.kind)} · ${esc(dateText(current.date))} ${countdown(current.date, today)}</p>
        ${info ? `<p class="hint">${esc(info.facts.join(' · '))}</p>` : ''}</div></div>
      <div class="scores">
        <span><b>${extra.imdb || '–'}</b>IMDb</span><span><b>${extra.rt || '–'}</b>Rotten Tomatoes</span>
        <span><b>${current.score || '–'}</b>Audience</span><span><b>${mine?.myRating ?? '–'}</b>Mine</span></div>
      ${!api.keys.omdb && current.id ? '<p class="hint">Add an OMDb key in Settings to see IMDb and Rotten Tomatoes scores.</p>' : ''}
      <div class="chips">${STATUS.map(([s, n]) => `<button data-status="${s}" aria-pressed="${mine?.status === s}">${ic(CHIP[s]!)}${n}</button>`).join('')}</div>
      ${mine ? `<label class="fld"><span>${ic('star')}My rating</span><select id="rate"><option value="">Not rated</option>${Array.from({ length: 10 }, (_, i) => `<option ${mine.myRating === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
        <label class="fld"><span>${ic('message-square')}My note</span><textarea id="note" maxlength="1000">${esc(mine.note ?? '')}</textarea></label>
        <button class="wide ghost" id="remove">${ic('trash-2')}Remove from my list</button>` : ''}
      ${info?.nextDate ? `<p class="note">${esc(info.nextLabel)}: ${esc(dateText(info.nextDate))} ${countdown(info.nextDate, today)}</p>` : ''}
      <p>${esc(current.overview || 'No description.')}</p>
      ${info?.cast.length ? `<p class="hint">Cast: ${esc(info.cast.join(', '))}</p>` : ''}
      ${info ? `<h3>${ic('monitor-play')}Where to watch</h3>
        ${info.watch.length ? `<div class="chips">${info.watch.map((w) => (w.url && !(tab === 'anim' && kidsOnly) ? `<a class="chip" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${ic('play')}${esc(w.name)}</a>` : `<span class="chip">${ic('tv')}${esc(w.name)}</span>`)).join('')}</div>
        <p class="hint">May differ by country and can change.${/^(movie|tv):/.test(current.key) ? ' Availability by JustWatch.' : ''}</p>` : '<p class="hint">Not listed.</p>'}
        ${tab === 'anim' && kidsOnly ? '' : `<a class="chip" href="https://www.justwatch.com/us/search?q=${encodeURIComponent(current.name)}" target="_blank" rel="noopener noreferrer">${ic('search')}Look it up on JustWatch</a>`}` : ''}
      ${tab === 'anim' && kidsOnly ? '' : `<p class="hint">Open on:</p><div class="chips">${links(current, info?.imdbId ?? '').map(([n, u]) => `<a class="chip" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ic('external-link')}${n}</a>`).join('')}</div>`}
      ${problem ? `<p class="hint">${esc(problem)}</p>` : ''}`;
    body.querySelectorAll<HTMLElement>('[data-status]').forEach((b) => b.addEventListener('click', () => {
      save(setStatus(list, current, b.dataset.status as Status, today));
      if (info) save(patch(list, current.key, { nextDate: info.nextDate, nextLabel: info.nextLabel }));
      draw();
    }));
    body.querySelector('#remove')?.addEventListener('click', () => {
      save(setStatus(list, current, null, today));
      draw();
    });
    body.querySelector<HTMLSelectElement>('#rate')?.addEventListener('change', (e) => {
      save(patch(list, current.key, { myRating: Number((e.target as HTMLSelectElement).value) || undefined }));
      draw();
    });
    body.querySelector<HTMLTextAreaElement>('#note')?.addEventListener('input', (e) =>
      save(patch(list, current.key, { note: (e.target as HTMLTextAreaElement).value })));
  };

  draw();
  if (!title.id) return;
  api.details(title).then(async (found) => {
    info = found;
    current = { ...found.title, poster: found.title.poster || title.poster };
    problem = '';
    if (list.some((e) => e.key === current.key)) {
      save(patch(list, current.key, { ...current, nextDate: found.nextDate, nextLabel: found.nextLabel, checked: Date.now() }));
    }
    draw();
    extra = await api.scores(found.imdbId);
    if (extra.imdb || extra.rt) draw();
  }).catch((e: Error) => {
    problem = e.message;
    draw();
  });
}

function openOwn() {
  const d = sheet(`<h2>${ic('pencil')}Add a title by hand</h2><form>
    <label class="fld"><span>${ic('pencil')}Name</span><input name="name" required maxlength="200"></label>
    <label class="fld"><span>${ic('film')}Type</span><select name="kind"><option value="movie">Movie</option><option value="tv">TV show</option></select></label>
    <label class="fld"><span>${ic('calendar')}Release date (optional)</span><input type="date" name="date"></label>
    <label class="fld"><span>${ic('list-video')}List</span><select name="status">${STATUS.map(([s, n]) => `<option value="${s}">${n}</option>`).join('')}</select></label>
    <button class="wide">${ic('plus')}Add</button></form>`);
  d.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target as HTMLFormElement);
    const name = String(f.get('name')).trim();
    if (!name) return;
    const title: Title = {
      key: `own:${Date.now().toString(36)}`, kind: f.get('kind') as Kind, id: 0, name,
      date: String(f.get('date')), poster: '', overview: '', genres: [], score: 0,
    };
    save(setStatus(list, title, f.get('status') as Status, todayKey()));
    d.close();
  });
}

// Asked on first open, and again if closed without an answer.
function openConsent() {
  const d = sheet(`<h2>${ic('globe')}Allow online access?</h2>
    <p>To show movies and shows, WatchNext sends your searches and the titles you open to online databases: TVmaze, AniList, Wikidata and Wikipedia, or TMDB when it has a key, and OMDb if you add its key. Pictures load from them.</p>
    <p class="hint">Your ratings and notes stay on this device. No account, ads or tracking. By continuing you accept the terms of use.</p>
    <details><summary>${ic('shield-check')}Privacy policy</summary>${PRIVACY}</details>
    <details><summary>${ic('scroll-text')}Terms of use</summary>${TERMS}</details>
    <button class="wide" id="yes">${ic('check')}Allow and continue</button>
    <button class="wide ghost" id="no">${ic('x')}Not now (use my list offline)</button>`);
  const answer = (yes: boolean) => {
    api.online.set(yes);
    d.close();
    fetchResults();
    refresh();
  };
  d.querySelector('#yes')!.addEventListener('click', () => answer(true));
  d.querySelector('#no')!.addEventListener('click', () => answer(false));
}

function openThemes() {
  const d = sheet(`<h2>${ic('palette')}Themes <em>${THEMES.length}</em></h2>
    <div class="themes">${THEMES.map((t) => `<button data-theme-id="${t.id}" aria-pressed="${t.id === currentTheme().id}" style="background:${t.card};color:${t.ink};border-color:${t.accent}"><i style="background:linear-gradient(90deg,${t.accent},${t.second})"></i><b>${ic(t.icon)}${t.name}</b><small style="color:${t.muted}">${t.about}</small></button>`).join('')}</div>`);
  d.querySelectorAll<HTMLElement>('[data-theme-id]').forEach((b) => b.addEventListener('click', () => {
    applyTheme(b.dataset.themeId);
    d.querySelectorAll('[data-theme-id]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    updateWidgets(list);
  }));
  d.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
}

function openSettings() {
  const d = sheet(`<h2>${ic('settings')}Settings</h2>
    <label class="switch"><input type="checkbox" id="online" ${api.online.allowed ? 'checked' : ''}> ${ic('globe')}Online access</label>
    <button class="wide ghost" id="themes">${ic('palette')}Themes: ${currentTheme().name}</button>
    <form>
    <label class="fld"><span>${ic('key-round')}TMDB key (optional)</span><input name="tmdb" type="password" value="${esc(api.keys.own)}" autocomplete="off"></label>
    <p class="hint">${api.keys.builtIn ? 'The app already has a key. Add your own only if you want to.' : 'Adds more movie posters, scores and more. Free account at themoviedb.org, then Settings → API.'}</p>
    <label class="fld"><span>${ic('key-round')}OMDb key (optional, for IMDb and Rotten Tomatoes scores)</span><input name="omdb" type="password" value="${esc(api.keys.omdb)}" autocomplete="off"></label>
    <p class="hint">Free key at omdbapi.com/apikey.aspx.</p>
    <button class="wide">${ic('check')}Save keys</button></form>
    ${widgetsAvailable() ? `<h3>${ic('layout-grid')}Home screen widgets</h3>
    <button class="wide ghost" data-pin="next">${ic('list-video')}Add "Up next" widget</button>
    <button class="wide ghost" data-pin="coming">${ic('calendar-clock')}Add "Coming soon" widget</button>
    <p class="hint" id="pinNote">Widgets show your titles on the home screen, where others can see them. They never show ads.</p>` : ''}
    <h3>${ic('copy')}My list backup</h3>
    <textarea id="backup" rows="4" placeholder="Paste a backup here to restore it"></textarea>
    <button class="wide ghost" id="copy">${ic('copy')}Show and copy my backup</button>
    <button class="wide ghost" id="restore">${ic('rotate-ccw')}Restore from the box</button>
    <h3>${ic('info')}About</h3>
    <details><summary>${ic('shield-check')}Privacy policy</summary>${PRIVACY}</details>
    <details><summary>${ic('scroll-text')}Terms of use</summary>${TERMS}</details>
    <p class="hint">Your list stays on this device. Searches and the titles you open are sent to the databases below and, if you add its key, OMDb. No account, ads or tracking.</p>
    <p class="hint">On the web: <a href="${SITE}/privacy.html" target="_blank" rel="noopener">privacy policy</a> · <a href="${SITE}/terms.html" target="_blank" rel="noopener">terms of use</a></p>
    ${TMDB_LOGO ? `<img class="tmdb" src="${TMDB_LOGO}" alt="TMDB">` : ''}
    <p class="hint">TV data from TVmaze.com (CC BY-SA). Animation data from AniList. Film data from Wikidata (CC0). Film pictures from Wikipedia belong to their owners and only identify the film. Scores from OMDb (CC BY-NC 4.0).</p>
    <p class="hint">This product uses the TMDB API but is not endorsed or certified by TMDB. Not affiliated with IMDb, Rotten Tomatoes, JustWatch or any streaming service. Their names only say where a title can be watched.</p>`);
  d.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target as HTMLFormElement);
    api.keys.set(String(f.get('tmdb')), String(f.get('omdb')));
    d.close();
    fetchResults();
  });
  d.querySelector('#themes')!.addEventListener('click', openThemes);
  d.querySelector<HTMLInputElement>('#online')!.addEventListener('change', (e) => {
    api.online.set((e.target as HTMLInputElement).checked);
    if (tab !== 'list') { results = []; fetchResults(); }
  });
  d.querySelectorAll<HTMLElement>('[data-pin]').forEach((b) => b.addEventListener('click', async () => {
    updateWidgets(list);
    const asked = await pinWidget(b.dataset.pin as 'next' | 'coming').then((r) => r.asked, () => false);
    if (!asked) d.querySelector('#pinNote')!.textContent = 'This launcher cannot add it for you. Long-press the home screen, choose Widgets, then WatchNext.';
  }));
  const box = d.querySelector<HTMLTextAreaElement>('#backup')!;
  const label = (id: string, m: string) => { d.querySelector(id)!.textContent = m; };
  d.querySelector('#copy')!.addEventListener('click', async () => {
    box.value = toBackup(list);
    box.select();
    try {
      await navigator.clipboard.writeText(box.value);
      label('#copy', 'Copied. Paste it somewhere safe.');
    } catch {
      label('#copy', 'Select the text above and copy it.');
    }
  });
  d.querySelector('#restore')!.addEventListener('click', () => {
    try {
      const restored = fromBackup(box.value);
      if (!confirm(`Replace your list with ${restored.length} saved titles?`)) return;
      save(restored);
      label('#restore', 'Restored.');
    } catch {
      label('#restore', 'That text is not a WatchNext backup.');
    }
  });
}

// Looks up new episodes and changed release dates, at most twice a day per title.
async function refresh() {
  if (!api.online.allowed) return;
  const today = todayKey();
  const stale = list.filter((e) => e.id && (api.keys.tmdb || !/^(movie|tv):/.test(e.key)) && Date.now() - (e.checked ?? 0) > 12 * 3600e3
    && (e.kind === 'tv' || !e.poster || (e.status !== 'watched' && !(e.date && e.date < today))));
  let changed = false;
  for (const e of stale.slice(0, 40)) {
    try {
      const d = await api.details(e);
      save(patch(list, e.key, { date: d.title.date || e.date, poster: d.title.poster || e.poster, nextDate: d.nextDate, nextLabel: d.nextLabel, checked: Date.now() }));
      changed = true;
    } catch {
      break; // offline or bad key: try next time
    }
  }
  if (changed && tab === 'list' && !document.querySelector('dialog')) render();
}

// The app never loads other websites inside itself: a link leaves for the phone's browser, after asking.
document.addEventListener('click', (event) => {
  const a = (event.target as HTMLElement).closest('a[href]') as HTMLAnchorElement | null;
  if (!a) return;
  const url = new URL(a.href, location.href);
  if (url.protocol !== 'https:' || !confirm(`Leave WatchNext and open ${url.hostname} in your browser? That site has its own ads and rules.`)) {
    event.preventDefault();
  }
}, true);

app.addEventListener('click', (event) => {
  const b = (event.target as HTMLElement).closest('button');
  if (!b) return;
  const { tab: to, view: v, kind, open, act, move: how, key } = b.dataset;
  if (to) {
    tab = to as Tab;
    query = '';
    results = [];
    message = '';
    request++;
    window.scrollTo(0, 0);
    fetchResults();
  } else if (v) { view = v as View; fetchResults(); }
  else if (kind) { animKind = kind as Kind; query = ''; fetchResults(); }
  else if (open) { const t = known.get(open); if (t) openTitle(t); }
  else if (how && key) { save(move(list, key, how === 'top' ? 'top' : (Number(how) as -1 | 1), todayKey())); render(); }
  else if (act === 'settings') openSettings();
  else if (act === 'themes') openThemes();
  else if (act === 'webnote') { localStorage.setItem('wn.webnote', '1'); render(); }
  else if (act === 'own') openOwn();
  else if (act === 'clear') { query = ''; fetchResults(); }
  else if (act === 'more') fetchResults(true);
});
app.addEventListener('submit', (e) => {
  e.preventDefault();
  query = (document.getElementById('q') as HTMLInputElement).value.trim();
  fetchResults();
});
app.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'service') {
    serviceId = t.value;
    if (serviceId && view === 'coming' && tab === 'movie') view = 'popular'; // few films are announced by service
    return void fetchResults();
  }
  if (t.id !== 'kids') return;
  kidsOnly = t.checked;
  localStorage.setItem('wn.kids', kidsOnly ? 'on' : 'off');
  query = '';
  fetchResults();
});

if (Capacitor.isNativePlatform()) {
  App.addListener('backButton', () => {
    if (document.querySelector('dialog')) document.querySelector('dialog')!.close();
    else if (tab !== 'list') { tab = 'list'; request++; render(); }
    else App.exitApp();
  });
}

/** A setup link (…/app/#tmdb=KEY) puts the owner's key on this device. The part after # never reaches any server. */
function setupLink() {
  const key = /^#tmdb=([a-f0-9]{32})$/.exec(location.hash)?.[1];
  if (!location.hash.startsWith('#tmdb=')) return;
  history.replaceState(null, '', location.pathname); // keep it out of the address bar and history
  if (key && key !== api.keys.own && confirm('Use the TMDB key from this link on this device? It adds movie posters and scores.')) {
    api.keys.set(key, api.keys.omdb);
    if (tab !== 'list') fetchResults();
  }
}

if (WEB) {
  setupLink();
  window.addEventListener('hashchange', setupLink);
  navigator.storage?.persist?.().catch(() => false); // ask the browser to keep the list
  navigator.serviceWorker?.register('./sw.js').catch(() => { /* works online without it */ });
}
applyTheme();
render();
updateWidgets(list);
if (!api.online.answered) openConsent();
else refresh();
