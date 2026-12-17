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
 * The months the arrows stop at, oldest first: every month from the first record to
 * this month, the empty ones too, so a calendar month is never skipped. A record dated
 * after this month (there should be none) still gets its month.
 */
export function monthStops(watches, today) {
  const seen = new Set();
  for (const watch of watches || []) seen.add(watch.date.slice(0, 7));
  const thisMonth = parseYm((today || '').slice(0, 7));
  if (thisMonth) seen.add(thisMonth);
  const marks = [...seen].sort();
  if (!marks.length) return [];
  const last = thisMonth && thisMonth > marks[0] ? thisMonth : marks[0];
  const stops = [];
  let [year, month] = marks[0].split('-').map(Number);
  for (;;) {
    const ym = `${year}-${String(month).padStart(2, '0')}`;
    if (ym > last) break;
    stops.push(ym);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return [...new Set([...stops, ...marks])].sort();
}

/**
 * The last day of `ym` that is not in the future: the whole month for a past month,
 * today's date for this month, 0 for a month still to come. `length` is the number of
 * days in the month.
 */
export function lastPastDay(ym, today, length) {
  const thisMonth = (today || '').slice(0, 7);
  if (!parseYm(ym) || !DAY.test(today || '') || ym > thisMonth) return 0;
  return ym < thisMonth ? length : Math.min(length, Number(today.slice(8, 10)));
}

/**
 * One year of the month picker: twelve cells, each with its month, how many watches it
 * holds, and whether the arrows can reach it (`stops` is what monthStops() returned).
 *
 *   yearMonths(2026, stops, counted)  // [{ ym: '2026-01', month: 1, count: 0, open: true }, …]
 */
export function yearMonths(year, stops, counted) {
  const reach = new Set(stops || []);
  const counts = new Map();
  for (const watch of counted || []) {
    const ym = watch.date.slice(0, 7);
    counts.set(ym, (counts.get(ym) || 0) + 1);
  }
  return Array.from({ length: 12 }, (_, index) => {
    const ym = `${year}-${String(index + 1).padStart(2, '0')}`;
    return { ym, month: index + 1, count: counts.get(ym) || 0, open: reach.has(ym) };
  });
}

// The years the stops span, oldest first.
export function stopYears(stops) {
  const list = stops || [];
  if (!list.length) return [];
  const first = Number(list[0].slice(0, 4));
  const last = Number(list[list.length - 1].slice(0, 4));
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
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
 * `freeUpTo` lets a day without a record be opened too, up to that day of the month:
 * the owner opens an empty day to log something on it.
 */
export function pickDay(param, ym, days, freeUpTo = 0) {
  let wanted = 0;
  const text = String(param ?? '');
  if (DAY.test(text)) {
    if (text.slice(0, 7) === ym) wanted = Number(text.slice(8, 10));
  } else if (/^\d{1,2}$/.test(text)) {
    wanted = Number(text);
  }
  if (wanted && (days?.has(wanted) || wanted <= freeUpTo)) return wanted;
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
