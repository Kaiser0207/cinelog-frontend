// The full editor, minus the screen: what the form holds, what a save sends, and how a
// draft is kept and picked up again. No React here.

// The six part scores in the order the site prints them.
export const PARTS = ['story', 'acting', 'cinematography', 'soundtrack', 'emotion', 'pacing'];
// The server works out a total once these five are given; the story score is optional.
const CORE_PARTS = ['acting', 'cinematography', 'soundtrack', 'emotion', 'pacing'];

// Where a slider rests before its score is given.
export const SCORE_REST = 7.5;

const PREVIEW_KEYS = ['url', 'itunes_id', 'name', 'artist', 'album', 'apple_url', 'artwork'];

const isScore = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10;
const scoreOrNull = (value) => (isScore(value) ? value : null);
const text = (value) => (typeof value === 'string' ? value : '');

/** One decimal, halves rounded up: the same rounding the server uses. */
export function roundTenth(value) {
  return Math.floor(value * 10 + 0.5) / 10;
}

/** A slider or draft value as a score with one decimal inside 0–10; null when it is not a number. */
export function cleanScore(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return roundTenth(Math.min(10, Math.max(0, number)));
}

/**
 * The total the server will print for these part scores, or null while the five it
 * needs are not all there. Mirrors the server: enjoyment is the mean of emotion and
 * pacing, craft the mean of the rest, and the total weighs craft twice.
 */
export function computeTotal(parts) {
  if (!parts || CORE_PARTS.some((key) => !isScore(parts[key]))) return null;
  const enjoyment = roundTenth((parts.emotion + parts.pacing) / 2);
  const craftParts = [parts.acting, parts.cinematography, parts.soundtrack];
  if (isScore(parts.story)) craftParts.push(parts.story);
  const craft = roundTenth(craftParts.reduce((sum, value) => sum + value, 0) / craftParts.length);
  return roundTenth((enjoyment + 2 * craft) / 3);
}

/** Whether the part scores are complete enough to be saved. */
export function partsReady(parts) {
  return Boolean(parts) && CORE_PARTS.every((key) => isScore(parts[key]));
}

/** A stored preview or a search candidate, cut down to the fields the server keeps; null when it has no address. */
export function cleanPreview(preview) {
  if (!preview || typeof preview !== 'object' || typeof preview.url !== 'string' || !preview.url) return null;
  const kept = {};
  for (const key of PREVIEW_KEYS) {
    if (preview[key] !== undefined && preview[key] !== null && preview[key] !== '') kept[key] = preview[key];
  }
  return kept;
}

function cleanTrack(track) {
  const id = text(track?.id);
  return id ? { id, name: text(track.name), artist: text(track.artist) } : null;
}

export const isSeries = (review) => review?.movie?.media_type === 'tv';

/** The form as the stored review has it. */
export function formFromReview(review) {
  const parts = Object.fromEntries(PARTS.map((key) => [key, scoreOrNull(review?.[key])]));
  const scored = PARTS.some((key) => parts[key] !== null);
  return {
    text: text(review?.review_text),
    // A series has one score. A film with part scores keeps them: the server cannot clear them.
    mode: !isSeries(review) && scored ? 'parts' : 'overall',
    overall: scoreOrNull(review?.overall_score),
    parts,
    track: cleanTrack({ id: review?.spotify_track_id, name: review?.spotify_track_name, artist: review?.spotify_artist_name }),
    preview: cleanPreview(review?.preview),
    colour: /^#[0-9a-f]{6}$/i.test(review?.color_override || '') ? review.color_override.toLowerCase() : null,
    backdrop: text(review?.custom_backdrop_url),
    recommendation: text(review?.ai_recommendation),
    related: Array.isArray(review?.ai_related_movies) ? review.ai_related_movies.filter((title) => typeof title === 'string') : [],
  };
}

/** Whether the score section may switch between one score and six: only a film with no part scores yet. */
export function canSwitchMode(review, base) {
  return !isSeries(review) && base.mode === 'overall';
}

