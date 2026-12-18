import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { createList, listSnapshot, readList, readLists, saveListOrder } from '../api/lists.js';
import { useLibrary } from '../api/library.jsx';
import { useAdmin } from '../components/AdminAuth.jsx';
import { usePageMetadata } from '../components/RouteMetadata.jsx';
import { useToast } from '../components/Toast.jsx';
import { warmCase } from '../components/case/warmCase.js';
import { BIG_FIRST, filmsOf, moved } from '../components/lists/listModel.js';
import { useLoad } from '../components/lists/useLoad.js';
import FilmTitle from '../components/shared/FilmTitle.jsx';
import Pill, { Cta } from '../components/shared/Pill.jsx';
import Poster from '../components/shared/Poster.jsx';
import { Empty, LoadError, Loading } from '../components/shared/StateViews.jsx';
import { ignoreRepeat } from '../components/shelf/ignoreRepeat.js';
import SiteFooter from '../components/shell/SiteFooter.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { avoidClash } from '../lib/colors.js';
import { formatDay } from '../lib/dates.js';
import { genreNames } from '../lib/genres.js';
import { stillUrl, tmdb } from '../lib/img.js';
import { formatScore } from '../lib/score.js';
import { catalogNo } from '../lib/titles.js';
import { useAfterEntrance } from '../lib/useAfterEntrance.js';
import { useGoBack } from '../lib/useGoBack.js';
// The films of a list are set the way home and search set theirs.
import './HomePage.css';
import './SearchPage.css';
import './EditPage.css';
import './ListsPage.css';

const FROM_TAP = { fromTap: true };
const GAP = '　';
const two = (n) => String(n).padStart(2, '0');

