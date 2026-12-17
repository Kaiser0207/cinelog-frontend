// The colour the page shows at its very top, for the phone's status bar to take on.

const TRANSPARENT = /^(?:transparent|rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\))$/i;

/**
 * A computed `background-color` as '#rrggbb', or null when it is see-through.
 *
 *   solidColour('rgb(255, 179, 222)')        // '#ffb3de'
 *   solidColour('rgba(13, 13, 13, 0.55)')    // null: something else shows through it
 */
export function solidColour(value) {
  const text = String(value || '').trim();
  if (!text || TRANSPARENT.test(text)) return null;
  const match = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(text);
  if (!match) return null;
  const alpha = match[4] == null ? 1 : match[4].endsWith('%') ? Number.parseFloat(match[4]) / 100 : Number(match[4]);
  if (!(alpha >= 0.99)) return null;
  const hex = (part) => Math.max(0, Math.min(255, Math.round(Number(part)))).toString(16).padStart(2, '0');
  return `#${hex(match[1])}${hex(match[2])}${hex(match[3])}`;
}

/**
 * The first solid background on the way up from `element`, stopping at `root` (whose
 * own colour counts). Null when the way up never reaches `root`: the element belongs to
 * something laid over the page that has no solid colour of its own, such as a dimmed
 * backdrop, and the bar keeps the colour it had.
 *
 * `colourOf(node)` returns that node's computed background-color.
 */
export function colourAbove(element, root, colourOf) {
  for (let node = element; node; node = node.parentElement) {
    const colour = solidColour(colourOf(node));
    if (colour) return colour;
    if (node === root) return null;
  }
  return null;
}
