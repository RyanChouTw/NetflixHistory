const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const origin = 'https://www.netflix.com';
const row = (id) => ({
  id: String(id),
  title: 'Title ' + id,
  url: origin + '/watch/' + id,
  timestamp: Number(id),
});
function fixture(initial = []) {
  let state = { netflixHistory: initial },
    listener;
  const context = vm.createContext({
    URL,
    chrome: {
      runtime: {
        id: 'test',
        onMessage: {
          addListener: (f) => {
            listener = f;
          },
        },
      },
      storage: {
        local: {
          get: async () => structuredClone(state),
          set: async (data) => {
            state = structuredClone(data);
          },
        },
      },
    },
  });
  context.chrome.alarms = { onAlarm: { addListener() {} } };
  context.chrome.runtime.onInstalled = context.chrome.runtime.onStartup = { addListener() {} };
  context.importScripts = (...files) =>
    files.forEach((file) => vm.runInContext(fs.readFileSync('src/' + file, 'utf8'), context));
  context.importScripts('background.js');
  const save = (data, overrides = {}) =>
    new Promise((resolve) =>
      listener(
        { type: 'SAVE_NETFLIX_HISTORY', data },
        { id: 'test', origin, frameId: 0, tab: { url: data.url }, ...overrides },
        (result) => resolve(result.success),
      ),
    );
  return { save, read: () => state.netflixHistory };
}
test('normalizes valid legacy records only on save, preserving order, time and titles', async () => {
  const old = [3, 2, 1].map((i) => ({
    ...row(i),
    url: row(i).url + '?track=abc#start',
    thumbnail: 'unused',
  }));
  const malformed = { ...row(4), url: 'https://invalid.example/watch/4' };
  const { save, read } = fixture([...old, malformed]);
  assert.equal(read()[0].thumbnail, 'unused');
  await save(row(5));
  assert.deepEqual(read().slice(1), [row(3), row(2), row(1), malformed]);
});
test('bounded history, duplicate refresh and serialized writes', async () => {
  const { save, read } = fixture();
  await Promise.all(Array.from({ length: 101 }, (_, i) => save(row(i + 1))));
  assert.deepEqual(
    read().map((x) => x.id),
    Array.from({ length: 100 }, (_, i) => String(101 - i)),
  );
  await save({ ...row(2), title: 'Updated' });
  assert.equal(read().length, 100);
  assert.equal(read()[0].title, 'Updated');
  assert.equal(read().filter((x) => x.id === '2').length, 1);
});
test('rejects invalid input and unexpected senders without writing', async () => {
  const { save, read } = fixture();
  for (const change of [
    { id: 1 },
    { id: '2' },
    { title: ' ' },
    { title: [] },
    { url: origin + '.example/watch/1' },
    { url: origin + '/browse?next=/watch/1' },
    { url: 'http://www.netflix.com/watch/1' },
  ])
    assert.equal(await save({ ...row(1), ...change }), false);
  for (const sender of [
    { frameId: 1 },
    { id: 'other' },
    { origin: 'https://example.org' },
    { tab: { url: row(2).url } },
  ])
    assert.equal(await save(row(1), sender), false);
  assert.deepEqual(read(), []);
});
test('both locales provide the same nonempty messages', () => {
  const en = require('../_locales/en/messages.json');
  const zh = require('../_locales/zh_TW/messages.json');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  for (const k of Object.keys(en)) assert.ok(en[k].message.trim() && zh[k].message.trim());
});
require('../src/history.js');
test('episode details and title search support case and full-width input', () => {
  const { matches } = globalThis.NetflixHistory;
  const movie = { title: 'The   River', episode: 'S02 E03 · 歸途' };
  assert.equal(matches(movie, '  ＲＩＶＥＲ  '), true);
  assert.equal(matches(movie, 's02 歸途'), true);
  assert.equal(matches(movie, 's03'), false);
});
