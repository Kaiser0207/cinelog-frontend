import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLibrary } from '../api/library.jsx';
import { useListsOnce } from '../api/lists.js';
import { useLanguage } from '../i18n/index.jsx';
import { avoidClash } from '../lib/colors.js';
import { formatDay } from '../lib/dates.js';
import { genreNames } from '../lib/genres.js';
import { stillUrl, tmdb } from '../lib/img.js';
import { formatScore } from '../lib/score.js';
import { catalogNo, displayTitle } from '../lib/titles.js';
import ListCard from '../components/lists/ListCard.jsx';
import { filmsOf } from '../components/lists/listModel.js';
import FilmTitle from '../components/shared/FilmTitle.jsx';
import Pill, { Cta } from '../components/shared/Pill.jsx';
import Poster from '../components/shared/Poster.jsx';
import { Empty } from '../components/shared/StateViews.jsx';
import { warmCase } from '../components/case/warmCase.js';
import Shelf from '../components/shelf/Shelf.jsx';
import { ignoreRepeat } from '../components/shelf/ignoreRepeat.js';
import { byRecent, featuredFilms, lastWatch, parseShow, pickMonth, recentFilms, watchesInMonth } from '../components/shelf/homeModel.js';
import SiteFooter from '../components/shell/SiteFooter.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';
import { useWatchlist } from '../api/watchlist.js';
import WantSheet from '../components/watchlist/WantSheet.jsx';
import './HomePage.css';

const FROM_TAP = { fromTap: true };
const two = (n) => String(n).padStart(2, '0');
// The range on the right of the label row: '01 — 03', or '01' for one.
const counted = (n) => (n > 1 ? `01 — ${two(n)}` : '01');
// The wide space the mono labels use between two facts.
const GAP = '\u3000';

function mediaLabel(item, t) {
  if (item.is_anime) return t('mediaAnime');
  return item.media_type === 'tv' ? t('mediaTv') : t('mediaMovie');
}

// The three blocks rise in one after another the first time home is shown in a visit,
// and never again: not on the way back from a case, not when switching tabs.
let hasEntered = false;
// The three blocks have finished rising by then (0.3s, the last one 0.14s behind).
const ENTRANCE_MS = 520;

// How many films the top of home lists.
const LISTED = 3;

// One of the listed films: a block in the film's own colour. `mark` says to show that
// the film is a featured one (pointless in the list that holds nothing else).
function RecentFilm({ item, vars, index, rise, mark }) {
  const { t, lang } = useLanguage();
  const still = stillUrl(item, 780) || tmdb(item.poster_path, 780);
  const score = formatScore(item.total_score);
  // The days of a series are not viewings: following it for a week is seeing it once.
  const watches = item.media_type === 'tv' ? 0 : item.watch_dates.length;
  return (
    // Two boxes: the entrance animation holds the outer one's transform for good, so the
    // press feedback needs a transform of its own on the inner one.
    <div className={rise ? 'hm-film-slot cr-rise-in' : 'hm-film-slot'} style={{ '--i': index }}>
      <Link className="hm-film cr-press" style={vars} to={`/case/${item.id}`} state={FROM_TAP} onPointerDown={() => warmCase(item)} onClick={ignoreRepeat}>
        <span className="hm-still">
          {still ? <img src={still} alt="" loading={index === 0 ? 'eager' : 'lazy'} decoding="async" /> : null}
          <span className="hm-still-no cr-mono" aria-hidden="true">{two(index + 1)}</span>
        </span>
        <span className="hm-film-date">
          <Pill variant="line">{formatDay(lastWatch(item), lang)}</Pill>
          {mark && item.is_featured ? <Pill className="hm-film-featured">{t('home.featuredTag')}</Pill> : null}
        </span>
        <span className="hm-film-kind cr-mono">
          {item.genres?.length ? `${genreNames(item.genres, lang).join('・')}${GAP}` : ''}{mediaLabel(item, t)}
        </span>
        <FilmTitle item={item} as="h3" fit max={3} className="hm-film-title" />
        <Pill className="hm-film-open">{t('home.openCase')}</Pill>
        <span className="hm-film-row">
          <span className="cr-mono">
            {t('home.filmNo', { no: catalogNo(item) })}
            {watches > 1 ? `${GAP}${t('home.watchedTimes', { n: watches })}` : ''}
          </span>
          {score ? <b className="hm-film-score">{score}</b> : null}
        </span>
      </Link>
    </div>
  );
}

