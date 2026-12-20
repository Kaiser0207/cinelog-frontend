import { countedWatches, watchKey } from '../../lib/watches.js';

// The home page's arithmetic over the library: which films were watched last, which
// month the diary block shows, and how the shelf is cut into rows. No React here.

// The most recent watch date; '' for a film that has none.
export function lastWatch(item) {
  let latest = '';
  for (const date of item?.watch_dates || []) {
    if (date > latest) latest = date;
  }
  return latest;
}

// Newest watch first. Films that were never dated go last, newest entry first.
export function byRecent(items) {
  return [...(items || [])].sort((a, b) => {
    const x = lastWatch(a);
    const y = lastWatch(b);
    if (x !== y) return x < y ? 1 : -1;
    return (b.id ?? 0) - (a.id ?? 0);
  });
}

// The titles marked as featured, most recently watched first.
export function featuredFilms(items) {
  return byRecent(items).filter((item) => item?.is_featured && lastWatch(item));
}

// What the top of home lists: 'recent' unless the address asks for 'featured' or
// 'lists' and there is something of that kind to show.
export function parseShow(value, { featured = true, lists = false } = {}) {
  if (value === 'featured' && featured) return 'featured';
  if (value === 'lists' && lists) return 'lists';
  return 'recent';
}

// The last `count` films watched. A film without a watch date is never one of them.
export function recentFilms(items, count = 3) {
  return byRecent(items).filter((item) => lastWatch(item)).slice(0, count);
}

// 'YYYY-MM' -> every watch in that month as { date, item, key }, oldest first. A film
// watched on two days is there twice; two films on one day are both there. A series is
// there once for each season whose last day falls in that month (lib/watches.js).
export function watchesInMonth(items, ym) {
  const found = [];
  if (!ym) return found;
  for (const item of items || []) {
    const seen = new Set();
    for (const watch of countedWatches(item)) {
      const key = watchKey(item, watch);
      if (watch.date.slice(0, 7) !== ym || seen.has(key)) continue;
      seen.add(key);
      found.push({ date: watch.date, item, key });
    }
  }
  return found.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return (a.item.id ?? 0) - (b.item.id ?? 0);
  });
}

/**
 * Which month the home page shows: this month when something was watched in it,
 * otherwise the latest month that has a record (not after this month, unless every
 * record is). `current` says whether that is this month. With no dated film at all it
 * is this month, empty.
 */
export function pickMonth(items, today) {
  const thisMonth = (today || '').slice(0, 7);
  const months = new Set();
  for (const item of items || []) {
    for (const date of item.watch_dates || []) months.add(date.slice(0, 7));
  }
  if (!months.size || months.has(thisMonth)) return { ym: thisMonth, current: true, empty: !months.size };
  const sorted = [...months].sort();
  const past = sorted.filter((ym) => ym < thisMonth);
  return { ym: past.length ? past[past.length - 1] : sorted[sorted.length - 1], current: false, empty: false };
}

// Cut a list into the fewest rows of at most `max`, as even as they can be:
// 61 with max 60 -> 31, 30 rather than 60, 1.
export function evenRows(list, max) {
  const all = list || [];
  if (!all.length) return [];
  const limit = Math.max(1, Math.floor(max) || 1);
  const rowCount = Math.ceil(all.length / limit);
  const base = Math.floor(all.length / rowCount);
  let extra = all.length % rowCount;
  const rows = [];
  let at = 0;
  for (let i = 0; i < rowCount; i += 1) {
    const size = base + (extra > 0 ? 1 : 0);
    extra -= 1;
    rows.push(all.slice(at, at + size));
    at += size;
  }
  return rows;
}
