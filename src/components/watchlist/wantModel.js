// The watchlist: films the owner means to see. Pure helpers for the pages that show it.
import { displayTitle } from '../../lib/titles.js';

const key = (film) => `${film?.media_type === 'tv' ? 'tv' : 'movie'}:${film?.tmdb_id}`;

/** Is this film (from the catalogue search, the library, anywhere) already waiting? */
export function isWanted(items, film) {
  if (!film?.tmdb_id) return false;
  return (items || []).some((entry) => key(entry) === key(film));
}

/** The list after a film was added or its note changed: the saved one first, once. */
export function withSaved(items, saved) {
  if (!saved?.id) return items || [];
  const rest = (items || []).filter((entry) => entry.id !== saved.id);
  const at = (items || []).findIndex((entry) => entry.id === saved.id);
  if (at < 0) return [saved, ...rest];
  return [...rest.slice(0, at), saved, ...rest.slice(at)];
}

export function without(items, id) {
  return (items || []).filter((entry) => entry.id !== id);
}

/** What the search box narrows the watchlist by: any of the film's titles, any case. */
export function searchWant(items, query) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return items || [];
  return (items || []).filter((entry) => [entry.title, entry.title_zh, entry.title_en, entry.original_title]
    .some((title) => String(title || '').toLowerCase().includes(needle)));
}

/**
 * Who a film came from, for the small label: a named visitor, a visitor who gave no
 * name (or was never told the name would show), or nobody: the owner's own pick.
 *   { kind: 'name', name: '阿哲' } | { kind: 'visitor' } | null
 */
export function wantSource(entry) {
  if (!entry?.from_suggestion) return null;
  const name = String(entry.from_name || '').trim();
  return name ? { kind: 'name', name } : { kind: 'visitor' };
}

/** The film in the shape the quick log's card takes. */
export function wantAsFilm(entry, lang) {
  return {
    tmdb_id: entry.tmdb_id,
    media_type: entry.media_type === 'tv' ? 'tv' : 'movie',
    title: displayTitle(entry, lang),
    poster_path: entry.poster_path || null,
    release_date: entry.release_year ? `${entry.release_year}-01-01` : '',
  };
}

/** Where "watched it, log it" leads. */
export function wantLogLink(entry) {
  const params = new URLSearchParams();
  params.set('tmdb', String(entry.tmdb_id));
  params.set('type', entry.media_type === 'tv' ? 'tv' : 'movie');
  if (entry.title) params.set('q', entry.title);
  return `/add?${params}`;
}

export const NOTE_MAX = 300;
