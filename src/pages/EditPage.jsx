import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { adminToken, apiGet, apiSend, apiUrl } from '../api/client.js';
import { seasonList } from '../components/add/addModel.js';
import EpisodePicker from '../components/add/EpisodePicker.jsx';
import { useAdmin } from '../components/AdminAuth.jsx';
import {
  PARTS, SCORE_REST, backdropChoices, blockedKey, buildUpdate, canSwitchMode, cleanScore, computeTotal, draftKey, formFromReview, isDirty,
  isSeries, pickDraft, saveErrorKey, seenElsewhere, startParts, thumbUrl, uploadErrorKey, watchDraft, watchEditBody, watchEditProblem, watchRows,
} from '../components/editor/editModel.js';
import MusicPicker from '../components/editor/MusicPicker.jsx';
import { clearLocalDraft, deleteServerDraft, readLocalDraft, useDraft } from '../components/editor/useDraft.js';
import { usePageMetadata } from '../components/RouteMetadata.jsx';
import { useToast } from '../components/Toast.jsx';
import { Cta } from '../components/shared/Pill.jsx';
import Poster from '../components/shared/Poster.jsx';
import Seg from '../components/shared/Seg.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { cssVars } from '../lib/colors.js';
import { formatDay, taipeiToday } from '../lib/dates.js';
import { formatEpisodeRun } from '../lib/episodes.js';
import { tmdb } from '../lib/img.js';
import { formatScore } from '../lib/score.js';
import { useGoBack } from '../lib/useGoBack.js';
import { displayTitle } from '../lib/titles.js';
import './EditPage.css';

const PART_LABELS = {
  story: 'scoreStory', acting: 'scoreActing', cinematography: 'scoreCinematography', soundtrack: 'scoreSoundtrack', emotion: 'scoreEmotion', pacing: 'scorePacing',
};
const AI_MIN_TEXT = 20;

function Top({ fallback = '/', status = null }) {
  const { t } = useLanguage();
  const goBack = useGoBack(fallback);
  return (
    <>
      <div className="ed-top">
        <button type="button" className="ed-round" aria-label={t('back')} onClick={goBack}><span aria-hidden="true">←</span></button>
        <p className="cr-mono">{t('edit.crumb')}</p>
        <span className="ed-round-space" aria-hidden="true" />
      </div>
      <h1 className="ed-title">{t('edit.display')}</h1>
      {status}
    </>
  );
}

const clock = (iso, lang) => {
  const time = new Date(iso);
  if (Number.isNaN(time.getTime())) return '';
  return time.toLocaleTimeString(lang === 'en' ? 'en-GB' : 'zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
};
const dayAndClock = (iso, lang) => {
  const time = new Date(iso);
  if (Number.isNaN(time.getTime())) return '';
  return `${time.getMonth() + 1}/${time.getDate()} ${clock(iso, lang)}`;
};

/** The six swatches of the poster, each with the whole palette it would give. */
function useSwatches(posterPath) {
  const [answer, setAnswer] = useState({ key: '', status: 'idle', auto: null, swatches: [] });
  const key = posterPath || '';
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

/**
 * A text field as tall as what is written in it, so the page scrolls and not the field.
 * The height comes from a hidden copy of the text in the same grid cell (see .ed-grow),
 * so nothing is measured and the page never jumps while typing.
 */
function GrowingText({ value, onChange, className, ...rest }) {
  return (
    <div className="ed-grow" data-value={value}>
      <textarea className={className} value={value} onChange={(event) => onChange(event.target.value)} {...rest} />
    </div>
  );
}

function ScoreRow({ label, sliderLabel, value, onChange, step, big = false }) {
  const { t } = useLanguage();
  const shown = value === null ? SCORE_REST : value;
  return (
    <div className={big ? 'ed-score' : 'ed-part'} data-empty={value === null ? '' : undefined}>
      {label ? <span className="ed-part-name">{label}</span> : null}
      <output className="ed-num">{value === null ? '–' : formatScore(value)}</output>
      <input
        className="ed-range"
        type="range"
        min="0"
        max="10"
        step={step}
        value={shown}
        style={{ '--fill': `${shown * 10}%` }}
        aria-label={sliderLabel}
        aria-valuetext={value === null ? t('edit.partNone') : formatScore(value)}
        onChange={(event) => onChange(cleanScore(event.target.value))}
      />
    </div>
  );
}

/** The pencil on a watch's "change" button. */
function Pencil() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11.2 2.3l2.5 2.5-8 8-3.2.7.7-3.2z" />
      <path d="M9.6 3.9l2.5 2.5" />
    </svg>
  );
}

