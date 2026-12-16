import test from 'node:test';
import assert from 'node:assert/strict';
import { liquidClip, liquidKeyframes, prefersReducedMotion } from '../src/lib/motion.js';

test('the pill rests on its slot', () => {
  assert.equal(liquidClip(0, 4), 'inset(0% 75% 0% 0% round 99px)');
  assert.equal(liquidClip(3, 4), 'inset(0% 0% 0% 75% round 99px)');
  assert.equal(liquidClip(2, 5, '12px'), 'inset(0% 40% 0% 40% round 12px)');
});

test('nothing selected hides the pill', () => {
  assert.equal(liquidClip(-1, 4), 'inset(50%)');
});

test('a move stretches, overshoots and settles', () => {
  const frames = liquidKeyframes(0, 2, 4);
  assert.equal(frames.length, 4);
  assert.equal(frames[0].clipPath, 'inset(0% 75% 0% 0% round 99px)');
  // Stretched: spans from the old left edge to the new right edge, and thinner.
  assert.equal(frames[1].clipPath, 'inset(16% 25% 16% 0% round 99px)');
  assert.equal(frames[1].offset, 0.4);
  assert.equal(frames[2].clipPath, 'inset(-4% 23.5% -4% 48.5% round 99px)');
  assert.equal(frames[3].clipPath, liquidClip(2, 4));
});

test('moving left mirrors the stretch', () => {
  const frames = liquidKeyframes(3, 1, 4);
  assert.equal(frames[1].clipPath, 'inset(16% 0% 16% 25% round 99px)');
});

test('no animation without a real move', () => {
  assert.equal(liquidKeyframes(null, 1, 4), null);
  assert.equal(liquidKeyframes(-1, 1, 4), null);
  assert.equal(liquidKeyframes(1, -1, 4), null);
  assert.equal(liquidKeyframes(2, 2, 4), null);
});

test('reduced motion is off where there is no window', () => {
  assert.equal(prefersReducedMotion(), false);
});
