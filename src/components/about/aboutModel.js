// The three numbers on the about page, counted from the library.
import { countedWatches } from '../../lib/watches.js';

/**
 * @returns {{ films: number, watches: number, since: string }} `since` is the year of the
 *   earliest dated watch, '' when nothing is dated.
 */
export function siteNumbers(items) {
  let watches = 0;
  let earliest = '';
  for (const item of items || []) {
    // A series counts once per season per month, as it does in the statistics.
    for (const { date } of countedWatches(item)) {
      watches += 1;
      if (!earliest || date < earliest) earliest = date;
    }
  }
  return { films: (items || []).length, watches, since: earliest.slice(0, 4) };
}
