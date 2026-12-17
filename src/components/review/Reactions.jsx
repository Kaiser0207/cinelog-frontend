import { useEffect, useRef, useState } from 'react';
import { apiGet, apiSend } from '../../api/client.js';
import { useLanguage } from '../../i18n/index.jsx';
import { REACTIONS, applyReaction, reactionKey, reactionPalette } from './reviewModel.js';

// Same key the old site wrote, so a returning visitor keeps the reaction already left.
const CLIENT_KEY = 'cinelog_client_id';
const DOUBLE_TAP_MS = 400;
let memoryId = '';

// One anonymous id per browser: it stops a visitor counting twice, nothing more.
function clientId() {
  try {
    const stored = window.localStorage.getItem(CLIENT_KEY);
    if (stored) return stored;
  } catch {
    /* storage disabled: the id lasts for this visit */
  }
  memoryId ||= globalThis.crypto?.randomUUID?.() || `c_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  try {
    window.localStorage.setItem(CLIENT_KEY, memoryId);
  } catch {
    /* see above */
  }
  return memoryId;
}

/**
 * Six reactions; a visitor holds at most one. The tap is shown at once and corrected
 * by the server's answer. While one tap is on its way, further taps are ignored.
 */
export default function Reactions({ reviewId }) {
  const { t } = useLanguage();
  const [emojis, setEmojis] = useState(REACTIONS);
  const [state, setState] = useState({ counts: {}, mine: null });
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const lastTap = useRef(-Infinity);
  // Bumped by every tap: a count that was asked for before the tap must not undo it.
  const taps = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    apiGet('/api/reviews/reactions/palette', { cache: true, signal: controller.signal })
      .then((data) => setEmojis(reactionPalette(data?.emoji)))
      .catch(() => { /* the built-in six stay */ });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const asked = taps.current;
    apiGet(`/api/reviews/${reviewId}/reactions`, { params: { client_id: clientId() }, signal: controller.signal })
      .then((data) => {
        if (asked === taps.current) setState({ counts: data?.counts || {}, mine: data?.your_reaction || null });
      })
      .catch(() => { /* the numbers are a nicety: the buttons still work */ });
    return () => controller.abort();
  }, [reviewId]);

  const react = async (emoji, at) => {
    // A double tap is one answer, not "on, then off again".
    if (busy.current || at - lastTap.current < DOUBLE_TAP_MS) return;
    lastTap.current = at;
    busy.current = true;
    taps.current += 1;
    const before = state;
    setFailed(false);
    setState(applyReaction(state.counts, state.mine, emoji));
    try {
      const data = await apiSend('POST', `/api/reviews/${reviewId}/reactions`, { emoji, client_id: clientId() }, { admin: false, invalidate: false });
      setState({ counts: data?.counts || {}, mine: data?.your_reaction || null });
    } catch {
      setState(before);
      setFailed(true);
      // The tap made the first answer about the counts be dropped if it was still on
      // its way, so what is on screen may be older than the server: ask again.
      const asked = taps.current;
      apiGet(`/api/reviews/${reviewId}/reactions`, { params: { client_id: clientId() } })
        .then((data) => {
          if (asked === taps.current) setState({ counts: data?.counts || {}, mine: data?.your_reaction || null });
        })
        .catch(() => { /* what was there before the tap stays */ });
    } finally {
      busy.current = false;
    }
  };

  return (
    <section className="rv-sec">
      <h2 className="rv-h2">{t('review.reactTitle')}</h2>
      <div className="rv-react">
        {emojis.map((emoji) => {
          const label = t(`review.${reactionKey(emoji)}`);
          const count = state.counts[emoji] || 0;
          return (
            <button
              key={emoji}
              type="button"
              aria-pressed={state.mine === emoji}
              aria-label={count ? t('review.reactCount', { label, n: count }) : label}
              onClick={(event) => react(emoji, event.timeStamp)}
            >
              <span className="rv-react-emoji" aria-hidden="true">{emoji}</span>
              <span aria-hidden="true">{label}</span>
              {count ? <span className="rv-react-n" aria-hidden="true">{count}</span> : null}
            </button>
          );
        })}
      </div>
      <p className="rv-note" role="status">{failed ? t('review.reactFailed') : ''}</p>
    </section>
  );
}
