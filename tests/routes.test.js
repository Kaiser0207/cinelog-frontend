import test from 'node:test';
import assert from 'node:assert/strict';
import { routeMeta, transitionKind } from '../src/lib/routes.js';

test('the four tabs light their own tab and wait for the library', () => {
  assert.deepEqual(routeMeta('/'), { tab: 'home', tabBar: true, library: true, deep: false });
  assert.equal(routeMeta('/diary').tab, 'diary');
  assert.equal(routeMeta('/search').tab, 'search');
  assert.equal(routeMeta('/stats').tab, 'stats');
  assert.equal(routeMeta('/diary/').tab, 'diary');
});

test('deeper pages keep the tab bar but light nothing', () => {
  for (const path of ['/case/43', '/review/43', '/suggestions', '/about', '/lists', '/lists/3', '/nope/at/all']) {
    const meta = routeMeta(path);
    assert.equal(meta.tab, null, path);
    assert.equal(meta.tabBar, true, path);
    assert.equal(meta.deep, true, path);
  }
});

test('the add page lights the plus', () => {
  assert.equal(routeMeta('/add').tab, 'add');
  assert.equal(routeMeta('/add').tabBar, true);
});

test('full-screen pages hide the tab bar', () => {
  for (const path of ['/wrap/2026', '/review/43/share', '/edit/43', '/lists/3/edit', '/admin/data', '/admin']) {
    assert.equal(routeMeta(path).tabBar, false, path);
  }
});

test('only list-driven pages are held until the library is ready', () => {
  assert.equal(routeMeta('/case/43').library, true);
  assert.equal(routeMeta('/wrap/2026').library, true);
  assert.equal(routeMeta('/add').library, true);
  // A list is made of library films: its pages wait for them like a case does.
  for (const path of ['/lists', '/lists/3', '/lists/3/edit']) assert.equal(routeMeta(path).library, true, path);
  assert.equal(routeMeta('/review/43').library, false);
  assert.equal(routeMeta('/review/43/share').library, false);
  assert.equal(routeMeta('/about').library, false);
  assert.equal(routeMeta('/missing').library, false);
});

test('tabs slide sideways in bar order', () => {
  assert.equal(transitionKind('/', '/diary'), 'left');
  assert.equal(transitionKind('/', '/stats'), 'left');
  assert.equal(transitionKind('/stats', '/search'), 'right');
  assert.equal(transitionKind('/diary', '/'), 'right');
});

test('going deeper rises, coming back drops', () => {
  assert.equal(transitionKind('/', '/case/43'), 'up');
  assert.equal(transitionKind('/case/43', '/review/43'), 'up');
  assert.equal(transitionKind('/review/43', '/case/43', 'POP'), 'down');
  assert.equal(transitionKind('/case/43', '/', 'POP'), 'down');
  assert.equal(transitionKind('/case/43', '/diary', 'PUSH'), 'down');
  assert.equal(transitionKind('/stats', '/wrap/2026'), 'up');
  assert.equal(transitionKind('/', '/add'), 'up');
});
