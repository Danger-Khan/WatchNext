// Author::ImaadUllahKhanYameen
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Title, coming, countdown, discoverQuery, fromBackup, links, move, parseList, parseOmdb, setStatus, toBackup, upNext, watched,
posterPath,
} from '../src/core.ts';
import { anilistQuery, anilistTitle, tvmazeSchedule, tvmazeShow, wikidataFilms, wikidataSearch } from '../src/sources.ts';

const today = '2026-12-07';
const title = (key: string, date = '2020-01-01'): Title =>
  ({ key, kind: 'movie', id: 1, name: key, date, poster: '', overview: '', genres: [], score: 0 });

test('TMDB results are cleaned', () => {
  const out = parseList({ results: [
    { id: 5, media_type: 'movie', title: 'A', release_date: '2027-01-02', poster_path: '/ab.jpg', vote_average: 7.345, genre_ids: [16] },
    { id: 6, media_type: 'person', name: 'Someone' },
    { id: 7, media_type: 'movie', title: 'Adult', adult: true },
    { id: 8, media_type: 'tv', name: 'B', first_air_date: '', poster_path: 'javascript:x' },
  ] });
  assert.deepEqual(out.map((t) => t.key), ['movie:5', 'tv:8']);
  assert.equal(out[0]!.score, 7.3);
  assert.equal(out[1]!.poster, '');
});

test('queries keep the sections apart', () => {
  assert.equal(discoverQuery('movie', 'popular', 'movie', true, today).params.without_genres, '16');
  assert.equal(discoverQuery('movie', 'coming', 'movie', true, today).params['primary_release_date.gte'], '2026-12-08');
  assert.equal(discoverQuery('anim', 'popular', 'movie', true, today).params['certification.lte'], 'PG');
  assert.equal(discoverQuery('anim', 'top', 'tv', true, today).params.with_genres, '10762');
  assert.equal(discoverQuery('anim', 'top', 'tv', false, today).params.with_genres, '16');
});

test('links to the real pages', () => {
  const t = { ...title('movie:7'), id: 7, name: 'A & B?' };
  assert.deepEqual(links(t, 'tt0133093').map(([, u]) => u), [
    'https://www.imdb.com/title/tt0133093/',
    'https://www.rottentomatoes.com/search?search=A%20%26%20B%3F',
    'https://www.themoviedb.org/movie/7',
  ]);
  assert.ok(links(t, '"><x')[0]![1].startsWith('https://www.imdb.com/find/?q='));
  assert.equal(links({ ...t, id: 0 }, '').length, 2);
});

test('key-free sources are read safely', () => {
  const show = tvmazeShow({ id: 3, name: 'S', premiered: '2020-01-02', summary: '<p>Fish &amp; <b>chips</b></p>', rating: { average: 8.2 }, image: { medium: 'https://static.tvmaze.com/uploads/images/medium_portrait/1/2.jpg' } })!;
  assert.equal(show.overview, 'Fish & chips');
  assert.ok(show.poster.startsWith('https://static.tvmaze.com/'));
  assert.equal(tvmazeShow({ id: 3, name: 'S', image: { medium: 'https://evil.example/x.jpg' } })!.poster, '');
  assert.equal(posterPath('https://static.tvmaze.com.evil.example/a.jpg'), '');
  const episodes = [{ airdate: '2026-12-09', season: 2, number: 4, show: { id: 3, name: 'S', weight: 99 } },
    { airdate: '2026-12-09', show: { id: 4, name: 'Cartoon', weight: 99, type: 'Animation' } }];
  assert.deepEqual(tvmazeSchedule(episodes, today).map((t) => [t.key, t.nextDate]), [['tvm:3', '2026-12-09']]);
  assert.equal(anilistTitle({ id: 1, isAdult: true, title: { english: 'x' } }, true), null);
  assert.ok(anilistQuery({ view: 'popular', movie: true, kids: true, page: 1 }).query.includes('isAdult:false'));
  const films = wikidataFilms({ results: { bindings: [
    { f: { value: 'http://www.wikidata.org/entity/Q42' }, fLabel: { value: 'Film' }, date: { value: '2027-01-07T00:00:00Z' }, imdb: { value: 'tt1' } },
    { f: { value: 'http://www.wikidata.org/entity/Q43' }, fLabel: { value: 'Q43' } }] } });
  assert.deepEqual(films.map((f) => [f.title.key, f.title.date, f.imdbId]), [['wd:Q42', '2027-01-07', 'tt1']]);
  assert.equal(wikidataSearch({ search: [{ id: 'Q1', label: 'A', description: '1999 film' }, { id: 'Q2', label: 'B', description: 'city' }] }).length, 1);
  assert.equal(fromBackup(toBackup(setStatus([], films[0]!.title, 'want', today))).length, 1);
});

test('IMDb and Rotten Tomatoes scores', () => {
  assert.deepEqual(parseOmdb({ imdbRating: '8.1', Ratings: [{ Source: 'Rotten Tomatoes', Value: '93%' }] }), { imdb: '8.1', rt: '93%' });
  assert.deepEqual(parseOmdb({ imdbRating: 'N/A' }), { imdb: '', rt: '' });
});

test('up next order, watched and coming', () => {
  let list = setStatus([], title('movie:1'), 'want', today);
  list = setStatus(list, title('movie:2', '2027-03-01'), 'want', today);
  list = setStatus(list, title('movie:3'), 'want', today);
  list = setStatus(list, title('movie:4'), 'want', today);
  const order = () => upNext(list, today).map((e) => e.key);
  assert.deepEqual(order(), ['movie:1', 'movie:3', 'movie:4'], 'unreleased is not up next');
  list = move(list, 'movie:4', 'top', today);
  assert.deepEqual(order(), ['movie:4', 'movie:1', 'movie:3']);
  list = move(list, 'movie:1', 1, today);
  assert.deepEqual(order(), ['movie:4', 'movie:3', 'movie:1']);
  assert.equal(move(list, 'movie:4', -1, today), list);
  assert.equal(list.length, 4);
  assert.deepEqual(coming(list, today).map((c) => c.entry.key), ['movie:2']);
  list = setStatus(list, title('movie:3'), 'watched', today);
  assert.equal(watched(list)[0]!.watchedOn, today);
  list = setStatus(list, title('movie:3'), 'want', today);
  assert.equal(list.find((e) => e.key === 'movie:3')!.watchedOn, undefined);
  assert.equal(setStatus(list, title('movie:3'), null, today).length, 3);
  assert.equal(countdown('2026-12-08', today), 'tomorrow');
});

test('backup round trip refuses junk', () => {
  const list = setStatus([], title('movie:1'), 'want', today);
  assert.deepEqual(fromBackup(toBackup(list)), list);
  assert.throws(() => fromBackup('{"app":"x"}'));
  const messy = { app: 'watchnext', v: 1, entries: [{ key: '"><img>', kind: 'movie', status: 'want', name: 'x' }, list[0], list[0]] };
  assert.equal(fromBackup(JSON.stringify(messy)).length, 1);
});
