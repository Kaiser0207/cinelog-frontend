import { useLanguage } from '../../i18n/index.jsx';
import { formatScore } from '../../lib/score.js';

// Ten-point star; the face is the same outline at 87.5% for the die-cut edge.
const STAR = '50,0 62.1,12.9 79.4,9.5 81.6,27.1 97.6,34.5 89,50 97.6,65.5 81.6,72.9 79.4,90.5 62.1,87.1 50,100 37.9,87.1 20.6,90.5 18.4,72.9 2.4,65.5 11,50 2.4,34.5 18.4,27.1 20.6,9.5 37.9,12.9';
const STAR_FACE = '50.0,6.25 60.59,17.54 75.73,14.56 77.65,29.96 91.65,36.44 84.12,50.0 91.65,63.56 77.65,70.04 75.73,85.44 60.59,82.46 50.0,93.75 39.41,82.46 24.28,85.44 22.35,70.04 8.35,63.56 15.88,50.0 8.35,36.44 22.35,29.96 24.28,14.56 39.41,17.54';

/**
 * The ten-point star price sticker, fluorescent yellow whatever the film's colours.
 * A film without a score renders nothing.
 *
 *   <ScoreSticker score={9.4} />            80px
 *   <ScoreSticker score={9.4} size={56} />
 *
 * It is an inline box; the caller positions it (usually absolute, over a poster).
 * Never put a CSS filter on a 3D case to shadow it: the sticker carries its own.
 */
export default function ScoreSticker({ score, size, className = '', style, ...rest }) {
  const { t } = useLanguage();
  const text = formatScore(score);
  if (text == null) return null;
  return (
    <span
      className={`cr-stk ${className}`.trim()}
      style={size ? { '--stk': `${size}px`, ...style } : style}
      role="img"
      aria-label={`${text} / 10`}
      {...rest}
    >
      <svg className="cr-stk-art" viewBox="0 0 100 100" aria-hidden="true">
        <polygon points={STAR} fill="#000" opacity=".3" transform="translate(1.5 4)" />
        <polygon points={STAR} fill="#fbfbf7" />
        <polygon points={STAR_FACE} fill="var(--sticker)" />
      </svg>
      <span className="cr-stk-ink" aria-hidden="true">
        <b>{text}</b>
        <small>{t('scoreLabel')}</small>
      </span>
    </span>
  );
}
