import test from 'node:test';
import assert from 'node:assert/strict';
import { appended, appendedFromTmdb, candidates, draftBody, draftOf, draftProblem, entryKey, filmsOf, isChanged, ITEMS_MAX, listsHolding, moved, NOTE_MAX, removedAt, tmdbCandidates, unloggedItem, withNote } from '../src/components/lists/listModel.js';

const library = [
  { id: 1, title: 'Hamnet', title_zh: '哈姆奈特', title_en: 'Hamnet' },
  { id: 2, title: 'The Odyssey', title_zh: '奧德賽', title_en: 'The Odyssey' },
  { id: 3, title: 'Toy Story 5', title_zh: '玩具總動員5', title_en: 'Toy Story 5' },
];
const byId = new Map(library.map((item) => [item.id, item]));
const list = { id: 7, title: '十佳', description: '', items: [{ review_id: 2, note: '第一' }, { review_id: 9, note: '' }, { review_id: 1, note: null }] };

test('films come in the list\'s order; one the library does not have is skipped', () => {
  assert.deepEqual(filmsOf(list, byId), [{ item: library[1], note: '第一' }, { item: library[0], note: '' }]);
  assert.deepEqual(filmsOf(null, byId), []);
});

test('moving swaps neighbours and stops at both ends', () => {
  const items = draftOf(list).items;
  assert.deepEqual(moved(items, 0, 1).map((x) => x.review_id), [9, 2, 1]);
  assert.deepEqual(moved(items, 2, -1).map((x) => x.review_id), [2, 1, 9]);
  assert.equal(moved(items, 0, -1), items);
  assert.equal(moved(items, 2, 1), items);
  assert.deepEqual(items.map((x) => x.review_id), [2, 9, 1]);
});

test('removing and adding', () => {
  const items = draftOf(list).items;
  assert.deepEqual(removedAt(items, 1).map((x) => x.review_id), [2, 1]);
  assert.deepEqual(appended(items, 3).map((x) => x.review_id), [2, 9, 1, 3]);
  assert.equal(appended(items, 2), items);
  const full = Array.from({ length: ITEMS_MAX }, (_, i) => ({ review_id: i + 100, note: '' }));
  assert.equal(appended(full, 3), full);
});

test('a note is kept to its length and only on its own film', () => {
  const items = withNote(draftOf(list).items, 1, 'x'.repeat(NOTE_MAX + 5));
  assert.equal(items[1].note.length, NOTE_MAX);
  assert.equal(items[0].note, '第一');
});

test('a list needs a name; the body is trimmed', () => {
  assert.equal(draftProblem({ title: '   ', description: '', items: [] }), 'title');
  assert.equal(draftProblem({ title: ' 十佳 ', description: '', items: [] }), '');
  assert.deepEqual(draftBody({ title: ' 十佳 ', description: ' 今年 ', items: [{ review_id: 2, note: ' 好 ' }] }), { title: '十佳', description: '今年', items: [{ review_id: 2, note: '好' }], with_titles: true });
});

test('changed means the body would differ', () => {
  const draft = draftOf(list);
  assert.equal(isChanged(draft, list), false);
  assert.equal(isChanged({ ...draft, title: '十佳 ' }, list), false);
  assert.equal(isChanged({ ...draft, items: moved(draft.items, 0, 1) }, list), true);
  assert.equal(isChanged({ ...draft, description: '新的' }, list), true);
});

test('the editor offers library films by any title, skipping the ones already listed', () => {
  const items = [{ review_id: 1, note: '' }];
  assert.deepEqual(candidates(library, items, 'the', 'zh').map((x) => x.id), [2]);
  assert.deepEqual(candidates(library, items, '玩具', 'zh').map((x) => x.id), [3]);
  assert.deepEqual(candidates(library, items, 'hamnet', 'zh'), []);
  assert.deepEqual(candidates(library, items, '  ', 'zh'), []);
  assert.equal(candidates(library, [], 'o', 'en', 2).length, 2);
});

test('listsHolding: every list a film is in, with its place counted as the list page counts it', () => {
  const byId = new Map([[59, { id: 59 }], [55, { id: 55 }], [41, { id: 41 }]]);
  const lists = [
    { id: 1, title: 'Top', items: [{ review_id: 59, note: '' }, { review_id: 55, note: '' }, { review_id: 41, note: '' }] },
    { id: 2, title: 'Scary', items: [{ review_id: 41, note: '' }] },
    { id: 3, title: 'Gone', items: [{ review_id: 99, note: '' }, { review_id: 41, note: '' }] },
    { id: 4, title: 'Other', items: [{ review_id: 59, note: '' }] },
  ];
  assert.deepEqual(listsHolding(lists, 41, byId).map(({ list, at }) => [list.id, at]), [[1, 3], [2, 1], [3, 1]]);
  assert.deepEqual(listsHolding(lists, 55, byId).map(({ list, at }) => [list.id, at]), [[1, 2]]);
  assert.deepEqual(listsHolding(lists, 7, byId), []);
  assert.deepEqual(listsHolding(null, 41, byId), []);
  assert.deepEqual(listsHolding([{ id: 5, title: 'Empty' }], 41, byId), []);
});

