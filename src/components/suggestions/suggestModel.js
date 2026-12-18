// The suggestion box, minus the screen: what gets sent, how the inbox is counted and
// sorted into its three piles.

export const STATUSES = ['new', 'adopted', 'dismissed'];
export const NOTE_MAX = 1000;
export const NAME_MAX = 60;
export const TITLE_MAX = 300;

/**
 * The body for POST /api/suggestions, or null when there is no title to send.
 * A picked film carries its catalogue id and poster; a bare title goes as typed.
 */
export function buildSuggestion({ picked, query, note, name, share = false }) {
  const title = (picked?.title || query || '').trim().slice(0, TITLE_MAX);
  if (!title) return null;
  const body = { title, media_type: picked?.media_type === 'tv' ? 'tv' : 'movie' };
  if (picked?.tmdb_id) body.tmdb_id = picked.tmdb_id;
  if (picked?.poster_path) body.poster_path = picked.poster_path;
  const trimmedNote = (note || '').trim().slice(0, NOTE_MAX);
  if (trimmedNote) body.note = trimmedNote;
  const trimmedName = (name || '').trim().slice(0, NAME_MAX);
  if (trimmedName) body.submitter_name = trimmedName;
  // Only a visitor who ticked the box has agreed to the name and words being shown.
  if (share) body.public_credit = true;
  return body;
}

export function countByStatus(items) {
  const counts = { new: 0, adopted: 0, dismissed: 0 };
  for (const item of items || []) {
    if (item.status in counts) counts[item.status] += 1;
  }
  return counts;
}

/** The pile to open on: new ones if there are any, else the first pile that has something. */
export function firstPile(counts) {
  return STATUSES.find((status) => counts[status] > 0) || 'new';
}

/** The calendar day in Taipei of a server timestamp, as YYYY-MM-DD ('' when unreadable). */
export function taipeiDay(timestamp) {
  const date = new Date(timestamp);
  if (!timestamp || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Where "log it" leads: the quick-log page, with the film already chosen when it is known. */
export function logLink(item) {
  const params = new URLSearchParams();
  if (item.tmdb_id) {
    params.set('tmdb', String(item.tmdb_id));
    params.set('type', item.media_type === 'tv' ? 'tv' : 'movie');
  }
  // The title goes along either way: it is the search to fall back on.
  if (item.title) params.set('q', item.title);
  return `/add?${params}`;
}

/** Which message a failed send deserves. */
export function sendErrorKey(error) {
  if (error?.status === 429) return 'suggestions.errorTooMany';
  if (!error?.status) return 'suggestions.errorOffline';
  return 'suggestions.errorOther';
}
