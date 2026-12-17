// What the review page works out from the single-review answer. No React here.
import { parseDay } from '../../lib/dates.js';
import { episodeLine } from '../../lib/episodes.js';
import { displayTitle } from '../../lib/titles.js';

const SCORE_KEYS = ['story', 'acting', 'cinematography', 'soundtrack', 'emotion', 'pacing'];
// The summary endpoint refuses anything shorter.
const SUMMARY_MIN_CHARS = 50;
// A long history shows its latest days first; the rest wait behind a button.
export const TIMELINE_LIMIT = 12;

export const REACTIONS = ['😍', '😂', '🥵', '😑', '😭', '💩'];
const REACTION_KEYS = { '😍': 'reactLove', '😂': 'reactLaugh', '🥵': 'reactHot', '😑': 'reactMeh', '😭': 'reactCry', '💩': 'reactAwful' };

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const num = (value) => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));

function scoresOf(detail) {
  const scores = {};
  let any = false;
  for (const key of SCORE_KEYS) {
    scores[key] = num(detail[key]);
    if (scores[key] != null) any = true;
  }
  return any ? scores : null;
}

function episodesOf(detail) {
  return (detail.watch_entries || [])
    .filter((entry) => Number.isInteger(entry?.season) && (Number.isInteger(entry.episode_from) || Number.isInteger(entry.episode_to)))
    .map((entry) => ({
      date: String(entry.watched_date || '').slice(0, 10),
      season: entry.season,
      from: entry.episode_from ?? entry.episode_to,
      to: entry.episode_to ?? entry.episode_from,
    }));
}

/**
 * The film in the shape of a library item, so the shared components and helpers take it.
 * The review's own answer is enough by itself (this page can be opened before the
 * library has loaded); `known`, the library's copy, only fills what the answer lacks.
 */
export function filmFromDetail(detail, known = null) {
  const movie = detail?.movie;
  if (!movie) return known || null;
  const isSeries = movie.media_type === 'tv';
  const episodes = episodesOf(detail);
  const dates = (detail.watch_dates || []).map((date) => String(date).slice(0, 10)).filter(Boolean).sort();
  return {
    ...(known || {}),
    id: detail.id,
    catalog_number: detail.catalog_number ?? known?.catalog_number,
    tmdb_id: movie.tmdb_id ?? known?.tmdb_id,
    media_type: movie.media_type || known?.media_type || 'movie',
    is_anime: Boolean(movie.is_anime),
    title: text(movie.title) || known?.title || '',
    title_zh: text(movie.title_zh) || known?.title_zh || null,
    title_en: text(movie.title_en) || known?.title_en || null,
    original_title: text(movie.original_title) || known?.original_title || null,
    poster_path: movie.poster_path || null,
    backdrop_path: movie.backdrop_path || null,
    release_year: String(movie.release_date || '').slice(0, 4) || known?.release_year || '',
    runtime: num(movie.runtime),
    genres: (movie.genres || []).map((genre) => (typeof genre === 'string' ? genre : genre?.name)).filter(Boolean),
    directors: (detail.directors_info || []).map((person) => person?.name).filter(Boolean),
    total_score: num(detail.total_score) ?? num(detail.overall_score) ?? known?.total_score ?? null,
    scores: scoresOf(detail),
    has_review: detail.has_review ?? hasText(detail),
    is_featured: Boolean(detail.is_featured),
    // A series is listed once per day, however many runs of episodes that day holds.
    watch_dates: isSeries ? [...new Set(dates)] : dates,
    ...(isSeries ? { episodes } : {}),
    colors: detail.colors || known?.colors || null,
  };
}

function hasText(detail) {
  if (text(detail?.review_text)) return true;
  return (detail?.season_reviews || []).some((season) => text(season?.review_text));
}

/**
 * The author separates paragraphs with a single line break, which Markdown would run
 * together. Every line break between two lines of prose becomes a paragraph break;
 * lists, quotes, tables and fenced code keep theirs.
 */
