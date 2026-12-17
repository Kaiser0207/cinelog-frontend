import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
// A finished picture is turned into a file a moment after it is shown, not in the same
// breath: on an iPhone that step holds the page still, and right after a switch is when
// the switch itself is still moving.
const FILE_AFTER_MS = 650;
// Finished pictures kept for the visit: every layout in both sizes, and a few sets of stills.
const KEPT = 6;
// A breath between two pictures drawn ahead, so a tap in the meantime is not kept waiting.
const AHEAD_GAP_MS = 220;
const LAYOUTS = ['collage', 'block'];
const SIZES = ['story', 'post'];

function release(entry) {
  entry.gone = true;
  entry.canvas.width = 0;
  entry.canvas.height = 0;
}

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
  // Every picture drawn during the visit, by what it shows: { canvas, blob, done, failed }.
  // A switch back to one of them only has to copy it over, and the other layouts and sizes
  // are drawn ahead while the page is at rest, so most switches find theirs waiting.
  const pictures = useRef(new Map());
  const line = useRef(Promise.resolve());
  const [, setDrawn] = useState(0);
  const redraw = useCallback(() => setDrawn((n) => n + 1), []);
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

  // What every picture of this film has in common; null until it can be drawn.
  const base = useMemo(() => {
    if (!film || !answered || !settled) return null;
    const watches = film.watch_dates?.length || 0;
    const reached = lastEpisode(film.episodes);
    const seen = reached ? t('share.reached', reached) : watches > 1 ? t('share.nthWatch', { n: watches }) : t('share.watched');
    return {
      poster: canvasUrl(film.poster_path, 780),
      stills,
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
  }, [film, answered, settled, stills, lang, t]);

  // The set of stills only matters to the layout that shows stills.
  const keyOf = (aLayout, aFormat) => `${aLayout}|${aFormat}|${aLayout === 'collage' ? turn % turns : 0}`;
  const key = keyOf(layout, format);
  const entry = base ? pictures.current.get(key) : undefined;

  // Draw one picture off screen, after the ones already asked for: one at a time.
  const draw = useCallback((store, aKey, spec, ahead = false) => {
    if (store.has(aKey)) return;
    const made = { canvas: document.createElement('canvas'), blob: null, done: false, failed: false, gone: false, filing: false };
    store.set(aKey, made);
    line.current = line.current.then(async () => {
      if (ahead) await new Promise((resolve) => { window.setTimeout(resolve, AHEAD_GAP_MS); });
      if (made.gone) return;
      try {
        made.done = await drawShare(made.canvas, spec, () => !made.gone);
      } catch {
        made.failed = true;
      }
      if (!made.gone) redraw();
    });
  }, [redraw]);

  // Other data (the review arriving, another language): every picture is out of date.
  useEffect(() => {
    const store = pictures.current;
    return () => {
      for (const made of store.values()) release(made);
      store.clear();
    };
  }, [base]);

  // The picture on screen first; once it is there, the other layout and the other size.
  useEffect(() => {
    if (!base) return;
    const store = pictures.current;
    const specOf = (aLayout, aFormat) => ({ layout: aLayout, format: aFormat, poster: base.poster, stills: pickStills(base.stills, turn % turns), content: base.content });
    draw(store, key, specOf(layout, format));
    if (!entry?.done || navigator.connection?.saveData) return;
    for (const aLayout of LAYOUTS) {
      for (const aFormat of SIZES) draw(store, keyOf(aLayout, aFormat), specOf(aLayout, aFormat), true);
    }
    // The oldest ones go once there are more than a visit needs.
    for (const [aKey, made] of store) {
      if (store.size <= KEPT) break;
      if (aKey === key || !made.done) continue;
      release(made);
      store.delete(aKey);
    }
  });

  // Copy the finished picture onto the page before the frame is painted, so a switch
  // never shows an empty frame. The canvas element itself is replaced when the frame
  // turns from a button into a plain box, hence every commit.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !entry?.done || entry.gone) return;
    if (canvas.dataset.shows === key && canvas.width === entry.canvas.width && canvas.height === entry.canvas.height) return;
    canvas.width = entry.canvas.width;
    canvas.height = entry.canvas.height;
    canvas.getContext('2d').drawImage(entry.canvas, 0, 0);
    canvas.dataset.shows = key;
  });

  // The file to share, made a moment after the picture has been on screen. The first
  // picture of the visit has nothing moving around it and is made at once.
  const filed = useRef(false);
  useEffect(() => {
    if (!entry?.done || entry.blob || entry.filing || entry.failed) return undefined;
    const timer = window.setTimeout(() => {
      entry.filing = true;
      canvasBlob(entry.canvas)
        .then((blob) => { entry.blob = blob; })
        .catch(() => { entry.failed = true; })
        .finally(() => {
          entry.filing = false;
          if (!entry.gone) redraw();
        });
    }, filed.current ? FILE_AFTER_MS : 0);
    filed.current = true;
    return () => window.clearTimeout(timer);
  }, [entry, entry?.done, redraw]);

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

  const shown = Boolean(entry?.done);
  const ready = shown && Boolean(entry.blob);
  const failed = Boolean(entry?.failed);
  const share = async () => {
    if (!ready || busy.current) return;
    busy.current = true;
    const { result, copied } = await sharePicture({
      blob: entry.blob,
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
      {!shown || failed ? <span className="sp-wait cr-mono" role="status">{failed ? t('share.drawFailed') : t('share.drawing')}</span> : null}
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
