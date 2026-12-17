import { apiGet } from '../../api/client.js';
import { tmdb } from '../../lib/img.js';

const warmed = new Set();

/**
 * Call when a finger lands on something that leads to a film's case. The front poster
 * and the review are fetched during the tap and the page change, so the case arrives
 * with its picture instead of having it pop in halfway through the slide. Costs nothing
 * for films nobody touches; each film is only warmed once.
 */
export function warmCase(item) {
  if (!item || warmed.has(item.id) || typeof Image !== 'function') return;
  warmed.add(item.id);
  const poster = tmdb(item.poster_path, 500);
  if (poster) {
    const image = new Image();
    image.decoding = 'async';
    image.src = poster;
  }
  apiGet(`/api/reviews/${item.id}`, { cache: true }).catch(() => {});
}
