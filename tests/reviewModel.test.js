import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TIMELINE_LIMIT, applyReaction, arrivedByTap, canSummarize, credits, filmFromDetail, headlineScores, heroStill, pageStatus,
  reactionKey, reactionPalette, reviewBlocks, reviewMarkdown, reviewSections, similarFilms, trackInfo, visibleTimeline, watchTimeline,
} from '../src/components/review/reviewModel.js';

const detail = (over = {}) => ({
  id: 43,
  catalog_number: 40,
  movie: {
    tmdb_id: 1423191, title: 'Resident Evil', title_zh: null, title_en: null, original_title: null,
    poster_path: '/p.jpg', backdrop_path: '/b.jpg', runtime: 94, release_date: '2026-09-16',
    genres: [{ id: 27, name: '恐怖' }, { id: 878, name: '科幻' }], media_type: 'movie', is_anime: false, backdrops: [],
  },
  review_text: '第一段。\n第二段。',
  emotion: 9, pacing: 10, acting: 9, cinematography: 10, soundtrack: 9.5, story: 8.5,
  entertainment_score: 9.5, cinematic_score: 9.3, total_score: 9.4, overall_score: null,
  watch_dates: ['2026-10-08', '2026-09-17', '2026-09-19'],
  watch_entries: [],
  directors_info: [{ id: 1, name: 'Zach Cregger' }],
  writers_info: [{ id: 2, name: 'Shay Hatten' }, { id: 1, name: 'Zach Cregger' }],
  cast_info: [],
  colors: { c: '#df3a3f', ct: '#0d0d0d' },
  has_review: true, is_featured: false,
  ...over,
});

test('the film is rebuilt from the review answer in the library item shape', () => {
  const film = filmFromDetail(detail());
  assert.equal(film.id, 43);
  assert.equal(film.catalog_number, 40);
  assert.equal(film.release_year, '2026');
  assert.deepEqual(film.genres, ['恐怖', '科幻']);
  assert.deepEqual(film.directors, ['Zach Cregger']);
  assert.equal(film.total_score, 9.4);
  assert.deepEqual(film.scores, { story: 8.5, acting: 9, cinematography: 10, soundtrack: 9.5, emotion: 9, pacing: 10 });
  assert.deepEqual(film.watch_dates, ['2026-09-17', '2026-09-19', '2026-10-08'], 'oldest first');
  assert.equal('episodes' in film, false, 'a film has no episodes key');
});

test('the library copy only fills what the answer lacks', () => {
  const known = { id: 43, title_zh: '惡靈古堡：爆發夜', title_en: 'Resident Evil', has_music: true, colors: { c: '#000000' }, total_score: 1 };
  const film = filmFromDetail(detail(), known);
  assert.equal(film.title_zh, '惡靈古堡：爆發夜');
  assert.equal(film.has_music, true);
  assert.equal(film.colors.c, '#df3a3f', 'the answer wins where it has a value');
  assert.equal(film.total_score, 9.4);
  assert.equal(filmFromDetail(null, known), known, 'no answer yet: the library copy as it is');
  assert.equal(filmFromDetail(null, null), null);
});

test('a film with nothing scored has no scores and falls back to the overall score', () => {
  const film = filmFromDetail(detail({ emotion: null, pacing: null, acting: null, cinematography: null, soundtrack: null, story: null, total_score: null, overall_score: 8.5 }));
  assert.equal(film.scores, null);
  assert.equal(film.total_score, 8.5);
  assert.equal(filmFromDetail(detail({ total_score: null })).total_score, null);
  assert.equal(filmFromDetail(detail({ total_score: 0 })).total_score, 0, 'zero is a score');
});