/** One watch being changed: its day, and for a series its episodes. */
function WatchEditor({ row, rows, seasons, series, busy, onSave, onCancel }) {
  const { t } = useLanguage();
  const today = taipeiToday();
  const [draft, setDraft] = useState(() => watchDraft(row));
  // A record with no episodes yet starts on the first season when some are picked.
  const season = draft.season ?? seasons[0]?.season_number ?? 1;
  const whole = { ...draft, season };
  const problem = watchEditProblem(row, whole, rows, today);

  return (
    <div className="ed-watch-edit">
      <input
        className="ed-date"
        type="date"
        aria-label={t('edit.watchDayLabel')}
        value={draft.date}
        max={today}
        onChange={(event) => setDraft((current) => ({ ...current, date: event.target.value }))}
      />
      {series ? (
        <EpisodePicker
          seasons={seasons}
          season={season}
          onSeason={(next, keepRange) => setDraft((current) => ({ ...current, season: next, range: keepRange ? current.range : null }))}
          range={draft.range}
          onRange={(range) => setDraft((current) => ({ ...current, season, range }))}
          watched={seenElsewhere(rows, row.id, season)}
        />
      ) : null}
      {problem === 'taken' ? <p className="ed-note" role="status">{t('edit.watchAlready')}</p> : null}
      <span className="ed-confirm">
        <button type="button" className="ed-chip" data-main="" disabled={busy || Boolean(problem)} onClick={() => onSave(watchEditBody(whole))}>
          {t('edit.watchSave')}
        </button>
        <button type="button" className="ed-chip" disabled={busy} onClick={onCancel}>{t('edit.watchKeep')}</button>
      </span>
    </div>
  );
}

