// What the DVD case page works out from the address and the data. No React here.

export const CASE_STATES = ['front', 'back', 'open'];

// ?s= from the address; anything unknown is the front.
export function parseCaseState(value) {
  return CASE_STATES.includes(value) ? value : 'front';
}

// The six part scores in the order they are printed. Parts that were never given are left out.
export const SCORE_KEYS = ['story', 'acting', 'cinematography', 'soundtrack', 'emotion', 'pacing'];

export function scoreRows(scores) {
  if (!scores) return [];
  return SCORE_KEYS
    .map((key) => ({ key, value: Number(scores[key]), given: scores[key] != null && scores[key] !== '' }))
    .filter((row) => row.given && Number.isFinite(row.value))
    .map(({ key, value }) => ({ key, value, percent: Math.min(100, Math.max(0, value * 10)) }));
}

/**
 * Where a tap on the case itself leads. Zoomed in, it steps back out; closed, it turns
 * over; open, it shuts.
 */
export function afterTap(state, zoom) {
  if (zoom) return { state: 'back', zoom: false };
  if (state === 'front') return { state: 'back', zoom: false };
  return { state: 'front', zoom: false };
}

// The pose the 3D box takes: the zoom only exists on the back.
export function casePose(state, zoom) {
  return state === 'back' && zoom ? 'zoom' : state;
}

// The address for a state: the front is the bare path, so it carries no parameter.
export function caseSearch(current, state, zoom = false) {
  const next = new URLSearchParams(current);
  if (state === 'front') next.delete('s');
  else next.set('s', state);
  if (state === 'back' && zoom) next.set('z', '1');
  else next.delete('z');
  return next;
}

/**
 * The opening of the review for the note inside the door: Markdown marks dropped,
 * whitespace collapsed, cut at `max` characters with an ellipsis. '' when there is no text.
 */
export function noteExcerpt(text, max = 150) {
  const plain = String(text || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_~`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return '';
  const chars = Array.from(plain);
  if (chars.length <= max) return plain;
  return `${chars.slice(0, max).join('').trimEnd()}⋯⋯`;
}

// '2026-10-08' -> '2026.10.08', as printed on the back of the case.
export function dottedDate(date) {
  return /^\d{4}-\d{2}-\d{2}/.test(date || '') ? date.slice(0, 10).replaceAll('-', '.') : '';
}
