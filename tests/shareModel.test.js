import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASE, FORMATS, barcodeBars, blockLayout, canvasUrl, clampLine, collageLayout, coverCrop, dotted, fitTitle, parseFormat, parseLayout,
  pickStills, placeCase, projectCase, shareFileName, starPoints, stillList, titleWords, turnCount, unit,
} from '../src/components/share/shareModel.js';

// Every character is `size` wide for CJK and half that for anything else.
const measure = (text, size) => Array.from(text).reduce((sum, char) => sum + (char.codePointAt(0) >= 0x3000 ? size : size / 2), 0);
const close = (a, b, tolerance = 0.5) => Math.abs(a - b) <= tolerance;

test('two sizes, both 1080 wide', () => {
  assert.deepEqual(FORMATS.story, { w: 1080, h: 1920 });
  assert.deepEqual(FORMATS.post, { w: 1080, h: 1350 });
  assert.equal(parseFormat('post'), 'post');
  assert.equal(parseFormat('square'), 'story');
  assert.equal(parseLayout('block'), 'block');
  assert.equal(parseLayout(null), 'collage');
  assert.ok(close(unit('story') * 236, 1080, 0.001));
  assert.ok(close(unit('post') * 296, 1080, 0.001));
});

test('canvas pictures get an address of their own', () => {
  assert.equal(canvasUrl('/x.jpg'), 'https://image.tmdb.org/t/p/w1280/x.jpg?canvas=1');
  assert.equal(canvasUrl('/x.jpg', 780), 'https://image.tmdb.org/t/p/w780/x.jpg?canvas=1');
  assert.equal(canvasUrl('https://image.tmdb.org/t/p/w1280/x.jpg'), 'https://image.tmdb.org/t/p/w1280/x.jpg?canvas=1');
  assert.equal(canvasUrl('https://image.tmdb.org/t/p/w1280/x.jpg?v=2'), 'https://image.tmdb.org/t/p/w1280/x.jpg?v=2&canvas=1');
  assert.equal(canvasUrl('https://cdn.example/x.jpg?sig=abc'), 'https://cdn.example/x.jpg?sig=abc', 'another host is left as it is');
  assert.equal(canvasUrl('http://cdn.example/x.jpg'), null, 'not over plain http');
  assert.equal(canvasUrl(null), null);
});

test('stills: the chosen one first, each file once', () => {
  const detail = {
    custom_backdrop_url: 'https://image.tmdb.org/t/p/w1280/custom.jpg',
    movie: { backdrop_path: '/main.jpg', backdrops: ['/main.jpg', '/custom.jpg', '/third.jpg'] },
  };
  assert.deepEqual(stillList(detail, null), [
    'https://image.tmdb.org/t/p/w1280/custom.jpg?canvas=1',
    'https://image.tmdb.org/t/p/w1280/main.jpg?canvas=1',
    'https://image.tmdb.org/t/p/w1280/third.jpg?canvas=1',
  ]);
  assert.deepEqual(stillList(null, { backdrop_path: '/lib.jpg' }), ['https://image.tmdb.org/t/p/w1280/lib.jpg?canvas=1']);
  assert.deepEqual(stillList({ movie: { backdrops: [] } }, { backdrop_path: null }), []);
});

test('a turn shows three stills; the turns come round', () => {
  const six = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.deepEqual(pickStills(six, 0), ['a', 'b', 'c']);
  assert.deepEqual(pickStills(six, 1), ['d', 'e', 'f']);
  assert.equal(turnCount(6), 2);
  const four = ['a', 'b', 'c', 'd'];
  assert.deepEqual(pickStills(four, 1), ['d', 'a', 'b']);
  assert.equal(turnCount(4), 4);
  assert.deepEqual(pickStills(four, turnCount(4)), pickStills(four, 0), 'back where it started');
  assert.deepEqual(pickStills(['a', 'b'], 0), ['a', 'b', 'a']);
  assert.deepEqual(pickStills(['a', 'b'], 1), ['b', 'a', 'b']);
  assert.equal(turnCount(2), 2);
  assert.equal(turnCount(3), 1, 'three stills are one set');
  assert.equal(turnCount(1), 1);
  assert.equal(turnCount(0), 1);
  assert.deepEqual(pickStills(['a'], 5), ['a', 'a', 'a']);
  assert.deepEqual(pickStills([], 0), []);
  for (let count = 1; count <= 10; count += 1) {
    const list = Array.from({ length: count }, (_, index) => index);
    const sets = new Set(Array.from({ length: turnCount(count) }, (_, turn) => pickStills(list, turn).join()));
    assert.equal(sets.size, turnCount(count), `${count} stills: every turn is different`);
  }
});

