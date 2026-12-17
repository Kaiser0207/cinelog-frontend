import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLog, chipCount, cleanScore, diaryLink, findLogged, isLoggableDay, lastEpisode, logErrorKey, readPrefill, resolveDay, seasonList,
  shiftDay, startDay, suggestStart, tapEpisode, typedRange, watchedEpisodes,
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
  assert.equal(findLogged(items, 500, 'tv').id, 2);
  assert.equal(findLogged(items, 129, 'tv'), null);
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
  assert.deepEqual(readPrefill(new URLSearchParams('tmdb=129&type=movie&q=Spirited')), { tmdbId: 129, series: false, query: 'Spirited', day: '' });
  assert.deepEqual(readPrefill(new URLSearchParams('tmdb=94605&type=tv')), { tmdbId: 94605, series: true, query: '', day: '' });
  assert.deepEqual(readPrefill(new URLSearchParams('tmdb=abc')), { tmdbId: null, series: false, query: '', day: '' });
  assert.deepEqual(readPrefill(new URLSearchParams('')), { tmdbId: null, series: false, query: '', day: '' });
  assert.deepEqual(readPrefill(new URLSearchParams('date=2026-11-03')), { tmdbId: null, series: false, query: '', day: '2026-11-03' });
  assert.equal(readPrefill(new URLSearchParams('date=3 Nov')).day, '');
});

test('a day in the address sets the day choice', () => {
  const today = '2026-12-17';
  assert.deepEqual(startDay('2026-11-03', today), { mode: 'pick', picked: '2026-11-03' });
  assert.deepEqual(startDay('2026-12-16', today), { mode: 'yesterday', picked: '' });
  assert.deepEqual(startDay('2026-12-17', today), { mode: 'today', picked: '' });
  assert.deepEqual(startDay('2026-12-18', today), { mode: 'today', picked: '' }, 'a day still to come');
  assert.deepEqual(startDay('2026-02-31', today), { mode: 'today', picked: '' }, 'not a real day');
  assert.deepEqual(startDay('', today), { mode: 'today', picked: '' });
});

test('each kind of failure gets its own message', () => {
  assert.equal(logErrorKey({ status: 409, detail: 'This film only has a deleted entry; restore it before logging a watch' }), 'add.errorDeleted');
  assert.equal(logErrorKey({ status: 409, detail: 'This TMDB id is already stored as a series; only films can be logged here' }), 'add.errorSeries');
  assert.equal(logErrorKey({ status: 401 }), 'add.errorSession');
  assert.equal(logErrorKey({ status: 404 }), 'add.errorNotFound');
  assert.equal(logErrorKey({ status: 0 }), 'add.errorOffline');
  assert.equal(logErrorKey({ status: 500 }), 'add.errorOther');
});

// ── Series ──

const SEASONS = [
  { season_number: 0, name: 'Specials', episode_count: 2 },
  { season_number: 1, name: 'Season 1', episode_count: 10 },
  { season_number: 2, name: 'Season 2', episode_count: 8 },
];
const RUNS = [
  { date: '2026-12-15', season: 1, from: 1, to: 4 },
  { date: '2026-12-16', season: 1, from: 5, to: 9 },
];

test('seasons are offered in order with the specials last', () => {
  assert.deepEqual(seasonList(SEASONS).map((season) => season.season_number), [1, 2, 0]);
  assert.deepEqual(seasonList([{ name: 'broken' }, null, { season_number: 3 }]).map((season) => season.season_number), [3]);
  assert.deepEqual(seasonList(undefined), []);
});

