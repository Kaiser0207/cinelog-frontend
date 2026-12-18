import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { apiSend } from '../api/client.js';
import { inboxSnapshot, keepInbox, readInbox } from '../api/inbox.js';
import { refreshWatchlist } from '../api/watchlist.js';
import { useAdmin } from '../components/AdminAuth.jsx';
import { usePageMetadata } from '../components/RouteMetadata.jsx';
import { useToast } from '../components/Toast.jsx';
import FilmPicker from '../components/shared/FilmPicker.jsx';
import { Cta } from '../components/shared/Pill.jsx';
import Poster from '../components/shared/Poster.jsx';
import Seg from '../components/shared/Seg.jsx';
import { Empty, LoadError, Loading } from '../components/shared/StateViews.jsx';
import SiteFooter from '../components/shell/SiteFooter.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';
import {
  NAME_MAX, NOTE_MAX, STATUSES, buildSuggestion, countByStatus, firstPile, logLink, sendErrorKey, taipeiDay,
} from '../components/suggestions/suggestModel.js';
import { useLanguage } from '../i18n/index.jsx';
import { formatDay } from '../lib/dates.js';
import { hasCjk } from '../lib/titles.js';
import './SuggestionsPage.css';

// Chinese display type needs more line height than the condensed Latin face.
const cjkAttr = (text) => (hasCjk(text) ? '' : undefined);
const PILE_LABEL = { new: 'pileNew', adopted: 'pileAdopted', dismissed: 'pileDismissed' };
const EMPTY_LABEL = { new: 'emptyNew', adopted: 'emptyAdopted', dismissed: 'emptyDismissed' };

/** What a visitor sees: a title, a few words, a name. */
function SuggestForm() {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(null);
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  const [share, setShare] = useState(false);
  const [phase, setPhase] = useState('idle');
  const [errorKey, setErrorKey] = useState('');
  const [sentTitle, setSentTitle] = useState('');

  const body = buildSuggestion({ picked, query, note, name, share });
  const sending = phase === 'sending';

  const submit = async (event) => {
    event.preventDefault();
    if (!body || sending) return;
    setPhase('sending');
    setErrorKey('');
    try {
      await apiSend('POST', '/api/suggestions', body, { admin: false, invalidate: false });
      setSentTitle(body.title);
      setPhase('done');
      window.scrollTo(0, 0);
    } catch (error) {
      setErrorKey(sendErrorKey(error));
      setPhase('idle');
    }
  };

  const again = () => {
    // The name stays: whoever suggests twice is the same person.
    setQuery('');
    setPicked(null);
    setNote('');
    setPhase('idle');
  };

  if (phase === 'done') {
    return (
      <main className="sg">
        <section className="sg-hero" data-tone="cobalt">
          <TopBar />
          <p className="sg-kicker cr-mono">{t('suggestions.doneKicker')}</p>
          {/* The one moment on this page that moves: the answer rises in, a beat apart. */}
          <h1 className="sg-title cr-rise-in" data-cjk={cjkAttr(t('suggestions.doneTitle'))}>{t('suggestions.doneTitle')}</h1>
          <p className="sg-lead cr-rise-in" style={{ '--i': 1 }} role="status">{t('suggestions.doneBody', { title: sentTitle })}</p>
          <div className="sg-done-actions cr-rise-in" style={{ '--i': 2 }}>
            <Cta onClick={again}>{t('suggestions.again')}</Cta>
            <Cta as={Link} to="/" variant="ghost">{t('suggestions.home')}</Cta>
          </div>
        </section>
        <SiteFooter tone="paper" />
      </main>
    );
  }

  return (
    <main className="sg">
      <section className="sg-hero" data-tone="pink">
        <TopBar />
        <p className="sg-kicker cr-mono">{t('suggestions.kicker')}</p>
        <h1 className="sg-title" data-cjk={cjkAttr(t('suggestions.title'))}>{t('suggestions.title')}</h1>
        <p className="sg-lead">{t('suggestions.lead')}</p>
      </section>

      <form className="sg-form" onSubmit={submit} noValidate>
        <div className="sg-field">
          <FilmPicker
            query={query}
            onQuery={setQuery}
            picked={picked}
            onPick={setPicked}
            label={t('suggestions.filmLabel')}
            placeholder={t('suggestions.filmPlaceholder')}
          />
          {!picked ? <p className="sg-hint">{t('suggestions.filmHint')}</p> : null}
        </div>

        <label className="sg-field">
          <span className="sg-label cr-mono">{t('suggestions.noteLabel')}<i>{t('suggestions.optional')}</i></span>
          <textarea
            className="sg-input"
            rows={4}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('suggestions.notePlaceholder')}
            maxLength={NOTE_MAX}
          />
        </label>

        <label className="sg-field">
          <span className="sg-label cr-mono">{t('suggestions.nameLabel')}<i>{t('suggestions.optional')}</i></span>
          <input
            className="sg-input"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('suggestions.namePlaceholder')}
            maxLength={NAME_MAX}
            autoComplete="nickname"
          />
        </label>

        <label className="sg-check">
          <input type="checkbox" checked={share} onChange={(event) => setShare(event.target.checked)} />
          <span>{t('suggestions.shareLabel')}</span>
        </label>

        {errorKey ? <p className="sg-error" role="alert">{t(errorKey)}</p> : null}
        <Cta type="submit" disabled={!body || sending} aria-busy={sending || undefined}>
          {sending ? t('suggestions.sending') : t('suggestions.send')}
        </Cta>
        <p className="sg-hint">{t('suggestions.privacy')}</p>
      </form>
      <SiteFooter tone="paper" />
    </main>
  );
}

