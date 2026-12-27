const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../src/history.js');
require('../src/library.js');
const { episodeInfo } = globalThis.NetflixHistory;
const { change } = globalThis.Library;
const season = (n, id) => ({
  node: {
    __typename: 'Season',
    episodes: {
      edges: [
        {
          node: {
            __typename: 'Episode',
            videoId: id,
            number: 1,
            title: 'Start',
            runtimeSec: 1632,
            merchStill300: { url: 'https://art.nflxso.net/' + id + '.jpg' },
          },
        },
      ],
    },
    numberLabelV2: '第 ' + n + ' 季',
  },
});
const page = JSON.stringify({
  videos: [
    {
      __typename: 'Show',
      title: 'Show',
      videoId: 33,
      seasons: { edges: [season(1, 101), season(2, 201)] },
    },
  ],
}).replaceAll(' ', String.raw`\x20`);
test('resolve only the matching series and episode ID across seasons', () => {
  const info = episodeInfo(page, '201', '33');
  assert.equal(info.season, 2);
  assert.equal(info.number, 1);
  assert.equal(info.cover, 'https://art.nflxso.net/201.jpg');
  assert.equal(episodeInfo(page, '202', '33'), null);
  assert.equal(episodeInfo(page, '201', '34'), null);
  assert.equal(episodeInfo(page.slice(0, -20), '201', '33'), null);
});
test('ignore a recap progress report and start the correct episode independently', () => {
  const state = {
    netflixHistory: [
      {
        id: '201',
        title: 'Show',
        url: 'https://www.netflix.com/watch/201',
        timestamp: 50,
        runtime: 1632,
      },
    ],
  };
  const message = { type: 'PROGRESS', id: '201', timestamp: 50, duration: 160, progress: 0.72 };
  assert.deepEqual(change(state, message).patch, {});
  assert.equal(
    change(state, { ...message, duration: 1632.1, progress: 0.05 }).patch.netflixHistory[0]
      .progress,
    0.05,
  );
});
