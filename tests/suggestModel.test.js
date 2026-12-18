import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSuggestion, countByStatus, firstPile, logLink, sendErrorKey, taipeiDay,
} from '../src/components/suggestions/suggestModel.js';
import { siteNumbers } from '../src/components/about/aboutModel.js';

test('no title, nothing to send', () => {
  assert.equal(buildSuggestion({ picked: null, query: '   ', note: 'hi', name: 'A' }), null);
  assert.equal(buildSuggestion({}), null);
});

test('a bare title goes as typed, trimmed, as a film', () => {
  assert.deepEqual(buildSuggestion({ picked: null, query: '  Dune  ', note: '', name: '' }), { title: 'Dune', media_type: 'movie' });
});

test('a picked film carries its id, poster and kind; the pick wins over the text', () => {
  const picked = { tmdb_id: 94605, title: '奧術', media_type: 'tv', poster_path: '/a.jpg' };
  assert.deepEqual(
    buildSuggestion({ picked, query: 'arc', note: ' 很好看 ', name: ' 小明 ' }),
    { title: '奧術', media_type: 'tv', tmdb_id: 94605, poster_path: '/a.jpg', note: '很好看', submitter_name: '小明' },
  );
});

test('the text is cut to what the server accepts', () => {
  const body = buildSuggestion({ query: 'x'.repeat(400), note: 'n'.repeat(1200), name: 'm'.repeat(90) });
  assert.equal(body.title.length, 300);
  assert.equal(body.note.length, 1000);
  assert.equal(body.submitter_name.length, 60);
});

test('piles are counted; an unknown status is left out', () => {
  const items = [{ status: 'new' }, { status: 'new' }, { status: 'adopted' }, { status: 'weird' }];
  assert.deepEqual(countByStatus(items), { new: 2, adopted: 1, dismissed: 0 });
  assert.deepEqual(countByStatus(undefined), { new: 0, adopted: 0, dismissed: 0 });
});

test('the inbox opens on the first pile with something in it', () => {
  assert.equal(firstPile({ new: 2, adopted: 1, dismissed: 0 }), 'new');
  assert.equal(firstPile({ new: 0, adopted: 0, dismissed: 3 }), 'dismissed');
  assert.equal(firstPile({ new: 0, adopted: 0, dismissed: 0 }), 'new');
});

test('a timestamp late in the UTC day is already tomorrow in Taipei', () => {
  assert.equal(taipeiDay('2026-10-22T17:47:57.548125+00:00'), '2026-10-23');
  assert.equal(taipeiDay('2026-10-22T03:00:00+00:00'), '2026-10-22');
  assert.equal(taipeiDay(''), '');
  assert.equal(taipeiDay('not a date'), '');
});

test('log-it leads to the quick log with the film chosen, or with the title to search', () => {
  assert.equal(logLink({ tmdb_id: 94605, media_type: 'tv', title: 'Arcane' }), '/add?tmdb=94605&type=tv&q=Arcane');
  assert.equal(logLink({ tmdb_id: null, media_type: 'movie', title: 'A & B' }), '/add?q=A+%26+B');
});

test('each kind of failure gets its own message', () => {
  assert.equal(sendErrorKey({ status: 429 }), 'suggestions.errorTooMany');
  assert.equal(sendErrorKey({ status: 0 }), 'suggestions.errorOffline');
  assert.equal(sendErrorKey(new Error('x')), 'suggestions.errorOffline');
  assert.equal(sendErrorKey({ status: 500 }), 'suggestions.errorOther');
});

test('site numbers: films, dated watches, the first year', () => {
  const items = [
    { watch_dates: ['2025-03-01', '2026-01-02'] },
    { watch_dates: ['2024-12-31'] },
    { watch_dates: [] },
    { watch_dates: [null, 'soon'] },
    {},
  ];
  assert.deepEqual(siteNumbers(items), { films: 5, watches: 3, since: '2024' });
  assert.deepEqual(siteNumbers([]), { films: 0, watches: 0, since: '' });
  assert.deepEqual(siteNumbers(undefined), { films: 0, watches: 0, since: '' });
});

test('site numbers: a series counts once per season', () => {
  const series = {
    media_type: 'tv',
    watch_dates: ['2026-12-14', '2026-12-16', '2027-01-03'],
    episodes: [
      { date: '2026-12-14', season: 1, from: 1, to: 4 },
      { date: '2026-12-16', season: 1, from: 5, to: 9 },
      { date: '2027-01-03', season: 1, from: 10, to: 10 },
    ],
  };
  assert.deepEqual(siteNumbers([series, { watch_dates: ['2025-03-01'] }]), { films: 2, watches: 2, since: '2025' });
});

test('the name and words are offered for showing only when the box was ticked', () => {
  assert.equal('public_credit' in buildSuggestion({ query: 'Dune' }), false);
  assert.equal('public_credit' in buildSuggestion({ query: 'Dune', share: false }), false);
  assert.equal(buildSuggestion({ query: 'Dune', share: true }).public_credit, true);
});
