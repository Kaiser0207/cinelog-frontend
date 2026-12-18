import { useEffect, useState } from 'react';

/**
 * Read something when the page opens, and again when `key` changes.
 *
 *   const { status, data, error, retry, replace } = useLoad((signal) => readList(id, { signal }), id);
 *
 * `status` is 'loading' | 'ready' | 'error'. An answer for an older key is never shown.
 * With `held` (what an earlier read answered), the page shows that at once and catches
 * up when the new answer arrives; a failed catch-up leaves what is on screen.
 * `replace(data)` shows what a save answered, without reading again.
 */
export function useLoad(load, key, held) {
  const [state, setState] = useState(() => (held === undefined
    ? { key: null, attempt: 0, status: 'loading', data: null, error: null }
    : { key, attempt: 0, status: 'ready', data: held, error: null }));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => setState({ key, attempt, status: 'ready', data, error: null }))
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        // Something gone from the server must not stay on screen; a network hiccup may.
        setState((current) => (current.key === key && current.status === 'ready' && error?.status !== 404
          ? current
          : { key, attempt, status: 'error', data: null, error }));
      });
    return () => controller.abort();
    // `load` is a new function on every render; the key says when to read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  const mine = state.key === key && (state.attempt === attempt || state.status === 'ready');
  return {
    status: mine ? state.status : 'loading',
    data: mine ? state.data : null,
    error: mine ? state.error : null,
    retry: () => setAttempt((n) => n + 1),
    replace: (next) => setState({ key, attempt, status: 'ready', data: next, error: null }),
  };
}
