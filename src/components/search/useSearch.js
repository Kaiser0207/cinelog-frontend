import { useCallback, useEffect, useRef, useState } from 'react';
import { apiGet } from '../../api/client.js';

const TYPING_PAUSE_MS = 300;
const SENTENCE_TIMEOUT_MS = 25000;
// The server takes 2 to 200 characters, and counts an emoji as one.
const MIN_CHARS = 2;
const MAX_CHARS = 200;
const charCount = (text) => Array.from(text).length;

// Answers already fetched in this visit, so backspacing does not ask again.
const answered = new Map();
const KEEP = 40;

function remember(query, results) {
  answered.set(query, results);
  if (answered.size > KEEP) answered.delete(answered.keys().next().value);
}

/**
 * The server's match on review text and synopsis for what is being typed. It waits
 * for a pause in the typing, and a request whose query has since changed is aborted,
 * so an old answer can never land on top of a newer one.
 *
 *   const { status, query, results, retry } = useContentSearch(query);
 *   status: 'idle' (too short to ask) | 'loading' | 'ready' | 'error'
 *   `query` says which text the state belongs to; compare it before using `results`.
 */
export function useContentSearch(query) {
  const needle = (query || '').slice(0, MAX_CHARS);
  const [state, setState] = useState({ status: 'idle', query: '', results: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (charCount(needle) < MIN_CHARS) {
      setState({ status: 'idle', query: needle, results: null });
      return undefined;
    }
    if (answered.has(needle)) {
      setState({ status: 'ready', query: needle, results: answered.get(needle) });
      return undefined;
    }
    setState({ status: 'loading', query: needle, results: null });
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiGet('/api/search', { params: { q: needle }, signal: controller.signal })
        .then((data) => {
          const results = Array.isArray(data?.results) ? data.results : [];
          remember(needle, results);
          setState({ status: 'ready', query: needle, results });
        })
        .catch((error) => {
          if (error?.name === 'AbortError') return;
          setState({ status: 'error', query: needle, results: null });
        });
    }, TYPING_PAUSE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [needle, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}

/**
 * Search by a sentence: the existing semantic search, asked only when the visitor
 * submits (it is rate limited and slow, so never per keystroke).
 *
 *   const { status, query, results, reason, run, reset } = useSentenceSearch();
 *   status: 'idle' | 'loading' | 'ready' | 'error'
 *   reason (on error): 'short' | 'busy' | 'slow' | 'down'
 *
 * A new run aborts the one before it. A request that gets no answer in 25 seconds is
 * given up on, so the screen never waits forever.
 */
export function useSentenceSearch() {
  const [state, setState] = useState({ status: 'idle', query: '', results: null, reason: '' });
  const current = useRef(null);

  const stop = useCallback(() => {
    if (!current.current) return;
    window.clearTimeout(current.current.timer);
    current.current.controller.abort();
    current.current = null;
  }, []);

  const run = useCallback((text) => {
    const query = (text || '').trim().slice(0, MAX_CHARS);
    stop();
    if (charCount(query) < MIN_CHARS) {
      setState({ status: 'error', query, results: null, reason: 'short' });
      return;
    }
    const controller = new AbortController();
    const job = { controller, timer: 0, timedOut: false };
    job.timer = window.setTimeout(() => {
      job.timedOut = true;
      controller.abort();
    }, SENTENCE_TIMEOUT_MS);
    current.current = job;
    setState({ status: 'loading', query, results: null, reason: '' });
    apiGet('/api/reviews/search', { params: { q: query, mode: 'ai', limit: 30 }, signal: controller.signal })
      .then((data) => {
        if (current.current !== job) return;
        setState({ status: 'ready', query, results: Array.isArray(data?.results) ? data.results : [], reason: '' });
      })
      .catch((error) => {
        if (current.current !== job) return;
        if (error?.name === 'AbortError' && !job.timedOut) return;
        // The length was checked above, so a 422 here is the server declining the feature.
        const reason = job.timedOut ? 'slow' : error?.status === 429 ? 'busy' : 'down';
        setState({ status: 'error', query, results: null, reason });
      })
      .finally(() => {
        window.clearTimeout(job.timer);
        if (current.current === job) current.current = null;
      });
  }, [stop]);

  const reset = useCallback(() => {
    stop();
    setState({ status: 'idle', query: '', results: null, reason: '' });
  }, [stop]);

  useEffect(() => stop, [stop]);

  return { ...state, run, reset };
}
