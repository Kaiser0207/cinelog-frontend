import test from 'node:test';
import assert from 'node:assert/strict';
import {
  backdropChoices, blockedKey, buildUpdate, canSwitchMode, cleanScore, computeTotal, draftKey, draftPayload, formFromDraft,
  formFromReview, isDirty, localDraftKey, partsReady, pickDraft, previewQuery, roundTenth, samePreview, saveErrorKey, startParts, thumbUrl, uploadErrorKey,
  seenElsewhere, suggestedClip, watchDraft, watchEditBody, watchEditProblem, watchRows,
} from '../src/components/editor/editModel.js';

const FILM = {
  id: 43,
  movie: { tmdb_id: 1423191, media_type: 'movie', backdrops: ['/a.jpg', '/b.jpg'] },
  review_text: 'A long text.',
  spotify_track_id: 'abc', spotify_track_name: 'Song', spotify_artist_name: 'Band',
  emotion: 9, pacing: 10, acting: 9, cinematography: 10, soundtrack: 9.5, story: 8.5,
  overall_score: null,
  preview: { url: 'https://audio-ssl.itunes.apple.com/x.m4a', itunes_id: 7, name: 'Song', artist: null },
  color_override: null,
  custom_backdrop_url: 'https://image.tmdb.org/t/p/w1280/zz.jpg',
  ai_recommendation: null,
  ai_related_movies: ['Alien', 'Aliens'],
  watch_entries: [
    { id: 48, watched_date: '2026-09-17', season: null, episode_from: null, episode_to: null },
    { id: 50, watched_date: '2026-10-08', season: null, episode_from: null, episode_to: null },
  ],
};
const LOGGED = { id: 60, movie: { media_type: 'movie' }, review_text: null, overall_score: 8, ai_related_movies: [] };
const SERIES = { id: 44, movie: { media_type: 'tv' }, review_text: '', overall_score: null, emotion: 5, ai_related_movies: [] };

test('rounding matches the server: halves go up', () => {
  assert.equal(roundTenth(9.25), 9.3);
  assert.equal(roundTenth(9.24), 9.2);
  assert.equal(cleanScore('8.449'), 8.4);
  assert.equal(cleanScore(12), 10);
  assert.equal(cleanScore(-1), 0);
  for (const none of [null, undefined, '', 'x']) assert.equal(cleanScore(none), null);
});

test('the total is worked out the way the server does it', () => {
  // The stored review: enjoyment 9.5, craft 9.3 (rounded from 9.25), total 9.4.
  assert.equal(computeTotal(formFromReview(FILM).parts), 9.4);
  // Story is optional: craft is then the mean of three.
  assert.equal(computeTotal({ emotion: 8, pacing: 8, acting: 9, cinematography: 9, soundtrack: 9, story: null }), 8.7);
  assert.equal(computeTotal({ emotion: 8, pacing: 8, acting: 9, cinematography: null, soundtrack: 9, story: 9 }), null);
  assert.equal(computeTotal(null), null);
});

test('the form starts from the stored review', () => {
  const form = formFromReview(FILM);
  assert.equal(form.mode, 'parts');
  assert.deepEqual(form.track, { id: 'abc', name: 'Song', artist: 'Band' });
  assert.deepEqual(form.preview, { url: 'https://audio-ssl.itunes.apple.com/x.m4a', itunes_id: 7, name: 'Song' });
  assert.equal(form.backdrop, 'https://image.tmdb.org/t/p/w1280/zz.jpg');
  assert.deepEqual(form.related, ['Alien', 'Aliens']);

  const logged = formFromReview(LOGGED);
  assert.equal(logged.mode, 'overall');
  assert.equal(logged.overall, 8);
  assert.equal(logged.text, '');
  assert.equal(logged.track, null);

  // A series has a single score whatever else is stored.
  assert.equal(formFromReview(SERIES).mode, 'overall');
});

test('only a film without part scores can switch between one score and six', () => {
  assert.equal(canSwitchMode(LOGGED, formFromReview(LOGGED)), true);
  assert.equal(canSwitchMode(FILM, formFromReview(FILM)), false);
  assert.equal(canSwitchMode(SERIES, formFromReview(SERIES)), false);
});

test('part scores start from the overall score', () => {
  const form = startParts(formFromReview(LOGGED));
  assert.equal(form.mode, 'parts');
  assert.deepEqual(Object.values(form.parts), [8, 8, 8, 8, 8, 8]);
  assert.equal(partsReady(form.parts), true);
  const blank = startParts({ ...formFromReview(LOGGED), overall: null });
  assert.equal(blank.parts.story, 7.5);
});

