// The share picture, as numbers: sizes, where each thing sits, how the title wraps, which
// stills are shown. No canvas and no DOM here; drawShare.js does the painting.
import { hasCjk, titleSegments } from '../../lib/titles.js';

export const FORMATS = {
  story: { w: 1080, h: 1920 },
  post: { w: 1080, h: 1350 },
};
export const LAYOUTS = ['collage', 'block'];

// The design was drawn on a frame this many CSS pixels wide; every measure below is in
// those pixels and is multiplied up to the 1080 of the real picture.
const BASE_WIDTH = { story: 236, post: 296 };
// The case as the DVD page builds it.
export const CASE = { w: 232, h: 326, d: 36, rotX: 4, rotY: 28, perspective: 1300 };
const CASE_SCALE = {
  collage: { story: 0.52, post: 0.6 },
  block: { story: 0.44, post: 0.47 },
};
const BLOCK_TILT = 6;
const TITLE_SIZE = { story: 46, post: 52 };
const TITLE_MIN = 20;

const TMDB = 'https://image.tmdb.org/t/p/';

export function parseLayout(value) {
  return LAYOUTS.includes(value) ? value : 'collage';
}

export function parseFormat(value) {
  return value in FORMATS ? value : 'story';
}

export function unit(format) {
  return FORMATS[format].w / BASE_WIDTH[format];
}

/**
 * The address a picture is fetched from when it is going to be painted on the canvas.
 * TMDB only sends its cross-origin header when asked, and does not say the answer varies:
 * a copy the browser cached for an ordinary <img> would be handed back without it and
 * refused. The marker keeps the canvas copies in a cache entry of their own.
 */
