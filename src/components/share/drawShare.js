// Paints the share picture on a canvas from scratch: nothing here reads the page's DOM.
// Where things go is worked out in shareModel.js; this file only draws.
import { INK, PAPER, cssVars, mixHex } from '../../lib/colors.js';
import { hasCjk } from '../../lib/titles.js';
import {
  CASE, FORMATS, barcodeBars, blockLayout, clampLine, collageLayout, coverCrop, fitTitle, starPoints, titleWords,
} from './shareModel.js';

const DISP = '"Big Shoulders Display", "Noto Sans TC", sans-serif';
const CJK = '"Noto Sans TC", sans-serif';
const MONO = '"Martian Mono", "Noto Sans TC", monospace';
const BRAND = 'Nevis, "Noto Sans TC", sans-serif';
const STICKER = '#ffe61a';
const PLASTIC = '#17171b';
const FONT_WAIT_MS = 4000;
const IMAGE_WAIT_MS = 12000;
// The flat artwork of the case is drawn this many times its design size, so it is
// still sharp after being stretched onto the picture.
const TEXTURE_SCALE = 3;
// Punctuation that has a turned form for text set downwards.
const UPRIGHT = { '：': '︰', '（': '︵', '）': '︶', '—': '︱', '《': '︽', '》': '︾', '「': '﹁', '」': '﹂', '〈': '︿', '〉': '﹀' };

const images = new Map();

/**
 * A picture the canvas may be exported with afterwards: fetched cross-origin, so it
 * does not taint the canvas. Resolves to null when it cannot be had that way.
 */
export function loadImage(url) {
  if (!url) return Promise.resolve(null);
  if (images.has(url)) return images.get(url);
  const pending = new Promise((resolve) => {
    const image = new Image();
    // Not kept when it fails, so the next drawing asks again.
    const giveUp = () => {
      images.delete(url);
      resolve(null);
    };
    // A picture that never answers must not hold the drawing back for good: it is left out.
    const timer = window.setTimeout(giveUp, IMAGE_WAIT_MS);
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    // Decoded here, off the main thread, rather than inside the first frame that draws it.
    image.onload = () => {
      window.clearTimeout(timer);
      if (typeof image.decode !== 'function') resolve(image);
      else image.decode().then(() => resolve(image), () => resolve(image));
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      giveUp();
    };
    image.src = url;
  });
  images.set(url, pending);
  return pending;
}

/**
 * The web fonts load one face, and for the CJK face one slice of characters, at a
 * time, and only when something on the page uses them. A canvas does not count: text
 * drawn before its face has arrived comes out in a fallback. So each face is asked for
 * by name, with the very characters about to be drawn.
 */
export function loadFonts(texts) {
  if (!document.fonts?.load) return Promise.resolve();
  const all = texts.filter(Boolean).join(' ') || 'CINEROOMS';
  const wanted = [
    `900 80px ${DISP.split(',')[0]}`,
    `700 80px ${DISP.split(',')[0]}`,
    `900 80px ${CJK.split(',')[0]}`,
    `700 80px ${CJK.split(',')[0]}`,
    `600 30px ${MONO.split(',')[0]}`,
    '400 30px Nevis',
  ];
  const loading = Promise.all(wanted.map((font) => document.fonts.load(font, all).catch(() => [])));
  // A face that never arrives must not hold the picture back for good.
  return Promise.race([loading, new Promise((resolve) => { window.setTimeout(resolve, FONT_WAIT_MS); })]);
}

// The picture is painted in a few steps with a frame between them, so no single frame
// has to carry the whole job while something on the page is moving.
const nextFrame = () => new Promise((resolve) => { requestAnimationFrame(() => resolve()); });

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function trace(ctx, points) {
  ctx.beginPath();
  points.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function drawCover(ctx, image, x, y, w, h) {
  const crop = coverCrop(image.naturalWidth || image.width, image.naturalHeight || image.height, w, h);
  if (crop) ctx.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, x, y, w, h);
}

