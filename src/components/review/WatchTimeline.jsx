import { useState } from 'react';
import { useLanguage } from '../../i18n/index.jsx';
import { formatDay } from '../../lib/dates.js';
import { visibleTimeline } from './reviewModel.js';

/**
 * The days a film was watched, as dots on a thin line that stops at the last one. A
 * series prints what it got through under each day. `days` comes from watchTimeline();
 * `summary` is the line next to the heading ('看了 3 次').
 */
export default function WatchTimeline({ days, summary, series = false }) {
  const { t, lang } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  if (!days.length) return null;
  const { days: shown, hidden } = visibleTimeline(days, expanded);
  const collapsible = hidden > 0 || expanded;
  return (
    <section className="rv-sec rv-tl" data-series={series ? '' : undefined}>
      <h2 className="cr-mono">
        <span>{t('review.watchLog')}</span>
        {summary ? <span>{summary}</span> : null}
      </h2>
      {hidden > 0 ? <p className="rv-tl-more cr-mono">{t('review.watchEarlier', { n: hidden })}</p> : null}
      <ol>
        {shown.map((day, index) => (
          <li key={`${day.date}-${index}`}>
            <i aria-hidden="true" />
            <time dateTime={day.date} aria-label={formatDay(day.date, lang, { year: true })}>
              <b aria-hidden="true">{day.day}</b>
              <span className="cr-mono" aria-hidden="true">{day.year}</span>
            </time>
            {day.episodes ? <span className="rv-tl-ep">{day.episodes}</span> : null}
          </li>
        ))}
      </ol>
      {collapsible ? (
        <button type="button" className="rv-link cr-mono" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
          {expanded ? t('review.watchShowLess') : t('review.watchShowAll', { n: days.length })}
        </button>
      ) : null}
    </section>
  );
}
