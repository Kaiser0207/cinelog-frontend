import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { apiGet, apiSend } from '../api/client.js';
import { useLibrary } from '../api/library.jsx';
import {
  buildLog, cleanScore, diaryLink, findLogged, logErrorKey, readPrefill, resolveDay,
} from '../components/add/addModel.js';
import { useAdmin } from '../components/AdminAuth.jsx';
import { usePageMetadata } from '../components/RouteMetadata.jsx';
import { useToast } from '../components/Toast.jsx';
import FilmPicker, { filmYear } from '../components/shared/FilmPicker.jsx';
import { Cta } from '../components/shared/Pill.jsx';
import Poster from '../components/shared/Poster.jsx';
import Seg from '../components/shared/Seg.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { cssVars } from '../lib/colors.js';
import { parseDay } from '../lib/dates.js';
import { genreNames } from '../lib/genres.js';
import { formatScore } from '../lib/score.js';
import { displayTitle } from '../lib/titles.js';
import './AddPage.css';

// Where the slider rests before a score is given. Shown dimmed; nothing is sent.
const SCORE_REST = 7.5;

// One shape for the film card, whether it came from the search or from the library.
const fromSearch = (film) => ({
  tmdb_id: film.tmdb_id, title: film.title, poster_path: film.poster_path || null, year: filmYear(film),
});
const fromLibrary = (item, lang) => ({
  tmdb_id: item.tmdb_id, title: displayTitle(item, lang), poster_path: item.poster_path || null, year: item.release_year ? String(item.release_year) : '',
});

function useGoBack() {
  const navigate = useNavigate();
  const leaving = useRef(false);
  return () => {
    // A second tap while the page fades out must not go back twice.
    if (leaving.current) return;
    leaving.current = true;
    // The router numbers its history entries; 0 means this page was opened directly.
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/');
  };
}

function Top() {
  const { t } = useLanguage();
  const goBack = useGoBack();
  return (
    <>
      <div className="ad-top">
        <button type="button" className="ad-round" aria-label={t('back')} onClick={goBack}><span aria-hidden="true">←</span></button>
        <p className="cr-mono">{t('add.crumb')}</p>
        <span className="ad-round-space" aria-hidden="true" />
      </div>
      <h1 className="ad-title">{t('add.display')}</h1>
    </>
  );
}

/** Six swatches from the poster, and what the film looks like in each. */
function useSwatches(posterPath, enabled) {
  const [answer, setAnswer] = useState({ key: '', status: 'idle', auto: null, swatches: [] });
  const key = enabled && posterPath ? posterPath : '';
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    apiGet('/api/colors/swatches', { params: { poster_path: key }, admin: true, signal: controller.signal })
      .then((data) => setAnswer({ key, status: 'ready', auto: data?.auto || null, swatches: Array.isArray(data?.swatches) ? data.swatches : [] }))
      .catch((error) => {
        if (error?.name !== 'AbortError') setAnswer({ key, status: 'error', auto: null, swatches: [] });
      });
    return () => controller.abort();
  }, [key]);
  if (!key) return { status: 'idle', auto: null, swatches: [] };
  return answer.key === key ? answer : { status: 'loading', auto: null, swatches: [] };
}

