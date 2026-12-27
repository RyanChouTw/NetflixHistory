const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
test('throttle periodic updates, flush on pause, ended and pagehide, detach on exit', async () => {
  let now = 0,
    callback;
  const video = { currentTime: 5, duration: 100, paused: false };
  const root = { textContent: 'Test', querySelector: () => null, querySelectorAll: () => [] };
  const listeners = {},
    sent = [];
  const events = {
    addEventListener: (k, fn) => (listeners[k] = fn),
    removeEventListener: (k) => delete listeners[k],
  };
  const context = vm.createContext({
    URL,
    Date: { now: () => now },
    location: { href: 'https://www.netflix.com/watch/9' },
    window: { ...events, navigation: events },
    document: {
      ...events,
      querySelector: (s) => (s.includes('video-title') ? root : null),
      querySelectorAll: (s) => (s === 'video' ? [video] : []),
    },
    chrome: {
      runtime: {
        sendMessage: async (msg) => {
          sent.push(msg);
          return { success: true, timestamp: 10 };
        },
      },
    },
    setTimeout: (fn) => (callback = fn),
    clearTimeout: () => {},
  });
  for (const file of ['history.js', 'content.js'])
    vm.runInContext(fs.readFileSync('src/' + file, 'utf8'), context);
  await callback();
  const event = (type) => listeners[type]({ type, target: video });
  now = 29999;
  event('timeupdate');
  assert.equal(sent.length, 1);
  now = 30000;
  event('timeupdate');
  assert.equal(sent[1].progress, 0.05);
  video.currentTime = 50;
  event('pause');
  video.currentTime = 100;
  event('ended');
  video.currentTime = 40;
  event('pagehide');
  assert.deepEqual(
    sent.slice(1).map((r) => r.progress),
    [0.05, 0.5, 1, 0.4],
  );
  assert.equal(listeners.timeupdate, undefined);
});
