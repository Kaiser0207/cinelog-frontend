import { Link } from 'react-router';
import { useLanguage } from '../../i18n/index.jsx';
import { formatDay } from '../../lib/dates.js';
import FilmTitle from '../shared/FilmTitle.jsx';
import Pill from '../shared/Pill.jsx';
import Poster from '../shared/Poster.jsx';
import { ignoreRepeat } from '../shelf/ignoreRepeat.js';
import './ListCard.css';

const two = (n) => String(n).padStart(2, '0');

/**
 * One list as a block in the colour of its first film (`vars`, from avoidClash): its
 * place, how many films, its name and line, the first five posters, when it changed.
 * On the page of every list (`as` h2) and at the top of home (h3). The open pill is
 * home's (.hm-film-open, HomePage.css).
 */
export default function ListCard({ list, films, index, vars, as = 'h2' }) {
  const { t, lang } = useLanguage();
  return (
    <Link className="ls-card cr-press" style={vars} to={`/lists/${list.id}`} onClick={ignoreRepeat}>
      <span className="ls-card-top cr-mono"><span>{two(index + 1)}</span><span>{t('lists.films', { n: films.length })}</span></span>
      <FilmTitle text={list.title} as={as} fit max={2} className="ls-card-title" />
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
  );
}