test('cover crop keeps the middle and the target shape', () => {
  assert.deepEqual(coverCrop(1280, 720, 1080, 640), { sx: 32.5, sy: 0, sw: 1215, sh: 720 });
  const tall = coverCrop(500, 750, 1080, 640);
  assert.ok(close(tall.sx, 0, 0.001));
  assert.ok(close(tall.sw / tall.sh, 1080 / 640, 0.001));
  assert.ok(close(tall.sy + tall.sh / 2, 375, 0.001));
  assert.equal(coverCrop(0, 0, 10, 10), null);
});

test('a CJK title wraps only at its own punctuation', () => {
  assert.deepEqual(titleWords('惡靈古堡：爆發夜'), ['惡靈古堡：', '爆發夜']);
  assert.deepEqual(titleWords('The End of Oak Street'), ['The', 'End', 'of', 'Oak', 'Street']);
  assert.deepEqual(titleWords('  '), []);
});

test('a title that fits is left at full size', () => {
  const fitted = fitTitle({ words: titleWords('惡靈古堡：爆發夜'), measure, maxWidth: 1000, maxHeight: 600, lineHeight: 1, size: 200, min: 90 });
  assert.equal(fitted.size, 200);
  assert.deepEqual(fitted.lines, ['惡靈古堡：', '爆發夜']);
});

test('a title too wide or too tall shrinks as a whole', () => {
  const narrow = fitTitle({ words: titleWords('惡靈古堡：爆發夜'), measure, maxWidth: 800, maxHeight: 600, lineHeight: 1, size: 200, min: 90 });
  assert.equal(narrow.size, 160, 'five characters across 800');
  assert.deepEqual(narrow.lines, ['惡靈古堡：', '爆發夜']);

  const words = titleWords('Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb');
  const short = fitTitle({ words, measure, maxWidth: 1000, maxHeight: 300, lineHeight: 1, size: 200, min: 60 });
  assert.ok(short.size < 200);
  assert.ok(short.lines.length * short.size <= 300);
  for (const line of short.lines) assert.ok(measure(line, short.size) <= 1000, line);
  assert.equal(short.lines.join(' '), words.join(' '), 'nothing lost');
});

test('at the smallest size an unbreakable word is cut, and what does not fit is dropped with an ellipsis', () => {
  const fitted = fitTitle({ words: ['因為太怕痛所以全點防禦力了啊'], measure, maxWidth: 500, maxHeight: 250, lineHeight: 1, size: 200, min: 100 });
  assert.equal(fitted.size, 100);
  assert.deepEqual(fitted.lines, ['因為太怕痛', '所以全點…']);
  for (const line of fitted.lines) assert.ok(measure(line, 100) <= 500, line);
  assert.deepEqual(fitTitle({ words: [], measure, maxWidth: 10, maxHeight: 10, lineHeight: 1, size: 20, min: 10 }), { size: 20, lines: [] });
});

test('a single line is cut with an ellipsis', () => {
  const width = (text) => measure(text, 10);
  assert.equal(clampLine('Resident Evil', 1000, width), 'Resident Evil');
  const cut = clampLine('The Fantastic 4: First Steps', 60, width);
  assert.ok(cut.endsWith('…'));
  assert.ok(width(cut) <= 60);
  assert.equal(clampLine('', 10, width), '');
});

test('the case is seen from its front-left: spine near, right edge further away', () => {
  const { front, spine } = projectCase();
  const [tl, tr, br, bl] = front;
  assert.ok(tr.x > tl.x && br.x > bl.x);
  assert.ok(bl.y - tl.y > br.y - tr.y, 'the near edge is the taller one');
  assert.ok(tr.x - tl.x < CASE.w, 'turned, so narrower than face-on');
  assert.deepEqual(spine[1], tl, 'the spine and the front share an edge');
  assert.deepEqual(spine[2], bl);
  assert.ok(spine[0].x < tl.x, 'the spine shows to the left of the front');
  assert.ok(tl.x - spine[0].x < CASE.d);
  const flat = projectCase({ ...CASE, rotX: 0, rotY: 0, perspective: 1e9 });
  assert.ok(close(flat.front[1].x - flat.front[0].x, CASE.w, 0.01));
  assert.ok(close(flat.spine[1].x - flat.spine[0].x, 0, 0.01), 'face-on, the spine is edge-on');
});

