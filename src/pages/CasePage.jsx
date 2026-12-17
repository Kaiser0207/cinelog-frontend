import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { apiGet } from '../api/client.js';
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
import { formatScore } from '../lib/score.js';
import { catalogNo, displayTitle, secondaryTitle } from '../lib/titles.js';
import DvdCase from '../components/case/DvdCase.jsx';
import { afterTap, casePose, caseSearch, dottedDate, noteExcerpt, parseCaseState, scoreRows } from '../components/case/caseModel.js';
import FilmTitle from '../components/shared/FilmTitle.jsx';
import Pill, { Cta } from '../components/shared/Pill.jsx';
import { PersonLinks } from '../components/shared/PersonLink.jsx';
import Seg from '../components/shared/Seg.jsx';
import { ignoreRepeat } from '../components/shelf/ignoreRepeat.js';
import SiteFooter from '../components/shell/SiteFooter.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';
import './CasePage.css';

const FROM_TAP = { fromTap: true };
const GAP = '\u3000';
const SCORE_LABELS = {
  story: 'scoreStory',
  acting: 'scoreActing',
  cinematography: 'scoreCinematography',
  soundtrack: 'scoreSoundtrack',
  emotion: 'scoreEmotion',
  pacing: 'scorePacing',
};

function mediaLabel(item, t) {
  if (item.is_anime) return t('mediaAnime');
  return item.media_type === 'tv' ? t('mediaTv') : t('mediaMovie');
}

// The single review: synopsis, the text for the notes, the music preview. The case is
// already on screen from the library by the time this answers.
function useReviewDetail(id) {
  const [state, setState] = useState({ status: 'loading', data: null });
  useEffect(() => {
    const controller = new AbortController();
    apiGet(`/api/reviews/${id}`, { cache: true, signal: controller.signal })
      .then((data) => setState({ status: 'ready', data }))
      .catch((error) => {
        if (error?.name !== 'AbortError') setState({ status: 'error', data: null });
      });
    return () => controller.abort();
  }, [id]);
  return state;
}

