import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiGet } from './client.js';
import { onInvalidate } from '../utils/apiCache.js';
import { taipeiToday } from '../lib/dates.js';
import { keepLibrary, readKeptLibrary } from './libraryCache.js';

const LibraryContext = createContext(null);

// Coming back to the tab re-reads the library, but not more often than this.
const FOREGROUND_GAP_MS = 60 * 1000;

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The one copy of /api/library the whole site shares. It is fetched once; after that
 * `reload()` refreshes it in place. A refresh never drops back to 'loading' and never
 * replaces good data with an error, so a page on screen does not flicker or empty out.
 *
 * A returning visitor starts on the answer kept from last time, so the first screen is
 * there before the server has said anything; the fresh answer then replaces it in place.
 * Today's date is never taken from the kept answer.
 */
export function LibraryProvider({ children }) {
  const [kept] = useState(() => readKeptLibrary(storage()));
  const [state, setState] = useState(() => (kept
    ? { status: 'ready', items: kept.data.items, today: taipeiToday(), error: null }
    : { status: 'loading', items: [], today: taipeiToday(), error: null }));
  const lastBody = useRef(kept ? kept.body : '');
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
        keepLibrary(storage(), body);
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