test('episodes already logged are marked per season', () => {
  assert.deepEqual([...watchedEpisodes(RUNS, 1)], [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual([...watchedEpisodes(RUNS, 2)], []);
  assert.deepEqual([...watchedEpisodes(undefined, 1)], []);
});

test('the furthest point is the highest episode of the highest season; specials do not count', () => {
  assert.deepEqual(lastEpisode(RUNS), { season: 1, episode: 9 });
  assert.deepEqual(lastEpisode([...RUNS, { season: 2, from: 1, to: 2 }, { season: 0, from: 1, to: 1 }]), { season: 2, episode: 2 });
  assert.equal(lastEpisode([]), null);
  assert.equal(lastEpisode([{ season: 0, from: 1, to: 1 }]), null);
});

test('a new entry starts after the furthest episode', () => {
  assert.deepEqual(suggestStart([], SEASONS), { season: 1, episode: 1 });
  assert.deepEqual(suggestStart(RUNS, SEASONS), { season: 1, episode: 10 });
  // Season finished: on to the next one.
  assert.deepEqual(suggestStart([...RUNS, { season: 1, from: 10, to: 10 }], SEASONS), { season: 2, episode: 1 });
  // Everything watched: stay on the last season with nothing picked.
  assert.deepEqual(suggestStart([{ season: 2, from: 1, to: 8 }], SEASONS), { season: 2, episode: null });
  // Episode counts unknown: just the next number.
  assert.deepEqual(suggestStart(RUNS, []), { season: 1, episode: 10 });
  assert.deepEqual(suggestStart([], []), { season: 1, episode: 1 });
});

test('chips are drawn up to a hundred episodes; longer or unknown seasons are typed', () => {
  assert.equal(chipCount(9), 9);
  assert.equal(chipCount(100), 100);
  assert.equal(chipCount(101), 0);
  assert.equal(chipCount(1100), 0);
  assert.equal(chipCount(undefined), 0);
  assert.equal(chipCount(9, true), 0);
});

test('tapping chips: one episode, then a run, then start over', () => {
  assert.deepEqual(tapEpisode(null, 5), { from: 5, to: 5 });
  assert.deepEqual(tapEpisode({ from: 5, to: 5 }, 9), { from: 5, to: 9 });
  assert.deepEqual(tapEpisode({ from: 5, to: 5 }, 2), { from: 2, to: 5 });
  assert.deepEqual(tapEpisode({ from: 5, to: 5 }, 5), { from: 5, to: 5 });
  assert.deepEqual(tapEpisode({ from: 5, to: 9 }, 7), { from: 7, to: 7 });
});

test('typed episodes: one number is one episode; nonsense is refused', () => {
  assert.deepEqual(typedRange('5', ''), { from: 5, to: 5 });
  assert.deepEqual(typedRange('5', '9'), { from: 5, to: 9 });
  for (const [from, to] of [['', ''], ['0', ''], ['5', '4'], ['1.5', ''], ['a', 'b'], ['1', '6000']]) {
    assert.equal(typedRange(from, to), null, `${from}-${to}`);
  }
});

test('a series entry carries its season and episodes, and is nothing without them', () => {
  const film = { tmdb_id: 270476, media_type: 'tv' };
  const base = { film, day: '2026-12-16', score: null, colour: null, autoColour: null };
  assert.deepEqual(
    buildLog({ ...base, logged: true, season: 1, range: { from: 5, to: 9 } }),
    { tmdb_id: 270476, watched_date: '2026-12-16', media_type: 'tv', season: 1, episode_from: 5, episode_to: 9 },
  );
  assert.deepEqual(
    buildLog({ ...base, logged: false, score: 8, season: 0, range: { from: 1, to: 1 } }),
    { tmdb_id: 270476, watched_date: '2026-12-16', media_type: 'tv', season: 0, episode_from: 1, episode_to: 1, overall_score: 8 },
  );
  assert.equal(buildLog({ ...base, logged: true, season: 1, range: null }), null);
  assert.equal(buildLog({ ...base, logged: true, season: undefined, range: { from: 1, to: 1 } }), null);
});

test('an id stored as the other kind gets its own message', () => {
  assert.equal(logErrorKey({ status: 409, detail: 'This TMDB id is already stored as a film; it cannot be logged as a series' }), 'add.errorIsFilm');
});
