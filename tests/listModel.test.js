import test from 'node:test';
import assert from 'node:assert/strict';
import { appended, candidates, draftBody, draftOf, draftProblem, filmsOf, isChanged, ITEMS_MAX, listsHolding, moved, NOTE_MAX, removedAt, withNote } from '../src/components/lists/listModel.js';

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
  assert.deepEqual(draftBody({ title: ' 十佳 ', description: ' 今年 ', items: [{ review_id: 2, note: ' 好 ' }] }), { title: '十佳', description: '今年', items: [{ review_id: 2, note: '好' }] });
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
