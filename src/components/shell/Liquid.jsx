import { useLayoutEffect, useRef } from 'react';
import { DURATION, EASE, liquidClip, liquidKeyframes, prefersReducedMotion } from '../../lib/motion.js';

/**
 * The coloured pill behind the selected item of a row of equal-width buttons (the tab
 * bar, <Seg>). Put it first inside a `position: relative` row and tell it which slot is
 * selected; when that changes it slides there by animating clip-path alone.
 *
 *   <Liquid index={2} count={4} />     index -1 hides it
 *
 * Colour and inset come from the row's CSS: --liq-bg, --liq-pad, --liq-r.
 */
export default function Liquid({ index, count, className = '' }) {
  const ref = useRef(null);
  const previous = useRef({ index: null, count });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const radius = getComputedStyle(el).getPropertyValue('--liq-r').trim() || '99px';
    const from = previous.current.count === count ? previous.current.index : null;
    previous.current = { index, count };
    el.style.clipPath = liquidClip(index, count, radius);
    const frames = liquidKeyframes(from, index, count, radius);
    if (!frames || prefersReducedMotion() || typeof el.animate !== 'function') return;
    el.animate(frames, { duration: DURATION.liquid, easing: EASE.liquid });
  }, [index, count]);

  return <span ref={ref} className={`cr-liq ${className}`.trim()} aria-hidden="true" />;
}
