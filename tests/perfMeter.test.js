import test from 'node:test';
import assert from 'node:assert/strict';
import { frameSummary } from '../src/lib/perfMeter.js';
import { PERF_KEY, perfWanted } from '../src/lib/perfWanted.js';

test('the meter is on only after it was asked for, and can be turned off again', () => {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) };
  assert.equal(perfWanted('', storage), false);
  assert.equal(perfWanted('?show=featured', storage), false);
  assert.equal(perfWanted('?perf=1', storage), true);
  assert.equal(store.get(PERF_KEY), '1');
  // It stays on for later visits without the address saying so.
  assert.equal(perfWanted('', storage), true);
  assert.equal(perfWanted('?perf=0', storage), false);
  assert.equal(perfWanted('', storage), false);
  // Storage that is blocked or missing: simply off.
  assert.equal(perfWanted('?perf=1', { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }), false);
  assert.equal(perfWanted('?perf=1', null), false);
});

test('frames after a tap: the longest wait, when it began, and how many were skipped', () => {
  // A steady 10ms screen, the tap at 1000.
  const steady = Array.from({ length: 100 }, (_, index) => 1000 + (index + 1) * 10);
  assert.deepEqual(frameSummary(steady, 1000, 10), { count: 80, worst: 10, worstAt: 0, dropped: 0 });
  // One hitch of 70ms that starts 120ms after the tap, and a small one later.
  const hitch = steady.filter((time) => !(time > 1120 && time < 1190) && time !== 1400);
  assert.deepEqual(frameSummary(hitch, 1000, 10), { count: 73, worst: 70, worstAt: 120, dropped: 2 });
  // Frames before the tap and after the window are not counted.
  assert.equal(frameSummary([900, 950, 1010, 1020, 1900], 1000, 10).count, 2);
  assert.deepEqual(frameSummary([], 1000, 10), { count: 0, worst: 0, worstAt: 0, dropped: 0 });
  assert.deepEqual(frameSummary(null, 1000, 0), { count: 0, worst: 0, worstAt: 0, dropped: 0 });
});
