import test from 'node:test';
import assert from 'node:assert/strict';
import { formatScore } from '../src/lib/score.js';

test('a score always shows one decimal', () => {
  assert.equal(formatScore(9.4), '9.4');
  assert.equal(formatScore(10), '10.0');
  assert.equal(formatScore(0), '0.0');
  assert.equal(formatScore('8.25'), '8.3');
});

test('no score is null, so the sticker is not drawn', () => {
  assert.equal(formatScore(null), null);
  assert.equal(formatScore(undefined), null);
  assert.equal(formatScore(''), null);
  assert.equal(formatScore(Number.NaN), null);
  assert.equal(formatScore('n/a'), null);
});
