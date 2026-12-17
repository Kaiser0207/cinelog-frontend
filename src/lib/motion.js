// Timings and curves shared by the shell and the pages. The same numbers live in
// styles/tokens.css as custom properties; keep the two in step.

export const DURATION = { out: 90, in: 240, liquid: 560 };
export const EASE = { out: 'cubic-bezier(.2, .8, .2, 1)', liquid: 'cubic-bezier(.3, .6, .25, 1)' };

export function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Slot `index` of `count` equal slots, as left/right insets in percent.
function slot(index, count) {
  return [(index / count) * 100, ((count - 1 - index) / count) * 100];
}

// `squeeze` is the top/bottom inset: positive thins the pill, negative fattens it.
function inset(left, right, radius, squeeze = 0) {
  return `inset(${squeeze}% ${right}% ${squeeze}% ${left}% round ${radius})`;
}

// The resting clip-path of the selected pill; hidden when nothing is selected.
export function liquidClip(index, count, radius = '99px') {
  if (index < 0 || count <= 0) return 'inset(50%)';
  const [left, right] = slot(index, count);
  return inset(left, right, radius);
}

/**
 * The slide from one slot to another: the leading edge shoots ahead so the pill
 * stretches thin, the trailing edge catches up, it overshoots a touch and settles.
 * Only clip-path changes, so nothing is laid out again. Null when there is no move.
 */
export function liquidKeyframes(from, to, count, radius = '99px') {
  if (from == null || from < 0 || to < 0 || from === to || count <= 0) return null;
  const [fromLeft, fromRight] = slot(from, count);
  const [left, right] = slot(to, count);
  return [
    { clipPath: inset(fromLeft, fromRight, radius) },
    { clipPath: inset(Math.min(fromLeft, left), Math.min(fromRight, right), radius, 16), offset: 0.4 },
    { clipPath: inset(left - 1.5, right - 1.5, radius, -4), offset: 0.76 },
    { clipPath: inset(left, right, radius) },
  ];
}
