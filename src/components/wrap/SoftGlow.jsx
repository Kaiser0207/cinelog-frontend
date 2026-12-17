import './SoftGlow.css';

/**
 * The year-in-review backdrop: contour bands in pink, periwinkle and cobalt, blurred
 * once and left alone. Put it first inside a `position: relative; overflow: hidden`
 * box on ink and keep the box's own content above it (z-index 2).
 *
 *   <SoftGlow place="entry" />        the entry card on the stats page: always lit
 *   <SoftGlow place="a" lit={on} />   a review card: 'a' | 'b' | 'c' are three corners,
 *                                     and it swings into place when `lit` turns true
 */
export default function SoftGlow({ place = 'entry', lit = true }) {
  return <span className="cr-glow" data-place={place} data-lit={lit ? '' : undefined} aria-hidden="true" />;
}
