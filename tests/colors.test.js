import test from 'node:test';
import assert from 'node:assert/strict';
import { avoidClash, cssVars, deepVars, hueGap, mixHex } from '../src/lib/colors.js';

const red = { c: '#df3a3f', ct: '#0d0d0d', ca: '#0d0d0d', cat: '#f6f5f1', cf: '#812225', cft: '#f6f5f1', h: 358, manual: false };
const orange = { ...red, c: '#f44125', h: 8 };
const gold = { ...red, c: '#daab3e', h: 42 };
const blue = { ...red, c: '#2da2eb', h: 203 };
const film = (id, colors) => ({ id, colors });

test('cssVars maps the colour object onto the six custom properties', () => {
  assert.deepEqual(cssVars(red), {
    '--c': '#df3a3f', '--ct': '#0d0d0d', '--ca': '#0d0d0d', '--cat': '#f6f5f1', '--cf': '#812225', '--cft': '#f6f5f1',
  });
});

test('missing colours fall back to the neutral set', () => {
  const vars = cssVars(null);
  assert.equal(vars['--c'], '#d9d7d2');
  assert.equal(vars['--ct'], '#0d0d0d');
  assert.equal(vars['--cat'], '#f6f5f1');
  assert.match(vars['--cf'], /^#[0-9a-f]{6}$/);
  assert.equal(cssVars(undefined)['--c'], '#d9d7d2');
});

test('mixHex matches color-mix in srgb', () => {
  assert.equal(mixHex('#ffffff', '#000000', 0.5), '#808080');
  assert.equal(mixHex('#df3a3f', '#0d0d0d', 1), '#df3a3f');
  assert.equal(mixHex('#df3a3f', '#0d0d0d', 0), '#0d0d0d');
  assert.equal(mixHex('#df3a3f', '#0d0d0d', 0.4), '#611f21');
});

test('deepVars is the dark cut: dark ground, light text, own colour as accent', () => {
  assert.deepEqual(deepVars(red), {
    '--c': '#611f21', '--ct': '#f6f5f1', '--ca': '#df3a3f', '--cat': '#0d0d0d', '--cf': '#812225', '--cft': '#f6f5f1',
  });
});

test('hueGap wraps around the wheel', () => {
  assert.equal(hueGap(358, 8), 10);
  assert.equal(hueGap(0, 180), 180);
  assert.equal(hueGap(10, 350), 20);
  assert.equal(hueGap(203, 42), 161);
});

test('a film too close in hue to the one before it takes the dark cut', () => {
  const out = avoidClash([film(1, red), film(2, orange), film(3, blue)]);
  assert.deepEqual(out.map((x) => x.deep), [false, true, false]);
  assert.equal(out[1].vars['--ca'], orange.c);
  assert.equal(out[0].vars['--c'], red.c);
  assert.equal(out[1].item.id, 2);
});

test('after a dark block the comparison starts over', () => {
  // red, orange (dark), gold: gold is 34 degrees from orange but orange went dark.
  const out = avoidClash([film(1, red), film(2, orange), film(3, gold)]);
  assert.deepEqual(out.map((x) => x.deep), [false, true, false]);
});

test('40 degrees apart is far enough', () => {
  const a = { ...red, c: '#da3e3e', h: 0 };
  const b = { ...red, c: '#dab03e', h: 40 };
  const c = { ...red, c: '#daad3e', h: 39 };
  assert.deepEqual(avoidClash([film(1, a), film(2, b)]).map((x) => x.deep), [false, false]);
  assert.deepEqual(avoidClash([film(1, a), film(2, c)]).map((x) => x.deep), [false, true]);
});

test('a grey block only clashes with another grey block', () => {
  const grey = { c: '#d9d7d2', ct: '#0d0d0d', ca: '#0d0d0d', cat: '#f6f5f1', h: 0 };
  assert.deepEqual(avoidClash([film(1, { ...red, c: '#eb2d2d', h: 0 }), film(2, grey)]).map((x) => x.deep), [false, false]);
  assert.deepEqual(avoidClash([film(1, grey), film(2, grey)]).map((x) => x.deep), [false, true]);
});

test('hue is worked out from the colour when the server did not send it', () => {
  const noHue = (c) => ({ c, ct: '#0d0d0d', ca: '#0d0d0d', cat: '#f6f5f1' });
  const out = avoidClash([film(1, noHue('#df3a3f')), film(2, noHue('#f44125')), film(3, noHue('#2da2eb'))]);
  assert.deepEqual(out.map((x) => x.deep), [false, true, false]);
});

test('an empty or missing list is an empty result', () => {
  assert.deepEqual(avoidClash([]), []);
  assert.deepEqual(avoidClash(null), []);
});

test('a colour picked by hand is never swapped for the dark cut', () => {
  const picked = (colors) => ({ ...colors, manual: true });
  // Picked, after a close one: kept as picked.
  const out = avoidClash([film(1, red), film(2, picked(orange)), film(3, orange)]);
  assert.deepEqual(out.map((x) => x.deep), [false, false, true]);
  assert.equal(out[1].vars['--c'], orange.c);
  // The one after a picked colour is still compared with it.
  assert.deepEqual(avoidClash([film(1, picked(red)), film(2, orange)]).map((x) => x.deep), [false, true]);
  assert.deepEqual(avoidClash([film(1, picked(red)), film(2, picked(orange))]).map((x) => x.deep), [false, false]);
});
