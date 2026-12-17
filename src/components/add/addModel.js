// Quick log, minus the screen: which day, what gets sent, where to go afterwards.

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** YYYY-MM-DD moved by whole days; '' when the input is not a real calendar day. */
export function shiftDay(date, delta) {
  const match = DAY.exec(date || '');
  if (!match) return '';
  const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  // 2026-02-31 would silently roll into March, month 13 into January: refuse them instead.
  if (utc.getUTCDate() !== Number(match[3]) || utc.getUTCMonth() !== Number(match[2]) - 1) return '';
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
}

/** A day that can be logged: a real date, not after today. */
export function isLoggableDay(date, today) {
  return shiftDay(date, 0) !== '' && date <= today;
}

/** The day the three-way choice stands for; '' while "pick a date" has no valid date yet. */
export function resolveDay(mode, picked, today) {
  if (mode === 'today') return today;
  if (mode === 'yesterday') return shiftDay(today, -1);
  return isLoggableDay(picked, today) ? picked : '';
}

/** Slider value to one decimal within 0–10, or null for "no score". */
export function cleanScore(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.round(Math.min(10, Math.max(0, number)) * 10) / 10;
}

/** The film in the library with this catalogue id, if it was logged before. Series do not count. */
export function findLogged(items, tmdbId) {
  if (!tmdbId) return null;
  return (items || []).find((item) => item.tmdb_id === Number(tmdbId) && item.media_type !== 'tv') || null;
}

/**
 * The body for POST /api/log, or null while something required is missing.
 * A film logged before only gains a watch date: the server keeps its score and colour,
 * so neither is sent. A colour equal to the automatic choice is sent as "no override".
 */
export function buildLog({ film, day, score, colour, autoColour, logged }) {
  if (!film?.tmdb_id || !day) return null;
  const body = { tmdb_id: film.tmdb_id, watched_date: day };
  if (logged) return body;
  const overall = cleanScore(score);
  if (overall !== null) body.overall_score = overall;
  if (colour && colour !== autoColour) body.color_override = colour;
  return body;
}

/** The diary, opened on the day that was just logged. */
export function diaryLink(day) {
  return `/diary?ym=${day.slice(0, 7)}&day=${day}`;
}

/** What the address asks to start with: a film by catalogue id, or a title to search. */
export function readPrefill(params) {
  const tmdb = Number(params.get('tmdb'));
  return {
    tmdbId: Number.isInteger(tmdb) && tmdb > 0 ? tmdb : null,
    series: params.get('type') === 'tv',
    query: (params.get('q') || '').trim().slice(0, 100),
  };
}

/** Which message a failed save deserves. */
export function logErrorKey(error) {
  const detail = String(error?.detail || '');
  if (error?.status === 409) return /deleted/i.test(detail) ? 'add.errorDeleted' : 'add.errorSeries';
  if (error?.status === 401 || error?.status === 403) return 'add.errorSession';
  if (error?.status === 404) return 'add.errorNotFound';
  if (!error?.status) return 'add.errorOffline';
  return 'add.errorOther';
}
