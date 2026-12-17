/**
 * What "Share this card" does. This is the one place to change when the picture of a
 * card is drawn on a canvas: the page calls it on every press and only reads what it
 * resolves to.
 *
 *   shareWrapCard({ card, index, total, year, wrap, accent, lang, t })
 *     card    the card as the page drew it: the server's fields plus what was looked up
 *             in the library (item / films / rows / lowest), see wrapModel.readableCards
 *     index   its place in the deck, from 0; total: how many cards the deck has
 *     year    'YYYY'
 *     wrap    the whole /api/stats/wrap answer ({ year, in_progress, as_of, cards })
 *     accent  the card's accent colour as a hex or a CSS variable reference
 *     lang    'zh' | 'en'; t: the translate function
 *   resolves to 'shared' | 'copied' | 'cancelled' | 'failed'  (never rejects)
 *   On 'copied' and 'failed' the page says so on the button for a moment; the other two
 *   need no word. While one call is pending, further presses are ignored.
 *
 * Until the canvas output exists it shares the address of the year's review: the
 * system share sheet where there is one, otherwise the link is copied.
 */
export async function shareWrapCard({ year, t }) {
  const url = `${window.location.origin}/wrap/${year}`;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: t('wrap.shareTitle', { year }), url });
      return 'shared';
    } catch (error) {
      // Closing the sheet is a choice, not a failure.
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
