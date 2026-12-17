import test from 'node:test';
import assert from 'node:assert/strict';
import { keepLibrary, readKeptLibrary } from '../src/api/libraryCache.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => { map.set(key, String(value)); }, map };
}

test('what was kept comes back as it was sent', () => {
  const storage = fakeStorage();
  const body = JSON.stringify({ today: '2026-12-18', items: [{ id: 1, title: 'A' }, { id: 2, title: 'B' }] });
  keepLibrary(storage, body);
  const kept = readKeptLibrary(storage);
  assert.equal(kept.body, body);
  assert.deepEqual(kept.data.items.map((item) => item.id), [1, 2]);
});

test('nothing kept, or something unusable, gives null', () => {
  assert.equal(readKeptLibrary(fakeStorage()), null);
  assert.equal(readKeptLibrary(null), null);
  for (const bad of ['not json', '{"items":"x"}', '{"items":[1,2]}', '{"items":[{"title":"no id"}]}', 'null']) {
    assert.equal(readKeptLibrary(fakeStorage({ cinerooms_library_v1: bad })), null, bad);
  }
  assert.deepEqual(readKeptLibrary(fakeStorage({ cinerooms_library_v1: '{"items":[]}' })).data.items, [], 'an empty library is a library');
});

test('a store that throws does not break anything', () => {
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
  assert.equal(readKeptLibrary(broken), null);
  assert.doesNotThrow(() => keepLibrary(broken, '{"items":[]}'));
});

test('an answer far too large is not kept', () => {
  const storage = fakeStorage();
  keepLibrary(storage, 'x'.repeat(1500001));
  keepLibrary(storage, undefined);
  assert.equal(storage.map.size, 0);
});
