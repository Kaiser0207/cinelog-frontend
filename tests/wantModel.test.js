import test from 'node:test';
import assert from 'node:assert/strict';
import { isWanted, searchWant, wantAsFilm, wantLogLink, wantSource, withSaved, without } from '../src/components/watchlist/wantModel.js';

const a = { id: 1, tmdb_id: 843, media_type: 'movie', title: '花樣年華', title_zh: '花樣年華', title_en: 'In the Mood for Love', release_year: 2000, poster_path: '/a.jpg' };
const b = { id: 2, tmdb_id: 125988, media_type: 'tv', title: '末日地堡', title_en: 'Silo' };

test('a film is wanted when its id and kind match; the same id as the other kind is not', () => {
  assert.equal(isWanted([a, b], { tmdb_id: 843, media_type: 'movie' }), true);
  assert.equal(isWanted([a, b], { tmdb_id: 843, media_type: 'tv' }), false);
  assert.equal(isWanted([a, b], { tmdb_id: 843 }), true);
  assert.equal(isWanted([a, b], null), false);
  assert.equal(isWanted(null, a), false);
});

test('a newly saved film goes first; a changed one keeps its place', () => {
  const c = { id: 3, tmdb_id: 1, media_type: 'movie', title: 'New' };
  assert.deepEqual(withSaved([a, b], c).map((x) => x.id), [3, 1, 2]);
  const changed = { ...b, note: 'soon' };
  assert.deepEqual(withSaved([a, b], changed), [a, changed]);
  assert.deepEqual(withSaved(null, c), [c]);
  assert.deepEqual(withSaved([a], null), [a]);
});

test('removing takes out that one only', () => {
  assert.deepEqual(without([a, b], 1), [b]);
  assert.deepEqual(without([a, b], 9), [a, b]);
  assert.deepEqual(without(null, 1), []);
});

test('the search box matches any of the titles, in any case', () => {
  assert.deepEqual(searchWant([a, b], ''), [a, b]);
  assert.deepEqual(searchWant([a, b], '  MOOD '), [a]);
  assert.deepEqual(searchWant([a, b], '地堡'), [b]);
  assert.deepEqual(searchWant([a, b], 'nothing'), []);
});

test('who it came from: a name, an unnamed visitor, or the owner', () => {
  assert.equal(wantSource(a), null);
  assert.deepEqual(wantSource({ from_suggestion: true, from_name: ' 阿哲 ' }), { kind: 'name', name: '阿哲' });
  assert.deepEqual(wantSource({ from_suggestion: true, from_name: null }), { kind: 'visitor' });
});

test('the quick log gets the film with the title of the interface language', () => {
  assert.deepEqual(wantAsFilm(a, 'en'), { tmdb_id: 843, media_type: 'movie', title: 'In the Mood for Love', poster_path: '/a.jpg', release_date: '2000-01-01' });
  assert.equal(wantAsFilm(b, 'zh').media_type, 'tv');
  assert.equal(wantAsFilm(b, 'zh').release_date, '');
  assert.equal(wantLogLink(b), '/add?tmdb=125988&type=tv&q=%E6%9C%AB%E6%97%A5%E5%9C%B0%E5%A0%A1');
});
