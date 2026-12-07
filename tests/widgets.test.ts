// Author::ImaadUllahKhanYameen
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Title, coming, setStatus, upNext } from '../src/core.ts';
import { wikidataList, wikidataSearch } from '../src/sources.ts';

const today = '2026-12-07';
const title = (key: string, date: string): Title => ({ key, kind: 'movie', id: 1, name: key, date, poster: '', overview: '', genres: [], score: 0 });

test('the lists the widgets show', () => {
  let list = setStatus([], title('movie:1', '2020-01-01'), 'want', today);
  list = setStatus(list, title('movie:2', '2027-01-01'), 'want', today);
  assert.deepEqual(upNext(list, today).map((e) => e.key), ['movie:1']);
  assert.deepEqual(coming(list, today).map((c) => c.date), ['2027-01-01']);
});

test('movie query uses the fast form, search keeps films only', () => {
  assert.ok(wikidataList('coming', today).includes('hint:rangeSafe'));
  const found = wikidataSearch({ search: [
    { id: 'Q1', label: 'Inception', description: '2010 film by Christopher Nolan' },
    { id: 'Q2', label: 'Braaam', description: 'sound effect used in film trailers' },
  ] });
  assert.deepEqual(found.map((t) => t.name), ['Inception']);
});
