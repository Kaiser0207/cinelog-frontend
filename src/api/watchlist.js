import { useEffect, useSyncExternalStore } from 'react';
import { apiGet, apiSend } from './client.js';
import { withSaved, without } from '../components/watchlist/wantModel.js';

// The watchlist, read once a visit and shared by every page that shows it: the search
// chip, the strip on home, the row on the quick log. A change made on one of them is
// on the others at once.

const EMPTY = [];
let items = null; // null until the first answer
let pending = null;
let turn = 0;
const listeners = new Set();

function publish(next) {
  items = next;
  for (const listener of listeners) listener();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Read it. Two callers at once share one request. */
export function readWatchlist() {
  if (!pending) {
    const mine = ++turn;
    pending = apiGet('/api/watchlist')
      .then((data) => {
        const next = Array.isArray(data?.items) ? data.items : [];
        // An answer that a later read has overtaken is not published.
        if (mine === turn) publish(next);
        return next;
      })
      .finally(() => { if (mine === turn) pending = null; });
  }
  return pending;
}

/** Something elsewhere changed it (a film was logged, a suggestion adopted): read again. */
export function refreshWatchlist() {
  pending = null;
  return readWatchlist().catch(() => {});
}

export function useWatchlist() {
  const list = useSyncExternalStore(subscribe, () => items || EMPTY, () => EMPTY);
  useEffect(() => {
    if (items === null) readWatchlist().catch(() => {});
  }, []);
  return list;
}

// The owner's changes. None of them touches the library, so its cache is left alone.
const QUIET = { invalidate: false };

export async function addToWatchlist(film, note) {
  const saved = await apiSend('POST', '/api/watchlist', {
    tmdb_id: film.tmdb_id,
    media_type: film.media_type === 'tv' ? 'tv' : 'movie',
    ...(note ? { note } : {}),
  }, QUIET);
  publish(withSaved(items, saved));
  return saved;
}

export async function saveWatchNote(id, note) {
  const saved = await apiSend('PATCH', `/api/watchlist/${id}`, { note: note || null }, QUIET);
  publish(withSaved(items, saved));
  return saved;
}

export async function removeFromWatchlist(id) {
  await apiSend('DELETE', `/api/watchlist/${id}`, undefined, QUIET);
  publish(without(items, id));
}
