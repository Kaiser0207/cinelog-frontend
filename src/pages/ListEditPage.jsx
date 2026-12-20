import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { apiGet } from '../api/client.js';
import { deleteList, readList, saveList } from '../api/lists.js';
import { useLibrary } from '../api/library.jsx';
import { useAdmin } from '../components/AdminAuth.jsx';
import { usePageMetadata } from '../components/RouteMetadata.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  DESCRIPTION_MAX, NOTE_MAX, TITLE_MAX, appended, appendedFromTmdb, candidates, draftBody, draftOf, draftProblem, entryKey, isChanged, moved,
  removedAt, tmdbCandidates, unloggedItem, withNote,
} from '../components/lists/listModel.js';
import NotReviewed from '../components/lists/NotReviewed.jsx';
import { useLoad } from '../components/lists/useLoad.js';
import { Cta } from '../components/shared/Pill.jsx';
import Poster from '../components/shared/Poster.jsx';
import { LoadError, Loading } from '../components/shared/StateViews.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { displayTitle } from '../lib/titles.js';
import { useGoBack } from '../lib/useGoBack.js';
import '../components/shared/filmPicker.css';
import './EditPage.css';
import './ListsPage.css';

const GAP = '　';
const two = (n) => String(n).padStart(2, '0');
// TMDB is asked once the typing pauses, and only for two characters or more.
const SEARCH_MIN = 2;
const SEARCH_WAIT_MS = 300;

/** TMDB's answers for what is typed: { status: 'idle' | 'loading' | 'ready' | 'error', results, retry }. */
function useTmdbSearch(query) {
  const text = query.trim();
  const [answer, setAnswer] = useState({ text: '', attempt: 0, status: 'idle', results: [] });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (text.length < SEARCH_MIN) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiGet('/api/movies/search', { params: { query: text }, signal: controller.signal })
        .then((list) => setAnswer({ text, attempt, status: 'ready', results: Array.isArray(list) ? list : [] }))
        .catch((error) => {
          if (error?.name !== 'AbortError') setAnswer({ text, attempt, status: 'error', results: [] });
        });
    }, SEARCH_WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [text, attempt]);
  const retry = () => setAttempt((n) => n + 1);
  if (text.length < SEARCH_MIN) return { status: 'idle', results: [], retry };
  // Until the answer for this text (and this try) is in, it is on its way.
  return answer.text === text && answer.attempt === attempt ? { ...answer, retry } : { status: 'loading', results: [], retry };
}

function Top({ onBack }) {
  const { t } = useLanguage();
  return (
    <>
      <div className="ed-top">
        <button type="button" className="ed-round" aria-label={t('lists.back')} onClick={onBack}><span aria-hidden="true">←</span></button>
        <p className="cr-mono">{t('lists.editCrumb')}</p>
        <span className="ed-round-space" aria-hidden="true" />
      </div>
      <h1 className="ed-title">{t('lists.editHeading')}</h1>
    </>
  );
}

// One film of the list: its place, the line written for it, and the three things to do with it.
function Row({ item, note, index, last, noting, onNoting, onNote, onMove, onRemove }) {
  const { t, lang } = useLanguage();
  const title = displayTitle(item, lang);
  return (
    <li>
      <span className="ls-ed-no cr-mono">{two(index + 1)}</span>
      <span className="ls-ed-poster" style={{ '--c': item.colors?.c }}><Poster item={item} w={92} decorative /></span>
      <p className="ls-ed-text">
        <b>{title}</b>
        {item.unlogged ? <NotReviewed small /> : null}
        {noting ? null : <button type="button" className="ls-ed-note" onClick={() => onNoting(true)}>{note || t('lists.noteAdd')}</button>}
      </p>
      <span className="ed-acts">
        <button type="button" className="ed-x" aria-label={t('lists.moveUp', { title })} disabled={index === 0} onClick={() => onMove(-1)}>↑</button>
        <button type="button" className="ed-x" aria-label={t('lists.moveDown', { title })} disabled={last} onClick={() => onMove(1)}>↓</button>
        <button type="button" className="ed-x" aria-label={t('lists.remove', { title })} onClick={onRemove}>×</button>
      </span>
      {noting ? (
        <form className="ls-ed-noting" onSubmit={(event) => { event.preventDefault(); onNoting(false); }}>
          <input
            type="text"
            autoFocus
            value={note}
            onChange={(event) => onNote(event.target.value)}
            maxLength={NOTE_MAX}
            aria-label={t('lists.noteLabel', { title })}
            placeholder={t('lists.notePlaceholder')}
          />
          <button type="submit" className="ed-chip">{t('lists.noteDone')}</button>
        </form>
      ) : null}
    </li>
  );
}

