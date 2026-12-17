// Quick log, minus the screen: which day, what gets sent, where to go afterwards.

import { lastEpisode } from '../../lib/episodes.js';

export { lastEpisode };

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

/**
 * How the day choice starts when the address names a day (the diary's "log on this
 * day"): today and yesterday light their own buttons, any other past day opens the date
 * field on it, and anything else is ignored.
 */
export function startDay(wanted, today) {
  if (!wanted || !isLoggableDay(wanted, today) || wanted === today) return { mode: 'today', picked: '' };
  if (wanted === shiftDay(today, -1)) return { mode: 'yesterday', picked: '' };
  return { mode: 'pick', picked: wanted };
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

const kindOf = (mediaType) => (mediaType === 'tv' ? 'tv' : 'movie');

/** The title in the library with this catalogue id and kind (film or series), if it was logged before. */
export function findLogged(items, tmdbId, mediaType = 'movie') {
  if (!tmdbId) return null;
  const kind = kindOf(mediaType);
  return (items || []).find((item) => item.tmdb_id === Number(tmdbId) && kindOf(item.media_type) === kind) || null;
}

// ── Series: which episodes ──

/** Seasons worth offering, in order. The specials (season 0) come last. */
export function seasonList(seasons) {
  const list = (seasons || []).filter((season) => Number.isInteger(season?.season_number) && season.season_number >= 0);
  return [...list].sort((a, b) => (a.season_number || Infinity) - (b.season_number || Infinity));
}

/** Episode numbers of one season already logged, from the library's `episodes`. */
export function watchedEpisodes(episodes, season) {
  const seen = new Set();
  for (const run of episodes || []) {
    if (run.season !== season) continue;
    for (let number = run.from; number <= run.to; number += 1) seen.add(number);
  }
  return seen;
}

/**
 * Where a new entry most likely starts: the episode after the furthest one, the first
 * episode of the next season when that season is finished, or the very first episode.
 * `episode` is null when there is nothing left to suggest.
 */
export function suggestStart(episodes, seasons) {
  const list = seasonList(seasons).filter((season) => season.season_number > 0);
  const last = lastEpisode(episodes);
  if (!last) return { season: list[0]?.season_number ?? 1, episode: 1 };
  const current = list.find((season) => season.season_number === last.season);
  if (!current || !current.episode_count || last.episode < current.episode_count) {
    return { season: last.season, episode: last.episode + 1 };
  }
  const next = list.find((season) => season.season_number > last.season);
  return next ? { season: next.season_number, episode: 1 } : { season: last.season, episode: null };
}

/** About seventeen rows of chips. A longer season (daily dramas, long-running anime) is typed instead. */
export const MAX_EPISODE_CHIPS = 100;

/** How many chips to draw for a season: 0 means "type the numbers". */
export function chipCount(episodeCount, typing = false) {
  const count = Math.trunc(Number(episodeCount)) || 0;
  return typing || count < 1 || count > MAX_EPISODE_CHIPS ? 0 : count;
}

/**
 * Tapping episode chips: the first tap picks one episode, a second tap on another
 * stretches the pick to a run between the two, and a tap after that starts over.
 */
export function tapEpisode(range, number) {
  if (!range || range.from !== range.to || range.from === number) return { from: number, to: number };
  return { from: Math.min(range.from, number), to: Math.max(range.from, number) };
}

/** A whole-number episode range from two typed fields, or null while it is not usable. */
export function typedRange(from, to) {
  const first = Number(from);
  const last = to === '' || to === null || to === undefined ? first : Number(to);
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > 5000) return null;
  return { from: first, to: last };
}

/**
 * The body for POST /api/log, or null while something required is missing.
 * A title logged before only gains the watch: the server keeps its score and colour,
 * so neither is sent. A colour equal to the automatic choice is sent as "no override".
 * A series also says which season and which run of episodes ({ from, to }).
 */
export function buildLog({ film, day, score, colour, autoColour, logged, season, range }) {
  if (!film?.tmdb_id || !day) return null;
  const body = { tmdb_id: film.tmdb_id, watched_date: day };
  if (film.media_type === 'tv') {
    // A series entry is a day plus a run of episodes; without the run there is nothing to log.
    if (!Number.isInteger(season) || !range) return null;
    Object.assign(body, { media_type: 'tv', season, episode_from: range.from, episode_to: range.to });
  }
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

/** What the address asks to start with: a film or series by catalogue id, or a title to search. */
export function readPrefill(params) {
  const tmdb = Number(params.get('tmdb'));
  return {
    tmdbId: Number.isInteger(tmdb) && tmdb > 0 ? tmdb : null,
    series: params.get('type') === 'tv',
    query: (params.get('q') || '').trim().slice(0, 100),
    day: DAY.test(params.get('date') || '') ? params.get('date') : '',
  };
}

/** Which message a failed save deserves. */
export function logErrorKey(error) {
  const detail = String(error?.detail || '');
  if (error?.status === 409) {
    if (/deleted/i.test(detail)) return 'add.errorDeleted';
    return /stored as a film/i.test(detail) ? 'add.errorIsFilm' : 'add.errorSeries';
  }
  if (error?.status === 401 || error?.status === 403) return 'add.errorSession';
  if (error?.status === 404) return 'add.errorNotFound';
  if (!error?.status) return 'add.errorOffline';
  return 'add.errorOther';
}
