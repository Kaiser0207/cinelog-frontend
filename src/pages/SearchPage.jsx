import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLibrary } from '../api/library.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { cssVars } from '../lib/colors.js';
import { formatScore } from '../lib/score.js';
import { catalogNo, displayTitle } from '../lib/titles.js';
import { warmCase } from '../components/case/warmCase.js';
import { filterKeys, filterYear, localSearch, matchesFilter, mediaKind, mergeResults, normalizeQuery, parseFilter, parseView, pickByIds, snippetParts } from '../components/search/searchModel.js';
import { useKeepInView } from '../lib/useKeepInView.js';
import { useContentSearch, useSentenceSearch } from '../components/search/useSearch.js';
import FilmTitle from '../components/shared/FilmTitle.jsx';
import { Cta } from '../components/shared/Pill.jsx';
import Poster from '../components/shared/Poster.jsx';
import Seg from '../components/shared/Seg.jsx';
import { byRecent } from '../components/shelf/homeModel.js';
import { ignoreRepeat } from '../components/shelf/ignoreRepeat.js';
import { useAfterEntrance } from '../lib/useAfterEntrance.js';
import { useWatchlist } from '../api/watchlist.js';
import { searchWant } from '../components/watchlist/wantModel.js';
import WantSheet, { useWantFacts, useWantSource } from '../components/watchlist/WantSheet.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';
import './SearchPage.css';

const FROM_TAP = { fromTap: true };
const GAP = '　';
// How long the typing has to pause before the address is rewritten. Safari refuses more
// than 100 history updates in 30 seconds, so it cannot follow every keystroke.
const ADDRESS_PAUSE_MS = 400;
// Films that fit on the first screen in either layout.
const FIRST_SCREEN = 9;
const FILTER_LABELS = { all: 'fltAll', ten: 'fltTen', top: 'fltTop', re: 'fltRe', featured: 'fltFeatured', movie: 'fltMovie', anime: 'fltAnime', tv: 'fltTv' };

// '1 film' / '40 films': `key` is the string's name without its One/Many ending.
function filmCount(t, key, n) {
  return t(`search.${key}${n === 1 ? 'One' : 'Many'}`, { n });
}

// '影集' / '動畫' for what is not a plain film; a film, the usual case, carries no label.
function kindLabel(item, t) {
  const kind = mediaKind(item);
  return kind === 'tv' ? t('mediaTv') : kind === 'anime' ? t('mediaAnime') : '';
}

function filmLink(item, t, lang) {
  const score = formatScore(item.total_score);
  const title = [displayTitle(item, lang), kindLabel(item, t)].filter(Boolean).join(GAP);
  return {
    to: `/case/${item.id}`,
    state: FROM_TAP,
    'aria-label': score ? t('search.filmLabel', { title, score }) : t('search.filmLabelNoScore', { title }),
    onPointerDown: () => warmCase(item),
    onClick: ignoreRepeat,
  };
}

function Excerpt({ snippet, query }) {
  return (
    <>
      {snippetParts(snippet, query).map((part, i) => (part.hit ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>))}
    </>
  );
}

// Three posters to a row, the score in the corner.
function Wall({ films }) {
  const { t, lang } = useLanguage();
  return (
    <div className="sr-wall">
      {films.map((item) => {
        const score = formatScore(item.total_score);
        return (
          <Link key={item.id} className="sr-tile cr-press" style={{ '--c': item.colors?.c, '--ct': item.colors?.ct }} {...filmLink(item, t, lang)}>
            <Poster item={item} w={342} decorative />
            {kindLabel(item, t) ? <span className="sr-tile-kind" aria-hidden="true">{kindLabel(item, t)}</span> : null}
            {score ? <em aria-hidden="true">{score}</em> : null}
          </Link>
        );
      })}
    </div>
  );
}

// One colour block per film: number, title, director and year, score.
function List({ films, snippets, query }) {
  const { t, lang } = useLanguage();
  return (
    <div className="sr-list">
      {films.map((item) => {
        const score = formatScore(item.total_score);
        const facts = [kindLabel(item, t), item.directors?.[0], item.release_year].filter(Boolean).join(GAP);
        const excerpt = snippets?.get(item.id);
        return (
          <Link key={item.id} className="sr-row cr-press" style={cssVars(item.colors)} {...filmLink(item, t, lang)}>
            <span className="sr-row-no cr-mono">{catalogNo(item)}</span>
            <div className="sr-row-main">
              <FilmTitle item={item} as="h3" fit max={3} min={14} className="sr-row-title" />
              {facts ? <p className="sr-row-facts cr-mono">{facts}</p> : null}
              {excerpt ? <p className="sr-row-excerpt"><Excerpt snippet={excerpt.snippet} query={query} /></p> : null}
            </div>
            {score ? <b className="sr-row-score">{score}</b> : null}
          </Link>
        );
      })}
    </div>
  );
}

