import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { colourAbove } from '../../lib/topColour.js';

// After a tap or a page change the top of the page may still be on its way in.
const SETTLE_MS = [0, 140, 480];

/**
 * Keeps the document's own background, and the theme colour, the same as whatever the
 * page shows at the very top of the screen.
 *
 * A phone paints its status bar in the document's background colour (iPhone, from iOS
 * 26, in the browser and in the app on the home screen) or in the theme colour (older
 * iPhones in the browser, Android). Left alone that is the paper colour on every page,
 * so a pink or a film-coloured page gets a pale band above it.
 *
 * Looked up when something can have changed it: a scroll, a tap, a page change, a
 * resize. Never on a timer.
 */
export function useStatusBarColour() {
  const { pathname } = useLocation();

  useEffect(() => {
    const root = document.querySelector('.cr-col');
    if (!root || typeof document.elementFromPoint !== 'function') return undefined;
    const meta = document.querySelector('meta[name="theme-color"]');
    const colourOf = (node) => getComputedStyle(node).backgroundColor;
    let current = '';
    let frame = 0;
    const timers = new Set();

    const read = () => {
      frame = 0;
      const box = root.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, 1);
      const colour = hit && root.contains(hit) ? colourAbove(hit, root, colourOf) : null;
      if (!colour || colour === current) return;
      current = colour;
      document.documentElement.style.backgroundColor = colour;
      meta?.setAttribute('content', colour);
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    const settle = () => {
      for (const ms of SETTLE_MS) {
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          soon();
        }, ms);
        timers.add(timer);
      }
    };

    settle();
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    window.addEventListener('click', settle, true);
    return () => {
      cancelAnimationFrame(frame);
      for (const timer of timers) window.clearTimeout(timer);
      window.removeEventListener('scroll', soon);
      window.removeEventListener('resize', soon);
      window.removeEventListener('click', settle, true);
    };
  }, [pathname]);
}
