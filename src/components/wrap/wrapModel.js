// The year in review's arithmetic: which of the server's cards can be drawn, where a
// tap or a key moves to, and the numbers the cards animate. No React here.
import { PAPER } from '../../lib/colors.js';

export const MONTH_ABBR = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// '2026' when the address holds a four-digit year, otherwise ''.
export function parseWrapYear(value) {
  return /^\d{4}$/.test(value || '') ? value : '';
}

const isCount = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const films = (ids, byId) => (Array.isArray(ids) ? ids : []).map((id) => byId?.get(id)).filter(Boolean);

/**
 * The cards to draw, in the server's order. Each known card is checked and given what
 * it needs from the library (`item`, `films`, `rows`); a card of a kind this version
 * does not know, or one whose film is no longer in the library, is skipped without a
 * word. Every card gets a `key` and its 1-based place among the cards kept.
 */
export function readableCards(wrap, byId) {
  const out = [];
  const add = (card, extra = {}) => out.push({ ...card, ...extra, key: `${card.type}-${out.length}` });
  for (const card of Array.isArray(wrap?.cards) ? wrap.cards : []) {
    if (!card || typeof card !== 'object') continue;
    switch (card.type) {
      case 'total':
        if (isCount(card.watches)) add(card);
        break;
      case 'top': {
        const item = byId?.get(card.id);
        if (item) add(card, { item });
        break;
      }
      case 'films': {
        const list = films(card.ids, byId);
        if (list.length) add(card, { films: list });
        break;
      }
      case 'busiest':
        if (card.month >= 1 && card.month <= 12 && isCount(card.count)) add(card, { films: films(card.ids, byId) });
        break;
      case 'genres': {
        const rows = (Array.isArray(card.items) ? card.items : []).filter((row) => row?.name && isCount(row.count));
        if (rows.length) add(card, { rows });
        break;
      }
      case 'rewatch': {
        const rows = (Array.isArray(card.items) ? card.items : [])
          .map((row) => ({ item: byId?.get(row?.id), count: row?.count }))
          .filter((row) => row.item && isCount(row.count));
        if (rows.length) add(card, { rows });
        break;
      }
      case 'habit':
        if (isCount(card.average)) {
          const rows = (Array.isArray(card.distribution) ? card.distribution : []).filter((row) => row?.label != null && isCount(row.count));
          add(card, { rows, lowest: byId?.get(card.lowest_id) || null });
        }
        break;
      default:
        break;
    }
  }
  return out;
}

export function clampIndex(index, count) {
  if (!(count > 0)) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(Number(index) || 0)));
}

// A tap on the left half of the card goes back one, on the right half forward one.
export function tapStep(x, left, width) {
  if (!(width > 0)) return 0;
  return x - left < width / 2 ? -1 : 1;
}

// Which way a key moves: -1, +1, or 0 for a key that is not ours.
export function keyStep(key) {
  if (key === 'ArrowLeft' || key === 'PageUp') return -1;
  if (key === 'ArrowRight' || key === 'PageDown' || key === ' ') return 1;
  return 0;
}

/**
 * How poster `index` of `count` sits in the fan: the middle one upright and highest,
 * the ends tilted out and lower. Degrees and px, for a CSS transform.
 */
export function fanPose(index, count) {
  const offset = index - (Math.max(1, count) - 1) / 2;
  return { rotate: offset * 4.5, lift: Math.min(0, Math.abs(offset) * 4.5 - 9) };
}

// The number shown `progress` (0 to 1) of the way through a count-up: fast, then settling.
export function countUpValue(target, progress, decimals = 0) {
  const p = Math.min(1, Math.max(0, Number(progress) || 0));
  const eased = 1 - (1 - p) ** 3;
  return ((Number(target) || 0) * eased).toFixed(decimals);
}

function luminance(hex) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!match) return null;
  const n = parseInt(match[1], 16);
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/**
 * A film's colour as the accent of a card on ink. A colour too dark to read there
 * (contrast under 3:1 against #141416) gives way to paper.
 */
export function accentOnInk(hex) {
  const value = luminance(hex);
  if (value == null) return PAPER;
  const ink = 0.0075;
  return (value + 0.05) / (ink + 0.05) >= 3 ? hex : PAPER;
}