// Text with letter-spacing, one character at a time: the canvas property for it is
// missing from older Safari. `spacing` is in pixels; `align` is left, center or right.
function spacedWidth(ctx, text, spacing) {
  const chars = Array.from(text);
  return chars.reduce((sum, char) => sum + ctx.measureText(char).width, 0) + spacing * Math.max(0, chars.length - 1);
}

function drawSpaced(ctx, text, x, y, spacing, align = 'left') {
  const width = spacedWidth(ctx, text, spacing);
  let at = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  ctx.textAlign = 'left';
  for (const char of Array.from(text)) {
    ctx.fillText(char, at, y);
    at += ctx.measureText(char).width + spacing;
  }
  return width;
}

/**
 * Stretch a flat rectangle of artwork onto four corners, a thin upright strip at a
 * time. Each strip is an exact parallelogram, so the edges stay straight; the strips
 * overlap a hair to hide the seams.
 */
function warp(ctx, texture, [tl, tr, br, bl]) {
  const across = Math.max(Math.hypot(tr.x - tl.x, tr.y - tl.y), Math.hypot(br.x - bl.x, br.y - bl.y));
  const count = Math.max(6, Math.ceil(across / 3));
  const slice = texture.width / count;
  // One picture pixel of overlap, in the artwork's own pixels.
  const lap = Math.min(slice, texture.width / across);
  for (let index = 0; index < count; index += 1) {
    const top = lerp(tl, tr, index / count);
    const bottom = lerp(bl, br, index / count);
    const next = lerp(tl, tr, (index + 1) / count);
    const wide = index === count - 1 ? slice : slice + lap;
    ctx.save();
    ctx.transform((next.x - top.x) / slice, (next.y - top.y) / slice, (bottom.x - top.x) / texture.height, (bottom.y - top.y) / texture.height, top.x, top.y);
    ctx.drawImage(texture, index * slice, 0, wide, texture.height, 0, 0, wide, texture.height);
    ctx.restore();
  }
}

function sheet(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * TEXTURE_SCALE);
  canvas.height = Math.round(height * TEXTURE_SCALE);
  const ctx = canvas.getContext('2d');
  ctx.scale(TEXTURE_SCALE, TEXTURE_SCALE);
  return { canvas, ctx };
}

// The ten-pointed score sticker, centred on (cx, cy), `size` across.
function drawSticker(ctx, cx, cy, size, score) {
  const r = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-12 * Math.PI) / 180);
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#000';
  trace(ctx, starPoints(size * 0.015, size * 0.04, r));
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fbfbf7';
  trace(ctx, starPoints(0, 0, r));
  ctx.fill();
  ctx.fillStyle = STICKER;
  trace(ctx, starPoints(0, 0, r * 0.875));
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.font = `900 ${size * 0.35}px ${DISP}`;
  ctx.fillText(score, 0, size * 0.075);
  ctx.font = `600 ${size * 0.075}px ${MONO}`;
  drawSpaced(ctx, 'SCORE', 0, size * 0.2, size * 0.075 * 0.14, 'center');
  ctx.restore();
}

