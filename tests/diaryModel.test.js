import test from 'node:test';
import assert from 'node:assert/strict';
import { allWatches, countedRows, dayKey, dotted, groupByMonth, lastPastDay, monthGrid, monthParts, monthStops, parseView, parseYm, pickDay, stepMonth, stopYears, watchesByDay, yearMonths } from '../src/components/diary/diaryModel.js';

const film = (id, ...watch_dates) => ({ id, watch_dates });
const brief = (rows) => rows.map((row) => [row.date, row.item.id, row.nth]);

test('an unknown ?view= is the calendar', () => {
  assert.equal(parseView('gal'), 'gal');
  assert.equal(parseView('list'), 'list');
  assert.equal(parseView('wall'), 'cal');
  assert.equal(parseView(null), 'cal');
});

test('parseYm only accepts a real month', () => {
  assert.equal(parseYm('2026-07'), '2026-07');
  assert.equal(parseYm('2026-13'), '');
  assert.equal(parseYm('2026-00'), '');
  assert.equal(parseYm('2026-7'), '');
  assert.equal(parseYm('2026-07-12'), '');
  assert.equal(parseYm(null), '');
});

test('allWatches lists every watch newest first and numbers each viewing of a film', () => {
  const rows = allWatches([film(1, '2026-09-19', '2026-10-08', '2026-09-17'), film(2, '2026-09-19'), film(3)]);
  assert.deepEqual(brief(rows), [['2026-10-08', 1, 3], ['2026-09-19', 2, 1], ['2026-09-19', 1, 2], ['2026-09-17', 1, 1]]);
  assert.equal(rows[0].key, '2026-10-08-1');
});

test('a day logged twice counts once, and a bad date is left out', () => {
  const rows = allWatches([film(1, '2026-07-31', '2026-07-31', '', null, 'soon', '2026-07-30T10:00:00')]);
  assert.deepEqual(brief(rows), [['2026-07-31', 1, 2], ['2026-07-30', 1, 1]]);
  assert.deepEqual(allWatches(null), []);
  assert.deepEqual(allWatches([{ id: 4 }]), []);
});

test('groupByMonth keeps months and watches newest first', () => {
  const months = groupByMonth(allWatches([film(1, '2026-07-04', '2026-08-01'), film(2, '2026-07-31'), film(3, '2025-12-25')]));
  assert.deepEqual(months.map((month) => [month.ym, month.watches.map((watch) => watch.item.id)]), [['2026-08', [1]], ['2026-07', [2, 1]], ['2025-12', [3]]]);
  assert.deepEqual(groupByMonth([]), []);
});

