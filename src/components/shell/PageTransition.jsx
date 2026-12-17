import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { noteArrival } from '../../lib/arrival.js';
import { DURATION } from '../../lib/motion.js';
import { transitionKind } from '../../lib/routes.js';

const RESTORE_MS = 1200;
// Longer than the slide: a still copy that outlives it would sit under the page for good.
const GHOST_MS = DURATION.in + 240;

/**
 * A still copy of the page being left, pinned where it was on screen, for the new page
 * to come in over. Without it the new page would fade in over the bare column, and a
 * change from one coloured page to another would blink near-white in between.
 */
function leaveGhost(page) {
  if (!page?.parentNode) return null;
  const ghost = document.createElement('div');
  ghost.className = 'cr-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  const copy = page.cloneNode(true);
  copy.className = 'cr-ghost-page';
  copy.removeAttribute('data-phase');
  copy.removeAttribute('data-in');
  copy.style.top = `${-window.scrollY}px`;
  // A copy must not load or play anything of its own.
  copy.querySelectorAll('iframe, audio, video, script').forEach((node) => node.remove());
  // What was typed lives on the element, not in its markup.
  const typed = page.querySelectorAll('input, textarea, select');
  copy.querySelectorAll('input, textarea, select').forEach((field, index) => {
    const from = typed[index];
    if (!from) return;
    field.value = from.value;
    field.checked = from.checked;
  });
  // A canvas comes across blank.
  const drawn = page.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((canvas, index) => {
    try {
      canvas.getContext('2d')?.drawImage(drawn[index], 0, 0);
    } catch {
      /* left blank */
    }
  });
  ghost.append(copy);
  page.parentNode.insertBefore(ghost, page);
  return ghost;
}

/**
 * Route change: the new page slides in over a still copy of the old one, so the two
 * dissolve into each other. Sideways between tabs, up into a deeper page, down on the
 * way back. Opacity and transform only; under reduced motion it is a plain fade (see
 * shell.css).
 *
 *   <PageTransition>{(location) => <Routes location={location}>…</Routes>}</PageTransition>
 *
 * The child renders the location it is handed, which lags the real one by a moment.
 * Only a change of pathname is a page change: query-string updates pass straight through.
 * Scroll goes to the top on a new page and back to where it was on back/forward.
 */
export default function PageTransition({ children }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const [held, setHeld] = useState(location);
  const [phase, setPhase] = useState('idle'); // 'idle' | 'out' | 'in'
  const [kind, setKind] = useState(null);
  const scrolls = useRef(new Map());
  const pendingScroll = useRef(null);
  const pageRef = useRef(null);
  const ghost = useRef({ node: null, timer: 0 });

  const dropGhost = () => {
    window.clearTimeout(ghost.current.timer);
    ghost.current.node?.remove();
    ghost.current = { node: null, timer: 0 };
  };
  useEffect(() => dropGhost, []);

  const samePage = held.pathname === location.pathname;
  // A page may replace its own entry (a filter, a month). Keep the held copy current,
  // so the page leaves showing what it showed and its scroll is filed under the live key.
  if (samePage && held !== location) setHeld(location);
  const shown = samePage ? location : held;
  const shownKey = useRef(shown.key);
  shownKey.current = shown.key;

  useEffect(() => {
    if (samePage) return undefined;
    scrolls.current.set(shownKey.current, window.scrollY);
    setPhase('out');
    // In a task of its own, so the tap is answered (the tab lights up) before the new page is built.
    const timer = window.setTimeout(() => {
      pendingScroll.current = navigationType === 'POP' ? scrolls.current.get(location.key) ?? 0 : 0;
      dropGhost();
      ghost.current = { node: leaveGhost(pageRef.current), timer: window.setTimeout(dropGhost, GHOST_MS) };
      setKind(transitionKind(held.pathname, location.pathname, navigationType));
      // Before the new page mounts, so it can ask how it was reached.
      noteArrival(navigationType);
      setHeld(location);
      setPhase('in');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [samePage, location, held.pathname, navigationType]);

  // Before the new page paints, so it never shows at the old page's scroll offset.
  useLayoutEffect(() => {
    if (pendingScroll.current == null) return undefined;
    const target = pendingScroll.current;
    pendingScroll.current = null;
    window.scrollTo(0, target);
    if (target === 0) return undefined;
    // Going back to a page that is still loading (a lazy chunk, its own data): the
    // document is too short to scroll that far yet, so keep trying for a moment,
    // and give up the instant the visitor scrolls for themselves.
    const deadline = performance.now() + RESTORE_MS;
    let frame = 0;
    const stop = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
    };
    const tick = () => {
      if (Math.abs(window.scrollY - target) < 2 || performance.now() > deadline) return stop();
      window.scrollTo(0, target);
      frame = requestAnimationFrame(tick);
      return undefined;
    };
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    frame = requestAnimationFrame(tick);
    return stop;
  }, [held]);

  return (
    <div
      ref={pageRef}
      className="cr-page"
      data-phase={phase === 'out' ? 'out' : undefined}
      data-in={phase === 'in' ? kind : undefined}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget) return;
        dropGhost();
        setPhase('idle');
      }}
    >
      {children(shown)}
    </div>
  );
}
