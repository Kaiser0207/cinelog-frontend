// Counting visits with the host's own page-view counter (Vercel Web Analytics): no
// cookie, nothing that follows a person from one visit to the next. The numbers are
// read in the host's dashboard; the site itself shows nothing of it.

const LIVE_HOSTS = new Set(['cinerooms.vercel.app']);

/**
 * Whether this visit is counted: only on the live address, and not when the owner is
 * signed in on this device (the owner's own reading would drown the visitors').
 */
export function countsVisit(hostname, signedIn) {
  return LIVE_HOSTS.has(String(hostname || '').toLowerCase()) && !signedIn;
}

/**
 * Start counting. The counter script is served by the host from this site's own
 * address once the feature is switched on there; until then the request finds nothing
 * and the page carries on.
 */
export function startCounting(doc = document) {
  if (doc.querySelector('script[data-visits]')) return;
  // The script reads its queue from here; page changes inside the site are picked up by it.
  window.va = window.va || function va(...args) { (window.vaq = window.vaq || []).push(args); };
  const script = doc.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  script.dataset.visits = '';
  script.onerror = () => script.remove();
  doc.head.append(script);
}