export function reviewMarkdown(source) {
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
  const block = (line) => /^\s{0,3}([-*+]\s|\d+[.)]\s|>|\||#{1,6}\s)/.test(line) || /^\s{4,}\S/.test(line);
  const out = [];
  let fenced = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fence = /^\s{0,3}(```|~~~)/.test(line);
    out.push(line);
    if (fence) fenced = !fenced;
    const next = lines[index + 1];
    // Inside a fence, and on the line that opens one, nothing is added.
    if (fenced || next == null) continue;
    if (!line.trim() || !next.trim()) continue;
    if (block(line) && block(next)) continue;
    out.push('');
  }
  return out.join('\n').trim();
}

/**
 * The same text cut into pieces that can be rendered one after another: each plain
 * paragraph by itself, anything else (a list, a quote, a table, code, a heading) kept
 * whole with what surrounds it up to the next plain paragraph. A text that uses link
 * definitions is not cut, since a definition may be used anywhere.
 */
export function reviewBlocks(markdown) {
  const text = String(markdown || '').trim();
  if (!text) return [];
  if (/^\s{0,3}\[[^\]]+\]:\s/m.test(text)) return [text];
  const plain = (line) => Boolean(line.trim()) && !/^\s{0,3}([-*+]\s|\d+[.)]\s|>|\||#{1,6}\s|```|~~~|={3,}\s*$|-{3,}\s*$)/.test(line) && !/^\s{4,}\S/.test(line);
  const chunks = [];
  let lines = [];
  let fenced = false;
  let simple = true;
  const flush = () => {
    if (lines.some((line) => line.trim())) chunks.push({ text: lines.join('\n').trim(), simple });
    lines = [];
    simple = true;
  };
  for (const line of text.split('\n')) {
    if (/^\s{0,3}(```|~~~)/.test(line)) fenced = !fenced;
    if (!fenced && !line.trim()) {
      flush();
      continue;
    }
    lines.push(line);
    if (fenced || !plain(line)) simple = false;
  }
  flush();
  // Whatever is not a plain paragraph stays joined to its neighbours of the same kind.
  const blocks = [];
  let joined = null;
  for (const chunk of chunks) {
    if (chunk.simple) {
      if (joined != null) blocks.push(joined);
      joined = null;
      blocks.push(chunk.text);
    } else {
      joined = joined == null ? chunk.text : `${joined}\n\n${chunk.text}`;
    }
  }
  if (joined != null) blocks.push(joined);
  return blocks;
}

// The review as the page prints it: one text, or one per season of a series.
export function reviewSections(detail) {
  const main = reviewMarkdown(detail?.review_text);
  const seasons = (detail?.season_reviews || [])
    .map((season) => ({ season: season?.season_number, markdown: reviewMarkdown(season?.review_text) }))
    .filter((season) => season.markdown && Number.isInteger(season.season))
    .sort((a, b) => a.season - b.season);
  return { main, seasons };
}

export function canSummarize(detail) {
  return text(detail?.review_text).length >= SUMMARY_MIN_CHARS;
}

// Names for the credits under the text.
export function credits(detail) {
  const names = (list) => [...new Set((list || []).map((person) => text(person?.name)).filter(Boolean))];
  return { directors: names(detail?.directors_info), writers: names(detail?.writers_info) };
}

// The two headline part scores; null when neither was given.
export function headlineScores(detail) {
  const entertainment = num(detail?.entertainment_score);
  const cinematic = num(detail?.cinematic_score);
  return entertainment == null && cinematic == null ? null : { entertainment, cinematic };
}

/**
 * The picture across the top: the one chosen in the editor, else the film's backdrop.
 * Null when there is neither (the top is then colour and type only).
 */
export function heroStill(detail, film) {
  const custom = text(detail?.custom_backdrop_url);
  if (/^https:\/\//i.test(custom)) return custom;
  const path = detail?.movie?.backdrop_path || film?.backdrop_path;
  return path ? `https://image.tmdb.org/t/p/w780${path.startsWith('/') ? '' : '/'}${path}` : null;
}

/**
 * The music of a film: the 30-second preview (which the site plays itself), the Spotify
 * track for the whole song, the store link. Null when the review has no music at all.
 */
export function trackInfo(detail) {
  const preview = detail?.preview?.url ? detail.preview : null;
  const spotifyId = /^[A-Za-z0-9]{10,40}$/.test(detail?.spotify_track_id || '') ? detail.spotify_track_id : null;
  if (!preview && !spotifyId) return null;
  // Spotify names soundtrack cuts 'Title - from "Film" Soundtrack'.
  const name = text(preview?.name || detail.spotify_track_name).replace(/\s+-\s+from\b.*$/i, '');
  const appleUrl = /^https:\/\//i.test(preview?.apple_url || '') ? preview.apple_url : null;
  return {
    preview,
    spotifyId,
    name,
    artist: text(preview?.artist || detail.spotify_artist_name),
    appleUrl,
  };
}

/**
 * The days the film was watched, oldest first: [{ date, day: '9/17', year: '2026', episodes }].
 * `episodes` is what a series got through that day ('第 1 季 5–9 集'), '' for a film
 * or a day without episode numbers.
 */
export function watchTimeline(film, lang = 'zh') {
  return (film?.watch_dates || [])
    .map((date) => {
      const day = parseDay(date);
      if (!day) return null;
      const iso = String(date).slice(0, 10);
      return { date: iso, day: `${day.m}/${day.d}`, year: String(day.y), episodes: episodeLine(film, iso, lang) };
    })
    .filter(Boolean);
}

// The slice shown before "show all": the latest days.
export function visibleTimeline(days, expanded, limit = TIMELINE_LIMIT) {
  if (expanded || days.length <= limit) return { days, hidden: 0 };
  return { days: days.slice(days.length - limit), hidden: days.length - limit };
}

export function reactionKey(emoji) {
  return REACTION_KEYS[emoji] || null;
}

// The emoji the server accepts, in its order; ones this page has no label for are left out.
export function reactionPalette(list) {
  const known = (Array.isArray(list) ? list : []).filter((emoji) => REACTION_KEYS[emoji]);
  return known.length ? known : REACTIONS;
}

/**
 * What a tap on a reaction does to the numbers before the server answers: the same one
 * again takes it back, another one moves the vote.
 */
export function applyReaction(counts, mine, emoji) {
  const next = { ...(counts || {}) };
  const drop = (key) => {
    const left = Math.max(0, (next[key] || 0) - 1);
    if (left) next[key] = left;
    else delete next[key];
  };
  if (mine === emoji) {
    drop(emoji);
    return { counts: next, mine: null };
  }
  if (mine) drop(mine);
  next[emoji] = (next[emoji] || 0) + 1;
  return { counts: next, mine: emoji };
}

/**
 * TMDB's recommendations, each matched against the library: one that has its own case
 * links there, the others lead out to TMDB. The film itself and repeats are dropped.
 */
export function similarFilms(results, libraryItems, self, lang = 'zh') {
  const owned = new Map();
  for (const item of libraryItems || []) {
    if (item?.tmdb_id != null && item.media_type !== 'tv') owned.set(item.tmdb_id, item);
  }
  const seen = new Set([self?.tmdb_id]);
  const out = [];
  for (const result of Array.isArray(results) ? results : []) {
    const tmdbId = result?.tmdb_id;
    if (tmdbId == null || seen.has(tmdbId)) continue;
    seen.add(tmdbId);
    const item = owned.get(tmdbId) || null;
    const title = item ? displayTitle(item, lang) : text(result.title);
    if (!title) continue;
    out.push({
      tmdbId,
      title,
      year: item?.release_year || String(result.release_date || '').slice(0, 4),
      posterPath: item?.poster_path || result.poster_path || null,
      libraryId: item ? item.id : null,
    });
  }
  return out;
}

/**
 * Whether the music may start by itself once the review has arrived: the page was
 * reached by a tap inside the site, and this document has been tapped at all. A reload
 * brings the tap flag back with the history entry, but a reloaded document has not been
 * touched yet, so it stays quiet.
 */
export function arrivedByTap(state, activation) {
  if (!state?.fromTap) return false;
  return activation ? activation.hasBeenActive !== false : true;
}

// 'loading' | 'missing' | 'error' | 'ready' for the whole page.
export function pageStatus(detail, film) {
  if (detail.status === 'error' && detail.error?.status === 404) return 'missing';
  if (detail.status === 'ready' && (!detail.data?.movie || detail.data.is_deleted)) return 'missing';
  if (film) return 'ready';
  return detail.status === 'error' ? 'error' : 'loading';
}