// The cobalt block: the month in big letters, then one poster for every watch in it,
// oldest to newest, in a row that scrolls sideways and opens on its newest end.
function MonthBlock({ items, today }) {
  const { t, lang } = useLanguage();
  const { ym, current, empty } = useMemo(() => pickMonth(items, today), [items, today]);
  const watches = useMemo(() => watchesInMonth(items, ym), [items, ym]);
  const stripRef = useRef(null);
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7));
  const monthName = t(`home.month${month}`);
  const thisMonth = Number((today || '').slice(5, 7));

  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (strip) strip.scrollLeft = strip.scrollWidth;
  }, [ym, watches.length]);

  return (
    <section className="hm-month" aria-labelledby="hm-month-title">
      <p className="cr-mono">{t('home.monthLabel', { year })}</p>
      <h2 id="hm-month-title" className="hm-month-title" lang="en">
        {monthName}<br />{watches.length === 1 ? t('home.monthFilmsOne') : t('home.monthFilmsMany', { n: watches.length })}
      </h2>
      {empty ? <p className="hm-month-note">{t('home.monthEmpty')}</p> : null}
      {!current ? (
        <p className="hm-month-note">
          {t('home.monthFallback', { thisMonth, thisMonthName: t(`home.month${thisMonth}`), year, month, monthName })}
        </p>
      ) : null}
      {watches.length > 0 && (
        <div ref={stripRef} className="hm-strip" role="group" aria-label={t('home.stripLabel', { year, month, monthName })}>
          {watches.map(({ date, item, key }) => (
            <Link
              key={key}
              className="hm-poster cr-press"
              to={`/diary?ym=${ym}&day=${date}`}
              onClick={ignoreRepeat}
              aria-label={t('home.dayOne', { date: formatDay(date, lang), title: displayTitle(item, lang) })}
              style={{ '--c': item.colors?.c, '--ct': item.colors?.ct }}
            >
              <Poster item={item} w={185} decorative />
              <span className="hm-poster-day" aria-hidden="true">{Number(date.slice(8, 10))}</span>
            </Link>
          ))}
        </div>
      )}
      <Cta as={Link} to={`/diary?ym=${ym}`} className="hm-month-cta" onClick={ignoreRepeat}>{t('home.openCalendar')}</Cta>
    </section>
  );
}

// The periwinkle band: what is waiting to be watched, one poster each. Kept slim, so
// the page is hardly longer for it; the whole list is on the search page.
function WantBand() {
  const { t, lang } = useLanguage();
  const want = useWatchlist();
  const [openedId, setOpenedId] = useState(null);
  if (!want.length) return null;
  return (
    <section className="hm-want" aria-labelledby="hm-want-title">
      <div className="hm-want-row">
        <h2 id="hm-want-title" className="cr-mono">{t('want.homeLabel', { n: want.length })}</h2>
        <Link className="hm-want-all cr-mono" to="/search?flt=want" onClick={ignoreRepeat}>{t('want.homeAll')} →</Link>
      </div>
      <div className="hm-strip">
        {want.map((item) => (
          <button key={item.id} type="button" className="hm-poster cr-press" aria-label={t('want.filmLabel', { title: displayTitle(item, lang) })} onClick={() => setOpenedId(item.id)}>
            <Poster item={item} w={185} decorative />
          </button>
        ))}
      </div>
      <WantSheet item={want.find((item) => item.id === openedId) || null} onClose={() => setOpenedId(null)} />
    </section>
  );
}

// The first three lists in the place of the three films, as on the page of every list.
function TopLists({ shown }) {
  const top = useMemo(() => shown.slice(0, LISTED), [shown]);
  const grounds = useMemo(() => avoidClash(top.map(({ films }) => films[0]?.item)), [top]);
  return top.map(({ list, films }, index) => (
    <ListCard key={list.id} list={list} films={films} index={index} vars={grounds[index]?.vars} as="h3" />
  ));
}

