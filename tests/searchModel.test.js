import test from 'node:test';
import assert from 'node:assert/strict';
import { filterKeys, filterYear, haystack, localSearch, matchesFilter, mediaKind, mergeResults, normalizeQuery, parseFilter, parseView, pickByIds, snippetParts } from '../src/components/search/searchModel.js';

const film = (id, extra = {}) => ({ id, title: `Film ${id}`, media_type: 'movie', is_anime: false, watch_dates: [], ...extra });
const ids = (list) => list.map((item) => item.id);

const LIBRARY = [
  film(1, { title: 'The Odyssey', title_zh: '奧德賽', directors: ['Christopher Nolan'], cast: ['Matt Damon'], genres: ['冒險', '動作'], release_year: '2026', total_score: 10, watch_dates: ['2026-07-17', '2026-07-18'] }),
  film(2, { title: '劇場版 吉伊卡哇 人魚島的秘密', is_anime: true, genres: ['動畫'], total_score: 8, watch_dates: ['2026-08-03'], is_featured: true }),
  film(3, { title: 'Avatar', total_score: 9, watch_dates: ['2025-12-20', '2025-12-20'] }),
  film(4, { title: 'Unscored', total_score: null }),
  film(5, { title: 'A Series', media_type: 'tv', total_score: 9.5, watch_dates: ['2024-04-09'] }),
];

test('an unknown ?view= is the poster wall', () => {
  assert.equal(parseView('list'), 'list');
  assert.equal(parseView('wall'), 'wall');
  assert.equal(parseView('cal'), 'wall');
  assert.equal(parseView(null), 'wall');
});

test('the chips: the fixed ones, then the years newest first', () => {
  assert.deepEqual(filterKeys(LIBRARY), ['all', 'ten', 'top', 're', 'featured', 'movie', 'tv', 'anime', 'y2026', 'y2025', 'y2024']);
  assert.deepEqual(filterKeys(LIBRARY.slice(0, 2)), ['all', 'ten', 'top', 're', 'featured', 'movie', 'tv', 'anime', 'y2026']);
  assert.deepEqual(filterKeys([]), ['all', 'ten', 'top', 're', 'featured', 'movie', 'tv', 'anime']);
  assert.deepEqual(filterKeys(null), ['all', 'ten', 'top', 're', 'featured', 'movie', 'tv', 'anime']);
});

test('every film is exactly one kind', () => {
  assert.deepEqual(LIBRARY.map(mediaKind), ['movie', 'anime', 'movie', 'movie', 'tv']);
  assert.equal(mediaKind({ media_type: 'tv', is_anime: true }), 'anime', 'an anime series is filed under anime');
  assert.equal(mediaKind(null), 'movie');
});

test('a series seen over several days is not a rewatch', () => {
  const series = film(6, { media_type: 'tv', watch_dates: ['2026-12-14', '2026-12-16'] });
  assert.equal(matchesFilter(series, 're'), false);
  assert.equal(matchesFilter(series, 'tv'), true);
  assert.equal(matchesFilter(series, 'y2026'), true);
  assert.equal(matchesFilter(series, 'top'), false, 'no score yet');
});

test('a kind can be typed', () => {
  assert.deepEqual(ids(localSearch(LIBRARY, '影集')), [5]);
  assert.deepEqual(ids(localSearch(LIBRARY, 'series')), [5]);
  assert.deepEqual(ids(localSearch(LIBRARY, 'anime')), [2]);
});

test('a chip that does not exist falls back to all', () => {
  const keys = filterKeys(LIBRARY);
  assert.equal(parseFilter('y2025', keys), 'y2025');
  assert.equal(parseFilter('y1999', keys), 'all');
  assert.equal(parseFilter('nope', keys), 'all');
  assert.equal(parseFilter(null, keys), 'all');
  assert.equal(filterYear('y2026'), '2026');
  assert.equal(filterYear('top'), '');
});

test('each chip picks the right films', () => {
  const pick = (key) => ids(LIBRARY.filter((item) => matchesFilter(item, key)));
  assert.deepEqual(pick('all'), [1, 2, 3, 4, 5]);
  assert.deepEqual(pick('ten'), [1]);
  assert.deepEqual(pick('top'), [1, 3, 5], 'a film without a score is never 9 or above');
  assert.deepEqual(pick('re'), [1], 'the same day logged twice is not a rewatch');
  assert.deepEqual(pick('featured'), [2]);
  assert.deepEqual(pick('movie'), [1, 3, 4]);
  assert.deepEqual(pick('anime'), [2]);
  assert.deepEqual(pick('tv'), [5]);
  assert.deepEqual(pick('y2026'), [1, 2]);
  assert.deepEqual(pick('y2025'), [3]);
  assert.deepEqual(pick('y2024'), [5]);
});

