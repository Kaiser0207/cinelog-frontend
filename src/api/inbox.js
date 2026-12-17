import { apiGet } from './client.js';

// The owner's inbox of suggestions, kept between visits to its page so the page opens
// on what was there last time and then catches up, instead of opening empty.

let known = null;
let pending = null;

/** What the inbox held when it was last read or changed; null before the first read. */
export function inboxSnapshot() {
  return known;
}

/** The page tells what it now shows, after a read or after one of the owner's actions. */
export function keepInbox(items) {
  known = items;
}

/** Signed out: the next owner must not be shown this one's list. */
export function forgetInbox() {
  known = null;
}

/** Read the inbox. Two callers at once share one request. */
export function readInbox() {
  pending ||= apiGet('/api/suggestions', { admin: true })
    .then((items) => {
      known = Array.isArray(items) ? items : [];
      return known;
    })
    .finally(() => { pending = null; });
  return pending;
}

/** Read it ahead of time, quietly: when the owner opens the menu the inbox is one tap away. */
export function warmInbox() {
  readInbox().catch(() => {});
}