function InboxCard({ item, busy, onStatus, onRemove }) {
  const { t, lang } = useLanguage();
  const [confirming, setConfirming] = useState(false);
  const day = taipeiDay(item.created_at);
  const media = item.media_type === 'tv' ? t('mediaTv') : t('mediaMovie');
  return (
    <li className="sg-card" aria-busy={busy || undefined}>
      <div className="sg-card-head">
        {item.poster_path ? <Poster item={item} w={92} decorative className="sg-card-poster" /> : null}
        <div className="sg-card-text">
          <h2 className="sg-card-title">{item.title}</h2>
          <p className="cr-mono">{media}</p>
          <p className="sg-card-from">
            {t('suggestions.from', { name: item.submitter_name || t('suggestions.anonymous'), date: day ? formatDay(day, lang, { year: true }) : '' })}
          </p>
        </div>
      </div>
      {item.note ? <p className="sg-card-note">{item.note}</p> : null}
      <div className="sg-card-actions">
        {item.status === 'new' ? (
          <>
            <button type="button" className="sg-act" data-primary="" disabled={busy} onClick={() => onStatus(item, 'adopted')}>{t('suggestions.adopt')}</button>
            <button type="button" className="sg-act" disabled={busy} onClick={() => onStatus(item, 'dismissed')}>{t('suggestions.dismiss')}</button>
          </>
        ) : (
          <>
            {item.status === 'adopted' ? <Link className="sg-act" data-primary="" to={logLink(item)}>{t('suggestions.log')}<span aria-hidden="true">→</span></Link> : null}
            <button type="button" className="sg-act" disabled={busy} onClick={() => onStatus(item, 'new')}>{t('suggestions.restore')}</button>
          </>
        )}
        {confirming ? (
          <button type="button" className="sg-act sg-act-danger" disabled={busy} onClick={() => onRemove(item)} onBlur={() => setConfirming(false)}>{t('suggestions.removeConfirm')}</button>
        ) : (
          <button type="button" className="sg-act sg-act-quiet" disabled={busy} onClick={() => setConfirming(true)}>{t('suggestions.remove')}</button>
        )}
      </div>
    </li>
  );
}