export default function HomePage() {
  const { t } = useLanguage();
  const { items, today, byId } = useLibrary();
  const [params, setParams] = useSearchParams();
  const featured = useMemo(() => featuredFilms(items), [items]);
  // The lists a visitor would find something in; with none, home does not mention lists.
  const lists = useListsOnce();
  const shownLists = useMemo(
    () => (lists || []).map((list) => ({ list, films: filmsOf(list, byId) })).filter(({ films }) => films.length),
    [lists, byId],
  );
  // The visitor's choice lives in the address, so coming back keeps it. A choice with
  // nothing behind it (nothing featured, no lists) is not offered.
  const show = parseShow(params.get('show'), { featured: featured.length > 0, lists: shownLists.length > 0 });
  const choosing = featured.length > 0 || shownLists.length > 0;
  const recent = useMemo(
    () => avoidClash(show === 'featured' ? featured.slice(0, LISTED) : recentFilms(items, LISTED)),
    [items, featured, show],
  );
  const choose = (value) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === 'featured' || value === 'lists') next.set('show', value);
      else next.delete('show');
      return next;
    }, { replace: true });
  };
  const shelf = useMemo(() => byRecent(items), [items]);
  const rise = useRef(!hasEntered).current;
  useEffect(() => { hasEntered = true; }, []);

  // On that first showing the month and the shelf, both below the fold, are built just
  // after the entrance rather than in the same breath, so the blocks rise without a
  // hitch. Scrolling builds them at once. Coming back to home builds everything
  // together, so the page is its full height before the scroll position is restored.
  const [below, setBelow] = useState(!rise);
  useEffect(() => {
    if (below) return undefined;
    let idle = 0;
    const build = () => setBelow(true);
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback !== 'function') build();
      else idle = window.requestIdleCallback(build, { timeout: 500 });
    }, ENTRANCE_MS);
    window.addEventListener('scroll', build, { passive: true, once: true });
    return () => {
      window.clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
      window.removeEventListener('scroll', build);
    };
  }, [below]);

  return (
    <main className="hm">
      <header className="hm-hero">
        <TopBar />
        <h1 className="hm-hero-title">Cine<br />Rooms</h1>
      </header>

      {items.length === 0 ? (
        <Empty title={t('home.emptyTitle')} className="hm-empty">{t('home.emptyBody')}</Empty>
      ) : (
        <>
          {recent.length > 0 && (
            <section aria-labelledby="hm-recent-title">
              <div className="hm-label cr-mono">
                <h2 id="hm-recent-title" className={choosing ? 'cr-sr' : undefined}>
                  {t(show === 'featured' ? 'home.featuredLabel' : show === 'lists' ? 'home.listsLabel' : 'home.recentLabel')}
                </h2>
                {choosing ? (
                  <div className="hm-pick" role="group" aria-label={t('home.showLabel')}>
                    <button type="button" aria-pressed={show === 'recent'} onClick={() => choose('recent')}>{t('home.recentLabel')}</button>
                    {featured.length ? (
                      <>
                        <span aria-hidden="true">／</span>
                        <button type="button" aria-pressed={show === 'featured'} onClick={() => choose('featured')}>{t('home.featuredLabel')}</button>
                      </>
                    ) : null}
                    {shownLists.length ? (
                      <>
                        <span aria-hidden="true">／</span>
                        <button type="button" aria-pressed={show === 'lists'} onClick={() => choose('lists')}>{t('home.listsLabel')}</button>
                      </>
                    ) : null}
                  </div>
                ) : null}
                {show === 'featured' && featured.length > LISTED ? (
                  <Link className="hm-all" to="/search?flt=featured" onClick={ignoreRepeat}>{t('home.featuredAll', { n: featured.length })}</Link>
                ) : show === 'lists' && shownLists.length > LISTED ? (
                  <Link className="hm-all" to="/lists" onClick={ignoreRepeat}>{t('home.listsAll', { n: shownLists.length })}</Link>
                ) : (
                  <span aria-hidden="true">{counted(show === 'lists' ? Math.min(shownLists.length, LISTED) : recent.length)}</span>
                )}
              </div>
              {show === 'lists' ? <TopLists shown={shownLists} /> : recent.map(({ item, vars }, index) => (
                <RecentFilm key={item.id} item={item} vars={vars} index={index} rise={rise} mark={show !== 'featured'} />
              ))}
            </section>
          )}

          {below && (
            <>
              <MonthBlock items={items} today={today} />
              <WantBand />

              <section className="hm-shelf" aria-labelledby="hm-shelf-title">
                <p className="cr-mono">{t('home.shelfLabel', { n: items.length })}</p>
                <h2 id="hm-shelf-title" className="hm-shelf-title" lang="en">{t('home.shelfTitle')}</h2>
                <Shelf items={shelf} />
              </section>
            </>
          )}
        </>
      )}

      <SiteFooter />
    </main>
  );
}
