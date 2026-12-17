import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../i18n/index.jsx';
import { lastEpisode } from '../../lib/episodes.js';
import { stillUrl, tmdb } from '../../lib/img.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import { formatScore } from '../../lib/score.js';
import { catalogNo } from '../../lib/titles.js';
import FilmTitle from '../shared/FilmTitle.jsx';
import Poster from '../shared/Poster.jsx';
import ScoreSticker from '../shared/ScoreSticker.jsx';
import Spine from '../shared/Spine.jsx';
import { useFit } from '../shared/useFit.js';
import { dottedDate, scoreRows } from './caseModel.js';
import './DvdCase.css';

const SCORE_LABELS = {
  story: 'scoreStory',
  acting: 'scoreActing',
  cinematography: 'scoreCinematography',
  soundtrack: 'scoreSoundtrack',
  emotion: 'scoreEmotion',
  pacing: 'scorePacing',
};
const FADE_OUT_MS = 90;
const FADE_IN_MS = 200;
// Longer than the page transition, so the hidden faces are never built in the middle of it.
const SETTLE_MS = 700;
const STEP_MS = 120;
// How far the hidden faces are built: 1 the back, 2 its synopsis, 3 the notes.
const FACES_BACK = 1;
const FACES_SYNOPSIS = 2;
const FACES_ALL = 3;
const GAP = '\u3000';
const ELLIPSIS = '⋯';

/**
 * Under reduced motion the box must not turn: the old pose fades out, the new one
 * fades in. So the pose on screen trails the one asked for by the length of the
 * fade-out. The fade runs on the stage, never on the case itself: opacity on a
 * preserve-3d element flattens it. With motion allowed the pose passes straight through.
 */
function useShownPose(pose, stageRef) {
  const [trailing, setTrailing] = useState(pose);
  const reduced = prefersReducedMotion();

  useEffect(() => {
    if (trailing === pose) return undefined;
    const stage = stageRef.current;
    if (!reduced || !stage || typeof stage.animate !== 'function') {
      setTrailing(pose);
      return undefined;
    }
    let alive = true;
    const out = stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_OUT_MS, fill: 'forwards' });
    out.finished.then(() => {
      if (!alive) return;
      setTrailing(pose);
      stage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_IN_MS });
      out.cancel();
    }).catch(() => {});
    return () => {
      alive = false;
      out.cancel();
    };
  }, [pose, trailing, reduced, stageRef]);

  return reduced ? trailing : pose;
}

/**
 * The back and the inside start out turned away, and laying them out is the dearest
 * part of the box (small type, two paragraphs of text shaped for the first time). So a
 * case that opens on its front builds them afterwards, once the page has slid in, and a
 * piece at a time, each in its own idle moment: the back, its synopsis, the notes.
 * Asking for any other pose builds whatever is still missing at once.
 */
function useHiddenFaces(needed) {
  const [built, setBuilt] = useState(needed ? FACES_ALL : 0);
  useEffect(() => {
    if (built >= FACES_ALL) return undefined;
    if (needed) {
      setBuilt(FACES_ALL);
      return undefined;
    }
    let idle = 0;
    const next = () => setBuilt((count) => count + 1);
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback !== 'function') next();
      else idle = window.requestIdleCallback(next, { timeout: 600 });
    }, built === 0 ? SETTLE_MS : STEP_MS);
    return () => {
      window.clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [built, needed]);
  return needed ? FACES_ALL : built;
}

/**
 * The 3D DVD case. `pose` is 'front' | 'back' | 'zoom' | 'open'; changing it only
 * changes an attribute, so the turn and the opening are CSS transitions on a box that
 * stays mounted.
 *
 *   <DvdCase item={item} pose="back" overview="…" note="…" onTap={flip} onZoom={toggleZoom} />
 *
 * Everything drawn straight away comes from the library item; `overview` and `note`
 * arrive later and simply fill in. Faces that are turned away are hidden from the
 * pointer, the keyboard and screen readers.
 */