// The front of the case, flat: dark plastic, the poster, the sticker, a sheen.
function frontTexture(content, poster, withSticker, k) {
  const { canvas, ctx } = sheet(CASE.w, CASE.h);
  ctx.fillStyle = PLASTIC;
  roundRect(ctx, 0, 0, CASE.w, CASE.h, 5);
  ctx.fill();

  const art = { x: 10, y: 6, w: CASE.w - 15, h: CASE.h - 12 };
  ctx.save();
  roundRect(ctx, art.x, art.y, art.w, art.h, 2);
  ctx.clip();
  ctx.fillStyle = k.c;
  ctx.fillRect(art.x, art.y, art.w, art.h);
  if (poster) {
    drawCover(ctx, poster, art.x, art.y, art.w, art.h);
  } else {
    // No poster: the title on the film's colour, as the poster component does it.
    ctx.fillStyle = k.ct;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const fitted = fitTitle({
      words: titleWords(content.title),
      measure: (text, size) => { ctx.font = `700 ${size}px ${CJK}`; return ctx.measureText(text).width; },
      maxWidth: art.w - 28,
      maxHeight: art.h * 0.6,
      lineHeight: 1.25,
      size: 24,
      min: 12,
    });
    ctx.font = `700 ${fitted.size}px ${CJK}`;
    const pitch = fitted.size * 1.25;
    const first = art.y + art.h / 2 - ((fitted.lines.length - 1) * pitch) / 2 + fitted.size * 0.35;
    fitted.lines.forEach((line, index) => ctx.fillText(line, art.x + art.w / 2, first + index * pitch));
  }
  if (withSticker && content.score) drawSticker(ctx, art.x + art.w - 8 - 40, art.y + art.h - 10 - 40, 80, content.score);
  ctx.restore();

  const sheen = ctx.createLinearGradient(0, 0, CASE.w, CASE.w * 0.25);
  sheen.addColorStop(0, '#ffffff47');
  sheen.addColorStop(0.24, '#ffffff00');
  sheen.addColorStop(0.62, '#ffffff00');
  sheen.addColorStop(1, '#ffffff1f');
  ctx.fillStyle = sheen;
  roundRect(ctx, 0, 0, CASE.w, CASE.h, 5);
  ctx.fill();
  ctx.strokeStyle = '#ffffff26';
  ctx.lineWidth = 1;
  roundRect(ctx, 0.5, 0.5, CASE.w - 1, CASE.h - 1, 5);
  ctx.stroke();
  return canvas;
}

// The spine, flat: the title running down the film's colour, the barcode band, the foot.
function spineTexture(content, k) {
  const { canvas, ctx } = sheet(CASE.d, CASE.h);
  const inner = { x: 2, y: 3, w: CASE.d - 4, h: CASE.h - 6 };
  const foot = 36;
  const band = 50;
  ctx.fillStyle = PLASTIC;
  ctx.fillRect(0, 0, CASE.d, CASE.h);
  ctx.fillStyle = k.c;
  ctx.fillRect(inner.x, inner.y, inner.w, inner.h);

  const bandTop = inner.y + inner.h - foot - band;
  ctx.fillStyle = PAPER;
  ctx.fillRect(inner.x, bandTop, inner.w, band);
  ctx.fillStyle = INK;
  for (let y = bandTop + 8; y < bandTop + band - 8; y += 10.5) {
    for (const [offset, thick] of [[0, 1.5], [3, 1], [6.5, 2.5]]) {
      const top = y + offset;
      const height = Math.min(thick, bandTop + band - 8 - top);
      if (height > 0) ctx.fillRect(inner.x, top, inner.w, height);
    }
  }
  ctx.fillStyle = k.cf;
  ctx.fillRect(inner.x, bandTop + band, inner.w, foot);
  ctx.fillStyle = k.cft;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 8px ${BRAND}`;
  drawSpaced(ctx, 'CR', CASE.d / 2, bandTop + band + foot / 2 + 0.5, 0.6, 'center');

  // The title reads downwards; it shrinks to the room above the band.
  const room = bandTop - inner.y - 18;
  const cjk = hasCjk(content.title);
  const text = cjk ? Array.from(content.title).map((char) => UPRIGHT[char] || char).join('') : content.title.toUpperCase();
  let size = 13;
  const length = () => {
    ctx.font = cjk ? `700 ${size}px ${CJK}` : `900 ${size}px ${DISP}`;
    return cjk ? Array.from(text).length * size * 1.06 : spacedWidth(ctx, text, size * 0.02);
  };
  while (size > 6 && length() > room) size -= 0.5;
  ctx.fillStyle = k.ct;
  ctx.save();
  ctx.beginPath();
  ctx.rect(inner.x, inner.y, inner.w, bandTop - inner.y);
  ctx.clip();
  if (cjk) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    Array.from(text).forEach((char, index) => ctx.fillText(char, CASE.d / 2, inner.y + 10 + size * 0.53 + index * size * 1.06));
  } else {
    ctx.translate(CASE.d / 2, inner.y + 10);
    ctx.rotate(Math.PI / 2);
    ctx.textBaseline = 'middle';
    drawSpaced(ctx, text, 0, 0.5, size * 0.02);
  }
  ctx.restore();
  return canvas;
}

function drawCase(ctx, box, shadow, faces) {
  // The shadow first, cast by the outline of the whole box.
  ctx.save();
  ctx.shadowColor = '#000000bb';
  ctx.shadowBlur = shadow.blur;
  ctx.shadowOffsetY = shadow.offsetY;
  ctx.fillStyle = PLASTIC;
  trace(ctx, [box.spine[0], box.front[1], box.front[2], box.spine[3]]);
  ctx.fill();
  ctx.restore();
  warp(ctx, faces.spine, box.spine);
  warp(ctx, faces.front, box.front);
}

function paintCollage(ctx, spec, faces, stills, k) {
  const layout = collageLayout(spec.format);
  const fallback = [mixHex(k.c, INK, 0.4), k.c, k.cf];
  layout.rows.forEach((row, index) => {
    ctx.fillStyle = fallback[index];
    ctx.fillRect(row.x, row.y, row.w, row.h);
    if (stills[index]) drawCover(ctx, stills[index], row.x, row.y, row.w, row.h);
  });
  drawCase(ctx, layout.case, layout.shadow, faces);

  ctx.save();
  ctx.font = `400 ${layout.wordmark.size}px ${BRAND}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 5 * layout.u;
  ctx.shadowOffsetY = layout.u;
  drawSpaced(ctx, 'CINEROOMS', layout.wordmark.x, layout.wordmark.baseline, layout.wordmark.size * layout.wordmark.spacing, 'center');
  ctx.restore();
}

