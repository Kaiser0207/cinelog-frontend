import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { DEFAULT_LANG, LANG_KEY, buildDictionary, readStoredLang, storeLang, translate } from '../src/i18n/strings.js';
import common from '../src/i18n/common.js';

const store = (initial = {}) => {
  const data = { ...initial };
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, data };
};

test('the default language is Chinese', () => {
  assert.equal(DEFAULT_LANG, 'zh');
  assert.equal(readStoredLang(store()), 'zh');
  assert.equal(readStoredLang(null), 'zh');
});

test('the old storage key is ignored', () => {
  // The old site wrote 'en' here for every visitor, chosen or not.
  assert.equal(readStoredLang(store({ cineroom_lang: 'en' })), 'zh');
  assert.notEqual(LANG_KEY, 'cineroom_lang');
});

test('a real choice is read back', () => {
  const s = store();
  storeLang(s, 'en');
  assert.equal(s.data[LANG_KEY], 'en');
  assert.equal(readStoredLang(s), 'en');
  assert.equal(readStoredLang(store({ [LANG_KEY]: 'fr' })), 'zh');
});

test('storage that throws falls back quietly', () => {
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.equal(readStoredLang(broken), 'zh');
  assert.doesNotThrow(() => storeLang(broken, 'en'));
});

test('page strings are prefixed with the page name; shared ones are not', () => {
  const d = buildDictionary(
    { zh: { retry: '再試一次' }, en: { retry: 'Try again' } },
    { home: { zh: { title: '首頁' }, en: { title: 'Home' } }, diary: { zh: { title: '日誌' }, en: { title: 'Diary' } } },
  );
  assert.equal(translate(d, 'zh', 'retry'), '再試一次');
  assert.equal(translate(d, 'zh', 'home.title'), '首頁');
  assert.equal(translate(d, 'en', 'diary.title'), 'Diary');
});

test('a missing string falls back to the other language, then to the key', () => {
  const d = buildDictionary({ zh: { onlyZh: '只有中文' }, en: { onlyEn: 'English only' } });
  assert.equal(translate(d, 'en', 'onlyZh'), '只有中文');
  assert.equal(translate(d, 'zh', 'onlyEn'), 'English only');
  assert.equal(translate(d, 'zh', 'nowhere'), 'nowhere');
});

test('placeholders are filled; unknown ones are left alone', () => {
  const d = buildDictionary({ zh: { done: '已匯出 {reviews} 篇、{watches} 筆' }, en: {} });
  assert.equal(translate(d, 'zh', 'done', { reviews: 40, watches: 50 }), '已匯出 40 篇、50 筆');
  assert.equal(translate(d, 'zh', 'done', { reviews: 0 }), '已匯出 0 篇、{watches} 筆');
});

test('every string file has the same keys in both languages', async () => {
  const dir = new URL('../src/i18n/', import.meta.url);
  const files = readdirSync(dir).filter((name) => name.endsWith('.js') && name !== 'strings.js');
  assert.ok(files.includes('common.js') && files.length === 17, `found ${files.join(', ')}`);
  for (const name of files) {
    const strings = (await import(new URL(name, dir))).default;
    assert.deepEqual(Object.keys(strings.en).sort(), Object.keys(strings.zh).sort(), name);
    for (const lang of ['zh', 'en']) {
      for (const [key, value] of Object.entries(strings[lang])) {
        assert.ok(typeof value === 'string' && value.length > 0, `${name} ${lang}.${key}`);
      }
    }
  }
});

test('the shared file carries the strings the shell needs', () => {
  for (const key of ['tabHome', 'tabDiary', 'tabSearch', 'tabStats', 'tabAdd', 'menu', 'menuSuggest', 'menuInbox', 'menuAbout', 'menuLogout', 'exportAll', 'retry', 'loadErrorOutdated', 'tmdbNotice']) {
    assert.ok(common.zh[key], key);
  }
  assert.match(common.zh.tmdbNotice, /not endorsed or certified by TMDB/);
});
