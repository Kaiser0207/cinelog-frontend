import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, apiGet, apiSend, apiUrl } from '../src/api/client.js';
import { onInvalidate } from '../src/utils/apiCache.js';

const json = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status === 404 ? 'Not Found' : '',
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
  json: async () => body,
});

test('apiUrl joins the base, the path and the query', () => {
  assert.match(apiUrl('/api/library'), /^https?:\/\/[^/]+\/api\/library$/);
  assert.match(apiUrl('/api/stats', { year: 2026, skip: null, empty: '' }), /\/api\/stats\?year=2026$/);
  assert.equal(apiUrl('https://example.com/x', { a: 'b c' }), 'https://example.com/x?a=b+c');
});

test('apiGet returns the parsed body', async () => {
  let seen;
  const fetchImpl = async (url, init) => { seen = { url, init }; return json(200, { total: 40 }); };
  assert.deepEqual(await apiGet('/api/library', { fetchImpl }), { total: 40 });
  assert.match(seen.url, /\/api\/library$/);
  assert.equal(seen.init.headers.Authorization, undefined);
});

test('a failed request throws ApiError with the status and the server detail', async () => {
  const fetchImpl = async () => json(404, { detail: 'Not Found' });
  await assert.rejects(apiGet('/api/library', { fetchImpl }), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 404);
    assert.equal(error.detail, 'Not Found');
    return true;
  });
});

test('a request that never gets an answer is status 0', async () => {
  const fetchImpl = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(apiGet('/api/library', { fetchImpl }), (error) => error instanceof ApiError && error.status === 0);
});

test('an aborted request stays an AbortError', async () => {
  const fetchImpl = async () => { throw new DOMException('Aborted', 'AbortError'); };
  await assert.rejects(apiGet('/api/library', { fetchImpl }), (error) => error.name === 'AbortError');
});

test('apiSend posts JSON with the token and clears the cache', async () => {
  let seen;
  let cleared = 0;
  const stop = onInvalidate(() => { cleared += 1; });
  const fetchImpl = async (url, init) => { seen = { url, init }; return json(201, { review_id: 44, created: true }); };
  const out = await apiSend('POST', '/api/log', { tmdb_id: 1 }, { token: 'abc', fetchImpl });
  stop();
  assert.deepEqual(out, { review_id: 44, created: true });
  assert.equal(seen.init.method, 'POST');
  assert.equal(seen.init.headers.Authorization, 'Bearer abc');
  assert.equal(seen.init.headers['Content-Type'], 'application/json');
  assert.equal(seen.init.body, '{"tmdb_id":1}');
  assert.equal(cleared, 1);
});

test('a write that changes no list can skip the cache clear', async () => {
  let cleared = 0;
  const stop = onInvalidate(() => { cleared += 1; });
  await apiSend('PUT', '/api/drafts/review:43', { payload: {} }, { token: 'abc', invalidate: false, fetchImpl: async () => json(200, { key: 'review:43' }) });
  stop();
  assert.equal(cleared, 0);
});

test('a failed write does not clear the cache and reports 403', async () => {
  let cleared = 0;
  const stop = onInvalidate(() => { cleared += 1; });
  await assert.rejects(
    apiSend('DELETE', '/api/drafts/review:43', undefined, { token: 'old', fetchImpl: async () => json(403, { detail: 'Not authorized' }) }),
    (error) => error instanceof ApiError && error.status === 403 && error.detail === 'Not authorized',
  );
  stop();
  assert.equal(cleared, 0);
});

test('204 comes back as null, and no body means no Content-Type', async () => {
  let seen;
  const fetchImpl = async (url, init) => { seen = init; return { ok: true, status: 204, statusText: '', text: async () => '' }; };
  assert.equal(await apiSend('DELETE', '/api/drafts/new:1', undefined, { token: 't', fetchImpl }), null);
  assert.equal(seen.headers['Content-Type'], undefined);
  assert.equal(seen.body, undefined);
});

test('a refused admin token is announced, so the app can ask to sign in again', async () => {
  const { SESSION_REJECTED } = await import('../src/api/client.js');
  const heard = [];
  // Node has no window: stand in for the one thing the client calls on it.
  globalThis.dispatchEvent = (event) => { if (event.type === SESSION_REJECTED) heard.push(event.detail); return true; };
  try {
    const refuse = async () => json(403, { detail: 'Not authorized' });
    await assert.rejects(apiSend('PUT', '/api/reviews/43', {}, { token: 'old', invalidate: false, fetchImpl: refuse }));
    assert.deepEqual(heard, ['old']);
    // Without a token there was no session to lose; other failures are not about the session.
    await assert.rejects(apiGet('/api/library', { fetchImpl: refuse }));
    await assert.rejects(apiSend('PUT', '/api/reviews/43', {}, { token: 'old', invalidate: false, fetchImpl: async () => json(500, { detail: 'boom' }) }));
    assert.deepEqual(heard, ['old']);
  } finally {
    delete globalThis.dispatchEvent;
  }
});

