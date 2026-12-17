import { useLanguage } from '../../i18n/index.jsx';
import { formatScore } from '../../lib/score.js';

const SCORE_LABELS = {
  story: 'scoreStory',
  acting: 'scoreActing',
  cinematography: 'scoreCinematography',
  soundtrack: 'scoreSoundtrack',
  emotion: 'scoreEmotion',
  pacing: 'scorePacing',
};

/**
 * The ink block under the text: the two headline scores in big figures, then the six
 * part scores as thin bars. `headline` is { entertainment, cinematic } or null; `rows`
 * comes from caseModel.scoreRows(). Renders nothing when there is neither.
 */
export default function ScorePanel({ headline, rows }) {
  const { t } = useLanguage();
  if (!headline && !rows.length) return null;
  const big = headline
    ? [['entertainment', headline.entertainment], ['cinematic', headline.cinematic]].filter(([, value]) => value != null)
    : [];
  return (
    <section className="rv-scores" aria-label={t('review.scoresLabel')}>
      {big.length ? (
        <dl className="rv-two">
          {big.map(([key, value]) => (
            <div key={key} data-kind={key}>
              <dt className="cr-mono">{t(`review.${key}`)}</dt>
              <dd>{formatScore(value)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {rows.length ? (
        <dl className="rv-bars">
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
      ) : null}
    </section>
  );
}
