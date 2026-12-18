import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { buildDictionary, readStoredLang, storeLang, translate } from './strings.js';
import common from './common.js';
import home from './home.js';
import diary from './diary.js';
import search from './search.js';
import stats from './stats.js';
import wrap from './wrap.js';
import caseStrings from './case.js';
import review from './review.js';
import share from './share.js';
import add from './add.js';
import edit from './edit.js';
import suggestions from './suggestions.js';
import about from './about.js';
import data from './data.js';
import auth from './auth.js';
import want from './want.js';
import lists from './lists.js';

const DICTIONARY = buildDictionary(common, {
  home, diary, search, stats, wrap, case: caseStrings, review, share, add, edit, suggestions, about, data, auth, want, lists,
});

const LanguageContext = createContext(null);

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => readStoredLang(storage()));

  // Stored only when the visitor actually chooses, never on load.
  const setLang = useCallback((next) => {
    if (next !== 'zh' && next !== 'en') return;
    setLangState(next);
    storeLang(storage(), next);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  }, [lang]);

  const value = useMemo(() => ({
    lang,
    setLang,
    t: (key, vars) => translate(DICTIONARY, lang, key, vars),
    // Kept for the old components that still call it.
    toggleLanguage: () => setLang(lang === 'en' ? 'zh' : 'en'),
  }), [lang, setLang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within a LanguageProvider');
  return context;
}
