import { useLayoutEffect } from 'react';

/**
 * Run a measuring function when an element first lays out, when its width changes,
 * and again once the web fonts have arrived (text measured in a fallback face is the
 * wrong size). Height changes are ignored: the fit itself changes the height, and
 * reacting to that would loop.
 */
export function useFit(ref, fit, deps) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let alive = true;
    let width = el.clientWidth;
    const run = () => { if (alive && el.isConnected) fit(el); };
    run();
    document.fonts?.ready?.then(run);
    if (typeof ResizeObserver !== 'function') return () => { alive = false; };
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      run();
    });
    observer.observe(el);
    return () => {
      alive = false;
      observer.disconnect();
    };
    // The caller lists what the text depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
