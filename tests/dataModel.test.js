import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HEARD_KEY, auditLists, changeValue, deletedRows, draftRows, fieldsParam, groupChanges, problemKey, readHeard, statusRows, storeHeard,
  toggleHeard,
} from '../src/components/admin/dataModel.js';

test('the status lists what each column still lacks', () => {
  const status = statusRows({ total: 41, missing: { title_zh: 40, title_en: 40, original_title: 40, backdrops: 41, poster_colors: 1, preview: 4 } });
  assert.equal(status.total, 41);
  assert.deepEqual(status.rows.map((row) => [row.key, row.group, row.missing]), [
    ['title_zh', 'titles', 40], ['title_en', 'titles', 40], ['original_title', 'titles', 40],
    ['backdrops', 'backdrops', 41], ['poster_colors', 'colors', 1], ['preview', 'previews', 4],
  ]);
  assert.equal(status.complete, false);
  assert.equal(statusRows({ total: 3, missing: {} }).complete, true);
  assert.equal(statusRows(null).total, 0);
});

test('the chosen groups go out in the server order', () => {
  assert.equal(fieldsParam(['previews', 'titles']), 'titles,previews');
  assert.equal(fieldsParam(['nonsense']), '');
  assert.equal(fieldsParam(undefined), '');
});

test('a proposed change is printed by what it writes', () => {
  assert.deepEqual(changeValue({ field: 'title_zh', value: '惡靈古堡' }), { text: '惡靈古堡', hex: '', count: 0 });
  assert.deepEqual(changeValue({ field: 'backdrops', value: ['/a.jpg', '/b.jpg'] }), { text: '', hex: '', count: 2 });
  assert.equal(changeValue({ field: 'poster_colors', value: { c: '#DF3A3F', ct: '#0d0d0d' } }).hex, '#df3a3f');
  assert.equal(changeValue({ field: 'poster_colors', value: { swatches: [{ hex: '#112233' }] } }).hex, '#112233');
  assert.equal(changeValue({ field: 'poster_colors', value: null }).hex, '');
  assert.equal(changeValue({ field: 'preview', value: { name: 'Song', artist: 'Band', url: 'x' } }).text, 'Song — Band');
  assert.equal(changeValue({ field: 'preview', value: { url: 'x' } }).text, '');
});

test('changes are grouped by column in the order of the status', () => {
  const groups = groupChanges([
    { review_id: 2, title: 'B', field: 'preview', value: {} },
    { review_id: 1, title: 'A', field: 'title_zh', value: '甲' },
    { review_id: 2, title: 'B', field: 'title_zh', value: '乙' },
    null,
  ]);
  assert.deepEqual(groups.map((group) => [group.key, group.items.length]), [['title_zh', 2], ['preview', 1]]);
  assert.deepEqual(groupChanges(undefined), []);
});

test('known problems get their own words', () => {
  assert.equal(problemKey({ error: 'TMDB_API_KEY is not configured' }), 'data.problemNoKey');
  assert.equal(problemKey({ error: 'TMDB request failed (ReadTimeout)' }), 'data.problemTmdb');
  assert.equal(problemKey({ error: 'could not read the poster' }), 'data.problemPoster');
  assert.equal(problemKey({ error: 'no clip is safely this song' }), 'data.problemClip');
  assert.equal(problemKey({ error: 'clip lookup postponed to the next run' }), 'data.problemClipLater');
  assert.equal(problemKey({ error: 'preview search is unavailable' }), 'data.problemClipDown');
  assert.equal(problemKey({ error: 'something new' }), '');
});

test('ticks for clips already listened to are kept on the device', () => {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  assert.deepEqual(readHeard(storage), []);
  const once = toggleHeard([], 43);
  storeHeard(storage, once);
  assert.equal(store.get(HEARD_KEY), '[43]');
  assert.deepEqual(readHeard(storage), [43]);
  assert.deepEqual(toggleHeard(once, 43), []);
  store.set(HEARD_KEY, '{broken');
  assert.deepEqual(readHeard(storage), []);
  assert.deepEqual(readHeard(null), []);
});

test('the library is split by whether a clip is attached, newest first', () => {
  const lists = auditLists([{ id: 1, has_music: true }, { id: 3, has_music: false }, { id: 2, has_music: true }]);
  assert.deepEqual(lists.withClip.map((item) => item.id), [2, 1]);
  assert.deepEqual(lists.without.map((item) => item.id), [3]);
});

test('drafts and deleted films are listed plainly', () => {
  assert.deepEqual(draftRows([
    { key: 'review:43', updated_at: '2026-12-17T10:00:00+00:00' },
    { key: 'new:129', updated_at: '2026-12-17T12:00:00+00:00' },
    { key: 'review:7', updated_at: '2026-12-17T11:00:00+00:00' },
  ]), [{ id: 7, updatedAt: '2026-12-17T11:00:00+00:00' }, { id: 43, updatedAt: '2026-12-17T10:00:00+00:00' }]);
  assert.deepEqual(draftRows(null), []);
  assert.deepEqual(deletedRows({ reviews: [{ id: 9, movie: { title: 'Old', release_date: '1999-03-31' } }, { id: 10, movie: { title: 'X', title_zh: '甲' } }, {}] }), [
    { id: 9, title: 'Old', year: '1999' }, { id: 10, title: '甲', year: '' },
  ]);
});