/** Turning on part scores: the ones not given yet start from the overall score. */
export function startParts(form) {
  const rest = form.overall ?? SCORE_REST;
  return { ...form, mode: 'parts', parts: Object.fromEntries(PARTS.map((key) => [key, form.parts[key] ?? rest])) };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function isDirty(form, base) {
  return !same(form, base);
}

/** Why the form cannot be saved as it stands: an i18n key, or '' when it can. */
export function blockedKey(form) {
  if (form.mode === 'parts' && !partsReady(form.parts)) return 'edit.blockedParts';
  if (form.text.length > 100000) return 'edit.blockedLong';
  return '';
}

/**
 * The body for PUT /api/reviews/{id}: only what changed, so an untouched text keeps its
 * cached summary and untouched scores are not rewritten.
 */
export function buildUpdate(form, base) {
  // The server replaces this list with an empty one whenever it is left out.
  const body = { ai_related_movies: form.related };
  if (form.text !== base.text) body.review_text = form.text;
  if (form.mode === 'parts') {
    for (const key of PARTS) {
      if (form.parts[key] !== null && form.parts[key] !== base.parts[key]) body[key] = form.parts[key];
    }
  } else if (form.overall !== base.overall) {
    body.overall_score = form.overall;
  }
  if (!same(form.track, base.track)) {
    // An empty string is how a stored track is taken off; null would leave it in place.
    body.spotify_track_id = form.track?.id || '';
    body.spotify_track_name = form.track?.name || '';
    body.spotify_artist_name = form.track?.artist || '';
  }
  if (!same(form.preview, base.preview)) body.preview = form.preview;
  if (form.colour !== base.colour) body.color_override = form.colour;
  if (form.backdrop !== base.backdrop) body.custom_backdrop_url = form.backdrop;
  if (form.recommendation !== base.recommendation) body.ai_recommendation = form.recommendation;
  return body;
}

// ── Drafts ──

export const draftKey = (reviewId) => `review:${reviewId}`;
export const localDraftKey = (reviewId) => `cinerooms_draft:${draftKey(reviewId)}`;

/** What is stored as a draft, on the server and on this device. */
export function draftPayload(form, savedAt) {
  return { v: 1, saved_at: savedAt, form };
}

/** A stored draft back as a form. Anything missing or malformed falls back to the stored review. */
export function formFromDraft(payload, base) {
  const draft = payload?.form;
  if (!draft || typeof draft !== 'object') return null;
  const parts = Object.fromEntries(PARTS.map((key) => [key, draft.parts && key in draft.parts ? cleanScore(draft.parts[key]) : base.parts[key]]));
  // A review that already has part scores stays on them whatever the draft says.
  const mode = base.mode === 'parts' || draft.mode === 'parts' ? 'parts' : 'overall';
  return {
    text: typeof draft.text === 'string' ? draft.text : base.text,
    mode,
    overall: 'overall' in draft ? cleanScore(draft.overall) : base.overall,
    parts,
    track: 'track' in draft ? cleanTrack(draft.track) : base.track,
    preview: 'preview' in draft ? cleanPreview(draft.preview) : base.preview,
    colour: 'colour' in draft ? (/^#[0-9a-f]{6}$/i.test(draft.colour || '') ? draft.colour.toLowerCase() : null) : base.colour,
    backdrop: typeof draft.backdrop === 'string' ? draft.backdrop : base.backdrop,
    recommendation: typeof draft.recommendation === 'string' ? draft.recommendation : base.recommendation,
    related: Array.isArray(draft.related) ? draft.related.filter((title) => typeof title === 'string') : base.related,
  };
}

const stamp = (value) => {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? time : 0;
};

/**
 * Which draft to offer on arrival: the newer of the server's and this device's, as
 * { form, savedAt }, or null when there is none or it says nothing the stored review does not.
 * `server` is { payload, updated_at } and `local` the payload kept on this device.
 */
export function pickDraft(server, local, base) {
  const candidates = [
    server?.payload ? { payload: server.payload, at: stamp(server.updated_at) || stamp(server.payload.saved_at) } : null,
    local ? { payload: local, at: stamp(local.saved_at) } : null,
  ].filter(Boolean).sort((a, b) => b.at - a.at);
  for (const candidate of candidates) {
    const form = formFromDraft(candidate.payload, base);
    if (form && isDirty(form, base)) return { form, savedAt: candidate.at ? new Date(candidate.at).toISOString() : '' };
  }
  return null;
}

// ── The rest of the page ──

/**
 * The cover choices: the catalogue's stills as full addresses, with any cover from
 * elsewhere in front. `others` holds every cover this visit has had (the stored one, an
 * upload), so picking "automatic" does not take away the way back to it.
 */
export function backdropChoices(review, others, imageUrl) {
  const stills = (Array.isArray(review?.movie?.backdrops) ? review.movie.backdrops : [])
    .filter((path) => typeof path === 'string' && path)
    .map((path) => imageUrl(path));
  const extra = (Array.isArray(others) ? others : [others]).filter((url) => typeof url === 'string' && url && !stills.includes(url));
  return [...new Set([...extra, ...stills])];
}

/** One watch as the list prints it: its id, its day, and the episodes when it has them. */
export function watchRows(review) {
  return (Array.isArray(review?.watch_entries) ? review.watch_entries : [])
    .filter((entry) => entry && entry.id != null && typeof entry.watched_date === 'string')
    .map((entry) => ({
      id: entry.id,
      date: entry.watched_date.slice(0, 10),
      run: Number.isInteger(entry.season) && Number.isInteger(entry.episode_from)
        ? { season: entry.season, from: entry.episode_from, to: entry.episode_to ?? entry.episode_from }
        : null,
    }))
    .sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? 1 : -1));
}

