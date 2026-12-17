import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useLibrary } from '../api/library.jsx';
import { useFilmAudio } from '../audio/FilmAudio.jsx';
import { useAdmin } from '../components/AdminAuth.jsx';
import { usePageMetadata } from '../components/RouteMetadata.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { cssVars } from '../lib/colors.js';
import { formatDay } from '../lib/dates.js';
import { lastEpisode } from '../lib/episodes.js';
import { genreNames } from '../lib/genres.js';
import { tmdb } from '../lib/img.js';
import { arrivedByHistory } from '../lib/arrival.js';
import { formatScore } from '../lib/score.js';
import { displayTitle, secondaryTitle } from '../lib/titles.js';
import { noteExcerpt, scoreRows } from '../components/case/caseModel.js';
import CastRow from '../components/review/CastRow.jsx';
import MusicPanel from '../components/review/MusicPanel.jsx';
import Reactions from '../components/review/Reactions.jsx';
import ReviewText from '../components/review/ReviewText.jsx';
import ScorePanel from '../components/review/ScorePanel.jsx';
import SimilarRow from '../components/review/SimilarRow.jsx';
import Summary from '../components/review/Summary.jsx';
import WatchTimeline from '../components/review/WatchTimeline.jsx';
import { BarsIcon, NoteIcon } from '../components/review/icons.jsx';
import {
  arrivedByTap, canSummarize, credits, filmFromDetail, headlineScores, heroStill, pageStatus, reviewBlocks, reviewSections, trackInfo, watchTimeline,
} from '../components/review/reviewModel.js';
import { useReviewDetail } from '../components/review/useReviewDetail.js';
import { useStages } from '../components/review/useStages.js';
import FilmTitle from '../components/shared/FilmTitle.jsx';
import { PersonLinks } from '../components/shared/PersonLink.jsx';
import Pill, { Cta } from '../components/shared/Pill.jsx';
import { LoadError, Loading } from '../components/shared/StateViews.jsx';
import { ignoreRepeat } from '../components/shelf/ignoreRepeat.js';
import SiteFooter from '../components/shell/SiteFooter.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';
import './ReviewPage.css';

const FROM_TAP = { fromTap: true };
const GAP = '\u3000';
// Built after the text: first scores, music and the watch log, then reactions, cast and similar films.
const AFTER_TEXT = 2;

// Loading, failed and missing all share one plain frame: top bar, the message, the footer.
function Frame({ tone, children }) {
  return (
    <main className="cr-stub" data-tone={tone}>
      <div className="cr-stub-body">
        <TopBar />
        {children}
      </div>
      <SiteFooter />
    </main>
  );
}

function ReviewMissing({ id }) {
  const { t } = useLanguage();
  return (
    <Frame tone="cobalt">
      <div className="cr-state cr-notfound">
        <span className="cr-mono">{t('review.filmNo', { no: id })}</span>
        <h1 className="cr-state-title">{t('review.missingTitle')}</h1>
        <p>{t('review.missingBody')}</p>
        <Cta as={Link} to="/">{t('notFoundBack')}</Cta>
      </div>
    </Frame>
  );
}