test('the arrows stop at every month from the first record to this month, empty ones too', () => {
  const watches = allWatches([film(1, '2026-10-08', '2026-07-01'), film(2, '2026-08-24')]);
  const stops = monthStops(watches, '2026-12-17');
  assert.deepEqual(stops, ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  assert.equal(stepMonth(stops, '2026-10', -1), '2026-09');
  assert.equal(stepMonth(stops, '2026-10', 1), '2026-11');
  assert.equal(stepMonth(stops, '2026-07', -1), '');
  assert.equal(stepMonth(stops, '2026-12', 1), '');
  // From a month outside the run, the nearest one either way.
  assert.equal(stepMonth(stops, '2030-01', -1), '2026-12');
  assert.equal(stepMonth(stops, '2020-01', 1), '2026-07');
  // Across a year end.
  assert.deepEqual(monthStops(allWatches([film(1, '2025-11-30')]), '2026-02-01'), ['2025-11', '2025-12', '2026-01', '2026-02']);
  assert.deepEqual(monthStops([], '2026-12-17'), ['2026-12']);
  // No date for today: only the months that have a record.
  assert.deepEqual(monthStops(watches, ''), ['2026-07', '2026-08', '2026-10']);
  // A record dated after this month still has its month.
  assert.deepEqual(monthStops(allWatches([film(1, '2027-02-01')]), '2026-12-17'), ['2026-12', '2027-02']);
});

test('the month picker: twelve months of a year, with their counts and whether they can be reached', () => {
  const watches = allWatches([film(1, '2026-10-08', '2026-10-09', '2025-11-30'), film(2, '2026-08-24')]);
  const stops = monthStops(watches, '2026-12-17');
  assert.deepEqual(stopYears(stops), [2025, 2026]);
  assert.deepEqual(stopYears([]), []);
  const y2026 = yearMonths(2026, stops, watches);
  assert.equal(y2026.length, 12);
  assert.deepEqual(y2026[9], { ym: '2026-10', month: 10, count: 2, open: true });
  assert.deepEqual(y2026[0], { ym: '2026-01', month: 1, count: 0, open: true });
  assert.ok(y2026.every((cell) => cell.open), 'every month up to this one');
  const y2025 = yearMonths(2025, stops, watches);
  assert.deepEqual(y2025.filter((cell) => cell.open).map((cell) => cell.month), [11, 12], 'nothing before the first record');
  assert.equal(y2025[10].count, 1);
  assert.ok(yearMonths(2027, stops, watches).every((cell) => !cell.open), 'nothing after this month');
});

test('the last day of a month that is not in the future', () => {
  assert.equal(lastPastDay('2026-11', '2026-12-17', 30), 30);
  assert.equal(lastPastDay('2026-12', '2026-12-17', 31), 17);
  assert.equal(lastPastDay('2027-01', '2026-12-17', 31), 0);
  assert.equal(lastPastDay('2026-12', '', 31), 0);
  assert.equal(lastPastDay('bad', '2026-12-17', 31), 0);
});

test('monthGrid starts the week on Monday', () => {
  assert.deepEqual(monthGrid('2026-07'), { lead: 2, days: 31 }); // 1 July 2026 is a Wednesday
  assert.deepEqual(monthGrid('2026-02'), { lead: 6, days: 28 }); // 1 Feb 2026 is a Sunday
  assert.deepEqual(monthGrid('2024-02'), { lead: 3, days: 29 }); // leap year, a Thursday
  assert.deepEqual(monthGrid('2026-06'), { lead: 0, days: 30 }); // a Monday
  assert.deepEqual(monthGrid('nope'), { lead: 0, days: 0 });
});

test('watchesByDay keeps every film of a day', () => {
  const watches = allWatches([film(1, '2026-07-31'), film(2, '2026-07-31', '2026-07-04'), film(3, '2026-08-31')]);
  const days = watchesByDay(watches, '2026-07');
  assert.deepEqual([...days.keys()].sort((a, b) => a - b), [4, 31]);
  assert.deepEqual(days.get(31).map((watch) => watch.item.id), [2, 1]);
  assert.equal(watchesByDay(watches, '2026-06').size, 0);
});

test('pickDay reads a whole date or a day number, and falls back to the latest day with a record', () => {
  const days = new Map([[4, []], [30, []], [31, []]]);
  assert.equal(pickDay('2026-07-30', '2026-07', days), 30);
  assert.equal(pickDay('4', '2026-07', days), 4);
  assert.equal(pickDay('04', '2026-07', days), 4);
  assert.equal(pickDay('2026-08-30', '2026-07', days), 31, 'a date from another month');
  assert.equal(pickDay('12', '2026-07', days), 31, 'a day with no record');
  assert.equal(pickDay('abc', '2026-07', days), 31);
  assert.equal(pickDay(null, '2026-07', days), 31);
  assert.equal(pickDay('5', '2026-07', new Map()), 0);
  // The owner may open a day with nothing on it, but not one past the limit.
  assert.equal(pickDay('12', '2026-07', days, 31), 12);
  assert.equal(pickDay('2026-07-12', '2026-07', days, 31), 12);
  assert.equal(pickDay('5', '2026-07', new Map(), 17), 5);
  assert.equal(pickDay('20', '2026-07', new Map(), 17), 0);
  assert.equal(pickDay(null, '2026-07', new Map(), 17), 0);
});

test('monthParts gives the pieces a month label is built from', () => {
  assert.deepEqual(monthParts('2026-07'), { year: 2026, month: 7, monthName: 'July' });
  assert.deepEqual(monthParts('2027-01'), { year: 2027, month: 1, monthName: 'January' });
  assert.deepEqual(monthParts('2026-13'), { year: 0, month: 0, monthName: '' });
});

test('dayKey and dotted format dates by slicing', () => {
  assert.equal(dayKey('2026-07', 4), '2026-07-04');
  assert.equal(dotted('2026-10-08'), '2026.10.08');
  assert.equal(dotted(''), '');
});

test('countedRows keeps every film day but a series once per season', () => {
  const series = {
    id: 44,
    media_type: 'tv',
    watch_dates: ['2026-11-30', '2026-12-14', '2026-12-16'],
    episodes: [
      { date: '2026-11-30', season: 1, from: 1, to: 2 },
      { date: '2026-12-14', season: 1, from: 3, to: 4 },
      { date: '2026-12-16', season: 1, from: 5, to: 9 },
    ],
  };
  const rows = countedRows([series, film(1, '2026-12-15', '2026-12-16', '2026-12-16')]);
  assert.deepEqual(rows.map((row) => [row.date, row.item.id, row.season]), [
    ['2026-12-16', 44, 1], ['2026-12-16', 1, undefined], ['2026-12-15', 1, undefined],
  ]);
  assert.equal(allWatches([series]).length, 3, 'the calendar and the timeline still have every day');
  assert.deepEqual(groupByMonth(rows).map((month) => [month.ym, month.watches.length]), [['2026-12', 3]]);
  assert.deepEqual(countedRows(null), []);
});
