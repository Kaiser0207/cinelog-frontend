import test from 'node:test';
import assert from 'node:assert/strict';
import { byRecent, evenRows, featuredFilms, lastWatch, parseShow, pickMonth, recentFilms, watchesInMonth } from '../src/components/shelf/homeModel.js';

const film = (id, ...watch_dates) => ({ id, watch_dates });
const ids = (list) => list.map((item) => item.id);

test('lastWatch is the latest date, whatever order they arrive in', () => {
  assert.equal(lastWatch(film(1, '2026-09-17', '2026-10-08', '2026-09-19')), '2026-10-08');
  assert.equal(lastWatch(film(2)), '');
  assert.equal(lastWatch(null), '');
});

test('byRecent puts the newest watch first and undated films last', () => {
  const list = [film(1, '2026-01-01'), film(4), film(2, '2026-03-01', '2025-01-01'), film(3, '2026-03-01'), film(9)];
  assert.deepEqual(ids(byRecent(list)), [3, 2, 1, 9, 4]);
  assert.deepEqual(ids(list), [1, 4, 2, 3, 9], 'the input is not reordered');
});

test('recentFilms never includes a film without a watch date', () => {
  const list = [film(4), film(1, '2026-01-01'), film(2, '2026-02-01')];
  assert.deepEqual(ids(recentFilms(list, 3)), [2, 1]);
  assert.deepEqual(ids(recentFilms([film(4)], 3)), []);
  assert.deepEqual(ids(recentFilms([], 3)), []);
  assert.deepEqual(ids(recentFilms([film(1, '2026-01-01'), film(2, '2026-01-02'), film(3, '2026-01-03'), film(5, '2026-01-04')])), [5, 3, 2]);
});

test('watchesInMonth lists every watch of the month, oldest first', () => {
  const list = [film(1, '2026-07-31', '2026-08-01'), film(2, '2026-07-04', '2026-07-31'), film(3, '2025-07-04')];
  const watches = watchesInMonth(list, '2026-07');
  assert.deepEqual(watches.map((w) => [w.date, w.item.id]), [['2026-07-04', 2], ['2026-07-31', 1], ['2026-07-31', 2]]);
  assert.deepEqual(watchesInMonth(list, '2026-06'), []);
  assert.deepEqual(watchesInMonth(list, ''), []);
  assert.deepEqual(watchesInMonth(null, '2026-07'), []);
});

test('a film seen on two days of the month is listed twice; the same day logged twice, once', () => {
  const watches = watchesInMonth([film(1, '2026-07-30', '2026-07-31', '2026-07-31')], '2026-07');
  assert.deepEqual(watches.map((w) => w.date), ['2026-07-30', '2026-07-31']);
});

test('pickMonth shows this month when it has a record', () => {
  assert.deepEqual(pickMonth([film(1, '2026-12-03'), film(2, '2026-10-08')], '2026-12-17'), { ym: '2026-12', current: true, empty: false });
});

test('pickMonth falls back to the latest month that has one', () => {
  assert.deepEqual(pickMonth([film(1, '2026-08-24'), film(2, '2026-10-08'), film(4)], '2026-12-17'), { ym: '2026-10', current: false, empty: false });
  // A record dated after today does not pull the calendar into the future while older ones exist.
  assert.deepEqual(pickMonth([film(1, '2026-08-24'), film(2, '2027-02-01')], '2026-12-17'), { ym: '2026-08', current: false, empty: false });
  assert.deepEqual(pickMonth([film(2, '2027-02-01')], '2026-12-17'), { ym: '2027-02', current: false, empty: false });
});

test('pickMonth with no dated film is this month, empty', () => {
  assert.deepEqual(pickMonth([film(4)], '2026-12-17'), { ym: '2026-12', current: true, empty: true });
  assert.deepEqual(pickMonth([], '2026-12-17'), { ym: '2026-12', current: true, empty: true });
});

test('evenRows cuts into the fewest rows, as even as possible, keeping the order', () => {
  const list = (n) => Array.from({ length: n }, (_, i) => i);
  const sizes = (n, max) => evenRows(list(n), max).map((row) => row.length);
  assert.deepEqual(sizes(0, 20), []);
  assert.deepEqual(sizes(1, 20), [1]);
  assert.deepEqual(sizes(20, 20), [20]);
  assert.deepEqual(sizes(21, 20), [11, 10]);
  assert.deepEqual(sizes(40, 20), [20, 20]);
  assert.deepEqual(sizes(41, 20), [14, 14, 13]);
  assert.deepEqual(sizes(200, 20), Array(10).fill(20));
  assert.deepEqual(sizes(40, 60), [40]);
  assert.deepEqual(sizes(61, 60), [31, 30]);
  assert.deepEqual(sizes(200, 60), [50, 50, 50, 50]);
  assert.deepEqual(evenRows(list(5), 2).flat(), list(5));
  assert.deepEqual(sizes(3, 0), [1, 1, 1]);
});

test('a series is in the month of the last day of each season, once per season', () => {
  const series = {
    id: 44,
    media_type: 'tv',
    watch_dates: ['2026-12-14', '2026-12-16', '2026-12-17'],
    episodes: [
      { date: '2026-12-14', season: 1, from: 1, to: 4 },
      { date: '2026-12-16', season: 1, from: 5, to: 9 },
      { date: '2026-12-17', season: 1, from: 10, to: 10 },
      { date: '2026-12-17', season: 2, from: 1, to: 1 },
    ],
  };
  const watches = watchesInMonth([series, film(1, '2026-12-16')], '2026-12');
  assert.deepEqual(watches.map((w) => [w.date, w.item.id]), [['2026-12-16', 1], ['2026-12-17', 44], ['2026-12-17', 44]]);
  assert.equal(new Set(watches.map((w) => w.key)).size, 3, 'every poster has its own key');
});

test('the featured list: only featured titles that were watched, newest watch first', () => {
  const items = [
    { id: 1, is_featured: true, watch_dates: ['2026-07-12'] },
    { id: 2, is_featured: false, watch_dates: ['2026-12-01'] },
    { id: 3, is_featured: true, watch_dates: ['2026-08-23', '2026-01-02'] },
    { id: 4, is_featured: true, watch_dates: [] },
  ];
  assert.deepEqual(featuredFilms(items).map((item) => item.id), [3, 1]);
  assert.deepEqual(featuredFilms([]), []);
  assert.deepEqual(featuredFilms(null), []);
});

test('home lists the recent films unless the address asks for the featured ones', () => {
  assert.equal(parseShow('featured'), 'featured');
  assert.equal(parseShow('recent'), 'recent');
  assert.equal(parseShow(null), 'recent');
  assert.equal(parseShow('anything'), 'recent');
});

test('home shows the lists only when asked and there are some; featured only when there are some', () => {
  assert.equal(parseShow('lists', { featured: true, lists: true }), 'lists');
  assert.equal(parseShow('lists', { featured: true, lists: false }), 'recent');
  assert.equal(parseShow('lists'), 'recent');
  assert.equal(parseShow('featured', { featured: false, lists: true }), 'recent');
  assert.equal(parseShow('featured', { featured: true, lists: false }), 'featured');
  assert.equal(parseShow(null, { featured: true, lists: true }), 'recent');
});
