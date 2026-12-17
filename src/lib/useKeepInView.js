import { useLayoutEffect, useRef } from 'react';

/**
 * For a row that scrolls sideways (the filter chips, the years): when the selected
 * item is outside the visible part, the row is scrolled just far enough to show it.
 * Only the row moves, never the page, and it jumps rather than animates.
 *
 *   const row = useKeepInView(selectedKey);
 *   <div ref={row}>… <button aria-pressed="true"> …</div>
 */
export function useKeepInView(selected, margin = 16) {
  const row = useRef(null);
  useLayoutEffect(() => {
    const box = row.current;
    const item = box?.querySelector('[aria-pressed="true"]');
    if (!box || !item) return;
    const outer = box.getBoundingClientRect();
    const inner = item.getBoundingClientRect();
    if (inner.left < outer.left + margin) box.scrollLeft -= outer.left + margin - inner.left;
    else if (inner.right > outer.right - margin) box.scrollLeft += inner.right - (outer.right - margin);
  }, [selected, margin]);
  return row;
}