// A list with a film that is not logged, as the server sends it.
const shining = { tmdb_id: 694, media_type: 'movie', title: 'The Shining', title_zh: '鬼店', poster_path: '/s.jpg', release_year: 1980, directors: ['Stanley Kubrick'], genres: ['恐怖'], colors: { c: '#eb332d' } };
const mixed = { id: 8, title: '不敢一個人看', description: '', items: [{ review_id: 2, note: '' }, { film: shining, note: '雪地' }, { review_id: 1, note: '' }] };

test('a film that is not logged takes its place, shaped like a library item but marked', () => {
  const films = filmsOf(mixed, byId);
  assert.deepEqual(films.map(({ item }) => item.id), [2, 'tmdb-movie-694', 1]);
  assert.equal(films[1].note, '雪地');
  assert.equal(films[1].item.unlogged, true);
  assert.equal(films[1].item.title_zh, '鬼店');
  assert.deepEqual(films[1].item.colors, { c: '#eb332d' });
  assert.equal(films[0].item.unlogged, undefined);
  assert.equal(unloggedItem({ tmdb_id: 694, media_type: 'tv' }).id, 'tmdb-tv-694');
  // It counts for the places of the films after it.
  assert.deepEqual(listsHolding([mixed], 1, byId).map(({ at }) => at), [3]);
});

test('the editor keeps such a film by its TMDB id, and sends only that', () => {
  const draft = draftOf(mixed);
  assert.deepEqual(draft.items[1], { tmdb_id: 694, media_type: 'movie', note: '雪地', film: shining });
  assert.deepEqual(draftBody(draft).items, [{ review_id: 2, note: '' }, { tmdb_id: 694, media_type: 'movie', note: '雪地' }, { review_id: 1, note: '' }]);
  assert.equal(isChanged(draft, mixed), false);
  assert.equal(isChanged({ ...draft, items: moved(draft.items, 1, 1) }, mixed), true);
  assert.equal(isChanged({ ...draft, items: withNote(draft.items, 1, '改了') }, mixed), true);
  assert.deepEqual(removedAt(draft.items, 1).map(entryKey), ['review-2', 'review-1']);
  // Library search still skips the reviews already on the list.
  assert.deepEqual(candidates(library, draft.items, 'o', 'en').map((x) => x.id), [3]);
});

test('adding from TMDB: once per film, a series apart from the film of the same id', () => {
  const result = { tmdb_id: 493922, media_type: 'movie', title: '宿怨', original_title: 'Hereditary', poster_path: '/h.jpg', release_date: '2018-06-07' };
  const items = appendedFromTmdb([{ review_id: 1, note: '' }], result);
  assert.deepEqual(items[1], {
    tmdb_id: 493922, media_type: 'movie', note: '',
    film: { tmdb_id: 493922, media_type: 'movie', title: '宿怨', original_title: 'Hereditary', poster_path: '/h.jpg', release_year: 2018 },
  });
  assert.equal(appendedFromTmdb(items, result), items);
  assert.deepEqual(appendedFromTmdb(items, { ...result, media_type: 'tv' }).map(entryKey), ['review-1', 'tmdb-movie-493922', 'tmdb-tv-493922']);
  assert.equal(appendedFromTmdb(items, { tmdb_id: 5, media_type: 'movie', title: '', original_title: 'Only original' })[2].film.title, 'Only original');
  const full = Array.from({ length: ITEMS_MAX }, (_, i) => ({ review_id: i + 100, note: '' }));
  assert.equal(appendedFromTmdb(full, result), full);
});

test('TMDB answers leave out what is logged and what the list holds', () => {
  const logged = [{ id: 1, tmdb_id: 10, media_type: 'movie' }, { id: 2, tmdb_id: 20, media_type: 'tv' }];
  const results = [
    { tmdb_id: 10, media_type: 'movie' }, // logged: offered from the library instead
    { tmdb_id: 10, media_type: 'tv' }, // a series with that id is something else
    { tmdb_id: 20, media_type: 'tv' }, // logged
    { tmdb_id: 30, media_type: 'movie' }, // already on the list
    { tmdb_id: 40, media_type: 'movie' },
    { media_type: 'movie' }, // no id, nothing to add
  ];
  const draft = [{ tmdb_id: 30, media_type: 'movie', note: '' }];
  assert.deepEqual(tmdbCandidates(results, logged, draft).map((r) => `${r.media_type}-${r.tmdb_id}`), ['tv-10', 'movie-40']);
  assert.equal(tmdbCandidates(results, logged, draft, 1).length, 1);
  assert.deepEqual(tmdbCandidates(null, logged, draft), []);
});
