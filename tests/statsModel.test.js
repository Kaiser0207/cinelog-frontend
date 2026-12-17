import test from 'node:test';
import assert from 'node:assert/strict';
import { barHeights, barShare, entryYear, monthLink, parseYear, stackCell, yearsOf } from '../src/components/stats/statsModel.js';

const film = (id, ...watch_dates) => ({ id, watch_dates });

test('yearsOf lists the years that have a watch date, newest first', () => {
  assert.deepEqual(yearsOf([film(1, '2025-07-01', '2026-10-08'), film(2, '2024-04-09'), film(3), film(4, '', null, 'soon')]), ['2026', '2025', '2024']);
  assert.deepEqual(yearsOf([]), []);
  assert.deepEqual(yearsOf(null), []);
});

test('a year without a record, or anything else, is read as all', () => {
  const years = ['2026', '2025'];
  assert.equal(parseYear('2025', years), '2025');
  assert.equal(parseYear('2024', years), 'all');
  assert.equal(parseYear('all', years), 'all');
  assert.equal(parseYear(null, years), 'all');
  assert.equal(parseYear('2026', null), 'all');
});

test('the entry card opens the selected year, or the latest one under all', () => {
  assert.equal(entryYear('2025', ['2026', '2025']), '2025');
  assert.equal(entryYear('all', ['2026', '2025']), '2026');
  assert.equal(entryYear('all', []), '');
  assert.equal(entryYear(undefined, ['2024']), '2024');
});

test('count bars are 12px a count until the tallest would pass 120px, then scale', () => {
  assert.deepEqual(barHeights([0, 1, 3, 10]), [0, 12, 36, 120]);
  assert.deepEqual(barHeights([0, 1, 15, 30]), [0, 4, 60, 120]);
  assert.deepEqual(barHeights([2, 5], { unit: 8, max: 64 }), [16, 40]);
  assert.deepEqual(barHeights([11, 22], { unit: 8, max: 64 }), [32, 64]);
  assert.deepEqual(barHeights([0, 0]), [0, 0]);
  assert.deepEqual(barHeights([null, -3, 'x']), [0, 0, 0]);
  assert.deepEqual(barHeights(null), []);
});

test('barShare is a percentage of the longest bar, with a floor so one film still shows', () => {
  assert.equal(barShare(17, 17), 100);
  assert.equal(barShare(13, 17), 76.5);
  assert.equal(barShare(1, 200), 3);
  assert.equal(barShare(0, 17), 0);
  assert.equal(barShare(5, 0), 0);
  assert.equal(barShare(20, 10), 100);
});

test('poster cells shrink once a column holds more than fits', () => {
  assert.equal(stackCell(0), 33);
  assert.equal(stackCell(15), 33);
  assert.equal(stackCell(30), 15);
  assert.equal(stackCell(70), 8, 'never thinner than the floor');
  assert.equal(stackCell(1000), 8);
});

test('monthLink points at that month of the diary', () => {
  assert.equal(monthLink('2026', 7), '/diary?ym=2026-07');
  assert.equal(monthLink('2025', 12), '/diary?ym=2025-12');
});