test('nothing changed, nothing sent but the related titles the server would otherwise wipe', () => {
  const base = formFromReview(FILM);
  assert.equal(isDirty(base, formFromReview(FILM)), false);
  assert.deepEqual(buildUpdate(base, base), { ai_related_movies: ['Alien', 'Aliens'] });
});

test('a save carries only what changed', () => {
  const base = formFromReview(FILM);
  const form = {
    ...base,
    text: 'A longer text.',
    parts: { ...base.parts, story: 9 },
    track: null,
    preview: null,
    colour: '#aa0000',
    backdrop: '',
    recommendation: 'Watch it late.',
  };
  assert.equal(isDirty(form, base), true);
  assert.deepEqual(buildUpdate(form, base), {
    ai_related_movies: ['Alien', 'Aliens'],
    review_text: 'A longer text.',
    story: 9,
    spotify_track_id: '', spotify_track_name: '', spotify_artist_name: '',
    preview: null,
    color_override: '#aa0000',
    custom_backdrop_url: '',
    ai_recommendation: 'Watch it late.',
  });
});

test('one overall score: sent when changed, cleared with null, never alongside part scores', () => {
  const base = formFromReview(LOGGED);
  assert.deepEqual(buildUpdate({ ...base, overall: 9 }, base), { ai_related_movies: [], overall_score: 9 });
  assert.deepEqual(buildUpdate({ ...base, overall: null }, base), { ai_related_movies: [], overall_score: null });
  const parts = startParts(base);
  const body = buildUpdate(parts, base);
  assert.equal('overall_score' in body, false);
  assert.equal(body.story, 8);
  assert.equal(body.pacing, 8);
});

test('incomplete part scores and an overlong text block the save', () => {
  const base = formFromReview(LOGGED);
  assert.equal(blockedKey(base), '');
  assert.equal(blockedKey({ ...base, mode: 'parts' }), 'edit.blockedParts');
  assert.equal(blockedKey(startParts(base)), '');
  assert.equal(blockedKey({ ...base, text: 'x'.repeat(100001) }), 'edit.blockedLong');
});

test('draft keys', () => {
  assert.equal(draftKey(43), 'review:43');
  assert.equal(localDraftKey(43), 'cinerooms_draft:review:43');
});

test('a draft comes back as a form; nonsense falls back to the stored review', () => {
  const base = formFromReview(FILM);
  const edited = { ...base, text: 'Draft text', parts: { ...base.parts, story: 9.5 } };
  const payload = JSON.parse(JSON.stringify(draftPayload(edited, '2026-12-17T13:00:00.000Z')));
  assert.deepEqual(formFromDraft(payload, base), edited);

  const odd = formFromDraft({ form: { text: 5, mode: 'overall', parts: { story: 'x', acting: 44 }, track: { name: 'no id' }, colour: 'red', related: 'no' } }, base);
  assert.equal(odd.text, base.text);
  assert.equal(odd.mode, 'parts');
  assert.equal(odd.parts.story, null);
  assert.equal(odd.parts.acting, 10);
  assert.equal(odd.parts.pacing, 10);
  assert.equal(odd.track, null);
  assert.equal(odd.colour, null);
  assert.deepEqual(odd.related, base.related);
  assert.equal(formFromDraft({}, base), null);
  assert.equal(formFromDraft(null, base), null);
});

test('the newer draft is offered; one that says nothing new is not', () => {
  const base = formFromReview(FILM);
  const older = draftPayload({ ...base, text: 'older' }, '2026-12-17T10:00:00.000Z');
  const newer = draftPayload({ ...base, text: 'newer' }, '2026-12-17T12:00:00.000Z');

  assert.equal(pickDraft({ payload: older, updated_at: '2026-12-17T10:00:01+00:00' }, newer, base).form.text, 'newer');
  assert.equal(pickDraft({ payload: newer, updated_at: '2026-12-17T12:00:01+00:00' }, older, base).form.text, 'newer');
  assert.equal(pickDraft(null, older, base).form.text, 'older');
  assert.equal(pickDraft({ payload: older, updated_at: '2026-12-17T10:00:01+00:00' }, null, base).savedAt, '2026-12-17T10:00:01.000Z');
  assert.equal(pickDraft(null, null, base), null);
  // The same as what is stored: nothing to resume, but an older draft that differs still is.
  assert.equal(pickDraft(null, draftPayload(base, '2026-12-17T12:00:00.000Z'), base), null);
  assert.equal(pickDraft({ payload: older, updated_at: '2026-12-17T10:00:01+00:00' }, draftPayload(base, '2026-12-17T12:00:00.000Z'), base).form.text, 'older');
});