function Editor() {
  const { id } = useParams();
  const { t, lang } = useLanguage();
  const { byId, items } = useLibrary();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const cameFrom = useLocation().state?.from;
  const goBack = useGoBack(`/lists/${id}`);
  const { status, data: list, error, retry } = useLoad((signal) => readList(id, { admin: true, signal }), id);

  const [draft, setDraft] = useState(null);
  const [noting, setNoting] = useState(-1);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorKey, setErrorKey] = useState('');
  const tmdb = useTmdbSearch(query);
  useEffect(() => {
    if (list) setDraft(draftOf(list));
  }, [list]);

  if (status === 'loading' || (status === 'ready' && !draft)) return <main className="ed ls-ed"><Top onBack={goBack} /><Loading /></main>;
  if (status === 'error') {
    return <main className="ed ls-ed"><Top onBack={goBack} /><LoadError error={error} title={t(error?.status === 404 ? 'lists.missingTitle' : 'lists.loadFailed')} onRetry={error?.status === 404 ? undefined : retry}>{error?.status === 404 ? t('lists.missingBody') : undefined}</LoadError></main>;
  }

  const setItems = (change) => {
    setNoting(-1);
    setDraft((current) => ({ ...current, items: change(current.items) }));
  };
  // A film the library no longer shows (deleted for now) keeps its place but has no row.
  const rows = draft.items
    .map((entry, index) => ({ entry, index, item: entry.film ? unloggedItem(entry.film) : byId.get(entry.review_id) }))
    .filter((row) => row.item);
  const found = candidates(items, draft.items, query, lang);
  const offered = tmdbCandidates(tmdb.results, items, draft.items);
  const problem = draftProblem(draft);
  const leave = (to, steps) => {
    if (cameFrom && window.history.state?.idx >= steps) navigate(-steps);
    else navigate(to, { replace: true });
  };

  const save = async () => {
    if (saving) return;
    if (problem) { setErrorKey('lists.needTitle'); return; }
    setSaving(true);
    setErrorKey('');
    try {
      await saveList(id, draftBody(draft));
      addToast(t('lists.saved'), 'success');
      // Opened from the list itself: step back onto it, so "back" from there still
      // leaves. Opened as a brand-new list: this page turns into the list.
      if (cameFrom === `/lists/${id}`) leave(`/lists/${id}`, 1);
      else navigate(`/lists/${id}`, { replace: true });
    } catch (failure) {
      // 502: a film just added could not be read from TMDB. 409: the list changed elsewhere.
      setErrorKey({ 502: 'lists.saveTmdbFailed', 409: 'lists.saveStale' }[failure?.status] || 'lists.saveFailed');
      setSaving(false);
    }
  };

  const remove = async () => {
    if (saving) return;
    setSaving(true);
    setErrorKey('');
    try {
      await deleteList(id);
      addToast(t('lists.deleted'), 'info');
      // Past the list's own page too: it no longer exists.
      leave('/lists', cameFrom === `/lists/${id}` ? 2 : 1);
    } catch {
      setErrorKey('lists.deleteFailed');
      setSaving(false);
      setConfirming(false);
    }
  };

  return (
    <main className="ed ls-ed">
      <Top onBack={goBack} />

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>01</span>{t('lists.stepTitle')}</h2>
        <input
          className="fp-input"
          type="text"
          value={draft.title}
          onChange={(event) => { setErrorKey(''); setDraft((current) => ({ ...current, title: event.target.value })); }}
          maxLength={TITLE_MAX}
          aria-label={t('lists.titleLabel')}
        />
      </section>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>02</span>{t('lists.stepDescription')}</h2>
        <textarea
          className="ls-ed-desc"
          rows={2}
          value={draft.description}
          onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
          maxLength={DESCRIPTION_MAX}
          aria-label={t('lists.descriptionLabel')}
        />
      </section>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>03</span>{t('lists.stepFilms', { n: rows.length })}</h2>
        {rows.length === 0 ? <p className="ed-note">{t('lists.emptyFilms')}</p> : (
          <ol className="ls-ed-rows">
            {rows.map(({ entry, index, item }, place) => (
              <Row
                key={entryKey(entry)}
                item={item}
                note={entry.note}
                index={place}
                last={place === rows.length - 1}
                noting={noting === index}
                onNoting={(on) => setNoting(on ? index : -1)}
                onNote={(text) => setDraft((current) => ({ ...current, items: withNote(current.items, index, text) }))}
                onMove={(step) => {
                  // Step over to the next film that has a row, not onto a hidden one.
                  const other = rows[place + step];
                  if (other) setItems((current) => moved(current, index, other.index - index));
                }}
                onRemove={() => setItems((current) => removedAt(current, index))}
              />
            ))}
          </ol>
        )}
      </section>

      <section className="ed-step">
        <h2 className="ed-label cr-mono"><span>04</span>{t('lists.stepAdd')}</h2>
        <input
          className="fp-input"
          type="text"
          inputMode="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck="false"
          placeholder={t('lists.addPlaceholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={t('lists.addLabel')}
        />
        {query.trim() ? <p className="ls-ed-group cr-mono">{t('lists.groupMine')}</p> : null}
        {found.length ? (
          <ul className="ls-ed-found">
            {found.map((item) => (
              <li key={item.id}>
                <span className="ls-ed-poster" style={{ '--c': item.colors?.c }}><Poster item={item} w={92} decorative /></span>
                <p className="ls-ed-text">
                  <b>{displayTitle(item, lang)}</b>
                  <span className="cr-mono">{[item.directors?.[0], item.release_year].filter(Boolean).join(GAP)}</span>
                </p>
                <button
                  type="button"
                  className="ed-chip"
                  onClick={() => {
                    setItems((current) => appended(current, item.id));
                    // Done with that search: the next film starts from an empty box.
                    setQuery('');
                  }}
                >
                  {t('lists.addOne')}
                </button>
              </li>
            ))}
          </ul>
        ) : query.trim() ? <p className="ed-note">{t('lists.addNone')}</p> : null}
        {tmdb.status === 'idle' ? null : (
          <>
            <p className="ls-ed-group cr-mono">{t('lists.groupTmdb')}</p>
            {offered.length ? (
              <ul className="ls-ed-found">
                {offered.map((result) => (
                  <li key={`${result.media_type}-${result.tmdb_id}`}>
                    <span className="ls-ed-poster"><Poster item={result} w={92} decorative /></span>
                    <p className="ls-ed-text">
                      <b>{result.title || result.original_title}</b>
                      <span className="cr-mono">
                        {[String(result.release_date || '').slice(0, 4), t(result.is_anime ? 'mediaAnime' : result.media_type === 'tv' ? 'mediaTv' : 'mediaMovie')].filter(Boolean).join(GAP)}
                      </span>
                    </p>
                    <button
                      type="button"
                      className="ed-chip"
                      onClick={() => {
                        setItems((current) => appendedFromTmdb(current, result));
                        setQuery('');
                      }}
                    >
                      {t('lists.addOne')}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ed-note" role="status">
                {tmdb.status === 'loading' ? t('lists.tmdbSearching') : null}
                {tmdb.status === 'ready' ? t('lists.tmdbNone') : null}
                {tmdb.status === 'error' ? (
                  <>
                    {t('lists.tmdbFailed')}{GAP}
                    <button type="button" className="ls-ed-retry" onClick={tmdb.retry}>{t('retry')}</button>
                  </>
                ) : null}
              </p>
            )}
          </>
        )}
      </section>

      <div className="ed-actions">
        {errorKey ? <p className="ls-ed-error" role="alert">{t(errorKey)}</p> : null}
        <Cta disabled={saving || !isChanged(draft, list)} aria-busy={saving || undefined} onClick={save}>{saving ? t('lists.saving') : t('lists.save')}</Cta>
        {confirming ? (
          <Cta variant="ghost" arrow={null} className="ed-second" disabled={saving} onClick={remove} onBlur={() => setConfirming(false)}>{t('lists.deleteConfirm')}</Cta>
        ) : (
          <Cta variant="ghost" arrow={null} className="ed-second" disabled={saving} onClick={() => setConfirming(true)}>{t('lists.delete')}</Cta>
        )}
      </div>
    </main>
  );
}

function Gate() {
  const { t } = useLanguage();
  const { requireAuth } = useAdmin();
  const goBack = useGoBack('/lists');
  return (
    <main className="ed ls-ed">
      <Top onBack={goBack} />
      <p className="ed-note ed-gate">{t('lists.gateBody')}</p>
      <div className="ed-actions">
        <Cta onClick={() => requireAuth(() => {})}>{t('lists.gateLogin')}</Cta>
      </div>
    </main>
  );
}

export default function ListEditPage() {
  const { t } = useLanguage();
  const { isAdmin } = useAdmin();
  usePageMetadata({ title: `${t('lists.edit')} | CineRooms`, path: '/lists', robots: 'noindex,nofollow' });
  return isAdmin ? <Editor /> : <Gate />;
}
