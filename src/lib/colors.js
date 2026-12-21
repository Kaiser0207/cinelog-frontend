// The server works out each film's colours (see the API contract); this file only
// turns them into CSS variables and settles which neighbour gives way when two clash.

export const INK = '#0d0d0d';
export const PAPER = '#f6f5f1';

const NEUTRAL = { c: '#d9d7d2', ct: INK, ca: INK, cat: PAPER };
const CLASH_DEGREES = 40;
const GREY_SATURATION = 0.14;

function toRgb(hex) {
  const value = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!value) return null;
  const n = parseInt(value[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(rgb) {
  return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

// Same result as CSS `color-mix(in srgb, a <weight>, b)`, as a plain hex so a canvas can use it too.
export function mixHex(a, b, weight) {
  const x = toRgb(a);
  const y = toRgb(b);
  if (!x || !y) return a;
  return toHex(x.map((v, i) => v * weight + y[i] * (1 - weight)));
}

function hueAndSaturation(hex) {
  const rgb = toRgb(hex);
  if (!rgb) return [0, 0];
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (!delta) return [0, 0];
  const lightness = (max + min) / 2;
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  const hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return [(hue * 60 + 360) % 360, saturation];
}

function complete(colors) {
  const base = { ...NEUTRAL, ...(colors || {}) };
  if (!base.cf) {
    // No second colour: the spine foot is a darker cut of the body.
    base.cf = mixHex(base.c, '#000000', 0.58);
    base.cft = PAPER;
  }
  if (!base.cft) base.cft = PAPER;
  return base;
}

// -> { '--c', '--ct', '--ca', '--cat', '--cf', '--cft' }, ready for a style prop.
export function cssVars(colors) {
  const k = complete(colors);
  return { '--c': k.c, '--ct': k.ct, '--ca': k.ca, '--cat': k.cat, '--cf': k.cf, '--cft': k.cft };
}

// The dark cut of the same film: dark ground, light text, the film's own colour as the accent.
export function deepVars(colors) {
  const k = complete(colors);
  return { '--c': mixHex(k.c, INK, 0.4), '--ct': PAPER, '--ca': k.c, '--cat': INK, '--cf': k.cf, '--cft': k.cft };
}

// Distance between two hues on the colour wheel, 0-180.
export function hueGap(a, b) {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

function tone(colors) {
  const k = complete(colors);
  const [hue, saturation] = hueAndSaturation(k.c);
  return { hue: Number.isFinite(k.h) ? k.h : hue, grey: saturation < GREY_SATURATION };
}

function clashes(a, b) {
  if (a.grey || b.grey) return a.grey && b.grey;
  return hueGap(a.hue, b.hue) < CLASH_DEGREES;
}

/**
 * For blocks stacked one after another. When a film's colour is too close to the one
 * right before it, it takes the dark cut instead. A dark block reads as different from
 * anything, so the film after it is compared against nothing. A colour the owner picked
 * by hand (`manual`) is always shown as picked, whatever comes before it; only colours
 * worked out from the poster give way.
 */
export function avoidClash(list) {
  let previous = null;
  return (list || []).map((item) => {
    const current = tone(item?.colors);
    const deep = !item?.colors?.manual && previous != null && clashes(current, previous);
    previous = deep ? null : current;
    return { item, deep, vars: deep ? deepVars(item?.colors) : cssVars(item?.colors) };
  });
}
