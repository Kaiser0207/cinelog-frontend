import test from 'node:test';
import assert from 'node:assert/strict';
import { afterTap, casePose, caseSearch, dottedDate, noteExcerpt, parseCaseState, scoreRows } from '../src/components/case/caseModel.js';

test('an unknown ?s= is the front', () => {
  assert.equal(parseCaseState('back'), 'back');
  assert.equal(parseCaseState('open'), 'open');
  assert.equal(parseCaseState('front'), 'front');
  assert.equal(parseCaseState('zoom'), 'front');
  assert.equal(parseCaseState(null), 'front');
});

test('scoreRows keeps the printed order and drops parts that were never scored', () => {
  const rows = scoreRows({ emotion: 9, pacing: 10, acting: 9, cinematography: 10, soundtrack: 9.5, story: 8.5 });
  assert.deepEqual(rows.map((row) => row.key), ['story', 'acting', 'cinematography', 'soundtrack', 'emotion', 'pacing']);
  assert.deepEqual(rows[0], { key: 'story', value: 8.5, percent: 85 });
  assert.deepEqual(scoreRows({ story: null, acting: 7, emotion: 0 }).map((row) => [row.key, row.percent]), [['acting', 70], ['emotion', 0]]);
  assert.deepEqual(scoreRows(null), []);
  assert.equal(scoreRows({ story: 12 })[0].percent, 100);
});

test('a tap on the case turns it over, shuts it, or steps out of the zoom', () => {
  assert.deepEqual(afterTap('front', false), { state: 'back', zoom: false });
  assert.deepEqual(afterTap('back', false), { state: 'front', zoom: false });
  assert.deepEqual(afterTap('back', true), { state: 'back', zoom: false });
  assert.deepEqual(afterTap('open', false), { state: 'front', zoom: false });
});

test('the zoom pose only exists on the back', () => {
  assert.equal(casePose('back', true), 'zoom');
  assert.equal(casePose('back', false), 'back');
  assert.equal(casePose('open', true), 'open');
  assert.equal(casePose('front', true), 'front');
});

test('caseSearch keeps other parameters and leaves the front bare', () => {
  assert.equal(caseSearch(new URLSearchParams('s=open&x=1'), 'front').toString(), 'x=1');
  assert.equal(caseSearch(new URLSearchParams(''), 'back').toString(), 's=back');
  assert.equal(caseSearch(new URLSearchParams('s=back'), 'back', true).toString(), 's=back&z=1');
  assert.equal(caseSearch(new URLSearchParams('s=back&z=1'), 'open', true).toString(), 's=open');
  assert.equal(caseSearch(new URLSearchParams('s=back&z=1'), 'back').toString(), 's=back');
});

test('noteExcerpt strips Markdown, collapses whitespace and cuts with an ellipsis', () => {
  assert.equal(noteExcerpt('# 標題\n\n這是**很好**的 [電影](https://x.y)。\n> 引用\n- 項目'), '標題 這是很好的 電影。 引用 項目');
  assert.equal(noteExcerpt('一二三四五六', 4), '一二三四⋯⋯');
  assert.equal(noteExcerpt('一二三四', 4), '一二三四');
  assert.equal(noteExcerpt('   \n '), '');
  assert.equal(noteExcerpt(null), '');
  assert.equal(noteExcerpt('![劇照](a.jpg) 開場'), '開場');
});

test('dottedDate prints the date the way the back of the case does', () => {
  assert.equal(dottedDate('2026-10-08'), '2026.10.08');
  assert.equal(dottedDate(''), '');
  assert.equal(dottedDate(undefined), '');
});
