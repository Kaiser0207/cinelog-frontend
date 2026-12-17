import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router';
import { useLanguage } from '../../i18n/index.jsx';
import { formatDay } from '../../lib/dates.js';
import { genreName } from '../../lib/genres.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import { formatScore } from '../../lib/score.js';
import { displayTitle } from '../../lib/titles.js';
import { warmCase } from '../case/warmCase.js';
import { monthParts } from '../diary/diaryModel.js';
import FilmTitle from '../shared/FilmTitle.jsx';
import Poster from '../shared/Poster.jsx';
import ScoreSticker from '../shared/ScoreSticker.jsx';
import { ignoreRepeat } from '../shelf/ignoreRepeat.js';
import { barHeights, barShare } from '../stats/statsModel.js';
import { MONTH_ABBR, accentOnInk, countUpValue, fanPose } from './wrapModel.js';

const FROM_TAP = { fromTap: true };
const GAP = '　';
const COUNT_MS = 700;

/**
 * A number that counts up from zero once, when `run` first turns true. The final
 * figure holds the space from the start, so nothing around it moves while it counts.
 * Under reduced motion it simply shows the figure.
 */
function CountUp({ value, decimals = 0, run }) {
  const live = useRef(null);
  const final = (Number(value) || 0).toFixed(decimals);

  useLayoutEffect(() => {
    const el = live.current;
    if (!run || !el || prefersReducedMotion()) return undefined;
    const start = performance.now();
    let frame = 0;
    const tick = (now) => {
      const progress = (now - start) / COUNT_MS;
      el.textContent = countUpValue(value, progress, decimals);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    el.textContent = countUpValue(value, 0, decimals);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = final;
    };
  }, [run, value, decimals, final]);

  return (
    <b className="wp-num" aria-hidden="true">
      <span className="wp-num-room">{final}</span>
      <span ref={live} className="wp-num-live">{final}</span>
    </b>
  );
}

// Up to five posters overlapping in a fan.
function Fan({ films }) {
  const shown = films.slice(0, 5);
  return (
    <div className="wp-fan" aria-hidden="true">
      {shown.map((item, index) => {
        const pose = fanPose(index, shown.length);
        return (
          <span key={`${item.id}-${index}`} style={{ '--r': `${pose.rotate}deg`, '--y': `${pose.lift}px`, '--c': item.colors?.c, '--ct': item.colors?.ct }}>
            <Poster item={item} w={185} decorative />
          </span>
        );
      })}
    </div>
  );
}

function Total({ card, wrap, seen }) {
  const { t, lang } = useLanguage();
  const lead = t(wrap.in_progress ? 'wrap.totalLeadRunning' : 'wrap.totalLead');
  // How many of the year's titles are series; said only when there is one.
  const series = Number.isInteger(card.series) && card.series > 0 ? card.series : 0;
  // With a series in the count these are no longer all films, so the unit says "watches".
  const unit = t(series ? 'wrap.totalUnitMixed' : card.watches === 1 ? 'wrap.totalUnitOne' : 'wrap.totalUnitMany');
  const facts = [];
  if (card.per_month != null) facts.push(t('wrap.perMonth', { n: Number(card.per_month).toFixed(1) }));
  if (card.prev_year && card.diff != null) {
    const key = card.diff > 0 ? 'wrap.moreThan' : card.diff < 0 ? 'wrap.fewerThan' : 'wrap.sameAs';
    facts.push(t(key, { year: card.prev_year, n: Math.abs(card.diff) }));
  }
  return (
    <>
      <p className="cr-mono">
        {t('wrap.totalLabel')}
        {wrap.in_progress && wrap.as_of ? `${GAP}${t('wrap.totalRunning', { date: formatDay(wrap.as_of, lang) })}` : ''}
      </p>
      <h1 lang="en">{wrap.year}</h1>
      <p className="wp-big" aria-label={`${lead} ${card.watches} ${unit}`}>
        <span aria-hidden="true">{lead}</span>
        <span className="wp-big-row" aria-hidden="true"><CountUp value={card.watches} run={seen} /><span>{unit}</span></span>
      </p>
      {facts.length ? <p>{facts.join(t('wrap.sentenceJoin'))}{t('wrap.sentenceEnd')}</p> : null}
      {series ? (
        <p>
          {Number.isInteger(card.films) ? t('wrap.titlesLead', { films: card.films }) : ''}
          {t(series === 1 ? 'wrap.seriesPartOne' : 'wrap.seriesPartMany', { n: series })}
        </p>
      ) : null}
    </>
  );
}

function Top({ card, wrap }) {
  const { t, lang } = useLanguage();
  const { item } = card;
  const line = [item.directors?.[0], card.watched_on ? t('wrap.topWatched', { date: formatDay(card.watched_on, lang) }) : ''].filter(Boolean).join(GAP);
  return (
    <>
      <p className="cr-mono">{t(card.only_one ? 'wrap.topOnly' : 'wrap.topLabel', { year: wrap.year })}</p>
      <div className="wp-top" style={{ '--c': item.colors?.c, '--ct': item.colors?.ct }}>
        <Poster item={item} w={342} decorative eager />
        <ScoreSticker score={item.total_score} size={76} className="wp-top-stk" />
      </div>
      <FilmTitle item={item} as="h2" fit max={3} min={20} className="wp-title" />
      {line ? <p>{line}</p> : null}
    </>
  );
}