test('a series lists each day once and carries what was watched on it', () => {
  const series = detail({
    movie: { ...detail().movie, media_type: 'tv' },
    watch_dates: ['2026-12-14', '2026-12-16', '2026-12-16'],
    watch_entries: [
      { id: 1, watched_date: '2026-12-14', season: 1, episode_from: 1, episode_to: 4 },
      { id: 2, watched_date: '2026-12-16', season: 1, episode_from: 5, episode_to: 9 },
      { id: 3, watched_date: '2026-12-16', season: 0, episode_from: 1, episode_to: 1 },
      { id: 4, watched_date: '2026-12-10', season: null, episode_from: null, episode_to: null },
    ],
  });
  const film = filmFromDetail(series);
  assert.deepEqual(film.watch_dates, ['2026-12-14', '2026-12-16']);
  assert.equal(film.episodes.length, 3, 'the entry without episode numbers is left out');
  const days = watchTimeline(film, 'zh');
  assert.deepEqual(days.map((day) => [day.day, day.year, day.episodes]), [
    ['12/14', '2026', '第 1 季 1–4 集'],
    ['12/16', '2026', '第 1 季 5–9 集、特別篇 第 1 集'],
  ]);
  assert.equal(watchTimeline(film, 'en')[1].episodes, 'S1 E5–9, Specials E1');
});

test('the timeline of a film has no episode line and skips bad dates', () => {
  const days = watchTimeline({ watch_dates: ['2026-09-17', 'soon', '2026-10-08'] }, 'zh');
  assert.deepEqual(days, [
    { date: '2026-09-17', day: '9/17', year: '2026', episodes: '' },
    { date: '2026-10-08', day: '10/8', year: '2026', episodes: '' },
  ]);
  assert.deepEqual(watchTimeline({ watch_dates: [] }), []);
  assert.deepEqual(watchTimeline(null), []);
});

test('a long history shows its latest days until it is opened up', () => {
  const days = Array.from({ length: 128 }, (_, index) => ({ date: String(index) }));
  const folded = visibleTimeline(days, false);
  assert.equal(folded.days.length, TIMELINE_LIMIT);
  assert.equal(folded.hidden, 128 - TIMELINE_LIMIT);
  assert.equal(folded.days.at(-1), days.at(-1), 'the latest day stays last');
  assert.deepEqual(visibleTimeline(days, true), { days, hidden: 0 });
  assert.equal(visibleTimeline(days.slice(0, TIMELINE_LIMIT), false).hidden, 0);
});

test('single line breaks between prose become paragraphs', () => {
  assert.equal(reviewMarkdown('第一段。\n第二段。\n\n第三段。'), '第一段。\n\n第二段。\n\n第三段。');
  assert.equal(reviewMarkdown('a\r\nb'), 'a\n\nb');
  assert.equal(reviewMarkdown('  '), '');
  assert.equal(reviewMarkdown(null), '');
});

test('lists, quotes, tables and code keep their own line breaks', () => {
  assert.equal(reviewMarkdown('前言\n- 一\n- 二\n後記'), '前言\n\n- 一\n- 二\n\n後記');
  assert.equal(reviewMarkdown('1. 一\n2. 二'), '1. 一\n2. 二');
  assert.equal(reviewMarkdown('> 引用一\n> 引用二'), '> 引用一\n> 引用二');
  assert.equal(reviewMarkdown('| a | b |\n|---|---|\n| 1 | 2 |'), '| a | b |\n|---|---|\n| 1 | 2 |');
  assert.equal(reviewMarkdown('文字\n```\nline 1\nline 2\n```\n文字'), '文字\n\n```\nline 1\nline 2\n```\n\n文字');
});

test('the text is cut into paragraphs; anything else stays in one piece', () => {
  assert.deepEqual(reviewBlocks(reviewMarkdown('第一段。\n第二段。\n第三段。')), ['第一段。', '第二段。', '第三段。']);
  const mixed = reviewMarkdown('前言\n- 一\n- 二\n\n- 三\n> 引用\n\n```\ncode\n\nmore code\n```\n後記\n結尾');
  assert.deepEqual(reviewBlocks(mixed), ['前言', '- 一\n- 二\n\n- 三\n> 引用\n\n```\ncode\n\nmore code\n```', '後記', '結尾']);
  assert.equal(reviewBlocks(mixed).join('\n\n'), mixed, 'put back together, nothing is lost or moved');
  assert.deepEqual(reviewBlocks(reviewMarkdown('## 標題\n內文\n\n| a | b |\n|---|---|\n| 1 | 2 |')), ['## 標題', '內文', '| a | b |\n|---|---|\n| 1 | 2 |']);
  assert.deepEqual(reviewBlocks('見[這裡][1]。\n\n另一段。\n\n[1]: https://example.com'), ['見[這裡][1]。\n\n另一段。\n\n[1]: https://example.com'], 'link definitions: not cut');
  assert.deepEqual(reviewBlocks(''), []);
  assert.deepEqual(reviewBlocks(null), []);
});

