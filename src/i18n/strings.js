// The plain-function half of the language layer, kept free of React so it can be tested.

export const LANGS = ['zh', 'en'];
export const DEFAULT_LANG = 'zh';

// A new key on purpose. The old one ('cineroom_lang') was written as 'en' for every
// visitor, including those who never chose, so it says nothing about what they want.
export const LANG_KEY = 'cinerooms_lang';

export function readStoredLang(storage) {
  try {
    const value = storage?.getItem(LANG_KEY);
    return LANGS.includes(value) ? value : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

export function storeLang(storage, lang) {
  try {
    storage?.setItem(LANG_KEY, lang);
  } catch {
    /* private mode or storage disabled: the choice lasts for this visit only */
  }
}

/**
 * One flat table per language. Shared strings keep their bare key ('retry'); a page's
 * strings are prefixed with the page name ('home.title'), so two pages can never
 * collide and nobody has to read another page's file before naming a key.
 */
export function buildDictionary(common, pages = {}) {
  const dictionary = {};
  for (const lang of LANGS) {
    const table = { ...(common?.[lang] || {}) };
    for (const [page, strings] of Object.entries(pages)) {
      for (const [key, value] of Object.entries(strings?.[lang] || {})) {
        table[`${page}.${key}`] = value;
      }
    }
    dictionary[lang] = table;
  }
  return dictionary;
}

// translate(d, 'zh', 'exportDone', { reviews: 40 }): fills {reviews}. A key missing in
// one language falls back to the other, then to the key itself, so a gap is visible
// on screen instead of rendering as an empty string.
export function translate(dictionary, lang, key, vars) {
  const other = lang === 'en' ? 'zh' : 'en';
  const text = dictionary?.[lang]?.[key] ?? dictionary?.[other]?.[key] ?? key;
  if (!vars || typeof text !== 'string') return text;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}