/** What the owner sees: everything visitors sent, in three piles. */
function Inbox() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  // Opens on what the inbox held last time (the menu also reads it ahead), then catches up.
  const [state, setState] = useState(() => {
    const held = inboxSnapshot();
    return held ? { status: 'ready', items: held, error: null } : { status: 'loading', items: [], error: null };
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (state.status === 'ready') keepInbox(state.items);
  }, [state]);
  const [pile, setPile] = useState(null);
  const [busyIds, setBusyIds] = useState(() => new Set());

  useEffect(() => {
    let listening = true;
    readInbox()
      .then((items) => { if (listening) setState({ status: 'ready', items, error: null }); })
      // A list already on screen stays; only an empty page turns into the failure message.
      .catch((error) => { if (listening) setState((current) => (current.status === 'ready' ? current : { status: 'error', items: [], error })); });
    return () => { listening = false; };
  }, [attempt]);

  const retry = () => {
    setState({ status: 'loading', items: [], error: null });
    setAttempt((n) => n + 1);
  };

  const setBusy = useCallback((id, on) => {
    setBusyIds((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const onStatus = async (item, status) => {
    setBusy(item.id, true);
    try {
      const saved = await apiSend('PATCH', `/api/suggestions/${item.id}`, { status }, { invalidate: false });
      setState((current) => ({ ...current, items: current.items.map((entry) => (entry.id === item.id ? { ...entry, ...saved } : entry)) }));
      // Adopting a film puts it on the watchlist; taking that back takes it off again.
      if (status === 'adopted' || item.status === 'adopted') refreshWatchlist();
      if (status === 'adopted' && item.tmdb_id) addToast(t('want.adopted'), 'success');
    } catch {
      addToast(t('suggestions.actionFailed'), 'error');
    } finally {
      setBusy(item.id, false);
    }
  };

  const onRemove = async (item) => {
    setBusy(item.id, true);
    try {
      await apiSend('DELETE', `/api/suggestions/${item.id}`, undefined, { invalidate: false });
      setState((current) => ({ ...current, items: current.items.filter((entry) => entry.id !== item.id) }));
      if (item.status === 'adopted') refreshWatchlist();
    } catch {
      addToast(t('suggestions.actionFailed'), 'error');
    } finally {
      setBusy(item.id, false);
    }
  };

  const counts = countByStatus(state.items);
  const shownPile = pile || firstPile(counts);
  const shown = state.items.filter((item) => item.status === shownPile);

  return (
    <main className="sg">
      <section className="sg-hero" data-tone="ink">
        <TopBar />
        <p className="sg-kicker cr-mono">{t('suggestions.inboxKicker')}</p>
        <h1 className="sg-title" data-cjk={cjkAttr(t('suggestions.inboxTitle'))}>{t('suggestions.inboxTitle')}</h1>
        {state.status === 'ready' ? <p className="sg-lead">{t('suggestions.inboxCount', { n: state.items.length })}</p> : null}
      </section>

      <section className="sg-inbox">
        {state.status === 'loading' ? <Loading /> : null}
        {state.status === 'error' ? <LoadError error={state.error} title={t('suggestions.inboxLoadFailed')} onRetry={retry} /> : null}
        {state.status === 'ready' ? (
          <>
            <Seg
              block
              name={t('suggestions.pileLabel')}
              value={shownPile}
              onChange={setPile}
              options={STATUSES.map((status) => ({ value: status, label: `${t(`suggestions.${PILE_LABEL[status]}`)} ${counts[status]}` }))}
            />
            {shown.length === 0 ? (
              <Empty title={t(`suggestions.${EMPTY_LABEL[shownPile]}`)} />
            ) : (
              <ul className="sg-list">
                {shown.map((item) => (
                  <InboxCard key={item.id} item={item} busy={busyIds.has(item.id)} onStatus={onStatus} onRemove={onRemove} />
                ))}
              </ul>
            )}
          </>
        ) : null}
      </section>
      <SiteFooter tone="paper" />
    </main>
  );
}

export default function SuggestionsPage() {
  const { t } = useLanguage();
  const { isAdmin } = useAdmin();
  usePageMetadata({
    title: `${t(isAdmin ? 'suggestions.inboxTitle' : 'suggestions.title')} | CineRooms`,
    description: t('suggestions.metaDescription'),
    path: '/suggestions',
  });
  return isAdmin ? <Inbox /> : <SuggestForm />;
}