test('a series review is printed season by season, in order', () => {
  const sections = reviewSections({ review_text: '', season_reviews: [{ season_number: 2, review_text: '二' }, { season_number: 1, review_text: '一\n續' }, { season_number: 3, review_text: '  ' }] });
  assert.equal(sections.main, '');
  assert.deepEqual(sections.seasons, [{ season: 1, markdown: '一\n\n續' }, { season: 2, markdown: '二' }]);
  assert.deepEqual(reviewSections(null), { main: '', seasons: [] });
});

test('only a review long enough gets the summary button', () => {
  assert.equal(canSummarize({ review_text: 'x'.repeat(50) }), true);
  assert.equal(canSummarize({ review_text: `  ${'x'.repeat(49)}  ` }), false);
  assert.equal(canSummarize({ review_text: null }), false);
});

test('credits drop repeats and blanks', () => {
  assert.deepEqual(credits(detail()), { directors: ['Zach Cregger'], writers: ['Shay Hatten', 'Zach Cregger'] });
  assert.deepEqual(credits({ directors_info: [{ name: 'A' }, { name: ' A ' }, { name: '' }, null] }), { directors: ['A'], writers: [] });
});

test('headline scores are null when neither was given', () => {
  assert.deepEqual(headlineScores(detail()), { entertainment: 9.5, cinematic: 9.3 });
  assert.equal(headlineScores(detail({ entertainment_score: null, cinematic_score: null })), null);
  assert.deepEqual(headlineScores({ entertainment_score: 0, cinematic_score: null }), { entertainment: 0, cinematic: null });
});

test('the top picture is the chosen still, else the backdrop, else nothing', () => {
  assert.equal(heroStill(detail({ custom_backdrop_url: 'https://image.tmdb.org/t/p/w1280/x.jpg' })), 'https://image.tmdb.org/t/p/w1280/x.jpg');
  assert.equal(heroStill(detail({ custom_backdrop_url: 'http://insecure.example/x.jpg' })), 'https://image.tmdb.org/t/p/w780/b.jpg');
  assert.equal(heroStill(detail({ movie: { ...detail().movie, backdrop_path: null } }), { backdrop_path: '/lib.jpg' }), 'https://image.tmdb.org/t/p/w780/lib.jpg');
  assert.equal(heroStill(detail({ movie: { ...detail().movie, backdrop_path: null } }), {}), null);
});

test('music: preview, Spotify, both or neither', () => {
  const preview = { url: 'https://audio.example/a.m4a', name: 'Skybridge Reprise', artist: 'Hays Holladay', apple_url: 'https://music.apple.com/x' };
  const both = trackInfo(detail({ preview, spotify_track_id: '0FnYDzqAL1gH9dmX11HPjR', spotify_track_name: 'Other name', spotify_artist_name: 'Other' }));
  assert.equal(both.preview, preview);
  assert.equal(both.name, 'Skybridge Reprise', 'the preview names the track when there is one');
  assert.equal(both.appleUrl, 'https://music.apple.com/x');
  assert.equal(both.spotifyId, '0FnYDzqAL1gH9dmX11HPjR');

  const spotify = trackInfo(detail({ spotify_track_id: '0FnYDzqAL1gH9dmX11HPjR', spotify_track_name: 'Skybridge Reprise - from "Resident Evil" Soundtrack', spotify_artist_name: 'Hays Holladay' }));
  assert.equal(spotify.preview, null);
  assert.equal(spotify.name, 'Skybridge Reprise');
  assert.equal(spotify.artist, 'Hays Holladay');
  assert.equal(spotify.appleUrl, null);

  assert.equal(trackInfo(detail()), null);
  assert.equal(trackInfo(detail({ preview: { url: '' }, spotify_track_id: '../evil' })), null, 'an id that is not an id is no track');
  assert.equal(trackInfo(detail({ preview: { ...preview, apple_url: 'javascript:alert(1)' } })).appleUrl, null);
});

