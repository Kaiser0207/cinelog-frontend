import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';

/**
 * A page's back button: one step back in history, or to `fallback` when the page was
 * opened directly (the router numbers its entries; 0 is the first).
 *
 *   const goBack = useGoBack('/');
 *
 * A second tap while the page is leaving is ignored, so it cannot go back twice. That
 * holds for the history entry the tap was made on and no longer: when the entry below is
 * the same page (two entries of one address), going back brings up this very page again,
 * and its button has to work.
 */
export function useGoBack(fallback) {
  const navigate = useNavigate();
  const { key } = useLocation();
  const leftFrom = useRef(null);
  return () => {
    if (leftFrom.current === key) return;
    leftFrom.current = key;
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(fallback);
  };
}
