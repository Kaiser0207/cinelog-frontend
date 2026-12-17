import test from 'node:test';
import assert from 'node:assert/strict';
import { stillUrl, tmdb } from '../src/lib/img.js';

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

test('the wide still is the cover picked in the editor, at the size asked for', () => {
  const picked = { backdrop_path: '/auto.jpg', cover_url: 'https://image.tmdb.org/t/p/w1280/mine.jpg' };
  assert.equal(stillUrl(picked, 780), 'https://image.tmdb.org/t/p/w780/mine.jpg');
  assert.equal(stillUrl(picked, 'original'), 'https://image.tmdb.org/t/p/original/mine.jpg');
  assert.equal(stillUrl({ ...picked, cover_url: 'https://image.tmdb.org/t/p/original/mine.jpg' }), 'https://image.tmdb.org/t/p/w780/mine.jpg');
});

test('an uploaded cover is used as it is; no cover falls back to the catalogue backdrop', () => {
  assert.equal(stillUrl({ backdrop_path: '/auto.jpg', cover_url: 'https://api.example/uploads/a.webp' }, 780), 'https://api.example/uploads/a.webp');
  for (const none of [undefined, null, '', '  ']) assert.equal(stillUrl({ backdrop_path: '/auto.jpg', cover_url: none }, 780), 'https://image.tmdb.org/t/p/w780/auto.jpg');
  assert.equal(stillUrl({ cover_url: null }, 780), null);
  assert.equal(stillUrl(null, 780), null);
});

