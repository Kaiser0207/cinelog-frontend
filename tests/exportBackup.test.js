import test from 'node:test';
import assert from 'node:assert/strict';
import { backupFileName, downloadBackup, summarizeBackup } from '../src/utils/exportBackup.js';

test('backup file name carries the local date and time', () => {
  assert.equal(backupFileName(new Date(2026, 11, 17, 9, 5)), 'cinerooms-backup-20261217-0905.json');
});

test('backup summary counts reviews, watches and tables', () => {
  const data = { tables: { reviews: { count: 40, rows: [] }, watch_history: { rows: [1, 2, 3] }, movies: { count: 40 } } };
  assert.deepEqual(summarizeBackup(data), { reviews: 40, watches: 3, tables: 3 });
});

test('a body without tables is not a backup', () => {
  assert.equal(summarizeBackup({ detail: 'Not authorized' }), null);
  assert.equal(summarizeBackup(null), null);
});

test('a failed request rejects instead of saving a file', async () => {
  const fetchImpl = async () => ({ ok: false, status: 403, text: async () => '{}' });
  await assert.rejects(downloadBackup('t', { fetchImpl }), /403/);
});

test('an empty backup rejects instead of saving a file', async () => {
  const fetchImpl = async () => ({ ok: true, status: 200, text: async () => '{"tables":{}}' });
  await assert.rejects(downloadBackup('t', { fetchImpl }), /empty backup/);
});