function Films({ card, seen }) {
  const { t } = useLanguage();
  const n = card.films.length;
  const unit = t(n === 1 ? 'wrap.filmsUnitOne' : 'wrap.filmsUnitMany');
  return (
    <>
      <p className="cr-mono">{t('wrap.filmsLabel')}</p>
      <p className="wp-big wp-big-lead" aria-label={`${n} ${unit}`}>
        <span className="wp-big-row" aria-hidden="true"><CountUp value={n} run={seen} /><span>{unit}</span></span>
      </p>
      <Fan films={card.films} />
    </>
  );
}

function Busiest({ card, wrap, seen }) {
  const { t } = useLanguage();
  const unit = t(card.count === 1 ? 'wrap.busiestUnitOne' : 'wrap.busiestUnitMany');
  const parts = monthParts(`${wrap.year}-${String(card.month).padStart(2, '0')}`);
  return (
    <>
      <p className="cr-mono">{t('wrap.busiestLabel')}</p>
      <h1 lang="en" aria-label={t('wrap.busiestRead', { ...parts, n: card.count })}>{MONTH_ABBR[card.month]}</h1>
      <p className="wp-big" aria-hidden="true">
        <span className="wp-big-row"><CountUp value={card.count} run={seen} /><span>{unit}</span></span>
      </p>
      {card.films.length ? <Fan films={card.films} /> : null}
    </>
  );
}

function Genres({ card }) {
  const { t, lang } = useLanguage();
  const top = Math.max(0, ...card.rows.map((row) => row.count));
  return (
    <>
      <p className="cr-mono">{t('wrap.genresLabel')}</p>
      <FilmTitle text={genreName(card.rows[0].name, lang)} as="h1" fit max={2} min={40} className="wp-word" />
      <dl className="wp-bars">
        {card.rows.slice(0, 5).map((row) => (
          <div key={row.name}>
            <dt>{genreName(row.name, lang)}</dt>
            <dd>
              <i aria-hidden="true"><i style={{ width: `${barShare(row.count, top)}%` }} /></i>
              <b className="cr-mono">{row.count === 1 ? t('wrap.genreCountOne') : t('wrap.genreCountMany', { n: row.count })}</b>
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Rewatch({ card }) {
  const { t, lang } = useLanguage();
  return (
    <>
      <p className="cr-mono">{t('wrap.rewatchLabel')}</p>
      <h1 lang="en">{t('wrap.rewatchWord')}</h1>
      <div className="wp-rows">
        {card.rows.slice(0, 4).map(({ item, count }) => (
          <Link
            key={item.id}
            className="wp-rk cr-press"
            to={`/case/${item.id}`}
            state={FROM_TAP}
            aria-label={t('wrap.rewatchRead', { title: displayTitle(item, lang), n: count })}
            onPointerDown={() => warmCase(item)}
            onClick={ignoreRepeat}
          >
            <div className="wp-rk-poster" style={{ '--c': item.colors?.c, '--ct': item.colors?.ct }}><Poster item={item} w={154} decorative /></div>
            <FilmTitle item={item} as="h3" fit max={2} min={13} className="wp-rk-title" />
            <b>{t('wrap.rewatchTimes', { n: count })}</b>
          </Link>
        ))}
      </div>
    </>
  );
}

function Habit({ card, seen }) {
  const { t, lang } = useLanguage();
  const heights = barHeights(card.rows.map((row) => row.count), { unit: 8, max: 104 });
  const lowestScore = formatScore(card.lowest_score);
  return (
    <>
      <p className="cr-mono">{t('wrap.habitLabel')}</p>
      <h1 lang="en" aria-label={formatScore(card.average)}><CountUp value={card.average} decimals={1} run={seen} /></h1>
      <p>
        {card.lowest && lowestScore
          ? t('wrap.habitLine', { title: displayTitle(card.lowest, lang), score: lowestScore })
          : t('wrap.habitLineShort')}
      </p>
      {card.rows.length ? (
        <div className="wp-cols">
          {card.rows.map((row, index) => (
            <div key={row.label} role="img" aria-label={t('wrap.habitRead', { label: row.label, n: row.count })}>
              <b aria-hidden="true">{row.count}</b>
              <i style={{ height: `${heights[index]}px` }} aria-hidden="true" />
              <span className="cr-mono" aria-hidden="true">{row.label}</span>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

const KINDS = {
  total: { Body: Total, accent: 'var(--pink)', place: 'a' },
  top: { Body: Top, accent: null, place: 'b' },
  films: { Body: Films, accent: 'var(--periwinkle)', place: 'c' },
  busiest: { Body: Busiest, accent: 'var(--periwinkle)', place: 'c' },
  genres: { Body: Genres, accent: 'var(--paper)', place: 'a' },
  rewatch: { Body: Rewatch, accent: 'var(--periwinkle)', place: 'b' },
  habit: { Body: Habit, accent: 'var(--pink)', place: 'c' },
};

// The accent colour of a card and the corner its backdrop sits in.
export function cardLook(card) {
  const kind = KINDS[card.type];
  return {
    accent: kind?.accent || accentOnInk(card.item?.colors?.c),
    place: kind?.place || 'a',
  };
}

// What goes inside one card. `seen` turns true the first time the card is on screen.
export default function WrapCard({ card, wrap, seen }) {
  const Body = KINDS[card.type]?.Body;
  return Body ? <Body card={card} wrap={wrap} seen={seen} /> : null;
}
