// The three numbers on the about page, counted from the library.

/**
 * @returns {{ films: number, watches: number, since: string }} `since` is the year of the
 *   earliest dated watch, '' when nothing is dated.
 */
export function siteNumbers(items) {
  let watches = 0;
  let earliest = '';
  for (const item of items || []) {
    for (const date of item.watch_dates || []) {
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(date)) continue;
      watches += 1;
      if (!earliest || date < earliest) earliest = date;
    }
  }
  return { films: (items || []).length, watches, since: earliest.slice(0, 4) };
}
