// The stats page's arithmetic: which year is selected, and how tall or wide each bar
// is drawn. The numbers themselves come from /api/stats. No React here.

// The years that have a watch date, newest first.
export function yearsOf(items) {
  const years = new Set();
  for (const item of items || []) {
    for (const date of item.watch_dates || []) {
      const year = (date || '').slice(0, 4);
      if (/^\d{4}$/.test(year)) years.add(year);
    }
  }
  return [...years].sort().reverse();
}

// What the address says: 'all', or one of the years that has a record.
export function parseYear(value, years) {
  return (years || []).includes(value) ? value : 'all';
}

// The year whose review the entry card opens: the selected one, or the latest with a record.
export function entryYear(selected, years) {
  if (selected && selected !== 'all') return selected;
  return (years || [])[0] || '';
}

/**
 * Heights in px for a row of count bars. Each count is `unit` px tall while the tallest
 * fits under `max`; past that everything is scaled down so the tallest is exactly `max`.
 * A count of zero is 0 (the caller draws its baseline).
 */
export function barHeights(counts, { unit = 12, max = 120 } = {}) {
  const list = (counts || []).map((count) => Math.max(0, Number(count) || 0));
  const top = Math.max(0, ...list);
  const scale = top * unit > max ? max / top : unit;
  return list.map((count) => Math.round(count * scale * 10) / 10);
}

// A bar's length as a percentage of the longest one, never thinner than `min` when it has any.
export function barShare(count, top, min = 3) {
  const value = Math.max(0, Number(count) || 0);
  if (!value || !(top > 0)) return 0;
  return Math.max(min, Math.min(100, Math.round((value / top) * 1000) / 10));
}

/**
 * The height of one poster cell in the score spread. A column stacks one cell per film;
 * past `fit` films in the tallest column the cells get shorter, so the chart stays about
 * as tall, but never shorter than `min`.
 */
export function stackCell(tallest, { cell = 33, gap = 2, fit = 15, min = 8 } = {}) {
  const count = Math.max(0, Number(tallest) || 0);
  if (count <= fit) return cell;
  const room = fit * (cell + gap);
  return Math.max(min, Math.floor(room / count) - gap);
}

// '2026', 7 -> '/diary?ym=2026-07'
export function monthLink(year, month) {
  return `/diary?ym=${year}-${String(month).padStart(2, '0')}`;
}