/** Every list, one colour block each. */
export function ListsIndex() {
  const { t, lang } = useLanguage();
  const { byId } = useLibrary();
  const { isAdmin } = useAdmin();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  // The owner putting the lists in order: the ids as they now stand, or null.
  const [ordering, setOrdering] = useState(null);
  const [savingOrder, setSavingOrder] = useState(false);
  usePageMetadata({ title: `${t('lists.title')} | CineRooms`, description: t('lists.metaDescription'), path: '/lists' });
  const { status, data, error, retry, replace } = useLoad((signal) => readLists({ admin: isAdmin, signal }), isAdmin ? 'admin' : 'visitor', listSnapshot('all', { admin: isAdmin }));
  const lists = useMemo(() => (data || []).map((list) => ({ list, films: filmsOf(list, byId) })), [data, byId]);
  // Each list takes the colour of its first film; two alike in a row, and the second goes dark.
  const grounds = useMemo(() => avoidClash(lists.map(({ films }) => films[0]?.item)), [lists]);

  const placed = ordering ? ordering.map((id) => lists.find(({ list }) => list.id === id)).filter(Boolean) : lists;
  const saveOrder = async () => {
    if (savingOrder) return;
    setSavingOrder(true);
    try {
      replace(await saveListOrder(ordering));
      addToast(t('lists.orderSaved'), 'success');
      setOrdering(null);
    } catch (failure) {
      // 409: a list was added or deleted somewhere else since this page was read.
      addToast(t(failure?.status === 409 ? 'lists.orderStale' : 'lists.orderFailed'), 'error');
      if (failure?.status === 409) { setOrdering(null); retry(); }
    } finally {
      setSavingOrder(false);
    }
  };

  const create = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const made = await createList(t('lists.newTitle'));
      navigate(`/lists/${made.id}/edit`, { state: { from: '/lists' } });
    } catch {
      addToast(t('lists.createFailed'), 'error');
      setCreating(false);
    }
  };

  return (
    <main className="ls">
      <header className="ls-hero">
        <TopBar />
        <p className="ls-kicker cr-mono">{status === 'ready' ? t(lists.length === 1 ? 'lists.countOne' : 'lists.countMany', { n: lists.length }) : t('lists.title')}</p>
        <h1 className="ls-hero-title" lang="en">{t('lists.heading')}</h1>
        <p className="ls-hero-line">{t('lists.lead')}</p>
        {isAdmin && !ordering ? (
          <div className="ls-admin">
            <Cta className="ls-create" disabled={creating} aria-busy={creating || undefined} arrow="＋" onClick={create}>
              {creating ? t('lists.creating') : t('lists.create')}
            </Cta>
            {status === 'ready' && lists.length > 1 ? (
              <Cta variant="ghost" arrow="↕" className="ls-order-start" onClick={() => setOrdering(lists.map(({ list }) => list.id))}>{t('lists.order')}</Cta>
            ) : null}
          </div>
        ) : null}
        {ordering ? (
          <div className="ls-admin">
            <p className="ls-order-hint">{t('lists.orderHint')}</p>
            <Cta disabled={savingOrder || ordering.join() === lists.map(({ list }) => list.id).join()} aria-busy={savingOrder || undefined} onClick={saveOrder}>
              {savingOrder ? t('lists.saving') : t('lists.orderSave')}
            </Cta>
            <Cta variant="ghost" arrow={null} className="ls-order-start" disabled={savingOrder} onClick={() => setOrdering(null)}>{t('lists.orderCancel')}</Cta>
          </div>
        ) : null}
      </header>
      {status === 'loading' ? <Loading className="ls-state" /> : null}
      {status === 'error' ? <LoadError className="ls-state" error={error} title={t('lists.loadFailed')} onRetry={retry} /> : null}
      {status === 'ready' && lists.length === 0 ? <Empty className="ls-state" title={t('lists.emptyTitle')}>{t('lists.emptyBody')}</Empty> : null}
      {ordering ? (
        <ol className="ls-order">
          {placed.map(({ list, films }, index) => (
            <li key={list.id} style={grounds[lists.findIndex((entry) => entry.list.id === list.id)]?.vars}>
              <span className="ls-order-no cr-mono">{two(index + 1)}</span>
              <p className="ls-order-text">
                <b>{list.title}</b>
                <span className="cr-mono">{t('lists.films', { n: films.length })}</span>
              </p>
              <span className="ls-order-acts">
                <button type="button" aria-label={t('lists.moveListUp', { title: list.title })} disabled={index === 0 || savingOrder} onClick={() => setOrdering((ids) => moved(ids, index, -1))}>↑</button>
                <button type="button" aria-label={t('lists.moveListDown', { title: list.title })} disabled={index === placed.length - 1 || savingOrder} onClick={() => setOrdering((ids) => moved(ids, index, 1))}>↓</button>
              </span>
            </li>
          ))}
        </ol>
      ) : lists.map(({ list, films }, index) => (
        <Link key={list.id} className="ls-card cr-press" style={grounds[index]?.vars} to={`/lists/${list.id}`} onClick={ignoreRepeat}>
          <span className="ls-card-top cr-mono"><span>{two(index + 1)}</span><span>{t('lists.films', { n: films.length })}</span></span>
          <FilmTitle text={list.title} as="h2" fit max={2} className="ls-card-title" />
          {list.description ? <p className="ls-card-desc">{list.description}</p> : null}
          {films.length ? (
            <span className="ls-card-posters" aria-hidden="true">
              {films.slice(0, 5).map(({ item }) => <Poster key={item.id} item={item} w={185} decorative />)}
            </span>
          ) : null}
          <span className="ls-card-foot">
            <Pill className="hm-film-open">{t('lists.open')}</Pill>
            {list.updated_on ? <span className="cr-mono">{t('lists.updated', { date: formatDay(list.updated_on, lang) })}</span> : null}
          </span>
        </Link>
      ))}
      <SiteFooter />
    </main>
  );
}

// One of the first three: the block home uses for a film, numbered by its place.
function BigFilm({ item, vars, index, note }) {
  const { t, lang } = useLanguage();
  const still = stillUrl(item, 780) || tmdb(item.poster_path, 780);
  const score = formatScore(item.total_score);
  return (
    <Link className="hm-film cr-press" style={vars} to={`/case/${item.id}`} state={FROM_TAP} onPointerDown={() => warmCase(item)} onClick={ignoreRepeat}>
      <span className="hm-still">
        {still ? <img src={still} alt="" loading={index === 0 ? 'eager' : 'lazy'} decoding="async" /> : null}
        <span className="hm-still-no cr-mono" aria-hidden="true">{two(index + 1)}</span>
      </span>
      <span className="hm-film-kind cr-mono ls-film-kind">
        {[item.genres?.length ? genreNames(item.genres, lang).join('・') : '', item.release_year].filter(Boolean).join(GAP)}
      </span>
      <FilmTitle item={item} as="h3" fit max={3} className="hm-film-title" />
      {note ? <span className="ls-film-note">{note}</span> : null}
      <Pill className="hm-film-open">{t('home.openCase')}</Pill>
      <span className="hm-film-row">
        <span className="cr-mono">{t('home.filmNo', { no: catalogNo(item) })}</span>
        {score ? <b className="hm-film-score">{score}</b> : null}
      </span>
    </Link>
  );
}

