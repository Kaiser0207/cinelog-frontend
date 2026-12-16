import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogNo, displayTitle, hasCjk, secondaryTitle, titleSegments } from '../src/lib/titles.js';

const film = { id: 43, catalog_number: 40, title: 'Resident Evil', title_zh: '惡靈古堡：爆發夜', title_en: 'Resident Evil', original_title: 'Resident Evil' };
const bare = { id: 42, title: 'Tony', title_zh: null, title_en: null, original_title: null };

test('the big title follows the interface language', () => {
  assert.equal(displayTitle(film, 'zh'), '惡靈古堡：爆發夜');
  assert.equal(displayTitle(film, 'en'), 'Resident Evil');
});

test('titles not filled in yet fall back to the stored title', () => {
  assert.equal(displayTitle(bare, 'zh'), 'Tony');
  assert.equal(displayTitle(bare, 'en'), 'Tony');
  assert.equal(displayTitle({ title: 'X', title_zh: '  ' }, 'zh'), 'X');
  assert.equal(displayTitle(null, 'zh'), '');
});

test('the small title is the other language', () => {
  assert.equal(secondaryTitle(film, 'zh'), 'Resident Evil');
  assert.equal(secondaryTitle(film, 'en'), '惡靈古堡：爆發夜');
});

test('no small title when it would repeat the big one', () => {
  assert.equal(secondaryTitle(bare, 'zh'), null);
  assert.equal(secondaryTitle(bare, 'en'), null);
  assert.equal(secondaryTitle({ title: 'Tony', title_en: 'TONY' }, 'zh'), null);
  assert.equal(secondaryTitle(null, 'zh'), null);
});

test('the original title fills in when the other language is missing', () => {
  const kokuho = { title: '國寶', title_zh: '國寶', title_en: null, original_title: '国宝' };
  assert.equal(secondaryTitle(kokuho, 'zh'), '国宝');
  assert.equal(secondaryTitle(kokuho, 'en'), '国宝');
});

test('a CJK title only breaks after a colon, interpunct, dash or space', () => {
  assert.deepEqual(titleSegments('惡靈古堡：爆發夜'), ['惡靈古堡：', '爆發夜']);
  assert.deepEqual(titleSegments('劇場版 吉伊卡哇 人魚島的秘密'), ['劇場版', '吉伊卡哇', '人魚島的秘密']);
  assert.deepEqual(titleSegments('蜘蛛人:新紀元'), ['蜘蛛人:', '新紀元']);
  assert.deepEqual(titleSegments('天氣之子・新海誠—特別版'), ['天氣之子・', '新海誠—', '特別版']);
  assert.deepEqual(titleSegments('國寶'), ['國寶']);
});

test('a Latin title stays whole and wraps on its own', () => {
  assert.deepEqual(titleSegments('Spider-Man: Brand New Day'), ['Spider-Man: Brand New Day']);
  assert.deepEqual(titleSegments('  '), []);
  assert.deepEqual(titleSegments(null), []);
});

test('hasCjk covers Chinese, kana and hangul', () => {
  assert.equal(hasCjk('國寶'), true);
  assert.equal(hasCjk('ちいかわ'), true);
  assert.equal(hasCjk('기생충'), true);
  assert.equal(hasCjk('Tony'), false);
  assert.equal(hasCjk(null), false);
});

test('the catalogue number is three digits', () => {
  assert.equal(catalogNo(film), '040');
  assert.equal(catalogNo({ id: 7 }), '007');
  assert.equal(catalogNo(null), '');
});