test('cover choices: the stills, with a cover from elsewhere kept in front', () => {
  const url = (path) => `https://img${path}`;
  assert.deepEqual(backdropChoices(FILM, 'https://img/b.jpg', url), ['https://img/a.jpg', 'https://img/b.jpg']);
  assert.deepEqual(backdropChoices(FILM, 'https://up/x.webp', url), ['https://up/x.webp', 'https://img/a.jpg', 'https://img/b.jpg']);
  assert.deepEqual(backdropChoices(LOGGED, '', url), []);
  // Every cover seen this visit stays on offer, so "automatic" can be undone.
  assert.deepEqual(backdropChoices(LOGGED, ['https://up/x.webp', 'https://up/y.webp', '', null], url), ['https://up/x.webp', 'https://up/y.webp']);
  assert.deepEqual(backdropChoices(FILM, ['https://img/a.jpg', 'https://up/x.webp'], url), ['https://up/x.webp', 'https://img/a.jpg', 'https://img/b.jpg']);
});

test('watches are listed newest first with their episodes', () => {
  assert.deepEqual(watchRows(FILM).map((row) => row.id), [50, 48]);
  const rows = watchRows({
    watch_entries: [
      { id: 1, watched_date: '2026-12-16', season: 1, episode_from: 5, episode_to: 9 },
      { id: 2, watched_date: '2026-12-16', season: 0, episode_from: 1, episode_to: 1 },
      { id: 3, watched_date: '2026-12-14', season: null, episode_from: null, episode_to: null },
      { watched_date: '2026-12-13' },
    ],
  });
  assert.deepEqual(rows, [
    { id: 1, date: '2026-12-16', run: { season: 1, from: 5, to: 9 } },
    { id: 2, date: '2026-12-16', run: { season: 0, from: 1, to: 1 } },
    { id: 3, date: '2026-12-14', run: null },
  ]);
  assert.deepEqual(watchRows(null), []);
});

test('a watch can be saved once something real has changed', () => {
  const film = [{ id: 50, date: '2026-12-16', run: null }, { id: 48, date: '2026-12-01', run: null }];
  const today = '2026-12-18';
  const [first] = film;
  assert.deepEqual(watchDraft(first), { date: '2026-12-16', season: null, range: null });
  assert.equal(watchEditProblem(first, watchDraft(first), film, today), 'same');
  assert.equal(watchEditProblem(first, { date: '2026-12-15', season: null, range: null }, film, today), '');
  assert.equal(watchEditProblem(first, { date: '2026-12-18', season: null, range: null }, film, today), '');
  // No day, half a day, or a day still to come.
  for (const date of ['', '2026-12', '2026-12-19']) {
    assert.equal(watchEditProblem(first, { date, season: null, range: null }, film, today), 'day', date);
  }
  // A film is on a day once.
  assert.equal(watchEditProblem(first, { date: '2026-12-01', season: null, range: null }, film, today), 'taken');
  assert.deepEqual(watchEditBody({ date: '2026-12-15', season: null, range: null }), { watched_date: '2026-12-15' });
  // A season left over from the picker is not sent without episodes.
  assert.deepEqual(watchEditBody({ date: '2026-12-15', season: 1, range: null }), { watched_date: '2026-12-15' });
});

test('a series watch keeps its episodes, and runs may share a day', () => {
  const rows = [
    { id: 1, date: '2026-12-16', run: { season: 1, from: 5, to: 9 } },
    { id: 2, date: '2026-12-15', run: { season: 1, from: 1, to: 4 } },
    { id: 3, date: '2026-12-14', run: null },
  ];
  const today = '2026-12-18';
  const [late, early, bare] = rows;
  assert.deepEqual(watchDraft(late), { date: '2026-12-16', season: 1, range: { from: 5, to: 9 } });
  assert.equal(watchEditProblem(late, watchDraft(late), rows, today), 'same');
  assert.equal(watchEditProblem(late, { date: '2026-12-16', season: 1, range: { from: 5, to: 8 } }, rows, today), '');
  assert.equal(watchEditProblem(late, { date: '2026-12-16', season: 2, range: { from: 5, to: 9 } }, rows, today), '');
  // Tapping another season clears the pick: nothing to save until episodes are chosen again.
  assert.equal(watchEditProblem(late, { date: '2026-12-16', season: 2, range: null }, rows, today), 'episodes');
  // Onto a day that already has a run: allowed, the server joins what touches.
  assert.equal(watchEditProblem(early, { date: '2026-12-16', season: 1, range: { from: 1, to: 4 } }, rows, today), '');

  // A record without episodes: the day alone, or episodes for the first time.
  assert.equal(watchEditProblem(bare, { date: '2026-12-14', season: 1, range: null }, rows, today), 'same');
  assert.equal(watchEditProblem(bare, { date: '2026-12-13', season: 1, range: null }, rows, today), '');
  assert.equal(watchEditProblem(bare, { date: '2026-12-15', season: 1, range: null }, rows, today), 'taken');
  assert.equal(watchEditProblem(bare, { date: '2026-12-15', season: 1, range: { from: 5, to: 5 } }, rows, today), '');
  assert.deepEqual(
    watchEditBody({ date: '2026-12-15', season: 0, range: { from: 2, to: 3 } }),
    { watched_date: '2026-12-15', season: 0, episode_from: 2, episode_to: 3 },
  );

  assert.deepEqual([...seenElsewhere(rows, 1, 1)], [1, 2, 3, 4]);
  assert.deepEqual([...seenElsewhere(rows, 2, 1)], [5, 6, 7, 8, 9]);
  assert.deepEqual([...seenElsewhere(rows, 1, 2)], []);
  assert.deepEqual([...seenElsewhere(null, 1, 1)], []);
});