function paintBlock(ctx, spec, faces, k) {
  const layout = blockLayout(spec.format);
  const { content } = spec;
  const { u } = layout;
  ctx.fillStyle = k.c;
  ctx.fillRect(0, 0, layout.w, layout.h);
  ctx.fillStyle = k.ct;
  ctx.textBaseline = 'alphabetic';

  const mono = (size) => { ctx.font = `600 ${size}px ${MONO}`; return size * 0.08; };
  let spacing = mono(layout.small);
  drawSpaced(ctx, 'CINEROOMS', layout.top.left, layout.top.baseline, spacing);
  if (content.catalog) drawSpaced(ctx, `NO. ${content.catalog}`, layout.top.right, layout.top.baseline, spacing, 'right');

  // Title: wraps where the page's titles wrap, and shrinks as a whole.
  const cjk = hasCjk(content.title);
  const title = cjk ? content.title : content.title.toUpperCase();
  const lineHeight = cjk ? 0.96 : 0.9;
  const fitted = fitTitle({
    words: titleWords(title),
    measure: (text, size) => { ctx.font = `900 ${size}px ${DISP}`; return ctx.measureText(text).width; },
    maxWidth: layout.title.maxWidth,
    maxHeight: layout.title.room,
    lineHeight,
    size: layout.title.size,
    min: layout.title.min,
    step: u,
  });
  ctx.font = `900 ${fitted.size}px ${DISP}`;
  ctx.textAlign = 'left';
  const pitch = fitted.size * lineHeight;
  // The ink of a line sits in the middle of its slot: Han glyphs fill more of the em than capitals.
  const probe = ctx.measureText(cjk ? '國' : 'H');
  const rise = (pitch + probe.actualBoundingBoxAscent - probe.actualBoundingBoxDescent) / 2;
  fitted.lines.forEach((line, index) => ctx.fillText(line, layout.title.left, layout.title.top + index * pitch + rise));
  let y = layout.title.top + fitted.lines.length * pitch;

  if (content.other) {
    y += layout.other.gap;
    ctx.font = `700 ${layout.other.size}px ${DISP}`;
    const other = clampLine(hasCjk(content.other) ? content.other : content.other.toUpperCase(), layout.other.maxWidth, (text) => ctx.measureText(text).width);
    ctx.globalAlpha = 0.8;
    ctx.fillText(other, layout.pad, y + layout.other.size * 0.86);
    ctx.globalAlpha = 1;
    y += layout.other.size;
  }
  if (content.when) {
    y += layout.when.gap;
    spacing = mono(layout.when.size);
    drawSpaced(ctx, content.when, layout.pad, y + layout.when.size, spacing);
  }

  if (content.score) {
    let size = layout.score.size;
    ctx.font = `900 ${size}px ${DISP}`;
    const width = ctx.measureText(content.score).width;
    if (width > layout.score.maxWidth) size *= layout.score.maxWidth / width;
    ctx.font = `900 ${size}px ${DISP}`;
    ctx.fillStyle = k.ca;
    ctx.textAlign = 'left';
    ctx.fillText(content.score, layout.score.left - 0.02 * size, layout.score.baseline);
    ctx.fillStyle = k.ct;
    spacing = mono(layout.score.outOf.size);
    drawSpaced(ctx, '／10', layout.score.left, layout.score.outOf.baseline, spacing);
  }

  drawCase(ctx, layout.case, layout.shadow, faces);

  const { foot } = layout;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, foot.y, layout.w, foot.h);
  ctx.fillStyle = INK;
  spacing = mono(foot.size);
  const site = content.site.toUpperCase();
  const siteWidth = spacedWidth(ctx, site, spacing);
  drawSpaced(ctx, site, foot.textRight, foot.textBaseline, spacing, 'right');
  for (const [x, width] of barcodeBars(foot.barFrom, foot.textRight - siteWidth - foot.gap, u)) {
    ctx.fillRect(x, foot.barY, width, foot.barH);
  }
}

