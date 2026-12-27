require('/home/ryan/apps/browser-runtime/policy.cjs');
const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const watch = 'https://www.netflix.com/watch/';
async function run(lang) {
  console.log(lang);
  const messages = require('../_locales/' + lang.replace('-', '_') + '/messages.json');
  const profile = fs.mkdtempSync(path.join(process.env.RYAN_TMP_ROOT, 'browser-security-'));
  const dir = profile + '/ext';
  fs.mkdirSync(dir);
  for (const f of ['manifest.json', 'icons', '_locales', 'src'])
    fs.cpSync(f, dir + '/' + f, { recursive: true });
  let c;
  try {
    c = await chromium.launchPersistentContext(profile, {
      headless: false,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--enable-unsafe-extension-debugging', '--lang=' + lang],
    });
    const session = await c.browser().newBrowserCDPSession();
    const { id } = await session.send('Extensions.loadUnpacked', { path: dir });
    const popup = c.pages()[0];
    await popup.goto('chrome-extension://' + id + '/src/popup.html');
    const worker =
      c.serviceWorkers().find((w) => w.url().includes(id)) ||
      (await c.waitForEvent('serviceworker', { timeout: 5000 }));
    // Extension service worker requests are independent of page routing.
    await worker.evaluate(() => {
      globalThis.fetch = async (url, opts) => {
        if (
          ![991, 993, 994].some((id) => url === 'https://www.netflix.com/title/' + id) ||
          opts.credentials !== 'omit' ||
          opts.referrerPolicy !== 'no-referrer'
        )
          throw Error('Unexpected lookup');
        if (!url.endsWith('991'))
          return {
            ok: true,
            url: 'https://www.netflix.com/tw/title/992',
            text: async () =>
              JSON.stringify({
                __typename: 'Show',
                title: 'Sea',
                videoId: 992,
                seasons: {
                  edges: [993, 994].map((id) => ({
                    node: {
                      __typename: 'Season',
                      numberLabelV2: 'Season ' + (id - 991),
                      episodes: {
                        edges: [
                          {
                            node: {
                              __typename: 'Episode',
                              videoId: id,
                              number: 1,
                              title: 'Start',
                              runtimeSec: 200,
                              merchStill300: { url: 'https://art.nflximg.net/' + id + '.jpg' },
                            },
                          },
                        ],
                      },
                    },
                  })),
                },
              }),
          };
        return {
          ok: true,
          url: 'https://www.netflix.com/tw/title/992',
          text: async () =>
            '<meta data-rh="true" property="og:image" content="https://occ-0-123.1.nflxso.net/show.jpg"/>',
        };
      };
    });
    await c.route(/^https?:/, (route) =>
      route.request().url().startsWith('https://www.netflix.com/')
        ? route.fulfill({ contentType: 'text/html', body: '<body><main></main></body>' })
        : route.abort(),
    );
    const read = () =>
      popup.evaluate(
        async () => (await chrome.storage.local.get('netflixHistory')).netflixHistory || [],
      );
    const clear = () => popup.evaluate(() => chrome.storage.local.clear());
    const check = (name, condition) => {
      console.log(condition ? 'PASS' : 'FAIL', name);
      if (!condition) process.exitCode = 1;
    };
    await popup.locator('.empty-message').waitFor({ timeout: 3000 });
    check(
      'localized empty state',
      (await popup.locator('.empty-message').textContent()) === messages.empty.message,
    );
    await require('./features.cjs')({ c, popup, check, lang, read });
    if (process.env.FEATURES_ONLY) return;
    await clear();
    await popup.evaluate(() =>
      chrome.storage.local.set({
        netflixHistory: [
          {
            id: '8',
            title: 'Legacy',
            url: 'https://www.netflix.com/watch/8?q=old',
            thumbnail: 'unused',
            timestamp: 1234,
          },
          { id: '7', title: 'Invalid', url: 'https://example.org/watch/7', timestamp: 123 },
        ],
      }),
    );

    const page = await c.newPage();
    const logs = [];
    page.on('console', (m) => logs.push(m.text()));
    await page.goto(watch + '10?tracking=extra');
    await page.evaluate(
      () =>
        (document.querySelector('main').innerHTML =
          '<h4 data-uia="video-title">Film &lt;b&gt;name&lt;/b&gt;</h4>'),
    );
    await page.waitForTimeout(1500);
    let rows = await read();
    check('watch page recorded', rows[0]?.id === '10');
    check(
      'only canonical URL and no thumbnail',
      rows[0]?.url.endsWith('/10') && !('thumbnail' in rows[0]),
    );
    check(
      'legacy rewrite',
      rows[1]?.url === watch + '8' && rows[1].timestamp === 1234 && !('thumbnail' in rows[1]),
    );
    await popup.reload();
    await popup.locator('h3').first().waitFor({ timeout: 3000 });
    check('invalid URL hidden', (await popup.locator('h3').count()) === 2);
    if (process.env.CHECK_LAYOUT)
      await popup
        .locator('body')
        .screenshot({ path: path.join(process.env.RYAN_TMP_ROOT, lang + '.png') });
    check(
      'literal title',
      (await popup.locator('h3').first().textContent({ timeout: 2500 })) === 'Film <b>name</b>',
    );
    check(
      'localized link and date',
      (await popup.locator('.info a').first().textContent()) === messages.watch.message &&
        (await popup.locator('.timestamp').first().textContent()) ===
          (await popup.evaluate(
            ({ lang, time }) =>
              new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' }).format(
                time,
              ),
            { lang, time: rows[0].timestamp },
          )),
    );
    check('keyboard button', (await popup.locator('.thumbnail-container').count()) === 2);
    check('private logs', !logs.join('').includes('Film'));
    await page.goto(watch + '10?changed');
    await page.evaluate(
      () => (document.querySelector('main').innerHTML = '<h4 data-uia="video-title">Changed</h4>'),
    );
    await page.waitForTimeout(1350);
    check('refresh title', (await read())[0]?.title === 'Changed');
    await page.goto(watch + '11');
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      history.pushState({}, '', '/watch/12');
      document.body.append(document.createElement('div'));
    });
    await page.waitForTimeout(150);
    await page.evaluate(
      () => (document.querySelector('main').innerHTML = '<h4 data-uia="video-title">Next</h4>'),
    );
    await page.waitForTimeout(2500);
    const first = (await read())[0];
    await page.waitForTimeout(1600);
    check(
      'rapid navigation saves once',
      first?.id === '12' && first.timestamp === (await read())[0]?.timestamp,
    );
    await page.goto('https://www.netflix.com/browse');
    await clear();
    logs.length = 0;
    await worker.evaluate(() => {
      globalThis.previous = chrome.storage.local.set;
      chrome.storage.local.set = async () => {
        throw Error('simulated');
      };
    });
    await page.goto(watch + '20');
    await page.evaluate(
      () => (document.querySelector('main').innerHTML = '<h4 data-uia="video-title">Retry</h4>'),
    );
    await page.waitForTimeout(1350);
    check('no false success', !logs.some((line) => line.includes('影片資訊已儲存')));
    await worker.evaluate(() => {
      chrome.storage.local.set = globalThis.previous;
    });
    await page.waitForTimeout(1700);
    check('retries failed write', (await read())[0]?.id === '20');
    await page.close();
    await clear();
    const pages = await Promise.all(Array.from({ length: 5 }, () => c.newPage()));
    await Promise.all(pages.map((p, i) => p.goto(watch + (30 + i))));
    await Promise.all(
      pages.map((p) =>
        p.evaluate(
          () =>
            (document.querySelector('main').innerHTML =
              '<h4 data-uia="video-title">Concurrent</h4>'),
        ),
      ),
    );
    await popup.waitForTimeout(1800);
    rows = await read();
    check('parallel tabs ' + rows.length + '/5', new Set(rows.map((r) => r.id)).size === 5);
    assert.ok(rows.length);
    await Promise.all(pages.map((p) => p.close()));
    await popup.evaluate(async () => {
      await chrome.tabs.create({ url: 'about:blank', active: false });
      await chrome.windows.create({ url: 'about:blank', focused: false });
    });
    await popup.waitForTimeout(500);
    const [browse, playing] = c.pages().filter((p) => p !== popup);
    await browse.goto('https://www.netflix.com/browse');
    await playing.goto(watch + '900');
    await popup.reload();
    await popup.locator('h3').first().waitFor({ timeout: 3000 });
    await popup.evaluate(() => {
      const update = chrome.windows.update.bind(chrome.windows);
      chrome.windows.update = async (id, args) => {
        await chrome.storage.local.set({ focusRequest: id });
        return update(id, args);
      };
      const query = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = async (args) =>
        (await query(args)).sort(
          (a, b) => Number(a.url.includes('/watch/')) - Number(b.url.includes('/watch/')),
        );
    });
    await popup.locator('.info a').first().click();
    await new Promise((r) => setTimeout(r, 500));
    const focused = await worker.evaluate(async () => {
      const { focusRequest } = await chrome.storage.local.get('focusRequest');
      return (
        !!focusRequest &&
        (await chrome.tabs.query({ windowId: focusRequest })).some(
          (t) => t.active && t.url?.includes('/watch/3'),
        )
      );
    });
    check('focus playback window', focused);
  } finally {
    await c?.close();
    fs.rmSync(profile, { recursive: true });
  }
}
run('en')
  .then(() => run('zh-TW'))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
