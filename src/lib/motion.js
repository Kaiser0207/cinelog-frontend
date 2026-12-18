// Timings and curves shared by the shell and the pages. The same numbers live in
// styles/tokens.css as custom properties; keep the two in step.

export const DURATION = { out: 90, in: 240, liquid: 560 };
export const EASE = { out: 'cubic-bezier(.2, .8, .2, 1)', liquid: 'cubic-bezier(.3, .6, .25, 1)' };

export function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// The element that draws the pill may reach `pad` px past the resting pill on every side
// (--liq-room). A clip-path cannot show more than the element holds, so that margin is
// all the room the pill has to swell and overshoot into; with none it only stretches.

// The left and right insets of slot `index` of `count`, as CSS that follows the row's width.
function slotCss(index, count, pad) {
  const side = (slots) => (pad ? `calc(${pad}px + (100% - ${2 * pad}px) * ${slots / count})` : `${(slots / count) * 100}%`);
  return [side(index), side(count - 1 - index)];
}

// The resting clip-path of the selected pill; hidden when nothing is selected.
export function liquidClip(index, count, radius = '99px', pad = 0) {
  if (index < 0 || count <= 0) return 'inset(50%)';
  const [left, right] = slotCss(index, count, pad);
  return `inset(${pad}px ${right} ${pad}px ${left} round ${radius})`;
}

const px = (value) => `${Math.round(value * 100) / 100}px`;

/**
 * The slide from one slot to another: the leading edge shoots ahead so the pill
 * stretches thin, the trailing edge catches up, it overshoots a touch and swells, then
 * settles. Only clip-path changes, so nothing is laid out again. `box` is the row as it
 * is now ({ width, height, pad } in px); the swell and the overshoot stop at its edge.
 * Null when there is no move, or nothing to measure.
 */
export function liquidKeyframes(from, to, count, radius = '99px', box = {}) {
  if (from == null || from < 0 || to < 0 || from === to || count <= 0) return null;
  const pad = Math.max(0, box.pad || 0);
  const width = (box.width || 0) - 2 * pad;
  const height = (box.height || 0) - 2 * pad;
  if (width <= 0 || height <= 0) return null;
  const slot = (index) => [pad + (index / count) * width, pad + ((count - 1 - index) / count) * width];
  const [fromLeft, fromRight] = slot(from);
  const [left, right] = slot(to);
  const shape = (top, r, l) => `inset(${px(top)} ${px(r)} ${px(top)} ${px(l)} round ${radius})`;
  const over = 0.015 * width;
  return [
    { clipPath: shape(pad, fromRight, fromLeft) },
    { clipPath: shape(pad + 0.16 * height, Math.min(fromRight, right), Math.min(fromLeft, left)), offset: 0.4 },
    { clipPath: shape(Math.max(0, pad - 0.04 * height), Math.max(0, right - over), Math.max(0, left - over)), offset: 0.76 },
    { clipPath: shape(pad, right, left) },
  ];
}
