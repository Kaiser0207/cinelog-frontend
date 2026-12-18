import test from 'node:test';
import assert from 'node:assert/strict';
import { liquidClip, liquidKeyframes } from '../src/lib/motion.js';

const insets = (clip) => clip.match(/inset\(([^)]*?) round/)[1].split(' ').map(parseFloat);

test('the resting pill sits the row padding inside its slot', () => {
  assert.equal(liquidClip(-1, 4), 'inset(50%)');
  assert.equal(liquidClip(0, 0), 'inset(50%)');
  assert.equal(liquidClip(1, 4), 'inset(0px 50% 0px 25% round 99px)');
  assert.equal(liquidClip(0, 4, '99px', 6), 'inset(6px calc(6px + (100% - 12px) * 0.75) 6px calc(6px + (100% - 12px) * 0) round 99px)');
  assert.equal(liquidClip(3, 4, '12px', 6), 'inset(6px calc(6px + (100% - 12px) * 0) 6px calc(6px + (100% - 12px) * 0.75) round 12px)');
});

test('the slide stretches thin, swells and settles, and never leaves the row', () => {
  const box = { width: 372, height: 60, pad: 6 };           // 360 x 48 inside, four slots of 90
  const frames = liquidKeyframes(0, 2, 4, '99px', box);
  assert.deepEqual(frames.map((frame) => frame.offset), [undefined, 0.4, 0.76, undefined]);
  const [start, thin, swollen, end] = frames.map((frame) => insets(frame.clipPath));   // top right bottom left
  assert.deepEqual(start, [6, 276, 6, 6]);
  assert.deepEqual(end, [6, 96, 6, 186]);
  // Stretched over both slots, and thinner.
  assert.deepEqual(thin, [13.68, 96, 13.68, 6]);
  // A touch past the slot on both sides and taller, inside the padding.
  assert.deepEqual(swollen, [4.08, 90.6, 4.08, 180.6]);

  // Onto the first or the last slot the overshoot would pass the row's edge: it stops there.
  for (const [from, to] of [[2, 0], [0, 3], [1, 0], [2, 3]]) {
    for (const frame of liquidKeyframes(from, to, 4, '99px', box)) {
      assert.ok(insets(frame.clipPath).every((value) => value >= 0), `${from}->${to} ${frame.clipPath}`);
    }
  }
  assert.equal(insets(liquidKeyframes(2, 0, 4, '99px', box)[2].clipPath)[3], 0.6);
  // A row with no padding has no room to swell: the pill only stretches.
  const flat = liquidKeyframes(0, 1, 2, '99px', { width: 200, height: 40, pad: 0 });
  assert.deepEqual(insets(flat[2].clipPath), [0, 0, 0, 97]);
});

test('no move, nothing to animate', () => {
  const box = { width: 372, height: 60, pad: 6 };
  assert.equal(liquidKeyframes(null, 1, 4, '99px', box), null);
  assert.equal(liquidKeyframes(-1, 1, 4, '99px', box), null);
  assert.equal(liquidKeyframes(1, -1, 4, '99px', box), null);
  assert.equal(liquidKeyframes(2, 2, 4, '99px', box), null);
  // Not laid out yet (a hidden row): nothing to measure.
  assert.equal(liquidKeyframes(0, 1, 4, '99px', { width: 0, height: 0, pad: 6 }), null);
  assert.equal(liquidKeyframes(0, 1, 4), null);
});
