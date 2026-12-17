import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useLanguage } from '../../i18n/index.jsx';
import { warmCase } from '../case/warmCase.js';
import Spine from '../shared/Spine.jsx';
import { evenRows } from './homeModel.js';
import { ignoreRepeat } from './ignoreRepeat.js';
import './Shelf.css';

// The most spines one row holds before the shelf starts another. Each row scrolls sideways.
export const SHELF_ROW_MAX = 60;

// One of the three faces the spines take turns with (see shared.css).
const SPINE_ITALIC = 'italic 400 17px "Instrument Serif"';

// Rows this close to the screen get their spines; the rest stay empty boxes of the same height.
const NEAR = '700px 0px';

// Kept for the visit, so coming back from a case finds the shelf as it was left:
// the rows already filled in, each scrolled to where it was.
const memory = { filled: 0, scroll: new Map() };

function ShelfRow({ items, index, total }) {
  const { t } = useLanguage();
  const ref = useRef(null);
  const [filled, setFilled] = useState(() => index < memory.filled || typeof IntersectionObserver !== 'function');

  useEffect(() => {
    const el = ref.current;
    if (filled || !el) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      memory.filled = Math.max(memory.filled, index + 1);
      setFilled(true);
    }, { rootMargin: NEAR });
    observer.observe(el);
    return () => observer.disconnect();
  }, [filled, index]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!filled || !el) return undefined;
    const left = memory.scroll.get(index);
    if (left) el.scrollLeft = left;
    return () => { memory.scroll.set(index, el.scrollLeft); };
  }, [filled, index]);

  return (
    <div ref={ref} className="sh-row" role="group" aria-label={total > 1 ? t('home.shelfRow', { n: index + 1, total }) : undefined}>
      {filled && items.map((item) => (
        <Spine
          key={item.id}
          item={item}
          as={Link}
          className="cr-press"
          to={`/case/${item.id}`}
          state={{ fromTap: true }}
          onPointerDown={() => warmCase(item)}
          onClick={ignoreRepeat}
        />
      ))}
    </div>
  );
}

/**
 * The DVD shelf: every film as a spine, in rows that each scroll sideways. A row only
 * builds its spines when it comes near the screen, so a shelf of hundreds costs the
 * first paint nothing.
 *
 *   <Shelf items={byRecent(items)} />
 */
export default function Shelf({ items, perRow = SHELF_ROW_MAX }) {
  const rows = useMemo(() => evenRows(items, perRow), [items, perRow]);

  // The italic face is used nowhere above the shelf. Fetching it while the page is idle
  // keeps its first use (a row filling in, or the spine of a case) from stalling a frame.
  useEffect(() => {
    const warm = () => { document.fonts?.load?.(SPINE_ITALIC).catch(() => {}); };
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = window.setTimeout(warm, 1200);
      return () => window.clearTimeout(timer);
    }
    const id = window.requestIdleCallback(warm, { timeout: 3000 });
    return () => window.cancelIdleCallback(id);
  }, []);
  return (
    <div className="sh">
      {rows.map((row, index) => <ShelfRow key={index} items={row} index={index} total={rows.length} />)}
    </div>
  );
}
