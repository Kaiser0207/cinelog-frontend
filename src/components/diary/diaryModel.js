import { countedWatches, watchKey } from '../../lib/watches.js';

// The diary's arithmetic over the library: every watch as a row, which months can be
// stepped to, how a month lays out on a Monday-first grid, which day is open. No React.

export const VIEWS = ['cal', 'gal', 'list'];

export function parseView(value) {
  return VIEWS.includes(value) ? value : 'cal';
}

const DAY = /^\d{4}-\d{2}-\d{2}/;
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// '2026-07' when it is a real month, otherwise ''.
export function parseYm(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(value || '');
  if (!match) return '';
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? value : '';
}

/**
 * Every watch in the library as { date, item, nth, key }, newest first. `nth` says
 * which viewing of that film it was (1 for the first). A film without a watch date
 * has no row; the same day logged twice counts once.
 */
export function allWatches(items) {
  const rows = [];
  for (const item of items || []) {
    const dates = [...new Set((item.watch_dates || []).filter((date) => DAY.test(date || '')).map((date) => date.slice(0, 10)))].sort();
    dates.forEach((date, index) => {
      rows.push({ date, item, nth: index + 1, key: `${date}-${item.id}` });
    });
  }
  return rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.item.id ?? 0) - (a.item.id ?? 0);
  });
}

/**
 * The watches that are counted, as { date, item, season, key }, newest first: the same
 * rows as allWatches for films, but a series once for each season, on its last day
 * (lib/watches.js). The poster wall and the month totals use these; the calendar and
 * the timeline keep every day.
 */
export function countedRows(items) {
  const rows = [];
  for (const item of items || []) {
    const seen = new Set();
    for (const watch of countedWatches(item)) {
      const key = watchKey(item, watch);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ date: watch.date, item, season: watch.season, key });
    }
  }
  return rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.item.id ?? 0) - (a.item.id ?? 0);
  });
}

// [{ ym, watches }] newest month first; each month keeps the newest-first order.
export function groupByMonth(watches) {
  const months = [];
  let current = null;
  for (const watch of watches || []) {
    const ym = watch.date.slice(0, 7);
    if (!current || current.ym !== ym) {
      current = { ym, watches: [] };
      months.push(current);
    }
    current.watches.push(watch);
  }
  return months;
}

/**
 * The months the arrows stop at, oldest first: every month that has a record, plus
 * this month, so the calendar can always come back to today even when it is empty.
 */
export function monthStops(watches, today) {
  const stops = new Set();
  for (const watch of watches || []) stops.add(watch.date.slice(0, 7));
  const thisMonth = parseYm((today || '').slice(0, 7));
  if (thisMonth) stops.add(thisMonth);
  return [...stops].sort();
}

// The nearest stop before (-1) or after (+1) `ym`; '' when there is none that way.
export function stepMonth(stops, ym, direction) {
  const list = stops || [];
  if (direction < 0) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i] < ym) return list[i];
    }
    return '';
  }
  return list.find((stop) => stop > ym) || '';
}

// How a month sits on a Monday-first grid: empty cells before the 1st, and its length.
export function monthGrid(ym) {
  const match = /^(\d{4})-(\d{2})$/.exec(parseYm(ym));
  if (!match) return { lead: 0, days: 0 };
  const year = Number(match[1]);
  const month = Number(match[2]);
  // UTC on both sides, so the device's time zone cannot move the weekday.
  const weekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return { lead: (weekday + 6) % 7, days: new Date(Date.UTC(year, month, 0)).getUTCDate() };
}

// Map of day number -> that day's watches, for one month.
export function watchesByDay(watches, ym) {
  const days = new Map();
  for (const watch of watches || []) {
    if (watch.date.slice(0, 7) !== ym) continue;
    const day = Number(watch.date.slice(8, 10));
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(watch);
  }
  return days;
}

/**
 * Which day of the month is open. `param` is what the address says: a whole date
 * ('2026-07-12') or just the day ('12'). A day outside the month, or one with no
 * record, gives way to the month's latest day that has one; 0 when the month is empty.
 */
export function pickDay(param, ym, days) {
  let wanted = 0;
  const text = String(param ?? '');
  if (DAY.test(text)) {
    if (text.slice(0, 7) === ym) wanted = Number(text.slice(8, 10));
  } else if (/^\d{1,2}$/.test(text)) {
    wanted = Number(text);
  }
  if (wanted && days?.has(wanted)) return wanted;
  let latest = 0;
  for (const day of days?.keys() || []) {
    if (day > latest) latest = day;
  }
  return latest;
}

// '2026-07' -> { year: 2026, month: 7, monthName: 'July' }, the pieces the labels are built from.
export function monthParts(ym) {
  const match = /^(\d{4})-(\d{2})$/.exec(parseYm(ym));
  if (!match) return { year: 0, month: 0, monthName: '' };
  const year = Number(match[1]);
  const month = Number(match[2]);
  return { year, month, monthName: MONTH_NAMES[month - 1] };
}

// 'YYYY-MM' + day number -> 'YYYY-MM-DD'
export function dayKey(ym, day) {
  return `${ym}-${String(day).padStart(2, '0')}`;
}

// '2026-10-08' -> '2026.10.08'
export function dotted(date) {
  return (date || '').slice(0, 10).replaceAll('-', '.');
}
