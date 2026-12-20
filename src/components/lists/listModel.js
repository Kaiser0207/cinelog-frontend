// Lists: a name, a line about it, and films from the library in the owner's order.
// Pure helpers for the list pages and the editor.
import { displayTitle } from '../../lib/titles.js';

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 300;
export const NOTE_MAX = 200;
export const ITEMS_MAX = 200;
// On a list's page the first three are set large, as on home; the rest are slim rows.
export const BIG_FIRST = 3;

/** The films of a list, in its order, each with the line written for it. Ones the library no longer has are left out. */
export function filmsOf(list, byId) {
  const films = [];
  for (const entry of list?.items || []) {
    const item = byId?.get(entry.review_id);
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
    items: (list?.items || []).map((entry) => ({ review_id: entry.review_id, note: entry.note || '' })),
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
    items: draft.items.map((entry) => ({ review_id: entry.review_id, note: entry.note.trim() })),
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
  const taken = new Set(draftItems.map((entry) => entry.review_id));
  const found = [];
  for (const item of libraryItems || []) {
    if (taken.has(item.id)) continue;
    const titles = [displayTitle(item, lang), item.title, item.title_zh, item.title_en, item.original_title];
    if (titles.some((title) => String(title || '').toLowerCase().includes(needle))) found.push(item);
    if (found.length >= limit) break;
  }
  return found;
}
