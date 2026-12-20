import { useEffect, useState } from 'react';
import { apiGet, apiSend } from './client.js';

// Lists are read every time their pages open, so the owner's changes show the moment
// the editor is left. What was read last is also kept for the visit: coming back from a
// film's case, the list is there at once and at its full height, so the page returns to
// where it was scrolled. `admin` sends the owner's token, so a list that has no films
// yet comes back too; the two views are kept apart.

const known = new Map();
const keyOf = (id, admin) => `${admin ? 'admin' : 'visitor'}:${id}`;

/** What a read last answered (id 'all' for the page of every list); undefined before the first. */
export const listSnapshot = (id, { admin = false } = {}) => known.get(keyOf(id, admin));

export const readLists = ({ admin = false, signal } = {}) => apiGet('/api/lists', { admin, signal })
  .then((data) => {
    const lists = Array.isArray(data?.items) ? data.items : [];
    known.set(keyOf('all', admin), lists);
    return lists;
  });

/**
 * The lists as a visitor sees them, for a page that only shows where they are (home,
 * a review): read once a visit and kept; the owner's changes drop what was kept, so
 * the next page to ask reads them again. null until there is an answer.
 */
export function useListsOnce() {
  const [lists, setLists] = useState(() => listSnapshot('all') ?? null);
  useEffect(() => {
    if (lists) return undefined;
    const controller = new AbortController();
    readLists({ signal: controller.signal }).then(setLists, () => {});
    return () => controller.abort();
  }, [lists]);
  return lists;
}

export const readList = (id, { admin = false, signal } = {}) => apiGet(`/api/lists/${id}`, { admin, signal })
  .then((list) => {
    known.set(keyOf(id, admin), list);
    return list;
  });

// None of these touches the library, so its cache is left alone. Each of them makes
// what was kept out of date.
const QUIET = { invalidate: false };
const changed = (answer) => {
  known.clear();
  return answer;
};

export const createList = (title) => apiSend('POST', '/api/lists', { title }, QUIET).then(changed);
export const saveList = (id, body) => apiSend('PUT', `/api/lists/${id}`, body, QUIET).then(changed);
export const deleteList = (id) => apiSend('DELETE', `/api/lists/${id}`, undefined, QUIET).then(changed);

/** Put the lists in this order (every list's id, once). Answers with every list in the new order. */
export const saveListOrder = (ids) => apiSend('PUT', '/api/lists/order', { ids }, QUIET)
  .then(changed)
  .then((data) => (Array.isArray(data?.items) ? data.items : []));
