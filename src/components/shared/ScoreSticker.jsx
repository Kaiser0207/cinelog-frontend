import { useLanguage } from '../../i18n/index.jsx';
import { formatScore } from '../../lib/score.js';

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
      <span className="cr-stk-die" aria-hidden="true">
        <span className="cr-stk-ink">
          <b>{text}</b>
          <small>{t('scoreLabel')}</small>
        </span>
      </span>
    </span>
  );
}
