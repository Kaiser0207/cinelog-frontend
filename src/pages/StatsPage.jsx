import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLibrary } from '../api/library.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { genreName } from '../lib/genres.js';
import { formatScore } from '../lib/score.js';
import { displayTitle } from '../lib/titles.js';
import { warmCase } from '../components/case/warmCase.js';
import { monthParts } from '../components/diary/diaryModel.js';
import { useKeepInView } from '../lib/useKeepInView.js';
import FilmTitle from '../components/shared/FilmTitle.jsx';
import Poster from '../components/shared/Poster.jsx';
import { Empty, Loading, LoadError } from '../components/shared/StateViews.jsx';
import { ignoreRepeat } from '../components/shelf/ignoreRepeat.js';
import { barHeights, barShare, entryYear, monthLink, parseYear, stackCell, yearsOf } from '../components/stats/statsModel.js';
import { useAfterEntrance } from '../lib/useAfterEntrance.js';
import { useLibraryData } from '../components/stats/useLibraryData.js';
import { useReveal } from '../components/stats/useReveal.js';
import SoftGlow from '../components/wrap/SoftGlow.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';
import './StatsPage.css';

const FROM_TAP = { fromTap: true };
const GAP = '　';
// The charts under the average: spread, months, genres, people.
const BLOCKS = 4;
const BLOCK_GAP_MS = 50;

function filmProps(item) {
  return { to: `/case/${item.id}`, state: FROM_TAP, onPointerDown: () => warmCase(item), onClick: ignoreRepeat };
}

// The score spread: five columns, one poster cell per film, highest score at the bottom.
function Spread({ distribution, byId }) {
  const { t, lang } = useLanguage();
  const [ref, shown] = useReveal('spread');
  const columns = distribution.map((bucket) => ({
    label: bucket.label,
    films: (bucket.ids || []).map((id) => byId.get(id)).filter(Boolean),
  }));
  const cell = stackCell(Math.max(0, ...columns.map((column) => column.films.length)));
  return (
    <div ref={ref} className="st-spread" data-shown={shown ? '' : undefined} style={{ '--cell': `${cell}px` }}>
      {columns.map((column, index) => (
        <div key={column.label} className="st-spread-col">
          <div className="st-stack st-grow-y" style={{ '--i': index }}>
            {column.films.map((item) => (
              <Link
                key={item.id}
                className="st-cell"
                style={{ '--c': item.colors?.c }}
                aria-label={t('stats.spreadFilm', { title: displayTitle(item, lang), score: formatScore(item.total_score) })}
                {...filmProps(item)}
              >
                {item.poster_path ? <Poster item={item} w={154} decorative /> : null}
              </Link>
            ))}
          </div>
          <b lang="en">{column.label}</b>
          <span className="cr-mono">{column.films.length === 1 ? t('stats.spreadCountOne') : t('stats.spreadCountMany', { n: column.films.length })}</span>
        </div>
      ))}
    </div>
  );
}

// Twelve bars; a month with a record opens that month of the diary.
function Months({ year, months }) {
  const { t } = useLanguage();
  const [ref, shown] = useReveal('months');
  const heights = barHeights(months.map((month) => month.count));
  return (
    <div ref={ref} className="st-months" data-shown={shown ? '' : undefined}>
      {months.map((month, index) => {
        const parts = monthParts(`${year}-${String(month.month).padStart(2, '0')}`);
        const inner = (
          <>
            <b aria-hidden="true">{month.count || ''}</b>
            <i className="st-grow-y" style={{ height: `${heights[index]}px`, '--i': index }} aria-hidden="true" />
            <span className="cr-mono" aria-hidden="true">{month.month}</span>
          </>
        );
        return month.count ? (
          <Link key={month.month} className="st-month" to={monthLink(year, month.month)} aria-label={t('stats.monthOpen', { ...parts, n: month.count })} onClick={ignoreRepeat}>
            {inner}
          </Link>
        ) : (
          <div key={month.month} className="st-month" role="img" aria-label={t('stats.monthNone', parts)}>{inner}</div>
        );
      })}
    </div>
  );
}

