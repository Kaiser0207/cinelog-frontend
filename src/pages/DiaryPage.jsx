import { useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLibrary } from '../api/library.jsx';
import { useAdmin } from '../components/AdminAuth.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { cssVars } from '../lib/colors.js';
import { formatDay } from '../lib/dates.js';
import { episodesOfSeason, formatEpisodes } from '../lib/episodes.js';
import { displayTitle } from '../lib/titles.js';
import { warmCase } from '../components/case/warmCase.js';
import DiaryEntry from '../components/diary/DiaryEntry.jsx';
import { allWatches, countedRows, dayKey, groupByMonth, monthGrid, monthParts, monthStops, parseView, parseYm, pickDay, stepMonth, watchesByDay } from '../components/diary/diaryModel.js';
import Poster from '../components/shared/Poster.jsx';
import Seg from '../components/shared/Seg.jsx';
import { Empty } from '../components/shared/StateViews.jsx';
import { pickMonth } from '../components/shelf/homeModel.js';
import { ignoreRepeat } from '../components/shelf/ignoreRepeat.js';
import './DiaryPage.css';

const FROM_TAP = { fromTap: true };
const GAP = '　';
const WEEK = [1, 2, 3, 4, 5, 6, 7];

function Arrow({ back = false }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={back ? 'M19 12H5M11 6l-6 6 6 6' : 'M5 12h14M13 6l6 6-6 6'} />
    </svg>
  );
}

// The month on a Monday-first grid, with the open day's films on a sheet in the colour
// of the first of them.
function Calendar({ watches, counted, ym, dayParam, today, onMonth, onDay }) {
  const { t, lang } = useLanguage();
  const { isAdmin } = useAdmin();
  const { year, month, monthName } = monthParts(ym);
  const { lead, days } = monthGrid(ym);
  const byDay = useMemo(() => watchesByDay(watches, ym), [watches, ym]);
  const stops = useMemo(() => monthStops(watches, today), [watches, today]);
  const open = pickDay(dayParam, ym, byDay);
  const openWatches = open ? byDay.get(open) : [];
  // A season of a series is one watch, in the month of its last day, as in the statistics.
  const total = useMemo(() => counted.filter((watch) => watch.date.slice(0, 7) === ym).length, [counted, ym]);
  const before = stepMonth(stops, ym, -1);
  const after = stepMonth(stops, ym, 1);
  const count = (n) => (n === 1 ? t('diary.countOne') : t('diary.countMany', { n }));
  const stepLabel = (target, key, none) => (target ? t(key, monthParts(target)) : t(none));

  const cells = Array.from({ length: days }, (_, index) => {
    const day = index + 1;
    const list = byDay.get(day);
    if (!list) return <div key={day} className="dy-d"><span className="dy-num">{day}</span></div>;
    const date = formatDay(dayKey(ym, day), lang);
    const first = list[0].item;
    return (
      <button
        key={day}
        type="button"
        className="dy-d dy-has cr-press"
        aria-pressed={day === open}
        aria-label={t('diary.dayOpen', { date, n: list.length, titles: list.map((watch) => displayTitle(watch.item, lang)).join('、') })}
        style={{ '--c': first.colors?.c, '--ct': first.colors?.ct }}
        onClick={() => onDay(day)}
      >
        <Poster item={first} w={185} decorative />
        <span className="dy-num" aria-hidden="true">{day}</span>
        {list.length > 1 ? <em aria-hidden="true">+{list.length - 1}</em> : null}
      </button>
    );
  });

  return (
    <>
      <div className="dy-mnav">
        <button type="button" className="dy-round" disabled={!before} aria-label={stepLabel(before, 'diary.prevMonth', 'diary.noPrevMonth')} onClick={() => onMonth(before)}>
          <Arrow back />
        </button>
        <h2 aria-label={`${t('diary.monthName', { year, month, monthName })}${GAP}${count(total)}`}>
          <b aria-hidden="true">{String(month).padStart(2, '0')}</b>
          <small className="cr-mono" aria-hidden="true">{year}{GAP}{count(total)}</small>
        </h2>
        <button type="button" className="dy-round" disabled={!after} aria-label={stepLabel(after, 'diary.nextMonth', 'diary.noNextMonth')} onClick={() => onMonth(after)}>
          <Arrow />
        </button>
      </div>
      <div className="dy-wk cr-mono" aria-hidden="true">
        {WEEK.map((n) => <span key={n}>{t(`diary.week${n}`)}</span>)}
      </div>
      <div className="dy-cal" role="group" aria-label={t('diary.monthName', { year, month, monthName })}>
        {Array.from({ length: lead }, (_, i) => <i key={`lead-${i}`} aria-hidden="true" />)}
        {cells}
      </div>
      <section className="dy-day" style={openWatches.length ? cssVars(openWatches[0].item.colors) : undefined} aria-live="polite">
        {open ? (
          <>
            <p className="cr-mono">
              {openWatches.length === 1
                ? t('diary.dayHeadOne', { date: formatDay(dayKey(ym, open), lang) })
                : t('diary.dayHeadMany', { date: formatDay(dayKey(ym, open), lang), n: openWatches.length })}
            </p>
            {openWatches.map((watch) => <DiaryEntry key={watch.key} watch={watch} />)}
          </>
        ) : (
          <p className="cr-mono">{t('diary.monthEmpty')}</p>
        )}
        {isAdmin ? <Link className="dy-add" to="/add" onClick={ignoreRepeat}>{t('diary.add')}</Link> : null}
      </section>
    </>
  );
}

