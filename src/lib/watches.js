// What counts as one watch. A film: every day it was watched. A series: once for each
// season in each month, dated the last day that season was watched that month, so a
// season followed over ten evenings is one watch and not ten. The server counts the
// same way for /api/stats (services/stats.py), which keeps the home page, the diary's
// totals, the about page and the statistics in step.

const DAY = /^\d{4}-\d{2}-\d{2}/;

const validDays = (item) => (item?.watch_dates || []).filter((date) => typeof date === 'string' && DAY.test(date)).map((date) => date.slice(0, 10));

/**
 * The watches of one title as [{ date, season }], oldest first. `season` is undefined
 * for a film, a season number for a series, and null for series days that were kept
 * without episode numbers (those count together, once a month).
 */
export function countedWatches(item) {
  const days = validDays(item);
  if (item?.media_type !== 'tv') return days.map((date) => ({ date }));
  const seasonsOn = new Map();
  for (const run of item.episodes || []) {
    const date = (run?.date || '').slice(0, 10);
    if (!Number.isInteger(run?.season)) continue;
    if (!seasonsOn.has(date)) seasonsOn.set(date, new Set());
    seasonsOn.get(date).add(run.season);
  }
  const last = new Map();
  for (const date of days) {
    for (const season of seasonsOn.get(date) || [null]) {
      const key = `${date.slice(0, 7)}|${season}`;
      const kept = last.get(key);
      if (!kept || date > kept.date) last.set(key, { date, season });
    }
  }
  return [...last.values()].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return (a.season ?? -1) - (b.season ?? -1);
  });
}

/** A key for one counted watch, unique within the library. */
export function watchKey(item, watch) {
  const season = watch.season === undefined ? '' : `-s${watch.season ?? 'x'}`;
  return `${watch.date}-${item?.id}${season}`;
}
