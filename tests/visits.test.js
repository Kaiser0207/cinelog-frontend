import test from 'node:test';
import assert from 'node:assert/strict';
import { countsVisit } from '../src/lib/visits.js';

test('only visitors on the live address are counted', () => {
  assert.equal(countsVisit('cinerooms.vercel.app', false), true);
  assert.equal(countsVisit('CineRooms.vercel.app', false), true);
  assert.equal(countsVisit('cinerooms.vercel.app', true), false, 'the owner, signed in');
  for (const host of ['127.0.0.1', 'localhost', 'cinerooms-git-redesign-x.vercel.app', '', null]) {
    assert.equal(countsVisit(host, false), false, String(host));
  }
});
