import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiGet } from './client.js';
import { onInvalidate } from '../utils/apiCache.js';
import { taipeiToday } from '../lib/dates.js';

const LibraryContext = createContext(null);

// Coming back to the tab re-reads the library, but not more often than this.
const FOREGROUND_GAP_MS = 60 * 1000;

/**
 * The one copy of /api/library the whole site shares. It is fetched once; after that
 * `reload()` refreshes it in place. A refresh never drops back to 'loading' and never
 * replaces good data with an error, so a page on screen does not flicker or empty out.
 */
export function LibraryProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', items: [], today: taipeiToday(), error: null });
  const lastBody = useRef('');
  const lastLoadedAt = useRef(0);
  const inFlight = useRef(null);

  const reload = useCallback(() => {
    if (inFlight.current) return inFlight.current;
    const run = apiGet('/api/library')
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        const body = JSON.stringify(data);
        lastLoadedAt.current = Date.now();
        // An unchanged answer keeps the same `items` array, so no page re-renders for nothing.
        if (body === lastBody.current) {
          setState((prev) => (prev.status === 'ready' ? prev : { ...prev, status: 'ready', error: null }));
          return;
        }
        lastBody.current = body;
        setState({ status: 'ready', items, today: data?.today || taipeiToday(), error: null });
      })
      .catch((error) => {
        setState((prev) => (prev.status === 'ready' ? prev : { ...prev, status: 'error', error }));
      })
      .finally(() => {
        inFlight.current = null;
      });
    inFlight.current = run;
    return run;
  }, []);

  // Shown by <LoadError onRetry>: back to the loading screen, then try again.
  const retry = useCallback(() => {
    setState((prev) => (prev.status === 'ready' ? prev : { ...prev, status: 'loading', error: null }));
    return reload();
  }, [reload]);

  useEffect(() => {
    reload();
    // Any write that clears the request cache (apiSend does) also refreshes the library.
    const stop = onInvalidate(() => { reload(); });
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastLoadedAt.current > FOREGROUND_GAP_MS) reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload]);

  const value = useMemo(() => ({
    status: state.status,
    items: state.items,
    byId: new Map(state.items.map((item) => [item.id, item])),
    today: state.today,
    error: state.error,
    reload,
    retry,
  }), [state, reload, retry]);

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const context = useContext(LibraryContext);
  if (!context) throw new Error('useLibrary must be used within a LibraryProvider');
  return context;
}
