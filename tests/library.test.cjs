const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../src/history.js');
require('../src/csv.js');
require('../src/library.js');
const { change } = globalThis.Library;
const now = new Date(2026, 4, 1).getTime();
const day = 86400000;
const item = (id, timestamp = now) => ({
  id: String(id),
  title: 'Title ' + id,
  url: 'https://www.netflix.com/watch/' + id,
  timestamp,
});
test('retention separates expired history from favorites and clears the active ID', () => {
  const state = {
    preferences: { limit: 100, days: 30 },
    netflixHistory: [item(2, now - 30 * day), item(1, now - 31 * day)],
    lastPlayedId: '1',
  };
  Object.assign(
    state,
    change(state, { type: 'FAVORITE', add: true, id: '1' }, now - day * 2).patch,
  );
  Object.assign(state, change(state, { type: 'EXPIRE' }, now).patch);
  assert.deepEqual(state.netflixHistory, [item(2, now - 30 * day)]);
  assert.equal(state.favorites[0].id, '1');
  assert.equal(state.favorites[0].timestamp, undefined);
  assert.equal(state.lastPlayedId, null);
});
test('import preview counts duplicates, invalid dates, excluded and displaced items', () => {
  const state = { netflixHistory: Array.from({ length: 100 }, (_, i) => item(i, now - i * day)) };
  const message = {
    type: 'IMPORT',
    order: 'mdy',
    text: 'Title,Date\nTitle 0,05/01/26\nB,04/25/26\nBad,02/31/26\nOld,01/01/21',
  };
  const { summary, patch } = change(state, { ...message, preview: true }, now);
  assert.deepEqual(patch, {});
  assert.deepEqual(
    [summary.count, summary.duplicates, summary.invalid, summary.excluded, summary.removed],
    [1, 1, 1, 1, 1],
  );
  const applied = change(state, { ...message, revision: 0, removed: 1 }, now).patch;
  assert.equal(applied.netflixHistory.length, 100);
  assert.equal(applied.netflixHistory.filter((r) => r.title === 'B').length, 1);
  assert.throws(() => change(applied, { ...message, revision: 0, removed: 1 }, now), /changed/);
});
test('reject stale progress and invalid URLs', () => {
  const state = { netflixHistory: [item(1)] };
  const message = { type: 'PROGRESS', id: '1', timestamp: now, progress: 0.6 };
  for (const value of [-1, 2, Infinity, NaN, '0.5'])
    assert.deepEqual(change(state, { ...message, progress: value }).patch, {});
  assert.deepEqual(change(state, { ...message, timestamp: now - 1 }).patch, {});
  assert.deepEqual(change({}, message).patch, {});
  const { coverURL } = globalThis.NetflixHistory;
  for (const url of [
    'http://cdn.nflximg.net/1',
    'https://nflximg.net.example.com/1',
    'data:text/html,ok',
    'https://someone@art.nflximg.net/1',
  ])
    assert.equal(coverURL(url), null);
});
test('capacity and retention presets are validated, destructive changes require preview', () => {
  const state = {
    preferences: { limit: 1000, days: 0 },
    netflixHistory: Array.from({ length: 701 }, (_, i) => item(i)),
  };
  const message = { type: 'SETTINGS', options: { limit: 500, days: 0 } };
  assert.equal(change(state, { ...message, preview: true }).summary.removed, 201);
  assert.throws(() => change(state, message));
  assert.throws(() =>
    change(state, { ...message, options: { limit: 50, days: 7 }, preview: true }),
  );
  assert.equal(
    change(state, { ...message, revision: 0, removed: 201 }).patch.netflixHistory.length,
    500,
  );
});
test('a delayed cover preserves progress, updates independent favorites and cannot restore a deleted row', () => {
  const state = { netflixHistory: [{ ...item(1), progress: 0.7 }], favorites: [item(1)] };
  const message = {
    type: 'COVER',
    id: '1',
    cover: 'https://occ-0-123.1.nflxso.net/show.jpg',
    timestamp: now,
  };
  const { patch } = change(state, message, now);
  assert.equal(patch.netflixHistory[0].progress, 0.7);
  assert.equal(patch.favorites[0].cover, message.cover);
  assert.equal(patch.favorites[0].timestamp, undefined);
  assert.deepEqual(change({}, message, now).patch, {});
  assert.deepEqual(change(state, { ...message, timestamp: now - 1 }, now).patch, {});
  assert.deepEqual(
    change(state, { ...message, cover: 'https://nflxso.net.invalid/1' }, now).patch,
    {},
  );
});
test('episode numbering keeps a distinct episode name and removes punctuation duplicates', () => {
  const { episodeLabel } = globalThis.NetflixHistory;
  assert.equal(episodeLabel(['第 12 集：', '第 12 集']), '第 12 集');
  assert.equal(episodeLabel(['第 12 集：', '新的開始']), '第 12 集 · 新的開始');
});
