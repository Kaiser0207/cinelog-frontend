import test from 'node:test';
import assert from 'node:assert/strict';
import { envelope, filmIdOfPath, LOOPS, FADE_IN, SEAM, FADE_OUT } from '../src/audio/schedule.js';

const valueAt = (points, time) => {
  // Replays the curve the way the gain parameter would: set, or a straight line from the previous point.
  let previous = points[0];
  for (const point of points) {
    if (point.at > time) {
      if (!point.ramp) return previous.value;
      const span = point.at - previous.at;
      return previous.value + ((point.value - previous.value) * (time - previous.at)) / span;
    }
    previous = point;
  }
  return previous.value;
};

test('a 30-second clip plays three times, about 90 seconds', () => {
  const { total, points } = envelope(30);
  assert.equal(total, 30 * LOOPS);
  assert.equal(points[0].value, 0);
  assert.equal(points.at(-1).at, 90);
  assert.equal(points.at(-1).value, 0);
});

test('silent at the start, at every seam and at the end; full volume in between', () => {
  const { points } = envelope(30);
  for (const time of [0, 30, 60, 90]) assert.equal(valueAt(points, time), 0, `silent at ${time}`);
  for (const time of [FADE_IN, 15, 30 - SEAM, 30 + SEAM, 45, 60 + SEAM, 90 - FADE_OUT]) {
    assert.equal(valueAt(points, time), 1, `full at ${time}`);
  }
  assert.ok(Math.abs(valueAt(points, 30 - SEAM / 2) - 0.5) < 1e-9);
  assert.ok(Math.abs(valueAt(points, 90 - FADE_OUT / 2) - 0.5) < 1e-9);
});

test('times never go backwards and values stay within 0 and 1', () => {
  for (const duration of [0.5, 2, 5, 29.97, 30, 31.4]) {
    const { points } = envelope(duration);
    for (let index = 1; index < points.length; index += 1) {
      assert.ok(points[index].at >= points[index - 1].at, `order at ${duration}`);
    }
    for (const point of points) assert.ok(point.value >= 0 && point.value <= 1);
  }
});

test('a very short clip gets shorter fades instead of overlapping ones', () => {
  const { points, total } = envelope(2);
  assert.equal(total, 6);
  assert.equal(points[1].at, 0.5);
  assert.equal(valueAt(points, 1), 1);
  assert.equal(valueAt(points, 2), 0);
});

test('nothing to schedule without a usable length', () => {
  for (const bad of [0, -1, NaN, undefined, Infinity]) {
    assert.deepEqual(envelope(bad), { total: 0, points: [] });
  }
});

test('one play-through has no seam', () => {
  const { points, total } = envelope(30, { loops: 1 });
  assert.equal(total, 30);
  assert.equal(points.length, 4);
});

test('the case and the review of a film count as the same film', () => {
  assert.equal(filmIdOfPath('/case/43'), 43);
  assert.equal(filmIdOfPath('/review/43'), 43);
  assert.equal(filmIdOfPath('/review/43/share'), 43);
});

test('everything else is not a film', () => {
  for (const path of ['/', '/diary', '/case/abc', '/edit/43', '/reviews/43', '/case/', '', undefined]) {
    assert.equal(filmIdOfPath(path), null, String(path));
  }
});
