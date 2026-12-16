import { API_URL } from './constants.js';

const pad = (n) => String(n).padStart(2, '0');

// The response's Content-Disposition is not readable across origins (the API
// does not expose it), so the file name is built here.
export function backupFileName(now = new Date()) {
  return (
    `cinerooms-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}.json`
  );
}

// Per-table row counts, so the confirmation can say what the file holds.
export function summarizeBackup(data) {
  const tables = data?.tables;
  if (!tables || typeof tables !== 'object') return null;
  const count = (name) => {
    const table = tables[name];
    if (!table) return 0;
    return typeof table.count === 'number' ? table.count : (table.rows?.length ?? 0);
  };
  return { reviews: count('reviews'), watches: count('watch_history'), tables: Object.keys(tables).length };
}

/**
 * Download every table as one JSON file. Resolves with the row summary;
 * rejects when the request fails or the body is not a backup, so the caller
 * never reports success for a file that was not actually written.
 */
export async function downloadBackup(token, { fetchImpl = fetch, now = new Date() } = {}) {
  const res = await fetchImpl(`${API_URL}/api/admin/export`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`export failed: ${res.status}`);
  const text = await res.text();
  const summary = summarizeBackup(JSON.parse(text));
  if (!summary || summary.tables === 0) throw new Error('export failed: empty backup');

  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = backupFileName(now);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return summary;
}