function ReviewView({ id }) {
  const { t, lang } = useLanguage();
  const { isAdmin } = useAdmin();
  const { byId } = useLibrary();
  const navigate = useNavigate();
  const location = useLocation();
  const detail = useReviewDetail(id);
  const known = byId.get(id) || null;
  const film = useMemo(() => filmFromDetail(detail.data, known), [detail.data, known]);
  const status = pageStatus(detail, film);

  const track = useMemo(() => trackInfo(detail.data), [detail.data]);
  const preview = track?.preview || null;
  const audio = useFilmAudio(id, preview);

  // Reached by a tap inside the site: the music starts as soon as the review knows
  // which track it is. Once per visit to the page; the tap that led here unlocked sound.
  // Coming back with the back button brings the tap flag along with the history entry,
  // but nobody tapped into the review this time: music that has ended stays ended.
  const { start } = audio;
  const autoStarted = useRef(false);
  const [cameBack] = useState(arrivedByHistory);
  const fromTap = location.state?.fromTap && !cameBack;
  useEffect(() => {
    if (autoStarted.current || !preview) return;
    autoStarted.current = true;
    if (arrivedByTap({ fromTap }, navigator.userActivation)) start();
  }, [preview, fromTap, start]);

  const title = film ? displayTitle(film, lang) : '';
  const sections = useMemo(() => {
    const { main, seasons } = reviewSections(detail.data);
    return { main: reviewBlocks(main), seasons: seasons.map((season) => ({ season: season.season, blocks: reviewBlocks(season.markdown) })) };
  }, [detail.data]);
  usePageMetadata({
    title: title ? t('review.metaTitle', { title }) : `${t('review.title')} | CineRooms`,
    description: noteExcerpt(detail.data?.review_text, 150) || (title ? t('review.metaFallback', { title }) : ''),
    path: `/review/${id}`,
    image: tmdb(film?.poster_path, 500) || undefined,
    type: 'article',
  });

  // Tapped into: the top first, then the text a paragraph at a time, then what is under
  // it in two more steps (see useStages).
  const textStages = Math.max(1, sections.main.length);
  const built = useStages(textStages + AFTER_TEXT);
  const textDone = built >= textStages;

  const leaving = useRef(false);
  const goBack = () => {
    // A second tap while the page fades out must not go back twice.
    if (leaving.current) return;
    leaving.current = true;
    // The router numbers its history entries; 0 means this page was opened directly.
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(`/case/${id}`);
  };
  const toggleMusic = () => {
    if (!audio.playing) {
      if (audio.muted) audio.toggleMute();
      audio.start();
    } else {
      audio.toggleMute();
    }
  };

  if (status === 'missing') return <ReviewMissing id={id} />;
  if (status === 'loading') return <Frame tone="paper"><Loading /></Frame>;
  if (status === 'error') {
    return <Frame tone="paper"><LoadError error={detail.error} title={t('review.errorTitle')} onRetry={detail.retry} /></Frame>;
  }

  const ready = detail.status === 'ready';
  const other = secondaryTitle(film, lang);
  const score = formatScore(film.total_score);
  const watches = film.watch_dates?.length || 0;
  const lastWatched = watches ? film.watch_dates[watches - 1] : '';
  const isSeries = film.media_type === 'tv';
  const reached = lastEpisode(film.episodes);
  const still = ready ? heroStill(detail.data, film) : null;
  // While the review is on its way the picture's place is kept, so the title does not jump when it lands.
  const stillSlot = still || (detail.status === 'loading' && film.backdrop_path);
  const meta = [
    genreNames(film.genres, lang).join('・'),
    film.release_year,
    film.runtime ? t('review.runtime', { n: film.runtime }) : '',
  ].filter(Boolean);
  const watchSummary = reached ? t('review.reached', reached)
    : isSeries ? t('review.watchedDays', { n: watches })
      : t('review.watchedTimes', { n: watches });
  const watchLine = !watches ? ''
    : watches === 1 && !reached ? t('review.watchedOn', { date: formatDay(lastWatched, lang) })
      : `${watchSummary}・${t('review.lastWatched', { date: formatDay(lastWatched, lang) })}`;
  const hasText = Boolean(sections.main.length || sections.seasons.length);
  const people = credits(detail.data);
  const sounding = audio.playing && !audio.muted;
  const musicAction = !audio.playing ? t('review.musicPlay') : audio.muted ? t('review.musicUnmute') : t('review.musicMute');

  return (
    <main className="rv" style={cssVars(film.colors)}>
      <div className="rv-head"><TopBar /></div>
      <div className="rv-bar">
        <button type="button" className="rv-round" aria-label={t('back')} onClick={goBack}><span aria-hidden="true">←</span></button>
        {audio.hasTrack ? (
          <button type="button" className="rv-round" aria-label={musicAction} aria-pressed={sounding} onClick={toggleMusic}>
            {sounding ? <BarsIcon /> : <NoteIcon />}
          </button>
        ) : null}
      </div>

      <header className="rv-top">
        {stillSlot ? (
          <div className="rv-still">
            {still ? <img src={still} alt={t('review.stillAlt', { title })} width="780" height="488" decoding="async" /> : null}
          </div>
        ) : null}
        {meta.length || film.is_featured ? (
          <p className="rv-meta cr-mono">
            {film.is_featured ? <Pill variant="line" className="rv-featured">{t('review.featured')}</Pill> : null}
            {meta.length ? <span>{meta.join(GAP)}</span> : null}
          </p>
        ) : null}
        <FilmTitle item={film} as="h1" fit max={3} className="rv-title" />
        {other ? <p className="rv-other">{other}</p> : null}
        {score || watchLine ? (
          <div className="rv-score">
            {score ? <b aria-label={`${score} / 10`}>{score}</b> : null}
            <p className="cr-mono">
              {score ? <span>{t('review.scoreOutOf')}</span> : null}
              {watchLine ? <span>{watchLine}</span> : null}
            </p>
          </div>
        ) : null}
      </header>

      <section className="rv-body" data-wait={built < 1 ? '' : undefined}>
        {built < 1 ? null : !ready ? (
          detail.status === 'error'
            ? <LoadError className="rv-inline" error={detail.error} title={t('review.errorTitle')} onRetry={detail.retry}>{t('review.textError')}</LoadError>
            : <Loading className="rv-inline" />
        ) : hasText ? (
          <>
            {canSummarize(detail.data) ? <Summary reviewId={id} /> : null}
            {sections.main.length ? <ReviewText blocks={sections.main} shown={built} lead /> : null}
            {textDone ? sections.seasons.map((season) => (
              <div key={season.season} className="rv-season">
                <h2 className="rv-h2">{season.season === 0 ? t('review.seasonSpecials') : t('review.seasonHeading', { n: season.season })}</h2>
                <ReviewText blocks={season.blocks} />
              </div>
            )) : null}
          </>
        ) : (
          <div className="rv-empty">
            <h2 className="rv-h2">{t('review.noReviewTitle')}</h2>
            <p>{t('review.noReviewBody')}</p>
          </div>
        )}
        {textDone && ready && (people.directors.length || people.writers.length) ? (
          <dl className="rv-by cr-mono">
            {people.directors.length ? <div><dt>{t('review.directedBy')}</dt><dd><PersonLinks names={people.directors} /></dd></div> : null}
            {people.writers.length ? <div><dt>{t('review.writtenBy')}</dt><dd><PersonLinks names={people.writers} /></dd></div> : null}
          </dl>
        ) : null}
        {textDone && ready && isAdmin ? (
          <Cta as={Link} to={`/edit/${id}`} variant={hasText ? 'ghost' : 'solid'} className="rv-edit" onClick={ignoreRepeat}>
            {hasText ? t('review.editReview') : t('review.addReview')}
          </Cta>
        ) : null}
      </section>

      {ready && built > textStages ? (
        <>
          <ScorePanel headline={headlineScores(detail.data)} rows={scoreRows(film.scores)} />
          <MusicPanel track={track} audio={audio} art={tmdb(film.poster_path, 185)} onToggle={toggleMusic} />
          <WatchTimeline days={watchTimeline(film, lang)} summary={watchSummary} series={isSeries} />
        </>
      ) : null}
      {ready && built > textStages + 1 ? (
        <>
          <Reactions reviewId={id} />
          <CastRow cast={detail.data.cast_info} />
          <SimilarRow film={film} />
        </>
      ) : null}

      <section className="rv-share">
        <Cta as={Link} to={`/review/${id}/share`} state={FROM_TAP} onClick={ignoreRepeat}>{t('review.share')}</Cta>
      </section>
      <SiteFooter />
    </main>
  );
}

export default function ReviewPage() {
  const { id } = useParams();
  if (!/^\d+$/.test(id || '')) return <ReviewMissing id={id} />;
  return <ReviewView key={id} id={Number(id)} />;
}