// From the fourth on: one slim row a film, its place where search prints the catalogue number.
function SlimFilm({ item, vars, index, note }) {
  const score = formatScore(item.total_score);
  const facts = [item.directors?.[0], item.release_year].filter(Boolean).join(GAP);
  return (
    <Link className="sr-row cr-press ls-row" style={vars} to={`/case/${item.id}`} state={FROM_TAP} onPointerDown={() => warmCase(item)} onClick={ignoreRepeat}>
      <span className="ls-row-no" aria-hidden="true">{two(index + 1)}</span>
      <div className="sr-row-main">
        <FilmTitle item={item} as="h3" fit max={3} min={14} className="sr-row-title" />
        {facts ? <p className="sr-row-facts cr-mono">{facts}</p> : null}
        {note ? <p className="sr-row-excerpt">{note}</p> : null}
      </div>
      {score ? <b className="sr-row-score">{score}</b> : null}
    </Link>
  );
}

/** One list: its name and what it is for, then the films in the owner's order. */
export function ListPage() {
  const { id } = useParams();
  const { t, lang } = useLanguage();
  const { byId } = useLibrary();
  const { isAdmin } = useAdmin();
  const goBack = useGoBack('/lists');
  const { status, data: list, error, retry } = useLoad((signal) => readList(id, { admin: isAdmin, signal }), `${id}:${isAdmin ? 'admin' : 'visitor'}`, listSnapshot(id, { admin: isAdmin }));
  usePageMetadata({ title: `${list?.title || t('lists.title')} | CineRooms`, description: list?.description || t('lists.metaDescription'), path: `/lists/${id}` });
  const films = useMemo(() => {
    const listed = filmsOf(list, byId);
    return avoidClash(listed.map(({ item }) => item)).map((ground, index) => ({ ...ground, note: listed[index].note }));
  }, [list, byId]);
  // Tapped into: the large blocks come in with the slide, the rows right after.
  const { settled } = useAfterEntrance();
  const shown = settled ? films : films.slice(0, BIG_FIRST);

  const top = (
    <div className="ed-top">
      <button type="button" className="ed-round" aria-label={t('lists.back')} onClick={goBack}><span aria-hidden="true">←</span></button>
      <p className="cr-mono">{list?.position ? t('lists.crumb', { n: two(list.position), total: two(list.total) }) : t('lists.title')}</p>
      <span className="ed-round-space" aria-hidden="true" />
    </div>
  );

  if (status !== 'ready') {
    const missing = status === 'error' && error?.status === 404;
    return (
      <main className="ls">
        <header className="ls-head">{top}</header>
        {status === 'loading' ? <Loading className="ls-state" /> : null}
        {missing ? (
          <Empty className="ls-state" title={t('lists.missingTitle')}>
            {t('lists.missingBody')}<br /><Link className="ls-back-link" to="/lists">{t('lists.backToLists')}</Link>
          </Empty>
        ) : null}
        {status === 'error' && !missing ? <LoadError className="ls-state" error={error} title={t('lists.loadFailed')} onRetry={retry} /> : null}
      </main>
    );
  }

  return (
    <main className="ls">
      <header className="ls-head">
        {top}
        <FilmTitle text={list.title} as="h1" fit max={3} className="ls-title" />
        {list.description ? <p className="ls-desc">{list.description}</p> : null}
        <p className="ls-meta cr-mono">
          <span>
            {t('lists.films', { n: films.length })}
            {list.updated_on ? `${GAP}${t('lists.updated', { date: formatDay(list.updated_on, lang) })}` : ''}
          </span>
          {isAdmin ? <Link to={`/lists/${id}/edit`} state={{ from: `/lists/${id}` }}>{t('lists.edit')}</Link> : null}
        </p>
      </header>
      {films.length === 0 ? <p className="ls-none">{t('lists.noFilms')}</p> : null}
      {shown.map(({ item, vars, note }, index) => (index < BIG_FIRST
        ? <BigFilm key={item.id} item={item} vars={vars} index={index} note={note} />
        : <SlimFilm key={item.id} item={item} vars={vars} index={index} note={note} />))}
      <SiteFooter />
    </main>
  );
}