/** What the editor of one watch starts from: the record as it reads now. */
export function watchDraft(row) {
  return { date: row.date, season: row.run ? row.run.season : null, range: row.run ? { from: row.run.from, to: row.run.to } : null };
}

const sameRun = (run, draft) => (run
  ? Boolean(draft.range) && run.season === draft.season && run.from === draft.range.from && run.to === draft.range.to
  : !draft.range);

/**
 * What stands in the way of saving a changed watch: '' when it can be saved.
 *   'same'     nothing was changed
 *   'day'      no day, or a day that has not come yet
 *   'episodes' the record named its episodes and now names none
 *   'taken'    a record without episodes cannot share a day with another record
 * A run of episodes may land on a day that has other runs: the server joins what touches.
 */
export function watchEditProblem(row, draft, rows, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date || '') || draft.date > today) return 'day';
  if (row.run && !draft.range) return 'episodes';
  if (draft.date === row.date && sameRun(row.run, draft)) return 'same';
  if (!draft.range && (rows || []).some((other) => other.id !== row.id && other.date === draft.date)) return 'taken';
  return '';
}

/** What saving a changed watch sends. */
export function watchEditBody(draft) {
  return draft.range
    ? { watched_date: draft.date, season: draft.season, episode_from: draft.range.from, episode_to: draft.range.to }
    : { watched_date: draft.date };
}

/** Episodes of a season that the other records already cover, so the picker can mark them. */
export function seenElsewhere(rows, id, season) {
  const seen = new Set();
  for (const row of rows || []) {
    if (row.id === id || !row.run || row.run.season !== season) continue;
    for (let number = row.run.from; number <= row.run.to; number += 1) seen.add(number);
  }
  return seen;
}

/** Which message a failed save shows. */
export function saveErrorKey(error) {
  const status = error?.status;
  if (status === 401 || status === 403) return 'edit.errorSession';
  if (status === 404) return 'edit.errorGone';
  if (status === 422) return /swatch/i.test(error?.detail || '') ? 'edit.errorColour' : 'edit.errorInvalid';
  if (status === 0) return 'edit.errorOffline';
  return 'edit.errorOther';
}

/** Which message a failed cover upload shows. `status` is the server's answer, 0 when it was never reached. */
export function uploadErrorKey(status) {
  if (status === 413) return 'edit.coverTooLarge';
  if (status === 400) return 'edit.coverUnreadable';
  if (status === 401 || status === 403) return 'edit.coverSession';
  if (status === 503) return 'edit.coverStorage';
  if (status === 0) return 'edit.coverOffline';
  return 'edit.coverUploadFailed';
}

/** The search words for the preview candidates of a chosen track. */
export function previewQuery(track) {
  // "Song - from the Motion Picture" finds more without the tail.
  const name = text(track?.name).replace(/\s+[-–—(].*$/, '').trim() || text(track?.name).trim();
  return { name, artist: text(track?.artist).split(',')[0].trim() };
}

/** Whether two previews are the same clip. */
export function samePreview(a, b) {
  if (!a || !b) return false;
  return a.itunes_id && b.itunes_id ? a.itunes_id === b.itunes_id : a.url === b.url;
}

/** The candidate the server named as safely the chosen song, or null. */
export function suggestedClip(candidates, suggestedId) {
  if (suggestedId === null || suggestedId === undefined) return null;
  return (candidates || []).find((item) => item && item.itunes_id === suggestedId && item.url) || null;
}

/** A still's address at thumbnail size; anything that is not a catalogue image is left alone. */
export function thumbUrl(url) {
  return text(url).replace(/(\/\/image\.tmdb\.org\/t\/p\/)(?:w\d+|original)\//, '$1w300/');
}
