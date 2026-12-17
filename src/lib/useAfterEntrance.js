import { useEffect, useLayoutEffect, useState } from 'react';

// The page transition has finished sliding by then (360ms, see lib/motion.js).
const ENTRANCE_MS = 420;
// A page reached by back or forward mounts this soon after the browser says so.
const BACK_WINDOW_MS = 1000;
const SCROLL_GRACE_MS = 200;

// Inside <Routes location={…}> the router reports every navigation as POP, so back and
// forward are told apart here by listening for them.
let lastBack = -Infinity;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => { lastBack = performance.now(); });
}

/** Whether the page being mounted right now was reached by back or forward. */
export function arrivedByHistory() {
  return performance.now() - lastBack < BACK_WINDOW_MS;
}

/**
 * `settled` is false while a page that was just tapped into is still sliding in, true
 * once it has come to rest. A page uses it to build only what is on the first screen
 * during the slide and the rest right after, so the slide does not hitch on a long page.
 *
 *   const { settled, late } = useAfterEntrance();
 *
 * It is true before the first paint when there is no slide to protect (a direct load,
 * a reload) and on back or forward, where the page has to be its full height at once
 * for the scroll position to be restored. Scrolling also settles it immediately.
 */
export function useAfterEntrance() {
  // `late` says the wait really happened, for a page that wants the rest to fade in.
  const [state, setState] = useState({ settled: false, late: false });
  const { settled } = state;

  // Before paint: the shell marks the page element with data-in while it slides.
  useLayoutEffect(() => {
    const sliding = document.querySelector('.cr-page')?.hasAttribute('data-in');
    const back = arrivedByHistory();
    if (!sliding || back) setState({ settled: true, late: false });
  }, []);

  useEffect(() => {
    if (settled) return undefined;
    let idle = 0;
    const settle = () => setState({ settled: true, late: true });
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback !== 'function') settle();
      else idle = window.requestIdleCallback(settle, { timeout: 300 });
    }, ENTRANCE_MS);
    // Not at once: the shell's own jump to the top of the new page is a scroll too.
    const listen = window.setTimeout(() => window.addEventListener('scroll', settle, { passive: true, once: true }), SCROLL_GRACE_MS);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(listen);
      if (idle) window.cancelIdleCallback(idle);
      window.removeEventListener('scroll', settle);
    };
  }, [settled]);

  return state;
}