// Films that match only in their review or synopsis, with the passage that matched.
function Mentions({ mentions, query }) {
  const { t, lang } = useLanguage();
  const head = t('search.mentionsHead', { q: query, count: filmCount(t, 'count', mentions.length) });
  return (
    <section className="sr-mentions" aria-label={head}>
      <h2 className="cr-mono">{head}</h2>
      {mentions.map(({ item, snippet, field }) => (
        <Link key={item.id} className="sr-mention cr-press" {...filmLink(item, t, lang)}>
          <div className="sr-mention-poster" style={{ '--c': item.colors?.c, '--ct': item.colors?.ct }}>
            <Poster item={item} w={185} decorative />
          </div>
          <div className="sr-mention-main">
            <FilmTitle item={item} as="h3" fit max={2} min={13} className="sr-mention-title" />
            <p className="sr-mention-text">
              {field ? <span className="sr-mention-field cr-mono">{t(field === 'review' ? 'search.fieldReview' : 'search.fieldOverview')}</span> : null}
              <Excerpt snippet={snippet} query={query} />
            </p>
          </div>
        </Link>
      ))}
    </section>
  );
}

// The watchlist as posters. Where a score would sit, who suggested the film.
function WantWall({ films, onOpen }) {
  const { t, lang } = useLanguage();
  const sourceOf = useWantSource();
  return (
    <div className="sr-wall">
      {films.map((item) => {
        const source = sourceOf(item);
        return (
          <button key={item.id} type="button" className="sr-tile sr-want-tile cr-press" aria-label={t('want.filmLabel', { title: displayTitle(item, lang) })} onClick={() => onOpen(item)}>
            <Poster item={item} w={342} decorative />
            {item.media_type === 'tv' ? <span className="sr-tile-kind" aria-hidden="true">{t('mediaTv')}</span> : null}
            {source ? <span className="sr-want-from" aria-hidden="true">{source}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

// The watchlist as rows: poster, title, and what was said about the film.
function WantList({ films, onOpen }) {
  const { t } = useLanguage();
  const facts = useWantFacts();
  const sourceOf = useWantSource();
  return (
    <div className="sr-want-list">
      {films.map((item) => {
        const source = sourceOf(item);
        const words = source ? item.from_note : item.note;
        return (
          <button key={item.id} type="button" className="sr-mention cr-press" onClick={() => onOpen(item)}>
            <div className="sr-mention-poster"><Poster item={item} w={185} decorative /></div>
            <div className="sr-mention-main">
              <FilmTitle item={item} as="h3" fit max={2} min={13} className="sr-mention-title" />
              <p className="sr-want-facts cr-mono">{facts(item)}</p>
              {source || words ? (
                <p className="sr-mention-text">
                  <span className="sr-mention-field cr-mono">{source || t('want.ownNote')}</span>
                  {words}
                </p>
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}

function Notice({ title, children, action, onAction, second, onSecond }) {
  return (
    <div className="sr-notice">
      <h2>{title}</h2>
      {children ? <p>{children}</p> : null}
      {action ? <Cta onClick={onAction} arrow={null}>{action}</Cta> : null}
      {second ? <Cta variant="ghost" onClick={onSecond} arrow={null}>{second}</Cta> : null}
    </div>
  );
}

export default function SearchPage() {
  const { t } = useLanguage();
  const { items, byId } = useLibrary();
  const [params, setParams] = useSearchParams();
  // The watchlist is a chip of its own, right after "all": films that are not in the
  // library yet, so none of the other chips can hold them.
  const want = useWatchlist();
  const [openedId, setOpenedId] = useState(null);
  const keys = useMemo(() => {
    const base = filterKeys(items);
    return want.length ? [base[0], 'want', ...base.slice(1)] : base;
  }, [items, want.length]);
  const flt = parseFilter(params.get('flt'), keys);
  const view = parseView(params.get('view'));
  const ai = params.get('ai') === '1';
  const addressText = params.get('q') || '';

  // The box has its own state: writing every keystroke through the router would lag the
  // input (and break IME composition). The address follows once the typing pauses.
  const [text, setText] = useState(addressText);
  const textRef = useRef(addressText);
  const written = useRef(addressText);
  const addressTimer = useRef(0);
  const inputRef = useRef(null);

  const update = useCallback((patch = {}) => {
    window.clearTimeout(addressTimer.current);
    written.current = textRef.current;
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries({ q: textRef.current, ...patch })) {
        if (value == null || value === '') next.delete(key);
        else next.set(key, String(value));
      }
      return next;
    }, { replace: true });
  }, [setParams]);

  // The address changed from outside this page (back, forward, a link): take its text.
  useEffect(() => {
    if (addressText === written.current) return;
    written.current = addressText;
    textRef.current = addressText;
    setText(addressText);
  }, [addressText]);
  // A pending write must not fire after the page has been left: it would land on the next page's address.
  useEffect(() => () => window.clearTimeout(addressTimer.current), []);

  // A chip chosen by the address (a link, a reload) may sit beyond the edge of the row.
  const chipsRow = useKeepInView(flt);
  const sentence = useSentenceSearch();
  const { run: runSentence, reset: resetSentence } = sentence;

  const type = (value) => {
    textRef.current = value;
    setText(value);
    window.clearTimeout(addressTimer.current);
    addressTimer.current = window.setTimeout(update, ADDRESS_PAUSE_MS);
  };
  const flush = () => {
    if (written.current !== textRef.current) update();
  };
  const clearText = () => {
    textRef.current = '';
    setText('');
    update();
    if (ai) resetSentence();
    inputRef.current?.focus();
  };
  const resetAll = () => {
    textRef.current = '';
    setText('');
    resetSentence();
    update({ flt: null, ai: null });
  };
  const toggleAi = () => {
    resetSentence();
    update({ ai: ai ? null : '1' });
    inputRef.current?.focus();
  };
  const onSubmit = (event) => {
    event.preventDefault();
    flush();
    if (ai) runSentence(textRef.current);
    else inputRef.current?.blur();
  };

  const query = normalizeQuery(useDeferredValue(text));
  const pool = useMemo(() => byRecent(items).filter((item) => matchesFilter(item, flt)), [items, flt]);
  const poolById = useMemo(() => new Map(pool.map((item) => [item.id, item])), [pool]);
  const content = useContentSearch(ai ? '' : query);
  const contentFor = content.query === query ? content.status : 'loading';
  const remote = contentFor === 'ready' ? content.results : null;
  const merged = useMemo(() => mergeResults(localSearch(pool, query), remote, poolById), [pool, query, remote, poolById]);
  const picked = useMemo(() => pickByIds(sentence.results, poolById), [sentence.results, poolById]);

  // Tapped into from another page: only the first screen of films is built while the
  // page slides in, the rest right after.
  const { settled } = useAfterEntrance();
  const wanting = flt === 'want' && !ai;
  const wanted = useMemo(() => searchWant(want, query), [want, query]);
  // Looked up again on every change, so the card shows the note that was just saved
  // and closes by itself when its film leaves the list.
  const opened = openedId == null ? null : want.find((item) => item.id === openedId) || null;
  const found = wanting ? [] : ai ? picked : merged.films;
  const films = settled ? found : found.slice(0, FIRST_SCREEN);
  const mentions = ai || wanting ? [] : merged.mentions;
  const total = wanting ? wanted.length : found.length + mentions.length;
  const searching = !ai && !wanting && query.length >= 2 && contentFor === 'loading';
  const showCount = !ai || sentence.status === 'ready';

  const filterLabel = (key) => (FILTER_LABELS[key] ? t(`search.${FILTER_LABELS[key]}`) : t('search.fltYear', { year: filterYear(key) }));

  let body;
  if (wanting) {
    body = wanted.length ? (
      <>
        <p className="sr-want-note">{t('want.intro')}</p>
        {view === 'list'
          ? <WantList films={wanted} onOpen={(item) => setOpenedId(item.id)} />
          : <WantWall films={wanted} onOpen={(item) => setOpenedId(item.id)} />}
      </>
    ) : (
      <Notice title={t('search.noneTitle')} action={t('search.reset')} onAction={resetAll}>{t('search.noneQuery', { q: query })}</Notice>
    );
  } else if (ai && sentence.status === 'idle') {
    body = <Notice title={t('search.aiHintTitle')} second={t('search.aiBack')} onSecond={toggleAi}>{t('search.aiHintBody')}</Notice>;
  } else if (ai && sentence.status === 'loading') {
    body = <p className="sr-status cr-mono" role="status">{t('search.aiLoading')}</p>;
  } else if (ai && sentence.status === 'error') {
    body = sentence.reason === 'short' ? (
      <Notice title={t('search.aiHintTitle')} second={t('search.aiBack')} onSecond={toggleAi}>{t('search.aiShort')}</Notice>
    ) : (
      <Notice
        title={t('search.aiErrorTitle')}
        action={t('retry')}
        onAction={() => runSentence(sentence.query)}
        second={t('search.aiBack')}
        onSecond={toggleAi}
      >
        {t(sentence.reason === 'busy' ? 'search.aiErrorBusy' : sentence.reason === 'slow' ? 'search.aiErrorSlow' : 'search.aiErrorBody')}
      </Notice>
    );
  } else if (ai && films.length === 0) {
    // Films were picked, but the chip above leaves none of them.
    const hidden = pickByIds(sentence.results, byId).length > 0;
    body = (
      <Notice title={t('search.aiNoneTitle')} action={hidden ? t('search.reset') : null} onAction={resetAll} second={t('search.aiBack')} onSecond={toggleAi}>
        {hidden ? t('search.aiNoneFiltered') : t('search.aiNoneBody', { q: sentence.query })}
      </Notice>
    );
  } else {
    body = (
      <>
        {films.length > 0 && (view === 'list'
          ? <List films={films} snippets={ai ? null : merged.snippets} query={query} />
          : <Wall films={films} />)}
        {mentions.length > 0 && <Mentions mentions={mentions} query={query} />}
        {searching ? <p className="sr-status cr-mono" role="status">{t('search.contentLoading')}</p> : null}
        {!ai && query.length >= 2 && contentFor === 'error' ? (
          <p className="sr-status sr-status-error">
            {t('search.contentError')}
            <button type="button" onClick={content.retry}>{t('retry')}</button>
          </p>
        ) : null}
        {total === 0 && !searching ? (
          <Notice title={t('search.noneTitle')} action={items.length && (query || flt !== 'all') ? t('search.reset') : null} onAction={resetAll}>
            {!items.length ? t('search.noneLibrary') : query ? t('search.noneQuery', { q: query }) : t('search.noneFilter')}
          </Notice>
        ) : null}
      </>
    );
  }

  return (
    <main className="sr" data-ai={ai ? '' : undefined}>
      <header className="sr-head">
        <TopBar className="sr-topbar" />
        <p className="cr-mono">{filmCount(t, 'library', items.length)}</p>
        <h1 lang="en">{t('search.heading')}</h1>
        <form className="sr-in" role="search" onSubmit={onSubmit}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck="false"
            maxLength={200}
            aria-label={t('search.inputLabel')}
            placeholder={t(ai ? 'search.placeholderAi' : 'search.placeholder')}
            value={text}
            onChange={(event) => type(event.target.value)}
            onBlur={flush}
          />
          {text ? (
            <button type="button" className="sr-in-clear" aria-label={t('search.clear')} onClick={clearText}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          ) : null}
          {ai ? <button type="submit" className="sr-in-go">{t('search.aiSubmit')}</button> : null}
        </form>
        <div ref={chipsRow} className="sr-chips" role="group" aria-label={t('search.filtersLabel')}>
          {keys.map((key) => (
            <button key={key} type="button" className={key === 'want' ? 'sr-chip-want' : undefined} aria-pressed={key === flt} onClick={() => update({ flt: key === 'all' ? null : key })}>
              {key === 'want' ? <>{t('want.chip')}<b>{want.length}</b></> : filterLabel(key)}
            </button>
          ))}
          <button type="button" className="sr-chip-ai" aria-pressed={ai} onClick={toggleAi}>
            <span aria-hidden="true">✦ </span>{t('search.ai')}
          </button>
        </div>
      </header>

      <div className="sr-tools">
        <p className="cr-mono" role="status">{showCount ? filmCount(t, 'count', total) : ''}</p>
        <Seg
          size="sm"
          name={t('search.viewLabel')}
          value={view}
          onChange={(next) => update({ view: next === 'wall' ? null : next })}
          options={[
            { value: 'wall', label: t('search.viewWall') },
            { value: 'list', label: t('search.viewList') },
          ]}
        />
      </div>
      {/* The sentence the films were picked for, in full: it may run to several lines. */}
      {ai && sentence.status === 'ready' && found.length > 0 ? <p className="sr-asked">{t('search.aiResult', { q: sentence.query })}</p> : null}

      {body}
      <WantSheet item={opened} onClose={() => setOpenedId(null)} />
    </main>
  );
}
