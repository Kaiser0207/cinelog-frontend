import { API_URL } from '../utils/constants.js';
import { cachedJson, invalidateApiCache } from '../utils/apiCache.js';

// Same key AdminAuth writes the 7-day admin token under.
const TOKEN_KEY = 'cinelog_admin_token';

/**
 * What every failed request throws. `status` is the HTTP status (0 when the request
 * never got an answer), `detail` the server's own explanation when it sent one.
 */
export class ApiError extends Error {
  constructor(status, detail, url) {
    super(`${status || 'network'} ${detail || 'request failed'} (${url})`);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail || '';
    this.url = url;
  }
}

/**
 * Fired on `window` when the server refuses a request that carried an admin token:
 * the session is over (expired, or signed out elsewhere). `detail` is that token.
 * AdminAuth listens and asks for the password again.
 */
export const SESSION_REJECTED = 'cinerooms:session-rejected';

function bearerOf(init) {
  const header = init?.headers?.Authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

export function adminToken() {
  try {
    return globalThis.localStorage?.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function apiUrl(path, params) {
  const url = /^https?:\/\//i.test(path) ? path : `${API_URL}${path}`;
  if (!params) return url;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value != null && value !== '') query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `${url}${url.includes('?') ? '&' : '?'}${text}` : url;
}

function authHeaders(admin, token) {
  const bearer = token || (admin ? adminToken() : '');
  return bearer ? { Authorization: `Bearer ${bearer}` } : {};
}

async function detailOf(res) {
  try {
    const body = await res.json();
    if (typeof body?.detail === 'string') return body.detail;
    if (body?.detail) return JSON.stringify(body.detail);
  } catch {
    /* not JSON */
  }
  return res.statusText || '';
}

async function request(url, init, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(url, init);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError(0, error?.message, url);
  }
  if (!res.ok) {
    // The only 401/403 the server gives is "this token is not accepted".
    const bearer = res.status === 401 || res.status === 403 ? bearerOf(init) : '';
    if (bearer && typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
      globalThis.dispatchEvent(new CustomEvent(SESSION_REJECTED, { detail: bearer }));
    }
    throw new ApiError(res.status, await detailOf(res), url);
  }
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(res.status, 'response was not JSON', url);
  }
}

/**
 * GET and parse JSON.
 *   apiGet('/api/stats', { params: { year: 2026 } })
 *   apiGet('/api/drafts', { admin: true })            sends the stored admin token
 *   apiGet('/api/reviews/43', { cache: true })        shares utils/apiCache (public GETs only)
 */
export async function apiGet(path, { params, admin = false, token, signal, cache = false, fetchImpl = fetch } = {}) {
  const url = apiUrl(path, params);
  const headers = authHeaders(admin, token);
  if (cache && !headers.Authorization) {
    try {
      return await cachedJson(url, { signal, ...(typeof cache === 'number' ? { ttl: cache } : {}) });
    } catch (error) {
      if (error?.name === 'AbortError' || error instanceof ApiError) throw error;
      // apiCache reports a bad status as "404 Not Found — url"; a network failure has no number.
      const status = Number(/^(\d{3})\b/.exec(error?.message || '')?.[1]) || 0;
      throw new ApiError(status, error?.message, url);
    }
  }
  return request(url, { headers, signal }, fetchImpl);
}

/**
 * POST / PUT / PATCH / DELETE with a JSON body. Admin by default, since every write
 * except a visitor's suggestion or reaction needs the token; pass { admin: false } for those.
 * A successful write clears the request cache, which also makes the library reload.
 * Pass { invalidate: false } for writes that change nothing the lists show (drafts, reactions).
 */
export async function apiSend(method, path, body, { params, admin = true, token, signal, invalidate = true, fetchImpl = fetch } = {}) {
  const url = apiUrl(path, params);
  const headers = { ...authHeaders(admin, token) };
  const init = { method, headers, signal };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const data = await request(url, init, fetchImpl);
  if (invalidate) invalidateApiCache();
  return data;
}