for (const format of ['story', 'post']) {
  test(`collage ${format}: three rows fill the picture, the case sits inside it`, () => {
    const layout = collageLayout(format);
    const { w, h } = FORMATS[format];
    assert.equal(layout.rows[0].y, 0);
    assert.equal(layout.rows[2].y + layout.rows[2].h, h);
    assert.equal(layout.rows.reduce((sum, row) => sum + row.h, 0), h, 'no gap and no overlap');
    for (const row of layout.rows) assert.equal(row.w, w);
    const points = [...layout.case.front, ...layout.case.spine];
    for (const point of points) {
      assert.ok(point.x > 0 && point.x < w && point.y > 0 && point.y < h, JSON.stringify(point));
    }
    const xs = points.map((point) => point.x);
    const centre = (Math.min(...xs) + Math.max(...xs)) / 2;
    assert.ok(Math.abs(centre - w / 2) < w * 0.06, 'near the middle');
    assert.ok(layout.wordmark.baseline < h && layout.wordmark.baseline > layout.rows[2].y);
    assert.ok(Math.max(...points.map((point) => point.y)) < layout.wordmark.baseline - layout.wordmark.size, 'the case clears the wordmark');
  });

  test(`block ${format}: nothing in the text column reaches the case or the foot`, () => {
    const layout = blockLayout(format);
    const { w, h } = FORMATS[format];
    const points = [...layout.case.front, ...layout.case.spine];
    const caseTop = Math.min(...points.map((point) => point.y));
    const caseLeft = Math.min(...points.map((point) => point.x));
    assert.ok(layout.title.room > layout.title.size * 0.9 * 2, 'room for two lines at full size');
    const textEnd = layout.title.top + layout.title.room + layout.other.gap + layout.other.size + layout.when.gap + layout.when.size * 1.3;
    assert.ok(textEnd < caseTop, `${textEnd} < ${caseTop}`);
    assert.ok(layout.score.left + layout.score.maxWidth < caseLeft);
    assert.ok(layout.score.outOf.baseline < layout.foot.y, 'the score sits above the foot');
    assert.equal(layout.foot.y + layout.foot.h, h);
    assert.ok(Math.max(...points.map((point) => point.x)) > w, 'the case runs off the right edge');
    assert.ok(Math.max(...points.map((point) => point.y)) > layout.foot.y, 'and tucks behind the foot');
    assert.ok(layout.title.left + layout.title.maxWidth <= w - layout.pad + layout.u);
    assert.ok(layout.foot.barY >= layout.foot.y && layout.foot.barY + layout.foot.barH <= h);
  });
}

test('the two layouts place the case differently', () => {
  const collage = placeCase('collage', 'story');
  const block = placeCase('block', 'story');
  assert.ok(block.scale < collage.scale);
  // Leaning: the top of the front's near edge is to the right of its bottom.
  assert.ok(block.front[0].x > block.front[3].x);
  assert.ok(close(collage.front[0].x, collage.front[3].x, 12), 'the collage case stands upright');
});

test('the sticker is a ten-pointed star', () => {
  const points = starPoints(100, 100, 50);
  assert.equal(points.length, 20);
  assert.ok(close(points[0].x, 100, 0.001) && close(points[0].y, 50, 0.001), 'first tip straight up');
  const reach = points.map((point) => Math.hypot(point.x - 100, point.y - 100));
  reach.forEach((value, index) => assert.ok(close(value, index % 2 ? 39 : 50, 0.001), `corner ${index}`));
});

test('barcode bars stay inside their strip', () => {
  const bars = barcodeBars(50, 500, 4);
  assert.ok(bars.length > 20);
  for (const [x, width] of bars) {
    assert.ok(x >= 50 && x + width <= 500 && width > 0);
  }
  assert.deepEqual(barcodeBars(10, 10, 4), []);
  assert.deepEqual(barcodeBars(10, 5, 4), []);
});

test('file name and dotted date', () => {
  assert.equal(shareFileName(43, 'block', 'post'), 'cinerooms-43-block-post.png');
  assert.equal(dotted('2026-10-08'), '2026.10.08');
  assert.equal(dotted(''), '');
});
