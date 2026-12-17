import test from 'node:test';
import assert from 'node:assert/strict';
import { colourAbove, solidColour } from '../src/lib/topColour.js';

test('a solid computed colour becomes a hex colour', () => {
  assert.equal(solidColour('rgb(255, 179, 222)'), '#ffb3de');
  assert.equal(solidColour('rgba(13, 13, 13, 1)'), '#0d0d0d');
  assert.equal(solidColour('rgb(246 245 241)'), '#f6f5f1');
  assert.equal(solidColour('rgb(246 245 241 / 100%)'), '#f6f5f1');
});

test('anything see-through is no colour at all', () => {
  assert.equal(solidColour('rgba(0, 0, 0, 0)'), null);
  assert.equal(solidColour('transparent'), null);
  assert.equal(solidColour('rgba(13, 13, 13, 0.55)'), null);
  assert.equal(solidColour('rgb(13 13 13 / 40%)'), null);
  assert.equal(solidColour(''), null);
  assert.equal(solidColour('color(display-p3 1 0 0)'), null);
});

const node = (colour, parentElement = null) => ({ colour, parentElement });
const colourOf = (item) => item.colour;

test('the first solid colour on the way up is the one', () => {
  const root = node('rgb(246, 245, 241)');
  const block = node('rgb(255, 179, 222)', root);
  const title = node('rgba(0, 0, 0, 0)', block);
  assert.equal(colourAbove(title, root, colourOf), '#ffb3de');
});

test('a page with no colour of its own shows the column', () => {
  const root = node('rgb(246, 245, 241)');
  const text = node('rgba(0, 0, 0, 0)', node('transparent', root));
  assert.equal(colourAbove(text, root, colourOf), '#f6f5f1');
});

test('a see-through layer that is not part of the column gives nothing', () => {
  const root = node('rgb(246, 245, 241)');
  const backdrop = node('rgba(13, 13, 13, 0.5)', node('transparent'));
  assert.equal(colourAbove(backdrop, root, colourOf), null);
});

test('a see-through layer inside the column shows what is under it in the tree', () => {
  const root = node('rgb(246, 245, 241)');
  const backdrop = node('rgba(13, 13, 13, 0.5)', node('transparent', root));
  assert.equal(colourAbove(backdrop, root, colourOf), '#f6f5f1');
});
