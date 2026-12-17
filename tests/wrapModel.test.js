import test from 'node:test';
import assert from 'node:assert/strict';
import { MONTH_ABBR, accentOnInk, clampIndex, countUpValue, fanPose, keyStep, parseWrapYear, readableCards, tapStep } from '../src/components/wrap/wrapModel.js';

const byId = new Map([[8, { id: 8, title: 'Robot Dreams' }], [41, { id: 41, title: 'The Invite' }], [43, { id: 43, title: 'Resident Evil' }]]);

test('the address has to hold a four-digit year', () => {
  assert.equal(parseWrapYear('2026'), '2026');
  assert.equal(parseWrapYear('26'), '');
  assert.equal(parseWrapYear('all'), '');
  assert.equal(parseWrapYear('20266'), '');
  assert.equal(parseWrapYear(undefined), '');
});

test('cards keep the server order and are given their films from the library', () => {
  const cards = readableCards({
    cards: [
      { type: 'total', watches: 41, per_month: 3.4, prev_year: null, diff: null },
      { type: 'top', id: 41, watched_on: '2026-08-23', only_one: false },
      { type: 'films', ids: [8, 43, 999] },
      { type: 'busiest', month: 7, count: 10, ids: [43, 43, 8] },
      { type: 'genres', items: [{ name: '劇情', count: 13 }, { name: '', count: 2 }] },
      { type: 'rewatch', items: [{ id: 43, count: 3 }, { id: 999, count: 2 }] },
      { type: 'habit', average: 8.5, lowest_id: 8, lowest_score: 5.5, distribution: [{ label: '10', count: 4 }, { label: '9+', count: 0 }] },
    ],
  }, byId);
  assert.deepEqual(cards.map((card) => card.type), ['total', 'top', 'films', 'busiest', 'genres', 'rewatch', 'habit']);
  assert.deepEqual(cards.map((card) => card.key), ['total-0', 'top-1', 'films-2', 'busiest-3', 'genres-4', 'rewatch-5', 'habit-6']);
  assert.equal(cards[1].item.id, 41);
  assert.deepEqual(cards[2].films.map((item) => item.id), [8, 43], 'a film that has left the library is dropped');
  assert.deepEqual(cards[3].films.map((item) => item.id), [43, 43, 8], 'the same film twice in a month stays twice');
  assert.deepEqual(cards[4].rows, [{ name: '劇情', count: 13 }]);
  assert.deepEqual(cards[5].rows.map((row) => [row.item.id, row.count]), [[43, 3]]);
  assert.equal(cards[6].lowest.id, 8);
  assert.equal(cards[6].rows.length, 2);
});

test('an unknown kind of card is skipped, and so is one that cannot be drawn', () => {
  const cards = readableCards({
    cards: [
      { type: 'total', watches: 1 },
      { type: 'soundtrack', minutes: 300 },
      null,
      'total',
      { type: 'top', id: 999 },
      { type: 'films', ids: [999] },
      { type: 'busiest', month: 13, count: 4 },
      { type: 'genres', items: [] },
      { type: 'rewatch', items: [{ id: 999, count: 2 }] },
      { type: 'habit', average: null },
      { type: 'total' },
      { type: 'top', id: 8, only_one: true },
    ],
  }, byId);
  assert.deepEqual(cards.map((card) => card.type), ['total', 'top']);
  assert.deepEqual(cards.map((card) => card.key), ['total-0', 'top-1']);
});

test('readableCards survives an answer with no cards at all', () => {
  assert.deepEqual(readableCards(null, byId), []);
  assert.deepEqual(readableCards({}, byId), []);
  assert.deepEqual(readableCards({ cards: 'x' }, byId), []);
  assert.deepEqual(readableCards({ cards: [{ type: 'top', id: 8 }] }, null), []);
});

test('habit is drawn without a lowest film when that film is gone', () => {
  const [card] = readableCards({ cards: [{ type: 'habit', average: 7, lowest_id: 999, distribution: null }] }, byId);
  assert.equal(card.lowest, null);
  assert.deepEqual(card.rows, []);
});

test('clampIndex keeps the card number inside the deck', () => {
  assert.equal(clampIndex(-1, 6), 0);
  assert.equal(clampIndex(6, 6), 5);
  assert.equal(clampIndex(2.4, 6), 2);
  assert.equal(clampIndex(3, 0), 0);
  assert.equal(clampIndex('x', 6), 0);
});

test('a tap on the left half goes back, on the right half forward', () => {
  assert.equal(tapStep(10, 0, 390), -1);
  assert.equal(tapStep(194, 0, 390), -1);
  assert.equal(tapStep(195, 0, 390), 1);
  assert.equal(tapStep(700, 425, 430), 1, 'the column is centred on a desktop');
  assert.equal(tapStep(500, 425, 430), -1);
  assert.equal(tapStep(10, 0, 0), 0);
});

test('arrow keys, page keys and space move; anything else does not', () => {
  assert.equal(keyStep('ArrowLeft'), -1);
  assert.equal(keyStep('ArrowRight'), 1);
  assert.equal(keyStep('PageDown'), 1);
  assert.equal(keyStep(' '), 1);
  assert.equal(keyStep('Enter'), 0);
  assert.equal(keyStep('a'), 0);
});

test('the count-up starts at zero, ends on the number, and never passes it', () => {
  assert.equal(countUpValue(41, 0), '0');
  assert.equal(countUpValue(41, 1), '41');
  assert.equal(countUpValue(41, 2), '41');
  assert.equal(countUpValue(41, -1), '0');
  assert.equal(countUpValue(8.5, 1, 1), '8.5');
  assert.equal(countUpValue(8.5, 0.5, 1), '7.4');
  assert.equal(countUpValue(null, 1), '0');
  let last = -1;
  for (let step = 0; step <= 20; step += 1) {
    const value = Number(countUpValue(41, step / 20));
    assert.ok(value >= last && value <= 41);
    last = value;
  }
});

test('the poster fan is symmetric: upright and highest in the middle', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => fanPose(i, 5)), [
    { rotate: -9, lift: 0 }, { rotate: -4.5, lift: -4.5 }, { rotate: 0, lift: -9 }, { rotate: 4.5, lift: -4.5 }, { rotate: 9, lift: 0 },
  ]);
  assert.deepEqual([0, 1].map((i) => fanPose(i, 2)), [{ rotate: -2.25, lift: -6.75 }, { rotate: 2.25, lift: -6.75 }]);
  assert.deepEqual(fanPose(0, 1), { rotate: 0, lift: -9 });
  assert.deepEqual(fanPose(0, 0), { rotate: 0, lift: -9 });
});

test('a film colour too dark to read on ink gives way to paper', () => {
  assert.equal(accentOnInk('#e0523f'), '#e0523f');
  assert.equal(accentOnInk('#ffe61a'), '#ffe61a');
  assert.equal(accentOnInk('#1a1a1e'), '#f6f5f1');
  assert.equal(accentOnInk('#2b3ff2'), '#f6f5f1', 'cobalt on ink is about 2:1');
  assert.equal(accentOnInk(''), '#f6f5f1');
  assert.equal(accentOnInk('red'), '#f6f5f1');
});

test('month abbreviations are numbered from 1', () => {
  assert.equal(MONTH_ABBR[1], 'Jan');
  assert.equal(MONTH_ABBR[7], 'Jul');
  assert.equal(MONTH_ABBR[12], 'Dec');
  assert.equal(MONTH_ABBR.length, 13);
});
