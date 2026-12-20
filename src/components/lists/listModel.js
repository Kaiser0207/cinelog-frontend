// Lists: a name, a line about it, and films in the owner's order. A film is a review from
// the library ({ review_id }), or one seen but never logged, as TMDB describes it
// ({ film } from the server; { tmdb_id, media_type, film } in the editor's draft).
// Pure helpers for the list pages and the editor.
import { displayTitle } from '../../lib/titles.js';

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 300;
export const NOTE_MAX = 200;
export const ITEMS_MAX = 200;
// On a list's page the first three are set large, as on home; the rest are slim rows.
export const BIG_FIRST = 3;

/**
 * A film that is not logged, shaped like a library item so the same blocks can show it:
 * its own string id (never a review's number) and `unlogged`, which says there is no
 * review, case or score to open.
 */
export function unloggedItem(film) {
  return { ...film, id: `tmdb-${film.media_type}-${film.tmdb_id}`, unlogged: true };
}

/** What tells one place in a draft from another, whichever kind of film it holds. */
export function entryKey(entry) {
  return entry.review_id != null ? `review-${entry.review_id}` : `tmdb-${entry.media_type}-${entry.tmdb_id}`;
}

/** The films of a list, in its order, each with the line written for it. Ones the library no longer has are left out. */
export function filmsOf(list, byId) {
  const films = [];
  for (const entry of list?.items || []) {
    const item = entry.film ? unloggedItem(entry.film) : byId?.get(entry.review_id);
    if (item) films.push({ item, note: entry.note || '' });
  }
  return films;
}

/**
 * The lists a film is in, each with its place there (1 for the first), counted the way
 * the list's own page numbers it: [{ list, at }], in the lists' order.
 */
export function listsHolding(lists, reviewId, byId) {
  return (lists || []).flatMap((list) => {
    const at = filmsOf(list, byId).findIndex(({ item }) => item.id === reviewId);
    return at < 0 ? [] : [{ list, at: at + 1 }];
  });
}

/** What the editor starts from. */
export function draftOf(list) {
  return {
    title: list?.title || '',
    description: list?.description || '',
    items: (list?.items || []).map((entry) => (entry.film
      ? { tmdb_id: entry.film.tmdb_id, media_type: entry.film.media_type, note: entry.note || '', film: entry.film }
      : { review_id: entry.review_id, note: entry.note || '' })),
  };
}

/** Move the film at `index` one place up (-1) or down (+1); out of range changes nothing. */
export function moved(items, index, step) {
  const to = index + step;
  if (index < 0 || index >= items.length || to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

export function removedAt(items, index) {
  return items.filter((_, at) => at !== index);
}

/** Add a film at the end; one already there, or one too many, changes nothing. */
export function appended(items, reviewId) {
  if (items.length >= ITEMS_MAX || items.some((entry) => entry.review_id === reviewId)) return items;
  return [...items, { review_id: reviewId, note: '' }];
}

/**
 * Add a film from a TMDB search (GET /api/movies/search) at the end, as one that is not
 * logged. What the editor shows of it until the save; the server reads the rest from TMDB.
 */
export function appendedFromTmdb(items, result) {
  const entry = { tmdb_id: result.tmdb_id, media_type: result.media_type === 'tv' ? 'tv' : 'movie', note: '' };
  if (items.length >= ITEMS_MAX || items.some((other) => entryKey(other) === entryKey(entry))) return items;
  const year = Number(String(result.release_date || '').slice(0, 4)) || null;
  const film = {
    tmdb_id: entry.tmdb_id,
    media_type: entry.media_type,
    title: result.title || result.original_title || '',
    original_title: result.original_title || null,
    poster_path: result.poster_path || null,
    release_year: year,
  };
  return [...items, { ...entry, film }];
}

export function withNote(items, index, note) {
  return items.map((entry, at) => (at === index ? { ...entry, note: String(note || '').slice(0, NOTE_MAX) } : entry));
}

/** Why the draft cannot be saved: 'title' when it has no name; '' when it can. */
export function draftProblem(draft) {
  return draft.title.trim() ? '' : 'title';
}

/** What is sent to the server. */
export function draftBody(draft) {
  return {
    title: draft.title.trim().slice(0, TITLE_MAX),
    description: draft.description.trim().slice(0, DESCRIPTION_MAX),
    items: draft.items.map((entry) => (entry.review_id != null
      ? { review_id: entry.review_id, note: entry.note.trim() }
      : { tmdb_id: entry.tmdb_id, media_type: entry.media_type, note: entry.note.trim() })),
    // This editor shows the films that are not logged, so it may save a list that has them.
    with_titles: true,
  };
}

/** Has the owner changed anything worth saving? */
export function isChanged(draft, list) {
  return JSON.stringify(draftBody(draft)) !== JSON.stringify(draftBody(draftOf(list)));
}

/** Library films to offer for a search in the editor: not yet in the list, title matches, a few at most. */
export function candidates(libraryItems, draftItems, query, lang, limit = 5) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return [];
  const taken = new Set(draftItems.filter((entry) => entry.review_id != null).map((entry) => entry.review_id));
  const found = [];
  for (const item of libraryItems || []) {
    if (taken.has(item.id)) continue;
    const titles = [displayTitle(item, lang), item.title, item.title_zh, item.title_en, item.original_title];
    if (titles.some((title) => String(title || '').toLowerCase().includes(needle))) found.push(item);
    if (found.length >= limit) break;
  }
  return found;
}

/**
 * TMDB's answers to offer under the library's: a few, none that is logged (that one is
 * offered from the library) and none the list already holds.
 */
export function tmdbCandidates(results, libraryItems, draftItems, limit = 5) {
  const media = (value) => (value === 'tv' ? 'tv' : 'movie');
  const logged = new Set((libraryItems || []).map((item) => `${media(item.media_type)}-${item.tmdb_id}`));
  const taken = new Set(draftItems.filter((entry) => entry.tmdb_id != null).map((entry) => `${entry.media_type}-${entry.tmdb_id}`));
  return (results || [])
    .filter((result) => result?.tmdb_id && !logged.has(`${media(result.media_type)}-${result.tmdb_id}`) && !taken.has(`${media(result.media_type)}-${result.tmdb_id}`))
    .slice(0, limit);
}
