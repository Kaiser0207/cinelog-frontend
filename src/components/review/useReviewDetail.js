import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '../../api/client.js';

/**
 * One review from /api/reviews/:id, shared with the DVD case through the request cache.
 *
 *   const { status, data, error, retry } = useReviewDetail(43);
 *
 * status is 'loading' | 'ready' | 'error'; a missing or deleted review is an error
 * whose `error.status` is 404.
 */
export function useReviewDetail(id) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'loading', data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    setState((prev) => (prev.status === 'loading' ? prev : { status: 'loading', data: null, error: null }));
    apiGet(`/api/reviews/${id}`, { cache: true, signal: controller.signal })
      .then((data) => setState({ status: 'ready', data, error: null }))
      .catch((error) => {
        if (error?.name !== 'AbortError') setState({ status: 'error', data: null, error });
      });
    return () => controller.abort();
  }, [id, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { ...state, retry };
}