// Every month that has a record, newest first, as a wall of posters.
function Gallery({ watches }) {
  const { t, lang } = useLanguage();
  const months = useMemo(() => groupByMonth(watches), [watches]);
  return (
    <div className="dy-gal">
      {months.map(({ ym, watches: list }) => (
        <section key={ym} aria-label={t('diary.monthName', monthParts(ym))}>
          <h2>
            <span aria-hidden="true">{ym.replace('-', '.')}</span>
            <small className="cr-mono">{list.length === 1 ? t('diary.countOne') : t('diary.countMany', { n: list.length })}</small>
          </h2>
          <div className="dy-gal-grid">
            {list.map(({ key, date, item, season }) => {
              // A series is here once per season, in the month of its last day: what was
              // watched of that season, printed along the foot of its poster.
              const episodes = formatEpisodes(episodesOfSeason(item, season), lang);
              const title = [displayTitle(item, lang), episodes].filter(Boolean).join(GAP);
              return (
                <Link
                  key={key}
                  className="dy-gal-poster cr-press"
                  to={`/case/${item.id}`}
                  state={FROM_TAP}
                  aria-label={t('diary.posterLabel', { date: formatDay(date, lang), title })}
                  style={{ '--c': item.colors?.c, '--ct': item.colors?.ct }}
                  onPointerDown={() => warmCase(item)}
                  onClick={ignoreRepeat}
                >
                  <Poster item={item} w={185} decorative />
                  {episodes ? <em aria-hidden="true">{episodes}</em> : null}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function DiaryPage() {
  const { t } = useLanguage();
  const { items, today } = useLibrary();
  const [params, setParams] = useSearchParams();
  const watches = useMemo(() => allWatches(items), [items]);
  const counted = useMemo(() => countedRows(items), [items]);
  const view = parseView(params.get('view'));
  // No month in the address: the month of the day it names, else this month if it has
  // a record, else the latest month that does.
  const ym = parseYm(params.get('ym')) || parseYm((params.get('day') || '').slice(0, 7)) || pickMonth(items, today).ym;

  // The state lives in the address and is replaced in place, so switching views or
  // months does not pile up history and a reload comes back to the same screen.
  const update = useCallback((patch) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(patch)) {
        if (value == null || value === '') next.delete(key);
        else next.set(key, String(value));
      }
      return next;
    }, { replace: true });
  }, [setParams]);

  return (
    <main className="dy" data-view={view}>
      <header className="dy-head">
        <h1 lang="en">{t('diary.heading')}</h1>
        <Seg
          size="sm"
          name={t('diary.viewLabel')}
          value={view}
          onChange={(next) => update({ view: next === 'cal' ? null : next })}
          options={[
            { value: 'cal', label: t('diary.viewCal') },
            { value: 'gal', label: t('diary.viewGal') },
            { value: 'list', label: t('diary.viewList') },
          ]}
        />
      </header>

      {view === 'cal' ? (
        <Calendar
          watches={watches}
          counted={counted}
          ym={ym}
          dayParam={params.get('day')}
          today={today}
          onMonth={(target) => { if (target) update({ ym: target, day: null }); }}
          onDay={(day) => update({ ym, day: dayKey(ym, day) })}
        />
      ) : watches.length === 0 ? (
        <Empty title={t('diary.emptyTitle')} className="dy-empty">{t('diary.emptyBody')}</Empty>
      ) : view === 'gal' ? (
        <Gallery watches={counted} />
      ) : (
        <div className="dy-list">
          {watches.map((watch) => <DiaryEntry key={watch.key} watch={watch} showDate />)}
        </div>
      )}
    </main>
  );
}
