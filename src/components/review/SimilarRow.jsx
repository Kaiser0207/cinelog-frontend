import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { apiGet } from '../../api/client.js';
import { useLibrary } from '../../api/library.jsx';
import { useLanguage } from '../../i18n/index.jsx';
import { tmdb } from '../../lib/img.js';
import { ignoreRepeat } from '../shelf/ignoreRepeat.js';
import { similarFilms } from './reviewModel.js';

const FROM_TAP = { fromTap: true };

function Cover({ film }) {
  const [failed, setFailed] = useState(false);
  const src = tmdb(film.posterPath, 185);
  if (!src || failed) return <span className="rv-cover rv-cover-none" aria-hidden="true">{film.title}</span>;
  return <img className="rv-cover" src={src} alt="" width="185" height="278" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}

/**
 * Films TMDB recommends next to this one. One that is in the library opens its own
 * case; the rest open on TMDB. Nothing is shown for a series, or when TMDB has no answer.
 */
export default function SimilarRow({ film }) {
  const { t, lang } = useLanguage();
  const { items } = useLibrary();
  const [results, setResults] = useState(null);
  const tmdbId = film.media_type === 'tv' ? null : film.tmdb_id;

  useEffect(() => {
    if (tmdbId == null) return undefined;
    const controller = new AbortController();
    apiGet(`/api/movies/${tmdbId}/recommendations`, { cache: true, signal: controller.signal })
      .then((data) => setResults(data?.results || []))
      .catch(() => { /* no row */ });
    return () => controller.abort();
  }, [tmdbId]);

  const list = similarFilms(results, items, film, lang);
  if (!list.length) return null;
  return (
    <section className="rv-sec">
      <h2 className="rv-h2">{t('review.similar')}</h2>
      <ul className="rv-row rv-sim">
        {list.map((other) => {
          const body = (
            <>
              <Cover film={other} />
              <b>{other.title}</b>
              <span>{[other.year, other.libraryId != null ? t('review.similarOwned') : ''].filter(Boolean).join('・')}</span>
            </>
          );
          return (
            <li key={other.tmdbId}>
              {other.libraryId != null ? (
                <Link className="cr-press" to={`/case/${other.libraryId}`} state={FROM_TAP} aria-label={t('review.similarOpenCase', { title: other.title })} onClick={ignoreRepeat}>
                  {body}
                </Link>
              ) : (
                <a href={`https://www.themoviedb.org/movie/${other.tmdbId}`} target="_blank" rel="noopener noreferrer" aria-label={t('review.similarOpenTmdb', { title: other.title })}>
                  {body}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
