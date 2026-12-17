import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { useLibrary } from '../api/library.jsx';
import { usePageMetadata } from '../components/RouteMetadata.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { lastEpisode } from '../lib/episodes.js';
import { useAfterEntrance } from '../lib/useAfterEntrance.js';
import { genreNames } from '../lib/genres.js';
import { formatScore } from '../lib/score.js';
import { catalogNo, displayTitle, secondaryTitle } from '../lib/titles.js';
import { SITE_URL } from '../utils/seo.js';
import { filmFromDetail, pageStatus } from '../components/review/reviewModel.js';
import { useReviewDetail } from '../components/review/useReviewDetail.js';
import { canvasBlob, drawShare } from '../components/share/drawShare.js';
import {
  FORMATS, canvasUrl, dotted, parseFormat, parseLayout, pickStills, shareFileName, stillList, turnCount,
} from '../components/share/shareModel.js';
import { canShareFiles, sharePicture } from '../components/share/shareOutput.js';
import Pill, { Cta } from '../components/shared/Pill.jsx';
import Seg from '../components/shared/Seg.jsx';
import { LoadError, Loading } from '../components/shared/StateViews.jsx';
import './SharePage.css';

const GAP = '\u3000';
const SITE_HOST = new URL(SITE_URL).host;

// `heading` makes the line at the top the page's h1, read out as that text; the state
// screens have a heading of their own and leave it a plain line.
function Frame({ children, onBack, label, heading }) {
  const { t } = useLanguage();
  const Line = heading ? 'h1' : 'p';
  return (
    <main className="sp">
      <div className="sp-top">
        <button type="button" className="sp-round" aria-label={t('back')} onClick={onBack}><span aria-hidden="true">←</span></button>
        <Line className="cr-mono" aria-label={heading || undefined}>{label || t('share.title')}</Line>
        <span className="sp-round-space" aria-hidden="true" />
      </div>
      {children}
    </main>
  );
}

