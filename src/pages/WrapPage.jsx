import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useLibrary } from '../api/library.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { prefersReducedMotion } from '../lib/motion.js';
import { Cta } from '../components/shared/Pill.jsx';
import { Loading, LoadError } from '../components/shared/StateViews.jsx';
import { ignoreRepeat } from '../components/shelf/ignoreRepeat.js';
import { yearsOf } from '../components/stats/statsModel.js';
import { useLibraryData } from '../components/stats/useLibraryData.js';
import SoftGlow from '../components/wrap/SoftGlow.jsx';
import WrapCard, { cardLook } from '../components/wrap/WrapCards.jsx';
import { shareWrapCard } from '../components/wrap/shareCard.js';
import { clampIndex, keyStep, parseWrapYear, readableCards, tapStep } from '../components/wrap/wrapModel.js';
import './WrapPage.css';

// Taps closer together than this are one burst: each moves on from where the last
// one was heading, not from the card the scroll happens to be passing.
const BURST_MS = 700;
// A card's entrance (lines rising, backdrop swinging in) is over by then.
const REST_MS = 1700;
// How long a share button keeps saying what happened.
const SAID_MS = 2200;

function CloseButton({ onClose }) {
  const { t } = useLanguage();
  return (
    <button type="button" className="wp-close" aria-label={t('wrap.close')} onClick={onClose}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg>
    </button>
  );
}

// A year with nothing in it, or an address that is not a year.
function Nothing({ year, onClose }) {
  const { t } = useLanguage();
  return (
    <main className="wp wp-none">
      <CloseButton onClose={onClose} />
      <p className="cr-mono">{t('wrap.noneLabel')}</p>
      <h1 lang="en">{year || '—'}</h1>
      <h2>{t('wrap.noneTitle')}</h2>
      <p>{year ? t('wrap.noneBody', { year }) : t('wrap.noneBad')}</p>
      <Cta as={Link} to="/stats" onClick={ignoreRepeat}>{t('wrap.back')}</Cta>
    </main>
  );
}

/**
 * The cards side by side in a strip that scrolls sideways and snaps: a swipe is the
 * browser's own scrolling, a tap on either half and the arrow keys scroll it by one.
 */