function Watches({ review, onChanged }) {
  const { t, lang } = useLanguage();
  const { addToast } = useToast();
  const series = isSeries(review);
  const rows = watchRows(review);
  const seasons = useMemo(() => seasonList(review.movie?.seasons), [review.movie?.seasons]);
  const today = taipeiToday();
  const [day, setDay] = useState('');
  const [confirming, setConfirming] = useState(null);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  // `done` is the words of the toast, or a function of the answer that gives them.
  const run = async (work, done) => {
    if (busy) return false;
    setBusy(true);
    setNote('');
    let ok = true;
    try {
      const answer = await work();
      addToast(typeof done === 'function' ? done(answer) : done, 'success');
      setConfirming(null);
      setEditing(null);
      await onChanged();
    } catch (error) {
      ok = false;
      setNote(t(error?.status === 409 ? 'edit.watchAlready' : 'edit.watchFailed'));
    }
    setBusy(false);
    return ok;
  };
  const add = () => {
    if (!day || day > today) return;
    if (rows.some((row) => row.date === day)) {
      setNote(t('edit.watchAlready'));
      return;
    }
    run(() => apiSend('POST', '/api/log', { tmdb_id: review.movie.tmdb_id, watched_date: day }), t('edit.watchAdded', { date: formatDay(day, lang, { year: true }) }))
      .then((ok) => { if (ok) setDay(''); });
  };
  const change = (row, body) => run(
    () => apiSend('PUT', `/api/reviews/${review.id}/watch/${row.id}`, body),
    (answer) => t(answer?.joined ? 'edit.watchJoined' : 'edit.watchChanged', { date: formatDay(body.watched_date, lang, { year: true }) }),
  );
  const title = review.movie?.title || '';

  return (
    <>
      {rows.length === 0 ? <p className="ed-note">{t('edit.watchesNone')}</p> : null}
      <ul className="ed-watches">
        {rows.map((row) => {
          const date = formatDay(row.date, lang, { year: true });
          return (
            <li key={row.id}>
              <p>
                <b>{date}</b>
                {series ? <span className="cr-mono">{row.run ? formatEpisodeRun(row.run, lang) : t('edit.watchNoEpisodes')}</span> : null}
              </p>
              {editing === row.id ? (
                <WatchEditor
                  row={row}
                  rows={rows}
                  seasons={seasons}
                  series={series}
                  busy={busy}
                  onSave={(body) => change(row, body)}
                  onCancel={() => { setEditing(null); setNote(''); }}
                />
              ) : confirming === row.id ? (
                <span className="ed-confirm">
                  <button
                    type="button"
                    className="ed-chip"
                    data-danger=""
                    disabled={busy}
                    onClick={() => run(() => apiSend('DELETE', `/api/reviews/${review.id}/watch/${row.id}`), t('edit.watchDeleted', { date }))}
                  >
                    {t('edit.watchDeleteConfirm')}
                  </button>
                  <button type="button" className="ed-chip" disabled={busy} onClick={() => setConfirming(null)}>{t('edit.watchDeleteCancel')}</button>
                </span>
              ) : (
                <span className="ed-acts">
                  <button type="button" className="ed-x" aria-label={t('edit.watchEdit', { date })} onClick={() => { setEditing(row.id); setConfirming(null); setNote(''); }}>
                    <Pencil />
                  </button>
                  <button type="button" className="ed-x" aria-label={t('edit.watchDelete', { date })} onClick={() => { setConfirming(row.id); setEditing(null); }}>
                    <span aria-hidden="true">×</span>
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {series ? (
        <Cta as={Link} variant="ghost" className="ed-second" to={`/add?tmdb=${review.movie.tmdb_id}&type=tv&q=${encodeURIComponent(title)}`}>
          {t('edit.watchAddSeries')}
        </Cta>
      ) : (
        <div className="ed-add-day">
          <input className="ed-date" type="date" aria-label={t('edit.watchAddLabel')} value={day} max={today} onChange={(event) => { setDay(event.target.value); setNote(''); }} />
          <button type="button" className="ed-chip" disabled={!day || day > today || busy} onClick={add}>{t('edit.watchAdd')}</button>
        </div>
      )}
      {note ? <p className="ed-note" role="alert">{note}</p> : null}
    </>
  );
}

function Cover({ review, value, onChange }) {
  const { t } = useLanguage();
  const [uploading, setUploading] = useState(false);
  const [failed, setFailed] = useState('');
  // Every cover this visit has had stays on offer, so "automatic" can be undone.
  const [seen, setSeen] = useState(() => [value, review.custom_backdrop_url].filter(Boolean));
  if (value && !seen.includes(value)) setSeen([...seen, value]);
  const choices = backdropChoices(review, seen, (path) => tmdb(path, 1280));

  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploading) return;
    setUploading(true);
    setFailed('');
    let status = null;
    try {
      const data = new FormData();
      data.append('file', file);
      status = 0;
      const res = await fetch(apiUrl('/api/upload'), { method: 'POST', headers: { Authorization: `Bearer ${adminToken()}` }, body: data });
      status = res.status;
      if (!res.ok) throw new Error(String(res.status));
      const { url } = await res.json();
      if (!url) throw new Error('no address');
      onChange(/^https?:\/\//i.test(url) ? url : apiUrl(url));
    } catch {
      setFailed(uploadErrorKey(status));
    }
    setUploading(false);
  };

  return (
    <>
      <div className="ed-covers" role="radiogroup" aria-label={t('edit.coverLabel')}>
        <button type="button" role="radio" className="ed-cover-auto" aria-checked={!value} aria-label={t('edit.coverAutoLabel')} onClick={() => onChange('')}>
          <span className="cr-mono">{t('edit.coverAuto')}</span>
        </button>
        {choices.map((url, index) => (
          <button key={url} type="button" role="radio" aria-checked={url === value} aria-label={t('edit.coverOption', { n: index + 1 })} onClick={() => onChange(url)}>
            <img src={thumbUrl(url)} alt="" loading="lazy" />
          </button>
        ))}
      </div>
      {choices.length === 0 ? <p className="ed-note">{t('edit.coverNone')}</p> : null}
      <label className="ed-chip ed-upload" data-busy={uploading ? '' : undefined}>
        <input type="file" accept="image/*" className="cr-sr" disabled={uploading} onChange={upload} />
        {uploading ? t('edit.coverUploading') : t('edit.coverUpload')}
      </label>
      {failed ? <p className="ed-note" role="alert">{t(failed)}</p> : null}
    </>
  );
}

function EditForm({ review, base, initial, hadDraft, resumed, onReload, onFeatured }) {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const cameFrom = useLocation().state?.from;
  const { addToast } = useToast();
  const { reauth } = useAdmin();
  const [form, setForm] = useState(initial);
  // Every change goes through change(), so this is always the form as last set, even
  // inside a handler that started before the latest keystroke.
  const latest = useRef(initial);
  const draft = useDraft(review.id, base, { onServer: hadDraft, resumed });
  const [busy, setBusy] = useState('');
  const [errorKey, setErrorKey] = useState('');
  const [aiNote, setAiNote] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [sideNote, setSideNote] = useState('');

  const series = isSeries(review);
  const title = displayTitle(review.movie, lang);
  const year = (review.movie.release_date || '').slice(0, 4);
  const { status: swatchStatus, auto, swatches } = useSwatches(review.movie.poster_path);
  const chosen = swatches.find((swatch) => swatch.hex === form.colour);
  // Until the swatches arrive, the stored palette stands in when it is the one being shown.
  const stored = form.colour === base.colour ? review.colors : null;
  const colours = (form.colour ? chosen?.colors : auto) || stored;

  const change = (patch) => {
    const next = typeof patch === 'function' ? patch(latest.current) : { ...latest.current, ...patch };
    latest.current = next;
    setForm(next);
    setErrorKey('');
    draft.track(next);
  };

  const dirty = isDirty(form, base);
  const blocked = blockedKey(form);
  const total = computeTotal(form.parts);

  const publish = async () => {
    if (busy || blocked || !dirty) return;
    setBusy('publish');
    setErrorKey('');
    try {
      await apiSend('PUT', `/api/reviews/${review.id}`, buildUpdate(form, base));
      draft.stop();
      addToast(t('edit.published', { title }), 'success');
      const next = form.text.trim() ? `/review/${review.id}` : `/case/${review.id}`;
      // Opened from that very page: step back onto it. Putting it in this entry's place
      // would leave the same page twice in a row in the history.
      if (cameFrom === next && window.history.state?.idx > 0) navigate(-1);
      else navigate(next, { replace: true });
    } catch (error) {
      setErrorKey(saveErrorKey(error));
      setBusy('');
    }
  };

  const askAi = async () => {
    if (busy) return;
    if (form.text.trim().length < AI_MIN_TEXT) {
      setAiNote(t('edit.aiNeedText'));
      return;
    }
    setBusy('ai');
    setAiNote('');
    try {
      const scores = await apiSend('POST', '/api/ai/predict', { review_text: latest.current.text.slice(0, 10000) }, { invalidate: false });
      change((current) => ({
        ...current,
        mode: 'parts',
        parts: Object.fromEntries(PARTS.map((key) => [key, cleanScore(scores?.[key]) ?? current.parts[key]])),
        recommendation: typeof scores?.recommendation === 'string' && scores.recommendation ? scores.recommendation : current.recommendation,
        related: Array.isArray(scores?.related_movies) && scores.related_movies.length ? scores.related_movies.filter((name) => typeof name === 'string') : current.related,
      }));
      setAiNote(t('edit.aiDone'));
    } catch {
      setAiNote(t('edit.aiFailed'));
    }
    setBusy('');
  };

  const toggleFeatured = async () => {
    if (busy) return;
    setBusy('feature');
    setSideNote('');
    try {
      const result = await apiSend('POST', `/api/reviews/${review.id}/feature`);
      onFeatured(Boolean(result?.is_featured));
    } catch {
      setSideNote(t('edit.featuredFailed'));
    }
    setBusy('');
  };

  const remove = async () => {
    if (busy) return;
    setBusy('remove');
    setSideNote('');
    try {
      await apiSend('DELETE', `/api/reviews/${review.id}`);
      draft.stop();
      deleteServerDraft(review.id);
      addToast(t('edit.removed', { title }), 'success');
      navigate('/', { replace: true });
    } catch {
      setSideNote(t('edit.removeFailed'));
      setBusy('');
    }
  };

  const statusLine = draft.status === 'saved' ? t('edit.statusSaved', { time: clock(draft.savedAt, lang) }).trim()
    : draft.status === 'saving' ? t('edit.statusSaving')
      : draft.status === 'local' ? t('edit.statusLocal')
        : draft.status === 'dirty' ? t('edit.statusDirty')
          : t('edit.statusClean');

  return (
    <main className="ed">
      <Top fallback={`/case/${review.id}`} />

      <div className="ed-film" style={colours ? cssVars(colours) : undefined}>
        <Poster item={{ ...review.movie, colors: review.colors }} w={185} decorative className="ed-film-poster" />
        <div className="ed-film-text">
          <h2 className="ed-film-title">{title}</h2>
          <p className="cr-mono">{[t(series ? 'mediaTv' : 'mediaMovie'), year].filter(Boolean).join('　')}</p>
        </div>
      </div>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>01</span>{t('edit.stepText')}</h2>
        <GrowingText
          className="ed-text"
          value={form.text}
          onChange={(text) => change({ text })}
          aria-label={t('edit.textLabel')}
          placeholder={t('edit.textPlaceholder')}
          rows={8}
          maxLength={100000}
          spellCheck="false"
        />
        <p className="ed-count cr-mono">{t('edit.textCount', { n: Array.from(form.text).length })}</p>
      </section>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>02</span>{t('edit.stepScore')}</h2>
        {canSwitchMode(review, base) ? (
          <Seg
            block
            name={t('edit.modeLabel')}
            value={form.mode}
            onChange={(mode) => change((current) => (mode === 'parts' ? startParts(current) : { ...current, mode: 'overall', parts: base.parts }))}
            options={[{ value: 'overall', label: t('edit.modeOverall') }, { value: 'parts', label: t('edit.modeParts') }]}
          />
        ) : null}
        {form.mode === 'overall' ? (
          <>
            <ScoreRow big value={form.overall} step="0.1" sliderLabel={t('edit.scoreSlider')} onChange={(overall) => change({ overall })} />
            {form.overall === null ? (
              <p className="ed-note">{t('edit.scoreNone')}</p>
            ) : (
              <button type="button" className="ed-link" onClick={() => change({ overall: null })}>{t('edit.scoreClear')}</button>
            )}
          </>
        ) : (
          <>
            <div className="ed-total">
              <span className="cr-mono">{t('edit.total')}</span>
              <output className="ed-num">{total === null ? '–' : formatScore(total)}</output>
              <span className="ed-note">{t('edit.totalHint')}</span>
            </div>
            <div className="ed-parts">
              {PARTS.map((key) => (
                <ScoreRow
                  key={key}
                  label={t(PART_LABELS[key])}
                  sliderLabel={t('edit.partSlider', { name: t(PART_LABELS[key]) })}
                  value={form.parts[key]}
                  step="0.5"
                  onChange={(value) => change((current) => ({ ...current, parts: { ...current.parts, [key]: value } }))}
                />
              ))}
            </div>
          </>
        )}
        {series ? null : (
          <>
            <button type="button" className="ed-chip ed-ai" disabled={busy === 'ai'} aria-busy={busy === 'ai' || undefined} onClick={askAi}>
              {busy === 'ai' ? t('edit.aiScoring') : t('edit.aiScore')}
            </button>
            {aiNote ? <p className="ed-note" role="status">{aiNote}</p> : null}
          </>
        )}
      </section>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>03</span>{t('edit.stepMusic')}</h2>
        <MusicPicker
          reviewId={review.id}
          track={form.track}
          preview={form.preview}
          onTrack={(track) => change({ track, preview: null })}
          onPreview={(preview) => change({ preview })}
        />
      </section>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>04</span>{t('edit.stepWatches')}</h2>
        <Watches review={review} onChanged={onReload} />
      </section>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>05</span>{t('edit.stepColour')}</h2>
        {swatchStatus === 'ready' && swatches.length > 0 ? (
          <div className="ed-swatches" role="radiogroup" aria-label={t('edit.colourLabel')}>
            <button type="button" role="radio" className="ed-swatch-auto" aria-checked={!form.colour} aria-label={t('edit.colourAutoLabel')} onClick={() => change({ colour: null })}>
              <span className="cr-mono">{t('edit.colourAuto')}</span>
            </button>
            {swatches.map((swatch, index) => (
              <button
                key={swatch.hex}
                type="button"
                role="radio"
                aria-checked={swatch.hex === form.colour}
                aria-label={t('edit.colourOption', { n: index + 1, hex: swatch.hex })}
                style={{ '--sw': swatch.hex }}
                onClick={() => change({ colour: swatch.hex })}
              />
            ))}
          </div>
        ) : (
          <p className="ed-note" role="status">
            {!review.movie.poster_path ? t('edit.colourNoPoster') : swatchStatus === 'loading' ? t('edit.colourLoading') : t('edit.colourFailed')}
          </p>
        )}
      </section>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>06</span>{t('edit.stepCover')}</h2>
        <Cover review={review} value={form.backdrop} onChange={(backdrop) => change({ backdrop })} />
      </section>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>07</span>{t('edit.stepMore')}</h2>
        <div className="ed-more">
          <button type="button" className="ed-chip" role="switch" aria-checked={Boolean(review.is_featured)} aria-label={t('edit.featured')} disabled={busy === 'feature'} onClick={toggleFeatured}>
            {review.is_featured ? `★ ${t('edit.featuredOn')}` : `☆ ${t('edit.featuredOff')}`}
          </button>
          {confirmRemove ? (
            <span className="ed-confirm">
              <button type="button" className="ed-chip" data-danger="" disabled={busy === 'remove'} onClick={remove}>{t('edit.removeConfirm', { title })}</button>
              <button type="button" className="ed-chip" disabled={busy === 'remove'} onClick={() => setConfirmRemove(false)}>{t('edit.removeCancel')}</button>
            </span>
          ) : (
            <button type="button" className="ed-link ed-remove" onClick={() => setConfirmRemove(true)}>{t('edit.remove')}</button>
          )}
        </div>
        {confirmRemove ? <p className="ed-note">{t('edit.removeHint')}</p> : null}
        {sideNote ? <p className="ed-note" role="alert">{sideNote}</p> : null}
      </section>

      <div className="ed-bar">
        {errorKey || blocked ? (
          <p className="ed-error" role="alert">
            {t(errorKey || blocked)}
            {/* Signing in again reloads this page; what was typed comes back as the draft. */}
            {errorKey === 'edit.errorSession' ? <button type="button" className="ed-link" onClick={reauth}>{t('edit.signInAgain')}</button> : null}
          </p>
        ) : null}
        <p className="ed-status cr-mono" role="status" data-state={draft.status}>{statusLine}</p>
        <Cta disabled={Boolean(busy) || Boolean(blocked) || !dirty} aria-busy={busy === 'publish' || undefined} onClick={publish}>
          {busy === 'publish' ? t('edit.publishing') : dirty ? t('edit.publish') : t('edit.nothingToPublish')}
        </Cta>
      </div>
    </main>
  );
}

/** Loads the review and whatever draft there is, then asks which one to start from. */
function Editor({ reviewId }) {
  const { t, lang } = useLanguage();
  const [load, setLoad] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [choice, setChoice] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      apiGet(`/api/reviews/${reviewId}`, { signal }),
      // The list is asked first, so that having no draft is not a failed request.
      // A draft that cannot be read must not keep the editor shut.
      apiGet('/api/drafts', { admin: true, signal })
        .then((drafts) => (Array.isArray(drafts) && drafts.some((entry) => entry?.key === draftKey(reviewId))
          ? apiGet(`/api/drafts/${draftKey(reviewId)}`, { admin: true, signal })
          : null))
        .catch((error) => {
          if (error?.name === 'AbortError') throw error;
          return null;
        }),
    ])
      .then(([review, serverDraft]) => {
        if (!review?.movie || review.is_deleted) {
          setLoad({ status: 'missing' });
          return;
        }
        const base = formFromReview(review);
        setLoad({ status: 'ready', review, base, hadDraft: Boolean(serverDraft), offer: pickDraft(serverDraft, readLocalDraft(reviewId), base) });
      })
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        setLoad({ status: error?.status === 404 ? 'missing' : 'error' });
      });
    return () => controller.abort();
  }, [reviewId, attempt]);

  const reload = useCallback(async () => {
    const review = await apiGet(`/api/reviews/${reviewId}`).catch(() => null);
    if (review?.movie) setLoad((current) => (current.status === 'ready' ? { ...current, review } : current));
  }, [reviewId]);
  const setFeatured = useCallback((value) => {
    setLoad((current) => (current.status === 'ready' ? { ...current, review: { ...current.review, is_featured: value } } : current));
  }, []);

  if (load.status === 'loading') {
    return <main className="ed"><Top /><p className="ed-note ed-gate" role="status">{t('loading')}</p></main>;
  }
  if (load.status === 'error') {
    return (
      <main className="ed">
        <Top />
        <p className="ed-note ed-gate" role="alert">{t('edit.loadFailed')}</p>
        <div className="ed-actions"><Cta onClick={() => { setLoad({ status: 'loading' }); setAttempt((count) => count + 1); }}>{t('retry')}</Cta></div>
      </main>
    );
  }
  if (load.status === 'missing') {
    return (
      <main className="ed">
        <Top />
        <h2 className="ed-missing">{t('edit.missingTitle')}</h2>
        <p className="ed-note">{t('edit.missingBody')}</p>
        <div className="ed-actions"><Cta as={Link} to="/">{t('edit.backHome')}</Cta></div>
      </main>
    );
  }

  const { review, base, offer, hadDraft } = load;
  if (offer && !choice) {
    const when = dayAndClock(offer.savedAt, lang);
    const discard = () => {
      clearLocalDraft(reviewId);
      if (hadDraft) deleteServerDraft(reviewId);
      setChoice('published');
    };
    return (
      <main className="ed">
        <Top fallback={`/case/${reviewId}`} />
        <section className="ed-offer">
          <h2>{t('edit.offerTitle')}</h2>
          <p>{when ? t('edit.offerBody', { when }) : t('edit.offerBodyNoTime')}</p>
          <div className="ed-actions">
            <Cta onClick={() => setChoice('draft')}>{t('edit.offerResume')}</Cta>
            <Cta variant="ghost" className="ed-second" onClick={discard}>{t('edit.offerDiscard')}</Cta>
          </div>
        </section>
      </main>
    );
  }

  const resumed = choice === 'draft';
  return (
    <EditForm
      review={review}
      base={base}
      initial={resumed ? offer.form : base}
      hadDraft={hadDraft && choice !== 'published'}
      resumed={resumed}
      onReload={reload}
      onFeatured={setFeatured}
    />
  );
}

function Gate() {
  const { t } = useLanguage();
  const { requireAuth } = useAdmin();
  return (
    <main className="ed">
      <Top />
      <p className="ed-note ed-gate">{t('edit.gateBody')}</p>
      <div className="ed-actions">
        <Cta onClick={() => requireAuth(() => {})}>{t('edit.gateLogin')}</Cta>
      </div>
    </main>
  );
}

export default function EditPage() {
  const { t } = useLanguage();
  const { id } = useParams();
  const { isAdmin } = useAdmin();
  const reviewId = /^\d+$/.test(id || '') ? Number(id) : 0;
  usePageMetadata({ title: `${t('edit.title')} | CineRooms`, path: `/edit/${id}` });
  if (!isAdmin) return <Gate />;
  return <Editor key={reviewId} reviewId={reviewId} />;
}