function CaseMissing({ id }) {
  const { t } = useLanguage();
  return (
    <main className="cr-stub" data-tone="cobalt">
      <div className="cr-stub-body">
        <TopBar />
        <div className="cr-state cr-notfound">
          <span className="cr-mono">{t('case.filmNo', { no: id })}</span>
          <h1 className="cr-state-title">{t('case.missingTitle')}</h1>
          <p>{t('case.missingBody')}</p>
          <Cta as={Link} to="/">{t('notFoundBack')}</Cta>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}

function ScoreBars({ rows }) {
  const { t } = useLanguage();
  return (
    <dl className="cs-bars">
      {rows.map((row) => (
        <div key={row.key}>
          <dt>{t(SCORE_LABELS[row.key])}</dt>
          <dd>
            <i aria-hidden="true" style={{ '--w': `${row.percent}%` }} />
            <b>{formatScore(row.value)}</b>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function CaseView({ item }) {
  const { t, lang } = useLanguage();
  const { isAdmin } = useAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const detail = useReviewDetail(item.id);
  const preview = detail.data?.preview || null;
  const audio = useFilmAudio(item.id, preview);

  const rows = scoreRows(item.scores);
  const state = parseCaseState(params.get('s'));
  const zoom = state === 'back' && params.get('z') === '1' && rows.length > 0;
  const pose = casePose(state, zoom);

  const title = displayTitle(item, lang);
  const other = secondaryTitle(item, lang);
  const watches = item.watch_dates?.length || 0;
  const lastWatched = watches ? item.watch_dates[watches - 1] : '';
  // A series says how far it has got, not how many days it was watched on.
  const reached = lastEpisode(item.episodes);
  const score = formatScore(item.total_score);

  usePageMetadata({
    title: `${title} | CineRooms`,
    description: t('case.metaDescription', { title }),
    path: `/case/${item.id}`,
    image: tmdb(item.poster_path, 500) || undefined,
  });

  // The state lives in the address, replaced in place: turning the case over does not
  // pile up history, and coming back from the review finds it as it was left.
  const { state: navState } = location;
  const show = useCallback((nextState, nextZoom = false) => {
    setParams((current) => caseSearch(current, nextState, nextZoom), { replace: true, state: navState });
  }, [setParams, navState]);

  const { start, prime, hasTrack } = audio;
  // Opened before the review has said which track this film has: the music is owed.
  const owed = useRef(false);
  const change = useCallback((nextState, nextZoom = false) => {
    // Opening is the visitor's own tap, which is what lets the music start. Shutting the
    // case does not stop it: the music belongs to the film and ends when the film is left.
    if (nextState === 'open' && state !== 'open') {
      if (hasTrack) {
        start();
      } else if (item.has_music) {
        // The tap still unlocks sound; the music starts the moment the track is known.
        owed.current = true;
        prime();
      }
    }
    show(nextState, nextZoom);
  }, [state, start, prime, hasTrack, item.has_music, show]);
  useEffect(() => {
    if (!owed.current || !hasTrack) return;
    owed.current = false;
    if (state === 'open') start();
  }, [hasTrack, state, start]);

  const onCaseTap = (event) => {
    event.stopPropagation();
    const next = afterTap(state, zoom);
    change(next.state, next.zoom);
  };
  // Zoomed in, a tap on any empty part of the page steps back out.
  const onPageTap = (event) => {
    if (!zoom || event.target.closest('a, button')) return;
    show('back', false);
  };
  useEffect(() => {
    if (!zoom) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') show('back', false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [zoom, show]);

  const leaving = useRef(false);
  const goBack = () => {
    // A second tap while the page fades out must not go back twice.
    if (leaving.current) return;
    leaving.current = true;
    // The router numbers its history entries; 0 means this page was opened directly.
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/');
  };
  const toggleMusic = () => {
    if (!audio.playing) {
      if (audio.muted) audio.toggleMute();
      audio.start();
    } else {
      audio.toggleMute();
    }
  };

  const overview = detail.data?.movie?.overview || '';
  const noteText = noteExcerpt(detail.data?.review_text, 120);
  const note = detail.status === 'loading' ? ''
    : detail.status === 'error' ? t('case.noteError')
      : noteText || t('case.noteEmpty');

  const stateLine = pose === 'zoom' ? t('case.stateZoom')
    : state === 'back' ? t('case.stateBack')
      : state === 'open' ? t('case.stateOpen')
        : score ? t('case.stateFrontScore', { score }) : t('case.stateFront');
  const hint = pose === 'zoom' ? t('case.hintZoom')
    : state === 'back' ? (rows.length ? t('case.hintBack') : t('case.hintBackPlain'))
      : state === 'open' ? t('case.hintOpenPlain')
        : t('case.hintFront');
  // The year is already in the top row.
  const directors = (item.directors || []).slice(0, 2);
  const facts = [
    item.runtime ? <span key="runtime">{t('case.runtime', { n: item.runtime })}</span> : null,
    // The names are links: the other films by the same director.
    directors.length ? <span key="by">{t('case.directedByLabel')} <PersonLinks names={directors} /></span> : null,
    watches > 1 || reached ? <span key="last">{t('case.lastWatched', { date: dottedDate(lastWatched) })}</span> : null,
  ].filter(Boolean);
  const musicAction = !audio.playing ? t('case.musicPlay') : audio.muted ? t('case.musicUnmute') : t('case.musicMute');
  const showBars = state === 'open' && rows.length > 0;

  return (
    <main className="cs" data-pose={pose} style={cssVars(item.colors)} onClick={onPageTap}>
      <div className="cs-top">
        <button type="button" className="cs-round" aria-label={t('back')} onClick={goBack}><span aria-hidden="true">←</span></button>
        <p className="cr-mono">
          {[t('case.filmNo', { no: catalogNo(item) }), mediaLabel(item, t), item.release_year].filter(Boolean).join(GAP)}
        </p>
        <Link className="cs-round" to={`/review/${item.id}/share`} state={FROM_TAP} aria-label={t('case.share')} onClick={ignoreRepeat}>
          {/* Drawn, not typed: no loaded font has this arrow, and hunting the system fonts for it stalls the first layout. */}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 18.5h3.5c5 0 8-3 8-8V5M11.5 9.5 16 5l4.5 4.5" /></svg>
        </Link>
      </div>

      <DvdCase
        item={item}
        pose={pose}
        overview={overview}
        note={note}
        spinning={audio.playing}
        onTap={onCaseTap}
        onZoom={() => show('back', !zoom)}
      />
      <p className="cr-sr" role="status">{stateLine}</p>

      <Seg
        className="cs-seg"
        name={t('case.sideLabel')}
        value={state}
        onChange={(value) => change(value)}
        options={[
          { value: 'front', label: t('case.sideFront') },
          { value: 'back', label: t('case.sideBack') },
          { value: 'open', label: t('case.sideOpen') },
        ]}
      />

      <div className="cs-info">
        {showBars ? (
          <>
            <h1 className="cr-sr">{title}</h1>
            <ScoreBars rows={rows} />
          </>
        ) : (
          <>
            <p className="cs-kind cr-mono">
              {item.is_featured ? <Pill variant="line">{t('case.featured')}</Pill> : null}
              {[genreNames(item.genres, lang).join('・'), reached ? t('case.reached', reached) : watches > 1 ? t('case.watchedTimes', { n: watches }) : formatDay(lastWatched, lang)].filter(Boolean).join(GAP)}
            </p>
            <FilmTitle item={item} as="h1" fit max={3} className="cs-title" />
            {other ? <p className="cs-other">{other}</p> : null}
            {facts.length ? <p className="cs-facts cr-mono">{facts}</p> : null}
            <p className="cs-hint">{hint}</p>
          </>
        )}
        {audio.hasTrack && (audio.playing || state === 'open') ? (
          <button type="button" className="cs-music cr-mono" aria-pressed={audio.playing && !audio.muted} onClick={toggleMusic}>
            <span aria-hidden="true">{audio.playing && !audio.muted ? '❚❚' : '♪'}</span>
            <span>{musicAction}</span>
            <span className="cs-music-track">{[preview.name, preview.artist].filter(Boolean).join(' — ')}</span>
          </button>
        ) : null}
        {item.has_review ? (
          <Cta as={Link} to={`/review/${item.id}`} state={FROM_TAP} onClick={ignoreRepeat}>{t('case.readReview')}</Cta>
        ) : null}
        {isAdmin ? (
          <Cta as={Link} to={`/edit/${item.id}`} variant={item.has_review ? 'ghost' : 'solid'} onClick={ignoreRepeat}>
            {item.has_review ? t('case.editReview') : t('case.addReview')}
          </Cta>
        ) : null}
      </div>
    </main>
  );
}

export default function CasePage() {
  const { id } = useParams();
  const { byId } = useLibrary();
  const item = /^\d+$/.test(id || '') ? byId.get(Number(id)) : undefined;
  if (!item) return <CaseMissing id={id} />;
  return <CaseView key={item.id} item={item} />;
}