export function canvasUrl(source, width = 1280) {
  if (!source) return null;
  const absolute = /^https?:\/\//i.test(source);
  if (absolute && !/^https:\/\//i.test(source)) return null;
  const url = absolute ? source : `${TMDB}w${width}${source.startsWith('/') ? '' : '/'}${source}`;
  if (!url.startsWith(TMDB)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}canvas=1`;
}

const fileOf = (source) => String(source || '').split(/[?#]/)[0].split('/').pop();

/**
 * Every still there is to choose from, as canvas addresses: the one picked in the
 * editor first, then the film's own backdrop, then the rest of the list. A picture
 * that appears twice (the same file at two sizes) counts once.
 */
export function stillList(detail, film) {
  const seen = new Set();
  const out = [];
  const add = (source) => {
    const file = fileOf(source);
    const url = canvasUrl(source);
    if (!file || !url || seen.has(file)) return;
    seen.add(file);
    out.push(url);
  };
  add(detail?.custom_backdrop_url);
  add(detail?.movie?.backdrop_path || film?.backdrop_path);
  for (const path of detail?.movie?.backdrops || []) add(path);
  return out;
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// How many different sets of three the stills make before the first one comes round again.
export function turnCount(count) {
  return count > 0 ? count / gcd(count, 3) : 1;
}

// The three stills of a turn, top to bottom. Fewer than three repeat; none gives [].
export function pickStills(stills, turn = 0) {
  const count = stills?.length || 0;
  if (!count) return [];
  return [0, 1, 2].map((slot) => stills[(turn * 3 + slot) % count]);
}

// object-fit: cover, as the source rectangle to draw from.
export function coverCrop(sourceWidth, sourceHeight, width, height) {
  if (!(sourceWidth > 0) || !(sourceHeight > 0) || !(width > 0) || !(height > 0)) return null;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const sw = width / scale;
  const sh = height / scale;
  return { sx: (sourceWidth - sw) / 2, sy: (sourceHeight - sh) / 2, sw, sh };
}

// The words a title may wrap between: a CJK title only at its own punctuation.
export function titleWords(title) {
  const text = String(title || '').trim();
  if (!text) return [];
  return hasCjk(text) ? titleSegments(text) : text.split(/\s+/);
}

function wrapWords(words, width, measure) {
  const lines = [];
  let line = '';
  let overflow = false;
  for (const word of words) {
    const joined = line ? `${line} ${word}` : word;
    if (line && measure(joined) > width) {
      lines.push(line);
      line = word;
    } else {
      line = joined;
    }
    if (measure(line) > width) overflow = true;
  }
  if (line) lines.push(line);
  return { lines, overflow };
}

// Last resort for one word wider than the line: cut it wherever it runs out of room.
function breakAnywhere(lines, width, measure) {
  const out = [];
  for (const line of lines) {
    let rest = Array.from(line);
    while (rest.length) {
      let take = rest.length;
      while (take > 1 && measure(rest.slice(0, take).join('')) > width) take -= 1;
      out.push(rest.slice(0, take).join('').trim());
      rest = rest.slice(take);
    }
  }
  return out.filter(Boolean);
}

/**
 * Wrap a title and shrink it as a whole until no line is wider than `maxWidth` and the
 * block is no taller than `maxHeight` (`lineHeight` is a multiple of the size).
 * `measure(text, size)` returns a width. At the smallest size a word that still does
 * not fit is cut, and lines past the height are dropped with an ellipsis.
 * -> { size, lines }
 */
export function fitTitle({ words, measure, maxWidth, maxHeight, lineHeight, size, min, step = 1 }) {
  if (!words?.length) return { size, lines: [] };
  let current = size;
  for (;;) {
    const at = current;
    const wrapped = wrapWords(words, maxWidth, (text) => measure(text, at));
    const fits = !wrapped.overflow && wrapped.lines.length * at * lineHeight <= maxHeight;
    if (fits) return { size: at, lines: wrapped.lines };
    if (at <= min) {
      let lines = breakAnywhere(wrapped.lines, maxWidth, (text) => measure(text, at));
      const room = Math.max(1, Math.floor(maxHeight / (at * lineHeight)));
      if (lines.length > room) {
        lines = lines.slice(0, room);
        let last = Array.from(lines[room - 1]);
        while (last.length > 1 && measure(`${last.join('')}…`, at) > maxWidth) last = last.slice(0, -1);
        lines[room - 1] = `${last.join('').trim()}…`;
      }
      return { size: at, lines };
    }
    current = Math.max(min, at - step);
  }
}

// One line, cut with an ellipsis when it is wider than `maxWidth`.
export function clampLine(text, maxWidth, measure) {
  const value = String(text || '');
  if (!value || measure(value) <= maxWidth) return value;
  let chars = Array.from(value);
  while (chars.length > 1 && measure(`${chars.join('').trimEnd()}…`) > maxWidth) chars = chars.slice(0, -1);
  return `${chars.join('').trimEnd()}…`;
}

/**
 * The closed case seen from its front-left, as two four-cornered shapes on the flat
 * picture: the front and the spine, corners in the order top-left, top-right,
 * bottom-right, bottom-left, measured from the middle of the box. The same turn and
 * the same lens as the case on the DVD page.
 */
export function projectCase({ w, h, d, rotX, rotY, perspective } = CASE) {
  const ry = (rotY * Math.PI) / 180;
  const rx = (rotX * Math.PI) / 180;
  const project = (x, y, z) => {
    const x1 = x * Math.cos(ry) + z * Math.sin(ry);
    const z1 = -x * Math.sin(ry) + z * Math.cos(ry);
    const y2 = y * Math.cos(rx) - z1 * Math.sin(rx);
    const z2 = y * Math.sin(rx) + z1 * Math.cos(rx);
    const k = perspective / (perspective - z2);
    return { x: x1 * k, y: y2 * k };
  };
  const [l, r, t, b, near, far] = [-w / 2, w / 2, -h / 2, h / 2, d / 2, -d / 2];
  return {
    front: [project(l, t, near), project(r, t, near), project(r, b, near), project(l, b, near)],
    spine: [project(l, t, far), project(l, t, near), project(l, b, near), project(l, b, far)],
  };
}

/**
 * Where the case sits on the finished picture, in its pixels: { front, spine, scale }.
 * `scale` is how many picture pixels one pixel of the flat case artwork covers.
 * Collage: upright in the middle. Block: smaller, leaning, tucked into the bottom
 * right corner and running off the edge.
 */
export function placeCase(layout, format) {
  const { w, h } = FORMATS[format];
  const u = unit(format);
  const scale = CASE_SCALE[layout][format];
  const flat = projectCase();
  let place;
  if (layout === 'block') {
    const tilt = (BLOCK_TILT * Math.PI) / 180;
    const corner = { x: (BASE_WIDTH[format] + 4) * u, y: h - 26 * u };
    place = (point) => {
      // The tilt and the shrink both hinge on the box's bottom right corner.
      const x = (point.x - CASE.w / 2) * scale;
      const y = (point.y - CASE.h / 2) * scale;
      return {
        x: corner.x + (x * Math.cos(tilt) - y * Math.sin(tilt)) * u,
        y: corner.y + (x * Math.sin(tilt) + y * Math.cos(tilt)) * u,
      };
    };
  } else {
    place = (point) => ({ x: w / 2 + point.x * scale * u, y: h / 2 + point.y * scale * u });
  }
  return { front: flat.front.map(place), spine: flat.spine.map(place), scale: scale * u };
}

/**
 * The corners of a star with `points` tips, alternating tip and notch, starting from
 * the top. The sticker is a ten-pointed one whose notches sit at 78% of the radius.
 */
export function starPoints(cx, cy, radius, points = 10, notch = 0.78) {
  const out = [];
  for (let index = 0; index < points * 2; index += 1) {
    const angle = (Math.PI * index) / points - Math.PI / 2;
    const reach = index % 2 ? radius * notch : radius;
    out.push({ x: cx + Math.cos(angle) * reach, y: cy + Math.sin(angle) * reach });
  }
  return out;
}

// The barcode in the foot of the block layout: [x, width] of each black bar.
export function barcodeBars(from, to, u) {
  const bars = [];
  for (let x = from; x < to; x += 7 * u) {
    for (const [offset, width] of [[0, 2], [3, 1]]) {
      const start = x + offset * u;
      const end = Math.min(to, start + width * u);
      if (end > start) bars.push([start, end - start]);
    }
  }
  return bars;
}

/**
 * Collage: three stills stacked, the case over the middle, the wordmark at the foot.
 * Everything in picture pixels.
 */
export function collageLayout(format) {
  const { w, h } = FORMATS[format];
  const u = unit(format);
  const edges = [0, Math.round(h / 3), Math.round((2 * h) / 3), h];
  return {
    w,
    h,
    u,
    rows: [0, 1, 2].map((row) => ({ x: 0, y: edges[row], w, h: edges[row + 1] - edges[row] })),
    case: placeCase('collage', format),
    shadow: { blur: 30 * CASE_SCALE.collage[format] * u, offsetY: 34 * CASE_SCALE.collage[format] * u },
    wordmark: { x: w / 2, baseline: h - 10 * u - 1.5 * u, size: 8 * u, spacing: 0.34 },
  };
}

/**
 * Block: the film's colour edge to edge, catalogue line, title, the other title, the
 * date, the score, the case in the corner, and a paper foot with a barcode.
 * `titleRoom` is the height the title may take before it would reach the case.
 */
export function blockLayout(format) {
  const { w, h } = FORMATS[format];
  const u = unit(format);
  const pad = 12 * u;
  const box = placeCase('block', format);
  const caseTop = Math.min(...box.front.map((p) => p.y), ...box.spine.map((p) => p.y));
  const caseLeft = Math.min(...box.front.map((p) => p.x), ...box.spine.map((p) => p.x));
  const small = 6 * u;
  const titleTop = pad + small * 1.3 + 14 * u;
  const otherSize = 12 * u;
  // Under the title: 5 to the other title, 9 to the date line, then a clear 10 above the case.
  const under = 5 * u + otherSize + 9 * u + small * 1.3 + 10 * u;
  const footHeight = 30 * u;
  return {
    w,
    h,
    u,
    pad,
    small,
    top: { baseline: pad + small, left: pad, right: w - pad },
    title: {
      top: titleTop,
      left: pad - u,
      maxWidth: w - pad * 2,
      size: TITLE_SIZE[format] * u,
      min: TITLE_MIN * u,
      room: caseTop - under - titleTop,
    },
    other: { gap: 5 * u, size: otherSize, maxWidth: w - pad * 2 },
    when: { gap: 9 * u, size: small },
    score: {
      left: pad,
      baseline: h - 59 * u,
      size: 78 * u,
      outOf: { baseline: h - 44.5 * u, size: 7 * u },
      // The figure must stop short of the case.
      maxWidth: caseLeft - pad - 6 * u,
    },
    case: box,
    shadow: { blur: 30 * CASE_SCALE.block[format] * u, offsetY: 34 * CASE_SCALE.block[format] * u },
    foot: {
      y: h - footHeight,
      h: footHeight,
      barY: h - footHeight / 2 - 7 * u,
      barH: 14 * u,
      barFrom: pad,
      gap: 8 * u,
      textRight: w - pad,
      textBaseline: h - footHeight / 2 + small * 0.36,
      size: small,
    },
  };
}

export function shareFileName(id, layout, format) {
  return `cinerooms-${id}-${layout}-${format}.png`;
}

// '2026-10-08' -> '2026.10.08'
export function dotted(date) {
  return /^\d{4}-\d{2}-\d{2}/.test(date || '') ? date.slice(0, 10).replaceAll('-', '.') : '';
}
