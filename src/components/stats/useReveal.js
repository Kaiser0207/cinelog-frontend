import { useEffect, useRef, useState } from 'react';

// Charts that have already grown in during this visit. Module level on purpose: the
// growth plays once, not again on scrolling back, changing year or returning to the page.
const played = new Set();

/**
 * For a chart whose bars grow from nothing the first time it scrolls into view.
 *
 *   const [ref, shown] = useReveal('months');
 *   <div ref={ref} data-shown={shown ? '' : undefined}>…bars…</div>
 *
 * `shown` turns true once, when a fifth of the element is on screen, and stays true.
 * The CSS does the growing (a transform transition keyed on data-shown), and switches
 * it off under reduced motion. Without IntersectionObserver the bars are simply shown.
 */
export function useReveal(name) {
  const ref = useRef(null);
  const [shown, setShown] = useState(() => played.has(name) || typeof IntersectionObserver !== 'function');

  useEffect(() => {
    if (shown) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      played.add(name);
      setShown(true);
      observer.disconnect();
    }, { threshold: 0.2 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [name, shown]);

  return [ref, shown];
}