function ShareView({ id }) {
  const { t, lang } = useLanguage();
  const { byId } = useLibrary();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const detail = useReviewDetail(id);
  const known = byId.get(id) || null;
  const film = useMemo(() => filmFromDetail(detail.data, known), [detail.data, known]);
  const status = pageStatus(detail, film);
  // The stills come with the review; draw once it has answered, or has plainly failed.
  const answered = detail.status !== 'loading';
  // Painting 1080 x 1920 is the heavy part of this page: it waits until the page has slid in.
  const { settled } = useAfterEntrance();

  const layout = parseLayout(params.get('sh'));
  const format = parseFormat(params.get('fmt'));
  const [turn, setTurn] = useState(0);
  const canvasRef = useRef(null);
  // `spec` is the drawing the blob belongs to: a blob for an older choice is never shared.
  const [picture, setPicture] = useState({ spec: null, blob: null, failed: false });
  const [notice, setNotice] = useState('');
  const [fileShare] = useState(canShareFiles);
  const busy = useRef(false);

  const title = film ? displayTitle(film, lang) : '';
  usePageMetadata({
    title: title ? `${t('share.heading', { title })} | CineRooms` : `${t('share.title')} | CineRooms`,
    description: '',
    path: `/review/${id}/share`,
    robots: 'noindex,nofollow',
  });

  const stills = useMemo(() => {
    if (!film) return [];
    const list = stillList(detail.data, film);
    const poster = canvasUrl(film.poster_path, 780);
    // No still at all: the poster stands in.
    return list.length || !poster ? list : [poster];
  }, [detail.data, film]);
  const turns = turnCount(stills.length);

  const spec = useMemo(() => {
    if (!film || !answered || !settled) return null;
    const watches = film.watch_dates?.length || 0;
    const reached = lastEpisode(film.episodes);
    const seen = reached ? t('share.reached', reached) : watches > 1 ? t('share.nthWatch', { n: watches }) : t('share.watched');
    return {
      layout,
      format,
      poster: canvasUrl(film.poster_path, 780),
      stills: pickStills(stills, turn % turns),
      content: {
        title: displayTitle(film, lang),
        other: secondaryTitle(film, lang) || genreNames(film.genres, lang).join('・'),
        when: watches ? `${dotted(film.watch_dates[watches - 1])}${GAP}${seen}` : '',
        score: formatScore(film.total_score),
        catalog: catalogNo(film),
        site: SITE_HOST,
        colors: film.colors,
      },
    };
  }, [film, answered, settled, layout, format, stills, turn, turns, lang, t]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!spec || !canvas) return undefined;
    let current = true;
    drawShare(canvas, spec, () => current)
      .then((painted) => (painted ? canvasBlob(canvas) : null))
      .then((blob) => { if (current && blob) setPicture({ spec, blob, failed: false }); })
      .catch(() => { if (current) setPicture({ spec, blob: null, failed: true }); });
    return () => { current = false; };
  }, [spec]);

  const leaving = useRef(false);
  const goBack = () => {
    if (leaving.current) return;
    leaving.current = true;
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(`/review/${id}`);
  };

  if (status === 'missing') {
    return (
      <Frame onBack={goBack}>
        <div className="cr-state sp-state">
          <h1 className="cr-state-title">{t('share.missingTitle')}</h1>
          <p>{t('share.missingBody')}</p>
          <Cta as={Link} to="/">{t('notFoundBack')}</Cta>
        </div>
      </Frame>
    );
  }
  if (status === 'loading') return <Frame onBack={goBack}><Loading className="sp-state" /></Frame>;
  if (status === 'error') {
    return <Frame onBack={goBack}><LoadError className="sp-state" error={detail.error} title={t('share.errorTitle')} onRetry={detail.retry} /></Frame>;
  }

  const choose = (key, value, fallback) => {
    setNotice('');
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === fallback) next.delete(key);
      else next.set(key, value);
      return next;
    }, { replace: true, state: location.state });
  };
  const canSwap = layout === 'collage' && turns > 1;
  const swap = () => {
    setNotice('');
    setTurn((value) => (value + 1) % turns);
  };

  const ready = picture.spec === spec && picture.blob;
  const failed = picture.spec === spec && picture.failed;
  const share = async () => {
    if (!ready || busy.current) return;
    busy.current = true;
    const { result, copied } = await sharePicture({
      blob: picture.blob,
      fileName: shareFileName(id, layout, format),
      title: t('share.shareTitle', { title }),
      url: `${window.location.origin}/review/${id}`,
    });
    busy.current = false;
    const done = result === 'shared' ? t('share.doneShared') : result === 'downloaded' ? t('share.doneDownloaded') : '';
    setNotice(result === 'failed' ? t('share.doneFailed')
      : done ? `${done}${copied ? t('share.doneCopied') : ''}`
        : copied ? t('share.doneCopiedOnly') : '');
  };

  const { w, h } = FORMATS[format];
  const alt = t('share.pictureAlt', {
    title,
    layout: layout === 'block' ? t('share.layoutBlock') : t('share.layoutCollage'),
    format: format === 'post' ? t('share.formatPost') : t('share.formatStory'),
  });
  const preview = (
    <>
      <canvas ref={canvasRef} width={w} height={h} role="img" aria-label={alt} />
      {!ready ? <span className="sp-wait cr-mono" role="status">{failed ? t('share.drawFailed') : t('share.drawing')}</span> : null}
    </>
  );

  return (
    <Frame
      onBack={goBack}
      label={`${t('share.title')}${GAP}${format === 'post' ? t('share.ratioPost') : t('share.ratioStory')}`}
      heading={`${t('share.heading', { title })}${GAP}${format === 'post' ? t('share.ratioPost') : t('share.ratioStory')}`}
    >
      <div className="sp-wrap">
        {canSwap ? (
          <button type="button" className="sp-frame cr-press" data-format={format} aria-label={t('share.swap')} title={t('share.swapHint')} onClick={swap}>{preview}</button>
        ) : (
          <div className="sp-frame" data-format={format}>{preview}</div>
        )}
      </div>

      <Seg
        name={t('share.layoutLabel')}
        value={layout}
        onChange={(value) => choose('sh', value, 'collage')}
        options={[{ value: 'collage', label: t('share.layoutCollage') }, { value: 'block', label: t('share.layoutBlock') }]}
      />
      <Seg
        name={t('share.formatLabel')}
        value={format}
        onChange={(value) => choose('fmt', value, 'story')}
        options={[{ value: 'story', label: t('share.formatStory') }, { value: 'post', label: t('share.formatPost') }]}
      />
      {canSwap ? (
        <Pill as="button" variant="line" className="sp-swap" onClick={swap}>
          {t('share.swap')}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.7M19.8 3.5v4.2h-4.2" /></svg>
        </Pill>
      ) : null}

      <Cta as="button" className="sp-go" aria-disabled={!ready} onClick={share}>
        {fileShare ? t('share.share') : t('share.download')}
      </Cta>
      <p className="sp-done" role="status">{notice}</p>
      <p className="sp-note cr-mono">
        <span>{fileShare ? t('share.noteShare') : t('share.noteDownload')}</span>
        <span>{t('share.noteExtras')}</span>
      </p>
    </Frame>
  );
}

export default function SharePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  if (!/^\d+$/.test(id || '')) {
    return <ShareMissingAddress onBack={() => navigate('/')} />;
  }
  return <ShareView key={id} id={Number(id)} />;
}

function ShareMissingAddress({ onBack }) {
  const { t } = useLanguage();
  return (
    <Frame onBack={onBack}>
      <div className="cr-state sp-state">
        <h1 className="cr-state-title">{t('share.missingTitle')}</h1>
        <p>{t('share.missingBody')}</p>
        <Cta as={Link} to="/">{t('notFoundBack')}</Cta>
      </div>
    </Frame>
  );
}
