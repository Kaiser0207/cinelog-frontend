import test from 'node:test';
import assert from 'node:assert/strict';
import { episodeLine, episodesInMonth, episodesOn, formatEpisodeRun, formatEpisodes, lastEpisode } from '../src/lib/episodes.js';

const series = {
  id: 44,
  media_type: 'tv',
  watch_dates: ['2026-12-14', '2026-12-16', '2026-12-17'],
  episodes: [
    { date: '2026-12-14', season: 1, from: 1, to: 4 },
    { date: '2026-12-16', season: 1, from: 5, to: 9 },
    { date: '2026-12-17', season: 2, from: 1, to: 1 },
    { date: '2026-12-17', season: 0, from: 1, to: 1 },
    { date: '2026-12-17', season: 1, from: 10, to: 10 },
    { date: '2026-12-17', season: 1, from: 3, to: 4 },
  ],
};

test('a run of episodes, in both languages', () => {
  assert.equal(formatEpisodeRun({ season: 1, from: 5, to: 9 }, 'zh'), '第 1 季 5–9 集');
  assert.equal(formatEpisodeRun({ season: 1, from: 5, to: 9 }, 'en'), 'S1 E5–9');
  assert.equal(formatEpisodeRun({ season: 12, from: 101, to: 120 }), '第 12 季 101–120 集');
});

test('a single episode is written differently', () => {
  assert.equal(formatEpisodeRun({ season: 1, from: 10, to: 10 }, 'zh'), '第 1 季 第 10 集');
  assert.equal(formatEpisodeRun({ season: 1, from: 10, to: 10 }, 'en'), 'S1 E10');
});

test('season 0 is the specials', () => {
  assert.equal(formatEpisodeRun({ season: 0, from: 1, to: 1 }, 'zh'), '特別篇 第 1 集');
  assert.equal(formatEpisodeRun({ season: 0, from: 1, to: 1 }, 'en'), 'Specials E1');
  assert.equal(formatEpisodeRun({ season: 0, from: 1, to: 3 }, 'zh'), '特別篇 1–3 集');
  assert.equal(formatEpisodeRun({ season: 0, from: 1, to: 3 }, 'en'), 'Specials E1–3');
});

test('a run given backwards is turned round; a broken entry gives nothing', () => {
  assert.equal(formatEpisodeRun({ season: 1, from: 9, to: 5 }, 'en'), 'S1 E5–9');
  assert.equal(formatEpisodeRun({ season: 1, from: 3 }, 'en'), 'S1 E3');
  assert.equal(formatEpisodeRun({ season: 1, from: 0, to: 2 }), '');
  assert.equal(formatEpisodeRun({ season: -1, from: 1, to: 2 }), '');
  assert.equal(formatEpisodeRun({ season: null, from: 1, to: 2 }), '');
  assert.equal(formatEpisodeRun({ season: 1, from: '5', to: '9' }), '');
  assert.equal(formatEpisodeRun({ season: 1 }), '');
  assert.equal(formatEpisodeRun(null), '');
});

test('episodesOn picks the entries of one day: by season, then episode, specials last', () => {
  assert.deepEqual(episodesOn(series, '2026-12-16'), [{ season: 1, from: 5, to: 9 }]);
  assert.deepEqual(episodesOn(series, '2026-12-17'), [
    { season: 1, from: 3, to: 4 }, { season: 1, from: 10, to: 10 }, { season: 2, from: 1, to: 1 }, { season: 0, from: 1, to: 1 },
  ]);
  assert.deepEqual(episodesOn(series, '2026-12-15'), []);
  assert.deepEqual(episodesOn(series, ''), []);
  assert.deepEqual(episodesOn(series, null), []);
});

test('a film, or a series day with no episode numbers, has no entries', () => {
  assert.deepEqual(episodesOn({ id: 1, media_type: 'movie', watch_dates: ['2026-12-16'] }, '2026-12-16'), []);
  assert.deepEqual(episodesOn({ id: 2, media_type: 'tv', watch_dates: ['2026-12-16'], episodes: [] }, '2026-12-16'), []);
  assert.deepEqual(episodesOn({ id: 3, episodes: 'x' }, '2026-12-16'), []);
  assert.deepEqual(episodesOn(null, '2026-12-16'), []);
  assert.deepEqual(episodesOn({ episodes: [null, { date: '2026-12-16' }, { date: '2026-12-16', season: 1, from: 2, to: 2 }] }, '2026-12-16'), [{ season: 1, from: 2, to: 2 }]);
});

test('several entries on a day are joined in the language of the interface', () => {
  assert.equal(episodeLine(series, '2026-12-17', 'zh'), '第 1 季 3–4 集、第 1 季 第 10 集、第 2 季 第 1 集、特別篇 第 1 集');
  assert.equal(episodeLine(series, '2026-12-17', 'en'), 'S1 E3–4, S1 E10, S2 E1, Specials E1');
  assert.equal(episodeLine(series, '2026-12-14'), '第 1 季 1–4 集');
  assert.equal(episodeLine(series, '2026-12-14T09:00:00', 'en'), 'S1 E1–4', 'a timestamp is cut to its day');
});

test('nothing to say gives an empty string, never "undefined"', () => {
  assert.equal(episodeLine(series, '2026-12-15', 'zh'), '');
  assert.equal(episodeLine({ id: 1, watch_dates: ['2026-12-16'] }, '2026-12-16', 'en'), '');
  assert.equal(formatEpisodes(null), '');
  assert.equal(formatEpisodes([{ season: 1, from: 0, to: 0 }, null]), '');
});

test('the furthest point is the highest episode of the highest season; specials do not count', () => {
  assert.deepEqual(lastEpisode(series.episodes), { season: 2, episode: 1 });
  assert.deepEqual(lastEpisode(series.episodes.slice(0, 2)), { season: 1, episode: 9 });
  assert.deepEqual(lastEpisode([{ season: 1, from: 1, to: 4 }, { season: 2, from: 1, to: 2 }, { season: 0, from: 1, to: 3 }]), { season: 2, episode: 2 });
  assert.equal(lastEpisode([null, { season: 0, from: 1, to: 1 }]), null);
  assert.equal(lastEpisode(undefined), null);
});

test('a season across a month: runs that touch or overlap are joined', () => {
  assert.deepEqual(episodesInMonth(series, '2026-12', 1), [{ season: 1, from: 1, to: 10 }]);
  assert.equal(formatEpisodes(episodesInMonth(series, '2026-12', 1), 'zh'), '第 1 季 1–10 集');
  assert.deepEqual(episodesInMonth(series, '2026-12', 2), [{ season: 2, from: 1, to: 1 }]);
  assert.deepEqual(episodesInMonth(series, '2026-11', 1), []);
  const gap = { episodes: [{ date: '2026-12-01', season: 1, from: 1, to: 2 }, { date: '2026-12-09', season: 1, from: 5, to: 6 }, { date: '2027-01-01', season: 1, from: 3, to: 4 }] };
  assert.equal(formatEpisodes(episodesInMonth(gap, '2026-12', 1), 'en'), 'S1 E1–2, S1 E5–6');
  assert.deepEqual(episodesInMonth(gap, '2026-12', null), []);
  assert.deepEqual(episodesInMonth({ id: 1 }, '2026-12', 1), []);
});
