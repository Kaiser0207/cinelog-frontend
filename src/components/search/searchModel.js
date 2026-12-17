// The search page's arithmetic over the library: the filter chips, the instant match
// on what the library already holds, and how the server's text matches are folded in.
// No React here.
import { genreName } from '../../lib/genres.js';

export const VIEWS = ['wall', 'list'];

export function parseView(value) {
  return VIEWS.includes(value) ? value : 'wall';
}

const FIXED = ['all', 'ten', 'top', 're', 'featured', 'movie', 'tv', 'anime'];
const YEAR_KEY = /^y(\d{4})$/;

// 'movie' | 'tv' | 'anime': the three kinds the chips and labels tell apart.
export function mediaKind(item) {
  if (item?.is_anime) return 'anime';
  return item?.media_type === 'tv' ? 'tv' : 'movie';
}
// What can be typed to find a kind, in either language. Films are the default and
// get no words: "movie" is too often part of a title.
const KIND_WORDS = { movie: '', tv: '影集 series', anime: '動畫 anime' };

const watchYears = (item) => (item?.watch_dates || []).map((date) => (date || '').slice(0, 4)).filter((year) => /^\d{4}$/.test(year));

/**
 * The chips, in the order they are shown: the fixed ones, then one per year that has
 * a watch date ('y2026'), newest first.
 */
export function filterKeys(items) {
  const years = new Set();
  for (const item of items || []) {
    for (const year of watchYears(item)) years.add(year);
  }
  return [...FIXED, ...[...years].sort().reverse().map((year) => `y${year}`)];
}

// What the address says, or 'all' when that chip does not exist.
export function parseFilter(value, keys) {
  return (keys || FIXED).includes(value) ? value : 'all';
}

// The year a 'y2026' chip stands for; '' for any other chip.
export function filterYear(key) {
  return YEAR_KEY.exec(key || '')?.[1] || '';
}

export function matchesFilter(item, key) {
  const score = item?.total_score;
  switch (key) {
    case 'all': return true;
    case 'ten': return score === 10;
    case 'top': return typeof score === 'number' && score >= 9;
    // A series watched over several days was seen once, not rewatched.
    case 're': return item?.media_type !== 'tv' && new Set(item?.watch_dates || []).size > 1;
    case 'featured': return Boolean(item?.is_featured);
    case 'movie':
    case 'tv':
    case 'anime': return mediaKind(item) === key;
    default: {
      const year = filterYear(key);
      return year ? watchYears(item).includes(year) : true;
    }
  }
}

// Lower case, outer spaces dropped, inner runs of whitespace squeezed to one space.
export function normalizeQuery(text) {
  return (text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

// Everything the library knows about a film that can be typed: its titles, year, kind,
// genres in both languages, directors and cast.
export function haystack(item) {
  if (!item) return '';
  const genres = (item.genres || []).flatMap((name) => [name, genreName(name, 'en')]);
  return [
    item.title, item.title_zh, item.title_en, item.original_title, item.release_year,
    KIND_WORDS[mediaKind(item)], ...genres, ...(item.directors || []), ...(item.cast || []),
  ].filter(Boolean).join('\n').toLowerCase();
}

// The films whose own data contains every word of the query. An empty query matches all.
export function localSearch(items, query) {
  const words = normalizeQuery(query).split(' ').filter(Boolean);
  if (!words.length) return [...(items || [])];
  return (items || []).filter((item) => {
    const text = haystack(item);
    return words.every((word) => text.includes(word));
  });
}

/**
 * Fold the server's answer into the instant one.
 *   local   films matched in the library, already in display order
 *   remote  /api/search results: [{ id, fields, snippet }] (or null while it is not in)
 *   byId    Map of every film that may be shown (after the chip filter)
 * Returns:
 *   films     the local matches, then server matches that carry no excerpt (a name the
 *             library's short cast list leaves out), in the server's order
 *   mentions  server matches not among `films` that come with an excerpt of the review
 *             or synopsis: [{ item, snippet, field }]
 *   snippets  Map id -> { snippet, field } for the films that have an excerpt
 */
export function mergeResults(local, remote, byId) {
  const films = [...(local || [])];
  const seen = new Set(films.map((item) => item.id));
  const mentions = [];
  const snippets = new Map();
  for (const result of remote || []) {
    const item = byId?.get(result?.id);
    if (!item) continue;
    const fields = Array.isArray(result.fields) ? result.fields : [];
    const field = fields.includes('review') ? 'review' : fields.includes('overview') ? 'overview' : '';
    const snippet = typeof result.snippet === 'string' ? result.snippet.trim() : '';
    if (snippet) snippets.set(item.id, { snippet, field });
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    if (snippet) mentions.push({ item, snippet, field });
    else films.push(item);
  }
  return { films, mentions, snippets };
}

// Cut an excerpt into [{ text, hit }] so the typed words can be marked. Case is ignored.
export function snippetParts(snippet, query) {
  const text = snippet || '';
  const needle = normalizeQuery(query);
  if (!text) return [];
  if (!needle) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const parts = [];
  let at = 0;
  for (;;) {
    const found = lower.indexOf(needle, at);
    if (found < 0) break;
    if (found > at) parts.push({ text: text.slice(at, found), hit: false });
    parts.push({ text: text.slice(found, found + needle.length), hit: true });
    at = found + needle.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), hit: false });
  return parts;
}

// The ids an AI search answered with, as library films in the same order, each once.
export function pickByIds(results, byId) {
  const films = [];
  const seen = new Set();
  for (const result of results || []) {
    const id = typeof result === 'number' ? result : result?.id;
    const item = byId?.get(id);
    if (!item || seen.has(id)) continue;
    seen.add(id);
    films.push(item);
  }
  return films;
}
