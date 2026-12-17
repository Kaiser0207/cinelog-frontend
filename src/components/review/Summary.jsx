import { useRef, useState } from 'react';
import { apiSend } from '../../api/client.js';
import { useLanguage } from '../../i18n/index.jsx';
import { SparkIcon } from './icons.jsx';

const DOUBLE_TAP_MS = 400;

/**
 * The summary button above the text. The first press asks the server (which keeps the
 * answer, so later visitors get it at once); after that the button only folds the
 * summary away and back.
 */
export default function Summary({ reviewId }) {
  const { t } = useLanguage();
  const [state, setState] = useState({ status: 'idle', lines: [], open: false, error: '' });
  const pending = useRef(false);
  const lastTap = useRef(-Infinity);

  const press = async (event) => {
    // The second half of a double tap must not fold away what the first half opened.
    if (event.timeStamp - lastTap.current < DOUBLE_TAP_MS) return;
    lastTap.current = event.timeStamp;
    if (state.status === 'ready') {
      setState((prev) => ({ ...prev, open: !prev.open }));
      return;
    }
    if (pending.current) return;
    pending.current = true;
    setState({ status: 'loading', lines: [], open: false, error: '' });
    try {
      const data = await apiSend('POST', '/api/ai/tldr', { review_id: reviewId }, { admin: false, invalidate: false });
      const lines = String(data?.tldr || '').split(/\n+/).map((line) => line.trim()).filter(Boolean);
      if (!lines.length) throw new Error('empty summary');
      setState({ status: 'ready', lines, open: true, error: '' });
    } catch (error) {
      setState({ status: 'error', lines: [], open: false, error: error?.status === 429 ? 'summaryBusy' : 'summaryFailed' });
    } finally {
      pending.current = false;
    }
  };

  const loading = state.status === 'loading';
  const label = loading ? t('review.summaryLoading')
    : state.status !== 'ready' ? t('review.summary')
      : state.open ? t('review.summaryHide') : t('review.summaryShow');
  return (
    <div className="rv-sum">
      <button
        type="button"
        className="cr-pill rv-sum-btn"
        data-variant="line"
        aria-expanded={state.status === 'ready' ? state.open : undefined}
        aria-busy={loading}
        aria-disabled={loading}
        onClick={press}
      >
        <SparkIcon />
        {label}
      </button>
      <div aria-live="polite">
        {state.status === 'ready' && state.open ? (
          <div className="rv-sum-box">
            <p className="cr-mono">{t('review.summaryLabel')}</p>
            {state.lines.map((line, index) => <p key={index} className="rv-sum-line">{line}</p>)}
            <p className="rv-sum-note">{t('review.summaryNote')}</p>
          </div>
        ) : null}
        {state.status === 'error' ? <p className="rv-note">{t(`review.${state.error}`)}</p> : null}
      </div>
    </div>
  );
}