// Horizontal bars: a name, a bar as long as its share of the longest, a value.
function Bars({ name, rows, wide = false }) {
  const [ref, shown] = useReveal(name);
  const top = Math.max(0, ...rows.map((row) => row.count));
  return (
    <dl ref={ref} className="st-bars" data-wide={wide ? '' : undefined} data-shown={shown ? '' : undefined}>
      {rows.map((row, index) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd>
            <i aria-hidden="true"><i className="st-grow-x" style={{ width: `${barShare(row.count, top)}%`, '--i': index }} /></i>
            <b className="cr-mono">{row.value}</b>
          </dd>
        </div>
      ))}
    </dl>
  );
}

// The pink block: the average, large.
function Average({ data, year }) {
  const { t } = useLanguage();
  const average = formatScore(data.average);
  // How many of the titles are series; said only when there is one.
  const seriesCount = Number.isInteger(data.series) && data.series > 0 ? data.series : 0;
  const series = seriesCount ? t(seriesCount === 1 ? 'stats.seriesNoteOne' : 'stats.seriesNoteMany', { n: seriesCount }) : '';
  return (
    <section className="st-blk st-pink" aria-label={average ? t('stats.averageLabel', { score: average }) : undefined}>
      <p className="cr-mono">{year === 'all' ? t('stats.scopeAll') : t('stats.scopeYear', { year })}</p>
      <h1 lang="en" aria-hidden={average ? undefined : 'true'}>{average || '—'}</h1>
      <p>{t(average ? 'stats.averageLine' : 'stats.averageNone', { films: data.films ?? 0, watches: data.watches ?? 0, series })}</p>
    </section>
  );
}

// Everything under the average. `staged` is set while the page is sliding in after a
// tap: then the blocks are built one at a time, a moment apart, starting at once, and
// fade in rather than pop, so no single frame carries the whole page. Without it (a
// direct load, a reload, back or forward) they are all there from the first paint.
function Charts({ data, byId, staged }) {
  const { t, lang } = useLanguage();
  const fade = staged ? ' cr-fade-in' : '';
  const [count, setCount] = useState(1);
  const built = staged ? count : BLOCKS;
  useEffect(() => {
    if (built >= BLOCKS) return undefined;
    const timer = window.setTimeout(() => setCount((n) => n + 1), BLOCK_GAP_MS);
    return () => window.clearTimeout(timer);
  }, [built]);
  const counted = (key, n, vars) => t(`stats.${key}${n === 1 ? 'One' : 'Many'}`, { n, ...vars });
  const scored = (data.distribution || []).some((bucket) => bucket.ids?.length);
  const genres = (data.genres || []).map((genre) => {
    const score = formatScore(genre.average);
    return {
      label: genreName(genre.name, lang),
      count: genre.count,
      value: score ? counted('genreValue', genre.count, { score }) : counted('genreCount', genre.count),
    };
  });
  const directors = (data.directors || []).map((director) => ({
    label: director.name,
    count: director.count,
    value: counted('directorValue', director.count),
  }));
  const rewatched = (data.rewatched || []).map((row) => ({ item: byId.get(row.id), count: row.count })).filter((row) => row.item);
  const monthsYear = data.months_year;

  return (
    <>
      {scored ? (
        <section className={`st-blk st-ink${fade}`}>
          <h2>{t('stats.spreadTitle')}</h2>
          <p className="st-sub">{t('stats.spreadSub')}</p>
          <Spread distribution={data.distribution} byId={byId} />
        </section>
      ) : null}

      {built >= 2 && monthsYear && data.months?.length ? (
        <section className={`st-blk st-cobalt${fade}`}>
          <h2>{t('stats.monthsTitle', { year: monthsYear })}</h2>
          <p className="st-sub">{t('stats.monthsSub')}</p>
          <Months year={monthsYear} months={data.months} />
        </section>
      ) : null}

      {built >= 3 && genres.length ? (
        <section className={`st-blk st-paper${fade}`}>
          <h2>{t('stats.genresTitle')}</h2>
          <Bars name="genres" rows={genres} />
        </section>
      ) : null}

      {built >= BLOCKS && (directors.length || rewatched.length) ? (
        <section className={`st-blk st-ink${fade}`}>
          {directors.length ? (
            <>
              <h2>{t('stats.directorsTitle')}</h2>
              <Bars name="directors" rows={directors} wide />
            </>
          ) : null}
          {rewatched.length ? (
            <>
              <h2 className={directors.length ? 'st-gap' : undefined}>{t('stats.rewatchTitle')}</h2>
              <div className="st-rewatch">
                {rewatched.map(({ item, count }) => (
                  <Link key={item.id} className="st-rk cr-press" aria-label={t('stats.rewatchLabel', { title: displayTitle(item, lang), n: count })} {...filmProps(item)}>
                    <div className="st-rk-poster" style={{ '--c': item.colors?.c, '--ct': item.colors?.ct }}><Poster item={item} w={154} decorative /></div>
                    <FilmTitle item={item} as="h3" fit max={2} min={13} className="st-rk-title" />
                    <b>{t('stats.rewatchTimes', { n: count })}</b>
                  </Link>
                ))}
              </div>
            </>
          ) : null}
        </section>
      ) : null}
      {built < BLOCKS ? <div className="st-hold" aria-hidden="true" /> : null}
    </>
  );
}

