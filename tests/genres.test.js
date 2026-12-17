import test from 'node:test';
import assert from 'node:assert/strict';
import { genreName, genreNames } from '../src/lib/genres.js';

test('Chinese interface keeps the stored genre names', () => {
  assert.equal(genreName('恐怖', 'zh'), '恐怖');
  assert.deepEqual(genreNames(['恐怖', '科幻'], 'zh'), ['恐怖', '科幻']);
});

test('English interface maps the stored names', () => {
  assert.deepEqual(genreNames(['恐怖', '科幻', '冒險'], 'en'), ['Horror', 'Science Fiction', 'Adventure']);
});

test('an unknown or missing genre is passed through', () => {
  assert.equal(genreName('某個新類型', 'en'), '某個新類型');
  assert.equal(genreName(null, 'en'), null);
  assert.deepEqual(genreNames(undefined, 'en'), []);
});
