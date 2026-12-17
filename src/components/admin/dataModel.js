// The data page, minus the screen: what the fill-in report says, which clips have been
// checked by ear, which drafts are waiting. No React here.

/** The four things the server can fill in, as it names them. */
export const FILL_GROUPS = ['titles', 'backdrops', 'colors', 'previews'];

/** The columns the status counts, in the order shown, with the group that fills each. */
export const STATUS_ROWS = [
  { key: 'title_zh', group: 'titles' },
  { key: 'title_en', group: 'titles' },
  { key: 'original_title', group: 'titles' },
  { key: 'backdrops', group: 'backdrops' },
  { key: 'poster_colors', group: 'colors' },
  { key: 'preview', group: 'previews' },
];

const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);

/** The status as rows of { key, group, missing }, and whether anything is missing at all. */
export function statusRows(status) {
  const rows = STATUS_ROWS.map((row) => ({ ...row, missing: count(status?.missing?.[row.key]) }));
  return { total: count(status?.total), rows, complete: rows.every((row) => row.missing === 0) };
}

/** ?fields= for the chosen groups, in the server's order; '' when none is chosen. */
export function fieldsParam(chosen) {
  return FILL_GROUPS.filter((group) => chosen?.includes(group)).join(',');
}

function firstHex(value) {
  if (typeof value === 'string') return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '';
  if (!value || typeof value !== 'object') return '';
  // The main colour when the palette names one, otherwise whichever comes first.
  if (typeof value.c === 'string' && firstHex(value.c)) return firstHex(value.c);
  for (const inner of Object.values(value)) {
    const found = firstHex(inner);
    if (found) return found;
  }
  return '';
}

/** What a proposed change would write, as { text, hex, count } for printing. */
export function changeValue(change) {
  const value = change?.value;
  if (change?.field === 'backdrops') return { text: '', hex: '', count: Array.isArray(value) ? value.length : 0 };
  if (change?.field === 'poster_colors') return { text: '', hex: firstHex(value), count: 0 };
  if (change?.field === 'preview') {
    return { text: [value?.name, value?.artist].filter((part) => typeof part === 'string' && part).join(' — '), hex: '', count: 0 };
  }
  return { text: typeof value === 'string' ? value : '', hex: '', count: 0 };
}

/** The proposed changes grouped by column, in the order of the status rows; empty groups left out. */
export function groupChanges(changes) {
  const list = Array.isArray(changes) ? changes.filter((change) => change && typeof change.field === 'string') : [];
  return STATUS_ROWS
    .map((row) => ({ key: row.key, items: list.filter((change) => change.field === row.key) }))
    .filter((group) => group.items.length > 0);
}

/** Which message a problem from the report gets: an i18n key, or '' to print the server's words. */
export function problemKey(problem) {
  const text = problem?.error || '';
  if (/TMDB_API_KEY/.test(text)) return 'data.problemNoKey';
  if (/TMDB request failed/.test(text)) return 'data.problemTmdb';
  if (/could not read the poster/.test(text)) return 'data.problemPoster';
  if (/no clip is safely this song/.test(text)) return 'data.problemClip';
  if (/clip lookup postponed/.test(text)) return 'data.problemClipLater';
  if (/preview search is unavailable/.test(text)) return 'data.problemClipDown';
  return '';
}

// ── Clips checked by ear ──

export const HEARD_KEY = 'cinerooms_audit_heard';

/** The review ids ticked as listened to on this device. */
export function readHeard(storage) {
  try {
    const list = JSON.parse(storage?.getItem(HEARD_KEY) || '[]');
    return Array.isArray(list) ? list.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

export function toggleHeard(list, id) {
  return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

export function storeHeard(storage, list) {
  try {
    storage?.setItem(HEARD_KEY, JSON.stringify(list));
  } catch {
    /* private mode: the ticks last until the page is closed */
  }
}

/** The library split into films with a clip and films without, newest first. */
export function auditLists(items) {
  const list = Array.isArray(items) ? [...items].sort((a, b) => b.id - a.id) : [];
  return { withClip: list.filter((item) => item.has_music), without: list.filter((item) => !item.has_music) };
}

// ── Drafts and the bin ──

/** Server drafts as { id, updatedAt }, newest first; keys that are not a review's are left out. */
export function draftRows(drafts) {
  return (Array.isArray(drafts) ? drafts : [])
    .map((draft) => {
      const match = /^review:(\d+)$/.exec(draft?.key || '');
      return match ? { id: Number(match[1]), updatedAt: draft.updated_at || '' } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

/** Deleted reviews as { id, title, year }. */
export function deletedRows(payload) {
  return (Array.isArray(payload?.reviews) ? payload.reviews : [])
    .filter((review) => review && review.id != null)
    .map((review) => ({
      id: review.id,
      title: review.movie?.title_zh || review.movie?.title || `#${review.id}`,
      year: (review.movie?.release_date || '').slice(0, 4),
    }));
}