test('the instant search reads titles, people, year and genres in both languages', () => {
  assert.equal(normalizeQuery('  Nolan   2026 '), 'nolan 2026');
  assert.deepEqual(ids(localSearch(LIBRARY, 'nolan')), [1]);
  assert.deepEqual(ids(localSearch(LIBRARY, 'NOLAN 2026')), [1], 'every word has to be there');
  assert.deepEqual(ids(localSearch(LIBRARY, 'nolan 2025')), []);
  assert.deepEqual(ids(localSearch(LIBRARY, '奧德')), [1]);
  assert.deepEqual(ids(localSearch(LIBRARY, 'damon')), [1]);
  assert.deepEqual(ids(localSearch(LIBRARY, '動畫')), [2]);
  assert.deepEqual(ids(localSearch(LIBRARY, 'animation')), [2]);
  assert.deepEqual(ids(localSearch(LIBRARY, 'adventure')), [1]);
  assert.deepEqual(ids(localSearch(LIBRARY, '   ')), [1, 2, 3, 4, 5]);
  assert.deepEqual(localSearch(null, 'x'), []);
  assert.equal(haystack(null), '');
});

test('server matches are folded in after the instant ones', () => {
  const byId = new Map(LIBRARY.map((item) => [item.id, item]));
  const local = [LIBRARY[0]];
  const remote = [
    { id: 1, fields: ['title', 'review'], snippet: '…諾蘭這次…' },
    { id: 3, fields: ['review'], snippet: ' …像諾蘭的手法… ' },
    { id: 4, fields: ['overview'], snippet: '…諾蘭式…' },
    { id: 2, fields: ['cast'], snippet: null },
    { id: 99, fields: ['review'], snippet: '不在片庫' },
    { id: 3, fields: ['review'], snippet: '重複' },
  ];
  const merged = mergeResults(local, remote, byId);
  assert.deepEqual(ids(merged.films), [1, 2], 'no excerpt: it joins the films');
  assert.deepEqual(merged.mentions.map((m) => [m.item.id, m.snippet, m.field]), [[3, '…像諾蘭的手法…', 'review'], [4, '…諾蘭式…', 'overview']]);
  assert.deepEqual(merged.snippets.get(1), { snippet: '…諾蘭這次…', field: 'review' });
  assert.equal(merged.snippets.has(2), false);
});

test('a film the chip has filtered out is not brought back by the server', () => {
  const byId = new Map([[1, LIBRARY[0]]]);
  const merged = mergeResults([], [{ id: 3, fields: ['review'], snippet: 'x' }, { id: 1, fields: ['director'], snippet: null }], byId);
  assert.deepEqual(ids(merged.films), [1]);
  assert.deepEqual(merged.mentions, []);
});

test('mergeResults with nothing from the server is just the instant matches', () => {
  const merged = mergeResults([LIBRARY[1]], null, new Map());
  assert.deepEqual(ids(merged.films), [2]);
  assert.deepEqual(merged.mentions, []);
  assert.equal(merged.snippets.size, 0);
});

test('snippetParts marks every place the query appears, whatever the case', () => {
  assert.deepEqual(snippetParts('…導演 Nolan 與 nolan…', 'NOLAN'), [
    { text: '…導演 ', hit: false }, { text: 'Nolan', hit: true }, { text: ' 與 ', hit: false }, { text: 'nolan', hit: true }, { text: '…', hit: false },
  ]);
  assert.deepEqual(snippetParts('沒有出現', 'nolan'), [{ text: '沒有出現', hit: false }]);
  assert.deepEqual(snippetParts('整段', ''), [{ text: '整段', hit: false }]);
  assert.deepEqual(snippetParts('', 'x'), []);
  assert.deepEqual(snippetParts('克雷格', '克雷格'), [{ text: '克雷格', hit: true }]);
});

test('pickByIds keeps the answer order, drops unknown films and repeats', () => {
  const byId = new Map(LIBRARY.map((item) => [item.id, item]));
  assert.deepEqual(ids(pickByIds([{ id: 3 }, { id: 99 }, { id: 1 }, { id: 3 }, 2, null], byId)), [3, 1, 2]);
  assert.deepEqual(pickByIds(null, byId), []);
});