function Deck({ wrap, cards, onClose }) {
  const { t, lang } = useLanguage();
  const strip = useRef(null);
  const [active, setActive] = useState(0);
  const [seen, setSeen] = useState(() => new Set());
  // The card the deck has come to rest on: `active`, once its entrance has played out.
  // The backdrops of the cards next to it are built then, not while anything is moving.
  const [rested, setRested] = useState(-1);
  useEffect(() => {
    const timer = window.setTimeout(() => setRested(active), REST_MS);
    return () => window.clearTimeout(timer);
  }, [active]);
  const activeRef = useRef(0);
  const heading = useRef({ index: 0, at: 0 });
  const sharing = useRef(false);
  const count = cards.length;

  // Which card is on screen comes from an observer, not from a scroll listener.
  useEffect(() => {
    const root = strip.current;
    if (!root || typeof IntersectionObserver !== 'function') {
      setSeen(new Set(cards.map((card) => card.key)));
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.6) continue;
        const index = Number(entry.target.dataset.index);
        const key = entry.target.dataset.key;
        activeRef.current = index;
        setActive(index);
        setSeen((previous) => (previous.has(key) ? previous : new Set(previous).add(key)));
      }
    }, { root, threshold: 0.6 });
    for (const el of root.children) observer.observe(el);
    return () => observer.disconnect();
  }, [cards]);

  const go = useCallback((step) => {
    const root = strip.current;
    if (!root || !step) return;
    const now = performance.now();
    const from = now - heading.current.at < BURST_MS ? heading.current.index : activeRef.current;
    const next = clampIndex(from + step, count);
    heading.current = { index: next, at: now };
    root.scrollTo({ left: next * root.clientWidth, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [count]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      // Space and Enter on a focused button or link belong to it.
      if (event.target.closest?.('a, button, input, textarea') && !event.key.startsWith('Arrow')) return;
      const step = keyStep(event.key);
      if (!step) return;
      event.preventDefault();
      go(step);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  const onTap = (event) => {
    if (event.target.closest('a, button')) return;
    const box = event.currentTarget.getBoundingClientRect();
    go(tapStep(event.clientX, box.left, box.width));
  };

  // What the share button of one card says for a moment after it was pressed:
  // { key, result } with result 'copied' or 'failed'. The answer shows on the button
  // itself, where the finger is.
  const [said, setSaid] = useState(null);
  useEffect(() => {
    if (!said) return undefined;
    const timer = window.setTimeout(() => setSaid(null), SAID_MS);
    return () => window.clearTimeout(timer);
  }, [said]);

  const onShare = useCallback(async (card, index, accent) => {
    if (sharing.current) return;
    sharing.current = true;
    try {
      const result = await shareWrapCard({ card, index, total: count, year: wrap.year, wrap, accent, lang, t });
      if (result === 'copied' || result === 'failed') setSaid({ key: card.key, result });
    } finally {
      sharing.current = false;
    }
  }, [count, wrap, lang, t]);

  return (
    <main className="wp" aria-label={t('wrap.deckLabel', { year: wrap.year })}>
      <div className="wp-prog" aria-hidden="true">
        {cards.map((card, index) => <i key={card.key} data-on={index <= active ? '' : undefined} />)}
      </div>
      <p className="cr-sr" role="status">{t('wrap.place', { n: active + 1, total: count })}</p>
      <CloseButton onClose={onClose} />
      {/* The strip is not a control: the keys above do the same job for a keyboard. */}
      <div ref={strip} className="wp-strip" onClick={onTap}>
        {cards.map((card, index) => {
          const look = cardLook(card);
          const shown = seen.has(card.key);
          return (
            <section
              key={card.key}
              className="wp-card"
              data-index={index}
              data-key={card.key}
              data-kind={card.type}
              data-seen={shown ? '' : undefined}
              aria-roledescription="slide"
              aria-label={t('wrap.place', { n: index + 1, total: count })}
              style={{ '--a': look.accent }}
            >
              {/* Only the card on screen and the ones beside where the deck last rested carry a backdrop: each is a large blurred layer. */}
              {index === active || (rested >= 0 && Math.abs(index - rested) <= 1) ? <SoftGlow place={look.place} lit={shown} /> : null}
              <div className="wp-rise">
                <WrapCard card={card} wrap={wrap} seen={shown} />
                <button type="button" className="wp-share cr-pill" data-variant="line" onClick={() => onShare(card, index, look.accent)}>
                  <span aria-live="polite">
                    {said?.key === card.key ? t(said.result === 'copied' ? 'wrap.shareCopied' : 'wrap.shareFailed') : t('wrap.share')}
                  </span>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg>
                </button>
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}

export default function WrapPage() {
  const { year: raw } = useParams();
  const year = parseWrapYear(raw);
  const navigate = useNavigate();
  const { items, byId } = useLibrary();
  // The library already says which years have a record, so a year without one is never
  // asked for (the server would answer 404).
  const known = useMemo(() => yearsOf(items).includes(year), [items, year]);
  const { status, data, fresh, error, retry } = useLibraryData(known ? '/api/stats/wrap' : '', { year });
  const cards = useMemo(() => (fresh ? readableCards(data, byId) : []), [fresh, data, byId]);
  const wrap = useMemo(() => (fresh && data ? { ...data, year } : null), [fresh, data, year]);

  const leaving = useRef(false);
  const close = useCallback(() => {
    // A second press while the page fades out must not go back twice.
    if (leaving.current) return;
    leaving.current = true;
    // The router numbers its history entries; 0 means this page was opened directly.
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/stats', { replace: true });
  }, [navigate]);

  if (!known) return <Nothing year={year} onClose={close} />;
  if (status === 'error') {
    if (error?.status === 404) return <Nothing year={year} onClose={close} />;
    return (
      <main className="wp wp-state">
        <CloseButton onClose={close} />
        <LoadError error={error} onRetry={retry} />
      </main>
    );
  }
  if (!wrap) return <main className="wp wp-state"><Loading /></main>;
  if (!cards.length) return <Nothing year={year} onClose={close} />;
  return <Deck key={year} wrap={wrap} cards={cards} onClose={close} />;
}
