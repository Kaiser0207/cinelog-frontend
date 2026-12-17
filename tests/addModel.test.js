import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLog, cleanScore, diaryLink, findLogged, isLoggableDay, logErrorKey, readPrefill, resolveDay, shiftDay,
} from '../src/components/add/addModel.js';

test('yesterday crosses months and years', () => {
  assert.equal(shiftDay('2026-12-17', -1), '2026-12-16');
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftDay('2024-03-01', -1), '2024-02-29');
  assert.equal(shiftDay('2027-01-01', -1), '2026-12-31');
});

test('a date that does not exist is refused, not rolled over', () => {
  for (const bad of ['2026-02-31', '2026-13-01', '2026-1-5', '', null, 'today']) assert.equal(shiftDay(bad, 0), '', String(bad));
});

test('only real days up to today can be logged', () => {
  assert.equal(isLoggableDay('2026-12-17', '2026-12-17'), true);
  assert.equal(isLoggableDay('2025-01-01', '2026-12-17'), true);
  assert.equal(isLoggableDay('2026-12-18', '2026-12-17'), false);
  assert.equal(isLoggableDay('2026-02-30', '2026-12-17'), false);
});

test('the three-way day choice', () => {
  assert.equal(resolveDay('today', '', '2026-12-17'), '2026-12-17');
  assert.equal(resolveDay('yesterday', '', '2026-12-01'), '2026-11-30');
  assert.equal(resolveDay('pick', '2026-07-12', '2026-12-17'), '2026-07-12');
  assert.equal(resolveDay('pick', '', '2026-12-17'), '');
  assert.equal(resolveDay('pick', '2027-01-01', '2026-12-17'), '');
});

test('scores are kept to one decimal inside 0–10; empty means no score', () => {
  assert.equal(cleanScore('8.5'), 8.5);
  assert.equal(cleanScore(8.449), 8.4);
  assert.equal(cleanScore(12), 10);
  assert.equal(cleanScore(-3), 0);
  assert.equal(cleanScore(0), 0);
  for (const none of [null, undefined, '', 'abc']) assert.equal(cleanScore(none), null);
});

test('a film counts as logged by its catalogue id; a series with the same id does not', () => {
  const items = [{ id: 1, tmdb_id: 129, media_type: 'movie' }, { id: 2, tmdb_id: 500, media_type: 'tv' }];
  assert.equal(findLogged(items, 129).id, 1);
  assert.equal(findLogged(items, '129').id, 1);
  assert.equal(findLogged(items, 500), null);
  assert.equal(findLogged(items, null), null);
  assert.equal(findLogged(undefined, 129), null);
});

test('a new film sends its score and a colour only when they were chosen', () => {
  const film = { tmdb_id: 129 };
  assert.deepEqual(buildLog({ film, day: '2026-12-17', score: null, colour: null, autoColour: '#aa0000', logged: false }), { tmdb_id: 129, watched_date: '2026-12-17' });
  assert.deepEqual(
    buildLog({ film, day: '2026-12-17', score: 8.5, colour: '#00aa00', autoColour: '#aa0000', logged: false }),
    { tmdb_id: 129, watched_date: '2026-12-17', overall_score: 8.5, color_override: '#00aa00' },
  );
  assert.deepEqual(buildLog({ film, day: '2026-12-17', score: 0, colour: '#aa0000', autoColour: '#aa0000', logged: false }), { tmdb_id: 129, watched_date: '2026-12-17', overall_score: 0 });
});

test('a film logged before only gains the date', () => {
  assert.deepEqual(buildLog({ film: { tmdb_id: 129 }, day: '2026-12-17', score: 9, colour: '#00aa00', autoColour: null, logged: true }), { tmdb_id: 129, watched_date: '2026-12-17' });
});

test('no film or no day, nothing to send', () => {
  assert.equal(buildLog({ film: null, day: '2026-12-17' }), null);
  assert.equal(buildLog({ film: { tmdb_id: 129 }, day: '' }), null);
});

test('after saving, the diary opens on that day', () => {
  assert.equal(diaryLink('2026-07-12'), '/diary?ym=2026-07&day=2026-07-12');
});

test('the address can name a film or a title', () => {
  assert.deepEqual(readPrefill(new URLSearchParams('tmdb=129&type=movie&q=Spirited')), { tmdbId: 129, series: false, query: 'Spirited' });
  assert.deepEqual(readPrefill(new URLSearchParams('tmdb=94605&type=tv')), { tmdbId: 94605, series: true, query: '' });
  assert.deepEqual(readPrefill(new URLSearchParams('tmdb=abc')), { tmdbId: null, series: false, query: '' });
  assert.deepEqual(readPrefill(new URLSearchParams('')), { tmdbId: null, series: false, query: '' });
});

test('each kind of failure gets its own message', () => {
  assert.equal(logErrorKey({ status: 409, detail: 'This film only has a deleted entry; restore it before logging a watch' }), 'add.errorDeleted');
  assert.equal(logErrorKey({ status: 409, detail: 'This TMDB id is already stored as a series; only films can be logged here' }), 'add.errorSeries');
  assert.equal(logErrorKey({ status: 401 }), 'add.errorSession');
  assert.equal(logErrorKey({ status: 404 }), 'add.errorNotFound');
  assert.equal(logErrorKey({ status: 0 }), 'add.errorOffline');
  assert.equal(logErrorKey({ status: 500 }), 'add.errorOther');
});
