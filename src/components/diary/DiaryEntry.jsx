import { Link } from 'react-router';
import { useLanguage } from '../../i18n/index.jsx';
import { formatDay } from '../../lib/dates.js';
import { episodeLine } from '../../lib/episodes.js';
import { genreNames } from '../../lib/genres.js';
import { formatScore } from '../../lib/score.js';
import { displayTitle } from '../../lib/titles.js';
import { warmCase } from '../case/warmCase.js';
import FilmTitle from '../shared/FilmTitle.jsx';
import Poster from '../shared/Poster.jsx';
import { ignoreRepeat } from '../shelf/ignoreRepeat.js';
import { dotted } from './diaryModel.js';

const FROM_TAP = { fromTap: true };
const GAP = '　';

/**
 * One watch as a row: poster, title, which viewing it was (for a series, which
 * episodes), genres, score. Opens the case. `showDate` adds the date, for the timeline;
 * the day sheet under the calendar already says which day it is.
 */
export default function DiaryEntry({ watch, showDate = false }) {
  const { t, lang } = useLanguage();
  const { item, date, nth } = watch;
  const series = item.media_type === 'tv';
  const score = formatScore(item.total_score);
  const genres = genreNames((item.genres || []).slice(0, 2), lang).join('・');
  const facts = [showDate ? dotted(date) : '', series ? t('mediaTv') : '', genres].filter(Boolean).join(GAP);
  // A series says which episodes that day held. Its days are not counted as viewings:
  // watching it over a week is seeing it once.
  const episodes = series ? episodeLine(item, date, lang) : '';
  const viewing = !series && nth > 1 ? t('diary.nth', { n: nth }) : '';
  const label = [displayTitle(item, lang), episodes, formatDay(date, lang, { year: true })].filter(Boolean).join(lang === 'en' ? ', ' : '，');
  return (
    <Link
      className="dy-entry cr-press"
      to={`/case/${item.id}`}
      state={FROM_TAP}
      aria-label={label}
      onPointerDown={() => warmCase(item)}
      onClick={ignoreRepeat}
    >
      <div className="dy-entry-poster" style={{ '--c': item.colors?.c, '--ct': item.colors?.ct }}>
        <Poster item={item} w={185} decorative />
      </div>
      <div className="dy-entry-main">
        <FilmTitle item={item} as="h3" fit max={3} min={13} className="dy-entry-title" />
        {episodes ? <p className="dy-entry-eps">{episodes}</p> : null}
        {viewing || facts ? (
          <div className="dy-entry-meta">
            {viewing ? <span className="dy-tag cr-mono">{viewing}</span> : null}
            {facts ? <span className="cr-mono">{facts}</span> : null}
          </div>
        ) : null}
      </div>
      {score ? <b className="dy-entry-score">{score}</b> : null}
    </Link>
  );
}
