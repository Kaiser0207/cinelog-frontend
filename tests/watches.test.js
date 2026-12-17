import test from 'node:test';
import assert from 'node:assert/strict';
import { countedWatches, watchKey } from '../src/lib/watches.js';

const run = (date, season, from = 1, to = from) => ({ date, season, from, to });
const series = (dates, episodes) => ({ id: 44, media_type: 'tv', watch_dates: dates, episodes });

test('a film counts every day it was watched', () => {
  const film = { id: 1, media_type: 'movie', watch_dates: ['2026-03-01', '2026-03-02T20:00:00', null, 'soon'] };
  assert.deepEqual(countedWatches(film), [{ date: '2026-03-01' }, { date: '2026-03-02' }]);
  assert.deepEqual(countedWatches({ id: 2 }), []);
  assert.deepEqual(countedWatches(null), []);
});

test('a season followed over several days of a month counts once, on its last day', () => {
  const item = series(['2026-12-14', '2026-12-16'], [run('2026-12-14', 1, 1, 4), run('2026-12-16', 1, 5, 9)]);
  assert.deepEqual(countedWatches(item), [{ date: '2026-12-16', season: 1 }]);
});

test('two seasons in one month count twice, even when they share a day', () => {
  const item = series(
    ['2026-12-01', '2026-12-05', '2026-12-09'],
    [run('2026-12-01', 1), run('2026-12-05', 1, 2), run('2026-12-05', 2), run('2026-12-09', 2, 2)],
  );
  assert.deepEqual(countedWatches(item), [{ date: '2026-12-05', season: 1 }, { date: '2026-12-09', season: 2 }]);
  const both = series(['2026-12-05'], [run('2026-12-05', 1, 10), run('2026-12-05', 2)]);
  assert.deepEqual(countedWatches(both), [{ date: '2026-12-05', season: 1 }, { date: '2026-12-05', season: 2 }]);
  assert.notEqual(watchKey(both, countedWatches(both)[0]), watchKey(both, countedWatches(both)[1]));
});

test('one season across two months counts once in each', () => {
  const item = series(['2026-12-30', '2026-12-31', '2027-01-02'], [run('2026-12-30', 1), run('2026-12-31', 1, 2), run('2027-01-02', 1, 3)]);
  assert.deepEqual(countedWatches(item), [{ date: '2026-12-31', season: 1 }, { date: '2027-01-02', season: 1 }]);
});

test('series days without episode numbers count together, once a month', () => {
  const item = series(['2026-11-02', '2026-11-09', '2026-11-20', '2026-12-01'], [run('2026-11-20', 1)]);
  assert.deepEqual(countedWatches(item), [
    { date: '2026-11-09', season: null },
    { date: '2026-11-20', season: 1 },
    { date: '2026-12-01', season: null },
  ]);
  assert.deepEqual(countedWatches(series(['2026-11-02'], undefined)), [{ date: '2026-11-02', season: null }]);
});

test('keys tell a film day, a season and an unnumbered series month apart', () => {
  assert.equal(watchKey({ id: 7 }, { date: '2026-03-01' }), '2026-03-01-7');
  assert.equal(watchKey({ id: 7 }, { date: '2026-03-01', season: 2 }), '2026-03-01-7-s2');
  assert.equal(watchKey({ id: 7 }, { date: '2026-03-01', season: null }), '2026-03-01-7-sx');
});
