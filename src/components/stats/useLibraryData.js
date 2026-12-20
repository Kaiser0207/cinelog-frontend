import { useEffect, useRef, useState } from 'react';
import { apiGet, apiUrl } from '../../api/client.js';
import { useLibrary } from '../../api/library.jsx';

// Answers are kept for as long as the library they were worked out from is the current
// one. When the library reloads with new contents its `items` array is a new object, so
// everything here is dropped with the old one.
const answers = new WeakMap();

function answersFor(items) {
  if (!answers.has(items)) answers.set(items, new Map());
  return answers.get(items);
}

// Questions on their way, so the page that asks one already being asked waits for
// that answer instead of sending the question again.
const asking = new Map();

function ask(items, key) {
  if (asking.has(key)) return asking.get(key);
  const pending = apiGet(key).then((data) => {
    answersFor(items).set(key, data ?? null);
    return data;
  });
  asking.set(key, pending);
  pending.catch(() => {}).finally(() => asking.delete(key));
  return pending;
}

/**
 * Ask ahead of time, quietly: the page that needs the answer later finds it waiting.
 * Settles once the answer is in, or could not be had.
 */
export function warmLibraryData(items, path, params) {
  const key = apiUrl(path, params);
  if (answersFor(items).has(key)) return Promise.resolve();
  return ask(items, key).then(() => {}, () => {});
}

/**
 * A public GET whose answer is derived from the library (/api/stats, /api/stats/wrap).
 *
 *   const { status, data, fresh, error, retry } = useLibraryData('/api/stats', { year });
 *   status: 'idle' (no path) | 'loading' | 'ready' | 'error'
 *
 * Coming back to a page that has already asked finds the answer at once, so the page
 * is its full height before the scroll position is restored. While a different question
 * is loading, `data` still holds the last answer (`fresh` is false) so the screen does
 * not empty out. A request whose question has changed is aborted.
 */
export function useLibraryData(path, params) {
  const { items } = useLibrary();
  const key = path ? apiUrl(path, params) : '';
  const [state, setState] = useState({ key: '', status: 'idle', error: null });
  const [attempt, setAttempt] = useState(0);
  const last = useRef(null);
  const known = key ? answersFor(items).get(key) : undefined;
  if (known !== undefined) last.current = known;

  useEffect(() => {
    if (!key || answersFor(items).has(key)) return undefined;
    // The request is shared with anyone else asking the same thing (see warmLibraryData),
    // so leaving the page does not abort it; this page just stops listening.
    let listening = true;
    setState({ key, status: 'loading', error: null });
    ask(items, key)
      .then(() => { if (listening) setState({ key, status: 'ready', error: null }); })
      .catch((error) => { if (listening) setState({ key, status: 'error', error }); });
    return () => { listening = false; };
  }, [key, items, attempt]);

  const retry = () => setAttempt((n) => n + 1);

  if (!key) return { status: 'idle', data: null, fresh: false, error: null, retry };
  if (known !== undefined) return { status: 'ready', data: known, fresh: true, error: null, retry };
  const mine = state.key === key;
  return {
    status: mine && state.status === 'error' ? 'error' : 'loading',
    data: last.current,
    fresh: false,
    error: mine ? state.error : null,
    retry,
  };
}
