import { useEffect, useId, useState } from 'react';
import { apiGet } from '../../api/client.js';
import { useLanguage } from '../../i18n/index.jsx';
import Poster from './Poster.jsx';
import './filmPicker.css';

/**
 * Type a title, pick the film from the catalogue's answers.
 *
 *   <FilmPicker query={text} onQuery={setText} picked={film} onPick={setFilm} />
 *   <FilmPicker … moviesOnly />        leaves series out of the answers
 *
 * The text and the pick are both the caller's: a form that accepts a bare title can
 * read `query` when nothing was picked. `onPick(null)` is "choose another".
 * A picked film is one answer of GET /api/movies/search, untouched.
 * Colours follow the block it sits in (current text colour).
 */

const MIN_CHARS = 2;
const MAX_CHARS = 100;
const WAIT_MS = 300;
const SHOWN = 8;

export const filmYear = (film) => (film?.release_date || '').slice(0, 4);

export default function FilmPicker({ query, onQuery, picked, onPick, moviesOnly = false, label, placeholder, className = '' }) {
  const { t } = useLanguage();
  const inputId = useId();
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState({ key: '', status: 'idle', results: [] });

  const text = query.trim();
  const searching = !picked && text.length >= MIN_CHARS;
  const key = `${text}\n${attempt}`;

  useEffect(() => {
    if (!searching) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiGet('/api/movies/search', { params: { query: text }, signal: controller.signal })
        .then((list) => setAnswer({ key, status: 'ready', results: Array.isArray(list) ? list : [] }))
        .catch((error) => {
          if (error?.name !== 'AbortError') setAnswer({ key, status: 'error', results: [] });
        });
    }, WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searching, text, key]);

  // An answer for an older text is not shown; until the new one lands this is "searching".
  const status = !searching ? 'idle' : answer.key === key ? answer.status : 'loading';
  const results = status === 'ready'
    ? answer.results.filter((film) => !moviesOnly || film.media_type === 'movie').slice(0, SHOWN)
    : [];
  const mediaLabel = (film) => (film.is_anime ? t('mediaAnime') : film.media_type === 'tv' ? t('mediaTv') : t('mediaMovie'));

  if (picked) {
    return (
      <div className={`fp ${className}`.trim()}>
        <span className="fp-label cr-mono">{label || t('pickerLabel')}</span>
        <div className="fp-picked">
          <Poster item={picked} w={154} decorative className="fp-poster" />
          <div className="fp-picked-text">
            <strong className="fp-title">{picked.title}</strong>
            <span className="cr-mono">{[filmYear(picked), mediaLabel(picked)].filter(Boolean).join(' · ')}</span>
            <button type="button" className="fp-change" onClick={() => onPick(null)}>{t('pickerChange')}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`fp ${className}`.trim()}>
      <label className="fp-label cr-mono" htmlFor={inputId}>{label || t('pickerLabel')}</label>
      <input
        id={inputId}
        className="fp-input"
        type="search"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        placeholder={placeholder || t('pickerPlaceholder')}
        maxLength={MAX_CHARS}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
      />
      <div className="fp-status cr-mono" role="status" aria-live="polite">
        {status === 'loading' ? t('pickerSearching') : null}
        {status === 'ready' && results.length === 0 ? t('pickerNone') : null}
        {status === 'error' ? (
          <>
            {t('pickerError')}
            <button type="button" className="fp-retry" onClick={() => setAttempt((n) => n + 1)}>{t('retry')}</button>
          </>
        ) : null}
      </div>
      {results.length > 0 ? (
        <ul className="fp-list">
          {results.map((film) => (
            <li key={`${film.media_type}-${film.tmdb_id}`}>
              <button type="button" className="fp-row" onClick={() => onPick(film)}>
                <Poster item={film} w={92} decorative className="fp-thumb" />
                <span className="fp-row-text">
                  <span className="fp-title">{film.title}</span>
                  <span className="cr-mono">{[filmYear(film), mediaLabel(film)].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