test('the suggested clip is the candidate the server named, if it is among them', () => {
  const candidates = [{ itunes_id: 1, url: 'https://a/1.m4a' }, { itunes_id: 2, url: 'https://a/2.m4a' }, { itunes_id: 3 }];
  assert.equal(suggestedClip(candidates, 2), candidates[1]);
  assert.equal(suggestedClip(candidates, 9), null);
  // Named, but with nothing to play.
  assert.equal(suggestedClip(candidates, 3), null);
  assert.equal(suggestedClip(candidates, null), null);
  assert.equal(suggestedClip(candidates, undefined), null);
  assert.equal(suggestedClip(null, 1), null);
});

test('each kind of failed save gets its own message', () => {
  assert.equal(saveErrorKey({ status: 401 }), 'edit.errorSession');
  assert.equal(saveErrorKey({ status: 404 }), 'edit.errorGone');
  assert.equal(saveErrorKey({ status: 422, detail: "color_override must be one of the film's swatches" }), 'edit.errorColour');
  assert.equal(saveErrorKey({ status: 422, detail: 'something else' }), 'edit.errorInvalid');
  assert.equal(saveErrorKey({ status: 0 }), 'edit.errorOffline');
  assert.equal(saveErrorKey({ status: 500 }), 'edit.errorOther');
});

test('a failed cover upload says why, and anything unexpected keeps the plain retry message', () => {
  assert.equal(uploadErrorKey(413), 'edit.coverTooLarge');
  assert.equal(uploadErrorKey(400), 'edit.coverUnreadable');
  assert.equal(uploadErrorKey(401), 'edit.coverSession');
  assert.equal(uploadErrorKey(403), 'edit.coverSession');
  assert.equal(uploadErrorKey(503), 'edit.coverStorage');
  assert.equal(uploadErrorKey(0), 'edit.coverOffline');
  for (const other of [500, 502, 422, 200, null, undefined]) assert.equal(uploadErrorKey(other), 'edit.coverUploadFailed');
});

test('preview candidates are searched by the plain song name and the first artist', () => {
  assert.deepEqual(previewQuery({ name: 'Skybridge Reprise (feat. Shannon Lay) - from "Resident Evil" Soundtrack', artist: 'Hays Holladay, Someone' }), { name: 'Skybridge Reprise', artist: 'Hays Holladay' });
  assert.deepEqual(previewQuery({ name: 'Cornfield Chase', artist: 'Hans Zimmer' }), { name: 'Cornfield Chase', artist: 'Hans Zimmer' });
  assert.deepEqual(previewQuery({ name: '(Intro)', artist: '' }), { name: '(Intro)', artist: '' });
});

test('two previews are the same clip by store id, or by address without one', () => {
  assert.equal(samePreview({ itunes_id: 7, url: 'a' }, { itunes_id: 7, url: 'b' }), true);
  assert.equal(samePreview({ itunes_id: 7, url: 'a' }, { itunes_id: 8, url: 'a' }), false);
  assert.equal(samePreview({ url: 'a' }, { itunes_id: 8, url: 'a' }), true);
  assert.equal(samePreview(null, { url: 'a' }), false);
});

test('stills are shown small; other pictures keep their address', () => {
  assert.equal(thumbUrl('https://image.tmdb.org/t/p/w1280/zz.jpg'), 'https://image.tmdb.org/t/p/w300/zz.jpg');
  assert.equal(thumbUrl('https://image.tmdb.org/t/p/original/zz.jpg'), 'https://image.tmdb.org/t/p/w300/zz.jpg');
  assert.equal(thumbUrl('https://x.supabase.co/storage/a.webp'), 'https://x.supabase.co/storage/a.webp');
  assert.equal(thumbUrl(null), '');
});