/**
 * Draw the picture onto `canvas` at its real size (1080 wide).
 *
 *   spec = { layout: 'collage' | 'block', format: 'story' | 'post',
 *            content: { title, other, when, score, catalog, site, colors },
 *            poster: url | null, stills: [url, url, url] }
 *
 * `isCurrent` is asked after the waiting is over; a drawing that has been overtaken by
 * a newer one gives up without touching the canvas. Resolves to true when it painted.
 */
export async function drawShare(canvas, spec, isCurrent = () => true) {
  const { w, h } = FORMATS[spec.format];
  const { content } = spec;
  const [[poster, ...stills]] = await Promise.all([
    Promise.all([loadImage(spec.poster), ...(spec.layout === 'collage' ? spec.stills.map(loadImage) : [])]),
    loadFonts([content.title, content.other, content.when, content.score, content.catalog, content.site, 'CINEROOMS SCORE NO. CR ／10 H 國', Object.values(UPRIGHT).join('')]),
  ]);
  if (!isCurrent()) return false;

  const vars = cssVars(content.colors);
  const k = { c: vars['--c'], ct: vars['--ct'], ca: vars['--ca'], cf: vars['--cf'], cft: vars['--cft'] };
  const collage = spec.layout !== 'block';

  // The two faces of the case, each in a frame of its own.
  // The working canvases are handed back the moment the drawing ends, however it ends:
  // an iPhone is slow to free them and caps how much canvas one page may hold.
  const scratch = [];
  const keep = (sheetCanvas) => {
    scratch.push(sheetCanvas);
    return sheetCanvas;
  };
  try {
    const faces = { spine: keep(spineTexture(content, k)), front: null };
    await nextFrame();
    if (!isCurrent()) return false;
    faces.front = keep(frontTexture(content, poster, collage, k));
    await nextFrame();
    if (!isCurrent()) return false;

    // Painted off screen and copied over in one go, so the preview never shows a half-drawn frame.
    const buffer = keep(document.createElement('canvas'));
    buffer.width = w;
    buffer.height = h;
    const ctx = buffer.getContext('2d');
    if (collage) paintCollage(ctx, spec, faces, stills.slice(0, 3), k);
    else paintBlock(ctx, spec, faces, k);
    await nextFrame();
    if (!isCurrent()) return false;

    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const out = canvas.getContext('2d');
    out.clearRect(0, 0, w, h);
    out.drawImage(buffer, 0, 0);
    return true;
  } finally {
    for (const used of scratch) {
      used.width = 0;
      used.height = 0;
    }
  }
}

// The canvas as a PNG. Rejects when the canvas cannot be read back.
export function canvasBlob(canvas) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('empty picture'))), 'image/png');
    } catch (error) {
      reject(error);
    }
  });
}