export default function StatsPage() {
  const { t } = useLanguage();
  const { items, byId, today } = useLibrary();
  const [params, setParams] = useSearchParams();
  const years = useMemo(() => yearsOf(items), [items]);
  const year = parseYear(params.get('year'), years);
  const reviewYear = entryYear(year, years);
  const running = reviewYear === (today || '').slice(0, 4);
  const { status, data, fresh, error, retry } = useLibraryData('/api/stats', { year });
  const yearsRow = useKeepInView(year);
  // Tapped into from another page: the charts are built a block at a time while it slides in.
  const { settled, late } = useAfterEntrance();
  const staged = !settled || late;

  // Replaced in place: changing year does not pile up history.
  const choose = useCallback((next) => {
    setParams((current) => {
      const nextParams = new URLSearchParams(current);
      if (next === 'all') nextParams.delete('year');
      else nextParams.set('year', next);
      return nextParams;
    }, { replace: true });
  }, [setParams]);

  return (
    <main className="st">
      <TopBar className="st-topbar" />
      <nav ref={yearsRow} className="st-years" aria-label={t('stats.yearsLabel')}>
        {['all', ...years].map((key) => (
          <button key={key} type="button" aria-pressed={key === year} onClick={() => { if (key !== year) choose(key); }}>
            {key === 'all' ? t('stats.yearAll') : key}
          </button>
        ))}
      </nav>

      {reviewYear ? (
        <Link className="st-entry cr-press" to={`/wrap/${reviewYear}`} aria-label={t('stats.entryOpen', { year: reviewYear })} onClick={ignoreRepeat}>
          <SoftGlow place="entry" />
          <span className="cr-mono">{t('stats.entryLabel')}{running ? `${GAP}${t('stats.entryRunning')}` : ''}</span>
          <b lang="en">{reviewYear}</b>
          <span className="st-entry-go">
            {t(running ? 'stats.entryGoRunning' : 'stats.entryGo')}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </span>
        </Link>
      ) : null}

      {items.length === 0 ? (
        <Empty title={t('stats.emptyTitle')} className="st-state">{t('stats.emptyBody')}</Empty>
      ) : status === 'error' ? (
        <LoadError error={error} onRetry={retry} className="st-state" />
      ) : data ? (
        // While another year is on its way the last one stays up, dimmed, so the page
        // keeps its height instead of collapsing to a loading screen.
        <div className="st-body" data-stale={fresh ? undefined : ''} aria-busy={status === 'loading'}>
          <Average data={data} year={fresh ? year : data.year || 'all'} />
          <Charts data={data} byId={byId} staged={staged} />
        </div>
      ) : (
        <Loading className="st-state" />
      )}
    </main>
  );
}