function LogForm() {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { items, today } = useLibrary();
  const [params] = useSearchParams();
  const prefill = useMemo(() => readPrefill(params), [params]);

  const [query, setQuery] = useState(prefill.query);
  const [film, setFilm] = useState(() => {
    const logged = prefill.series ? null : findLogged(items, prefill.tmdbId);
    return logged ? fromLibrary(logged, lang) : null;
  });
  const [fetching, setFetching] = useState(() => Boolean(prefill.tmdbId && !prefill.series && !findLogged(items, prefill.tmdbId)));
  const [dayMode, setDayMode] = useState('today');
  const [customDay, setCustomDay] = useState('');
  const [score, setScore] = useState(null);
  const [colour, setColour] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errorKey, setErrorKey] = useState('');

  // Arriving with a catalogue id for a film that is not in the library yet: ask for it once.
  useEffect(() => {
    if (!fetching) return undefined;
    const controller = new AbortController();
    apiGet(`/api/movies/${prefill.tmdbId}`, { signal: controller.signal })
      .then((data) => {
        if (data?.tmdb_id && data.media_type !== 'tv') setFilm((current) => current || fromSearch(data));
        setFetching(false);
      })
      .catch((error) => {
        // The title from the address is still in the search field as a fallback.
        if (error?.name !== 'AbortError') setFetching(false);
      });
    return () => controller.abort();
  }, [fetching, prefill.tmdbId]);

  const logged = film ? findLogged(items, film.tmdb_id) : null;
  const seen = logged?.watch_dates?.length || 0;
  const { status: swatchStatus, auto, swatches } = useSwatches(film?.poster_path, Boolean(film) && !logged);
  const autoHex = swatches.find((swatch) => swatch.colors?.c === auto?.c)?.hex || null;
  const chosenHex = colour || autoHex;
  const colours = logged ? logged.colors : swatches.find((swatch) => swatch.hex === chosenHex)?.colors || auto;

  const day = resolveDay(dayMode, customDay, today);
  const already = Boolean(logged && day && logged.watch_dates?.includes(day));
  const body = buildLog({ film, day, score, colour, autoColour: autoHex, logged: Boolean(logged) });
  const todayParts = parseDay(today);

  const pickFilm = (picked) => {
    setFilm(picked ? fromSearch(picked) : null);
    setColour(null);
    setErrorKey('');
  };

  const save = async (next) => {
    if (saving) return;
    // Nothing new to add on a day that is already there: go straight to the editor.
    if (already && next === 'edit') {
      navigate(`/edit/${logged.id}`);
      return;
    }
    if (!body || already) return;
    setSaving(true);
    setErrorKey('');
    try {
      const result = await apiSend('POST', '/api/log', body);
      addToast(t(result.created ? 'add.savedNew' : 'add.savedAgain', { title: film.title, n: result.watch_count }), 'success');
      navigate(next === 'edit' ? `/edit/${result.review_id}` : diaryLink(day));
    } catch (error) {
      setErrorKey(logErrorKey(error));
      setSaving(false);
    }
  };

  const shown = score === null ? SCORE_REST : score;
  const meta = [film?.year, logged ? genreNames(logged.genres, lang).join('・') : ''].filter(Boolean).join('　');

  return (
    <main className="ad">
      <Top />

      <section className="ad-step">
        <h2 className="ad-label cr-mono"><span>01</span>{t('add.stepFilm')}</h2>
        {film ? (
          <div className="ad-film" style={colours ? cssVars(colours) : undefined}>
            <Poster item={film} w={185} decorative className="ad-film-poster" />
            <div className="ad-film-text">
              <h3 className="ad-film-title">{film.title}</h3>
              {meta ? <p className="cr-mono">{meta}</p> : null}
              {seen ? <p className="ad-film-seen cr-mono">{t('add.seenBefore', { n: seen, next: seen + 1 })}</p> : null}
              <button type="button" className="ad-change" onClick={() => pickFilm(null)}>{t('add.change')}</button>
            </div>
          </div>
        ) : fetching ? (
          <p className="ad-note" role="status">{t('add.filmLoading')}</p>
        ) : (
          <>
            {prefill.series ? <p className="ad-note">{t('add.filmsOnly')}</p> : null}
            <FilmPicker
              query={query}
              onQuery={setQuery}
              picked={null}
              onPick={pickFilm}
              moviesOnly
              label={t('add.stepFilm')}
              placeholder={t('add.filmPlaceholder')}
              className="ad-picker"
            />
          </>
        )}
      </section>

      <section className="ad-step">
        <h2 className="ad-label cr-mono"><span>02</span>{t('add.stepDay')}</h2>
        <Seg
          block
          name={t('add.dayLabel')}
          value={dayMode}
          onChange={setDayMode}
          options={[
            { value: 'today', label: t('add.today', { date: todayParts ? `${todayParts.m}/${todayParts.d}` : '' }).trim() },
            { value: 'yesterday', label: t('add.yesterday') },
            { value: 'pick', label: t('add.pickDay') },
          ]}
        />
        {dayMode === 'pick' ? (
          <input
            className="ad-date"
            type="date"
            aria-label={t('add.pickDayLabel')}
            value={customDay}
            max={today}
            onChange={(event) => setCustomDay(event.target.value)}
          />
        ) : null}
        {already ? <p className="ad-note" role="status">{t('add.dayAlready')}</p> : null}
      </section>

      {logged ? (
        <p className="ad-note ad-kept">{t('add.keptAsIs')}</p>
      ) : (
        <>
          <section className="ad-step">
            <h2 className="ad-label cr-mono"><span>03</span>{t('add.stepScore')}</h2>
            <div className="ad-score" data-empty={score === null ? '' : undefined}>
              <output className="ad-num">{score === null ? '–' : formatScore(score)}</output>
              <input
                className="ad-range"
                type="range"
                min="0"
                max="10"
                step="0.1"
                value={shown}
                style={{ '--fill': `${shown * 10}%` }}
                aria-label={t('add.scoreSlider')}
                aria-valuetext={score === null ? t('add.scoreNone') : formatScore(score)}
                onChange={(event) => setScore(cleanScore(event.target.value))}
              />
            </div>
            {score === null ? (
              <p className="ad-note">{t('add.scoreNone')}</p>
            ) : (
              <button type="button" className="ad-change" onClick={() => setScore(null)}>{t('add.scoreClear')}</button>
            )}
          </section>

          {film ? (
            <section className="ad-step">
              <h2 className="ad-label cr-mono"><span>04</span>{t('add.stepColour')}</h2>
              {swatchStatus === 'ready' && swatches.length > 0 ? (
                <div className="ad-swatches" role="radiogroup" aria-label={t('add.colourLabel')}>
                  {swatches.map((swatch, index) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      role="radio"
                      aria-checked={swatch.hex === chosenHex}
                      aria-label={t('add.colourOption', { n: index + 1, hex: swatch.hex })}
                      style={{ '--sw': swatch.hex }}
                      onClick={() => setColour(swatch.hex)}
                    />
                  ))}
                </div>
              ) : (
                <p className="ad-note" role="status">
                  {!film.poster_path ? t('add.colourNoPoster') : swatchStatus === 'loading' ? t('add.colourLoading') : t('add.colourFailed')}
                </p>
              )}
            </section>
          ) : null}
        </>
      )}

      <div className="ad-actions">
        {errorKey ? <p className="ad-error" role="alert">{t(errorKey)}</p> : null}
        <Cta disabled={!body || saving || already} aria-busy={saving || undefined} onClick={() => save('diary')}>
          {saving ? t('add.saving') : t('add.save')}
        </Cta>
        <Cta variant="ghost" className="ad-second" disabled={saving || !(body || already)} onClick={() => save('edit')}>
          {already ? t('add.openEdit') : logged ? t('add.thenEdit') : t('add.thenWrite')}
        </Cta>
      </div>
    </main>
  );
}

function Gate() {
  const { t } = useLanguage();
  const { requireAuth } = useAdmin();
  return (
    <main className="ad">
      <Top />
      <p className="ad-note ad-gate">{t('add.gateBody')}</p>
      <div className="ad-actions">
        <Cta onClick={() => requireAuth(() => {})}>{t('add.gateLogin')}</Cta>
      </div>
    </main>
  );
}

export default function AddPage() {
  const { t } = useLanguage();
  const { isAdmin } = useAdmin();
  usePageMetadata({ title: `${t('add.title')} | CineRooms`, path: '/add' });
  return isAdmin ? <LogForm /> : <Gate />;
}
