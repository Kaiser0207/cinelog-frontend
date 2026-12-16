import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDay, monthKey, parseDay, shiftMonth, taipeiToday } from '../src/lib/dates.js';

test('a day is read by slicing the string, not through Date', () => {
  assert.deepEqual(parseDay('2026-01-01'), { y: 2026, m: 1, d: 1 });
  assert.deepEqual(parseDay('2026-10-08T12:00:00+00:00'), { y: 2026, m: 10, d: 8 });
  assert.equal(parseDay(''), null);
  assert.equal(parseDay(null), null);
  assert.equal(parseDay('8 Oct 2026'), null);
});

test('monthKey keeps year and month', () => {
  assert.equal(monthKey('2026-07-12'), '2026-07');
  assert.equal(monthKey(''), '');
  assert.equal(monthKey(undefined), '');
});

test('formatDay follows the interface language', () => {
  assert.equal(formatDay('2026-10-08', 'zh'), '10 月 8 日');
  assert.equal(formatDay('2026-10-08', 'en'), 'Oct 8');
  assert.equal(formatDay('2026-10-08', 'zh', { year: true }), '2026 年 10 月 8 日');
  assert.equal(formatDay('2026-10-08', 'en', { year: true }), 'Oct 8, 2026');
  assert.equal(formatDay('2026-01-01'), '1 月 1 日');
  assert.equal(formatDay('', 'zh'), '');
});

test('today is the Taipei date whatever the device zone', () => {
  assert.equal(taipeiToday(new Date('2026-12-16T15:59:59Z')), '2026-12-16');
  assert.equal(taipeiToday(new Date('2026-12-16T16:00:00Z')), '2026-12-17');
  assert.equal(taipeiToday(new Date('2026-12-31T20:00:00Z')), '2027-01-01');
  assert.match(taipeiToday(), /^\d{4}-\d{2}-\d{2}$/);
});

test('shiftMonth crosses year boundaries', () => {
  assert.equal(shiftMonth('2026-07', 1), '2026-08');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-03', -15), '2024-12');
  assert.equal(shiftMonth('bad', 1), '');
});
