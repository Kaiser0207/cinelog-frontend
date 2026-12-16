import test from 'node:test';
import assert from 'node:assert/strict';
import { tmdb } from '../src/lib/img.js';

test('builds a sized TMDB url', () => {
  assert.equal(tmdb('/x.jpg', 342), 'https://image.tmdb.org/t/p/w342/x.jpg');
  assert.equal(tmdb('/x.jpg'), 'https://image.tmdb.org/t/p/w342/x.jpg');
  assert.equal(tmdb('x.jpg', 780), 'https://image.tmdb.org/t/p/w780/x.jpg');
  assert.equal(tmdb('/x.jpg', 'original'), 'https://image.tmdb.org/t/p/original/x.jpg');
});

test('no path gives null; a full url passes through', () => {
  assert.equal(tmdb(null, 342), null);
  assert.equal(tmdb('', 342), null);
  assert.equal(tmdb('https://example.com/a.jpg', 342), 'https://example.com/a.jpg');
});