export default function DvdCase({ item, pose, overview, note, spinning = false, onTap, onZoom }) {
  const { t } = useLanguage();
  const stageRef = useRef(null);
  const synopsisRef = useRef(null);
  const shown = useShownPose(pose, stageRef);
  const faces = useHiddenFaces(pose !== 'front');
  const rows = scoreRows(item.scores);
  const zoomed = shown === 'zoom';
  const watches = item.watch_dates?.length || 0;
  const lastWatched = watches ? dottedDate(item.watch_dates[watches - 1]) : '';
  const reached = lastEpisode(item.episodes);
  const poster = tmdb(item.poster_path, 342);
  const still = stillUrl(item, 780) || tmdb(item.poster_path, 500);
  const facts = [
    item.runtime ? t('case.runtime', { n: item.runtime }) : '',
    item.directors?.[0] || '',
  ].filter(Boolean).join(GAP);

  // The synopsis gets whatever height is left on the back once the title, the score
  // grid and the foot have theirs. Text that does not fit is cut at the last character
  // that does, so nothing is left hanging below the box. The paragraph's text is set
  // here and nowhere else.
  useFit(synopsisRef, (box) => {
    const text = box.firstElementChild;
    if (!text) return;
    const full = faces >= FACES_SYNOPSIS ? overview || '' : '';
    const fits = (count, chars) => {
      text.textContent = count < chars.length ? `${chars.slice(0, count).join('').trimEnd()}${ELLIPSIS}` : full;
      return text.offsetHeight <= box.clientHeight;
    };
    text.hidden = !full;
    if (!full) return;
    const chars = Array.from(full);
    if (fits(chars.length, chars)) return;
    let low = 0;
    let high = chars.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (fits(mid, chars)) low = mid;
      else high = mid - 1;
    }
    text.hidden = low === 0 || !fits(low, chars);
  }, [overview, item, rows.length, faces]);

  return (
    <div ref={stageRef} className="dc-stage" data-pose={shown}>
      {/* The tap is a shortcut; the same moves are on the switch below, for the keyboard. */}
      <div className="dc-case" data-s={shown} onClick={onTap}>
        <div className="dc-shell">
          <div className="dc-f dc-back dc-plastic">
            <div className="dc-art dc-back-art">
              {faces >= FACES_BACK ? (
                <>
                  {still ? <img className="dc-still" src={still} alt="" decoding="async" /> : <span className="dc-still" />}
                  <div className="dc-back-text">
                    <FilmTitle item={item} as="p" fit max={2} min={12} className="dc-back-title" />
                    <div ref={synopsisRef} className="dc-synopsis"><p /></div>
                    {rows.length > 0 && (
                      <button
                        type="button"
                        className="dc-grid"
                        aria-expanded={zoomed}
                        aria-label={`${t('case.scoresLabel')}：${rows.map((row) => `${t(SCORE_LABELS[row.key])} ${formatScore(row.value)}`).join('、')}。${zoomed ? t('case.zoomOut') : t('case.zoomIn')}`}
                        onClick={(event) => { event.stopPropagation(); onZoom?.(); }}
                      >
                        {rows.map((row) => (
                          <span key={row.key} className="dc-cell">
                            <span>{t(SCORE_LABELS[row.key])}</span>
                            <b>{formatScore(row.value)}</b>
                          </span>
                        ))}
                        <i className="dc-grid-plus" aria-hidden="true">＋</i>
                      </button>
                    )}
                    <div className="dc-foot">
                      <p>
                        {facts ? <span>{facts}</span> : null}
                        {watches > 0 ? <span>{reached ? t('case.backReached', { ...reached, date: lastWatched }) : t('case.backWatched', { n: watches, date: lastWatched })}</span> : null}
                        <span>{t('case.backCatalog', { no: catalogNo(item) })}</span>
                      </p>
                      <span className="dc-barcode" aria-hidden="true" />
                    </div>
                  </div>
                </>
              ) : null}
            </div>
            <div className="dc-gloss" />
          </div>
          <div className="dc-f dc-side"><Spine item={item} size="case" aria-hidden="true" /></div>
          <div className="dc-f dc-edge-right" />
          <div className="dc-f dc-edge-top" />
          <div className="dc-f dc-edge-bottom" />
          <div className="dc-f dc-tray">
            <div className="dc-disc" data-spin={spinning ? '' : undefined}>
              <i style={poster ? { backgroundImage: `url(${poster})` } : undefined} />
            </div>
          </div>
        </div>
        <div className="dc-door">
          <div className="dc-f dc-front dc-plastic">
            <div className="dc-art dc-front-art">
              <Poster item={item} w={500} eager />
              <ScoreSticker score={item.total_score} className="dc-sticker" />
            </div>
            <div className="dc-gloss" />
          </div>
          <div className="dc-f dc-inner dc-plastic">
            <div className="dc-note">
              {faces >= FACES_ALL ? (
                <>
                  <b className="cr-mono">{t('case.note')}</b>
                  <p>{note}</p>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