test('a reaction tap adds, moves or takes back one vote', () => {
  assert.deepEqual(applyReaction({}, null, '😍'), { counts: { '😍': 1 }, mine: '😍' });
  assert.deepEqual(applyReaction({ '😍': 3 }, '😍', '😍'), { counts: { '😍': 2 }, mine: null });
  assert.deepEqual(applyReaction({ '😍': 1, '😂': 4 }, '😍', '😂'), { counts: { '😂': 5 }, mine: '😂' });
  assert.deepEqual(applyReaction({ '😍': 0 }, '😍', '😍'), { counts: {}, mine: null }, 'never below zero');
  const counts = { '😍': 1 };
  applyReaction(counts, null, '😂');
  assert.deepEqual(counts, { '😍': 1 }, 'the old numbers are not changed in place');
});

test('only reactions this page can name are offered', () => {
  assert.deepEqual(reactionPalette(['😍', '🔥', '💩']), ['😍', '💩']);
  assert.equal(reactionPalette([]).length, 6);
  assert.equal(reactionPalette(null).length, 6);
  assert.equal(reactionKey('😭'), 'reactCry');
  assert.equal(reactionKey('🔥'), null);
});

test('recommended films that are in the library point at their case', () => {
  const library = [
    { id: 12, tmdb_id: 500, media_type: 'movie', title: 'Owned', title_zh: '有的', release_year: '2020', poster_path: '/own.jpg' },
    { id: 13, tmdb_id: 600, media_type: 'tv', title: 'A series with the same number' },
  ];
  const results = [
    { tmdb_id: 500, title: 'Owned (TMDB name)', poster_path: '/tmdb.jpg', release_date: '2019-01-01' },
    { tmdb_id: 600, title: 'Film 600', poster_path: null, release_date: '2001-05-05' },
    { tmdb_id: 500, title: 'again' },
    { tmdb_id: 1423191, title: 'Itself' },
    { tmdb_id: 700, title: '  ' },
    { title: 'no id' },
  ];
  assert.deepEqual(similarFilms(results, library, { tmdb_id: 1423191 }, 'zh'), [
    { tmdbId: 500, title: '有的', year: '2020', posterPath: '/own.jpg', libraryId: 12 },
    { tmdbId: 600, title: 'Film 600', year: '2001', posterPath: null, libraryId: null },
  ]);
  assert.deepEqual(similarFilms(null, library, {}, 'zh'), []);
});

test('music starts by itself only after a tap inside the site', () => {
  assert.equal(arrivedByTap({ fromTap: true }, { hasBeenActive: true }), true);
  assert.equal(arrivedByTap({ fromTap: true }, { hasBeenActive: false }), false, 'a reload brings the flag back but not the tap');
  assert.equal(arrivedByTap({ fromTap: true }, undefined), true, 'a browser that cannot say is trusted to block it itself');
  assert.equal(arrivedByTap(null, { hasBeenActive: true }), false);
  assert.equal(arrivedByTap({}, { hasBeenActive: true }), false);
});

test('page status: missing, loading, error, ready', () => {
  const film = { id: 43 };
  assert.equal(pageStatus({ status: 'loading' }, null), 'loading');
  assert.equal(pageStatus({ status: 'loading' }, film), 'ready', 'the library copy is enough to start drawing');
  assert.equal(pageStatus({ status: 'error', error: { status: 404 } }, film), 'missing', 'gone on the server beats a stale library copy');
  assert.equal(pageStatus({ status: 'error', error: { status: 500 } }, null), 'error');
  assert.equal(pageStatus({ status: 'error', error: { status: 0 } }, film), 'ready');
  assert.equal(pageStatus({ status: 'ready', data: { movie: {}, is_deleted: true } }, film), 'missing');
  assert.equal(pageStatus({ status: 'ready', data: {} }, null), 'missing');
  assert.equal(pageStatus({ status: 'ready', data: { movie: {} } }, film), 'ready');
});
