const path = require('node:path');
module.exports = async function features({ c, popup, check, lang, read }) {
  c.setDefaultTimeout(5000);
  const newTab = c.waitForEvent('page');
  await popup.click('#expand');
  const full = await newTab;
  await full.waitForSelector('aside');
  check('full page', full.url().endsWith('popup.html#full'));
  await full.selectOption('#limit', '500');
  await full.click('#save');
  await full.waitForFunction(
    async () => (await chrome.storage.local.get('preferences')).preferences?.limit === 500,
  );
  check('storage setting', true);
  const page = await c.newPage();
  await c.route('https://art.nflximg.net/**', (route) =>
    route.fulfill({ contentType: 'image/png', path: 'icons/netflix_history_48.png' }),
  );
  await c.route('https://occ-0-123.1.nflxso.net/**', (route) =>
    route.fulfill({ contentType: 'image/png', path: 'icons/netflix_history_48.png' }),
  );
  await page.goto('https://www.netflix.com/watch/993');
  await page.evaluate(
    () =>
      (document.querySelector('main').innerHTML =
        '<div data-uia="video-title"><h4>第 1 季（前情提要）：Sea</h4></div>'),
  );
  await page.waitForTimeout(1400);
  check('recap not stored as episode', !(await read()).length);
  for (const id of [993, 994]) {
    await page.evaluate((id) => {
      if (id === 994) history.pushState({}, '', '/watch/994');
      document.querySelector('main').innerHTML =
        '<div data-uia="video-title"><h4>Sea</h4><span>第 1 集</span><span>Start</span></div>';
    }, id);
    await full.waitForFunction(
      (id) =>
        document.querySelector('article img')?.src.endsWith('/' + id + '.jpg') &&
        document.querySelector('article img').naturalWidth > 0,
      id,
    );
    check(
      'same episode number across seasons ' + id,
      (await read())[0].season === id - 991 &&
        (await full.locator('.episode').first().textContent()).includes(String(id - 991)),
    );
  }
  await popup.evaluate(() => chrome.storage.local.remove(['netflixHistory', 'lastPlayedId']));
  await page.goto('https://www.netflix.com/watch/991');
  await page.evaluate(
    () =>
      (document.querySelector('main').innerHTML =
        '<div data-uia="video-title"><h4>Sea</h4><span>第 12 集：</span><span>第 12 集</span></div><video></video>'),
  );
  await full.waitForSelector('.episode:not(:empty)');
  check(
    'repeated episode number displayed once',
    (await full.locator('.episode').textContent()) === '第 12 集',
  );
  await full.waitForFunction(() => document.querySelector('article img')?.naturalWidth > 0);
  check(
    'public series cover for episode without poster',
    (await read())[0].cover === 'https://occ-0-123.1.nflxso.net/show.jpg',
  );
  await full.click('.delete');
  await full.click('#confirm');
  await full.waitForSelector('.empty-message');
  await page.goto('https://www.netflix.com/watch/990');
  // Native media metadata is shared between the page and the extension's isolated world.
  const wav = Buffer.alloc(44 + 80000, 128);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(80000, 40);
  await page.evaluate(
    async (src) => {
      document.querySelector('main').innerHTML =
        '<div data-uia="video-title"><h4>Sea</h4><span>S02 E03</span><span>Harbour</span></div><video poster="https://art.nflximg.net/cover.png"></video>';
      const video = document.querySelector('video');
      video.muted = true;
      video.src = src;
      await new Promise((resolve) => (video.onloadedmetadata = resolve));
      video.currentTime = 6.2;
    },
    'data:audio/wav;base64,' + wav.toString('base64'),
  );
  await full.waitForSelector('.episode:not(:empty)');
  await page.evaluate(() => document.querySelector('video').dispatchEvent(new Event('pause')));
  await full.waitForSelector('progress');
  check('progress on pause', (await read())[0].progress === 0.62);
  await full.waitForFunction(() => document.querySelector('article img')?.naturalWidth > 0);
  check('cover loaded', true);
  if (process.env.CHECK_LAYOUT)
    await full.screenshot({ path: path.join(process.env.RYAN_TMP_ROOT, lang + '-episode.png') });
  await full.evaluate(
    () => (document.querySelector('article img').src = 'https://invalid.example/image'),
  );
  await full.waitForSelector('article img', { state: 'detached' });
  check('cover failure fallback', await full.locator('.thumbnail-container span').isVisible());
  await full.fill('#search', 's02 harbour');
  check('episode and title search', (await full.locator('article').count()) === 1);
  await full.fill('#search', 'missing');
  check('empty search', (await full.locator('article').count()) === 0);
  await full.fill('#search', '');
  await full.click('.heart');
  await full.waitForSelector('.heart[aria-pressed=true]');
  await full.click('.delete');
  await full.click('button[value=cancel]');
  check('cancel delete', (await read()).length === 1);
  await full.click('.delete');
  await full.click('#confirm');
  await full.waitForSelector('.empty-message');
  await page.evaluate(() => {
    const v = document.querySelector('video');
    v.currentTime = 100;
    v.dispatchEvent(new Event('ended'));
  });
  await full.click('#favorites');
  await full.waitForSelector('article');
  check(
    'favorite retained without date or progress',
    (await full.locator('.timestamp').textContent()) === '' &&
      (await full.locator('progress').count()) === 0 &&
      (await read()).length === 0,
  );
  await page.close();
  await full.click('#recent');
  const file = {
    name: 'NetflixViewingHistory.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'Title,Date\r\n"Film, A",01/05/2024\r\n"Film, A",01/05/2024\r\nOld,01/04/2024\r\nBad,02/31/2024',
    ),
  };
  await full.setInputFiles('#file', file);
  await full.waitForSelector('dialog[open]');
  check(
    'import preview without mutation',
    (await read()).length === 0 && (await full.locator('li').count()) > 0,
  );
  await full.click('#confirm');
  await full.waitForSelector('article');
  check('CSV import and deduplication', (await read()).length === 2);
  check(
    'missing ID goes to Netflix search',
    (await full.locator('.info a').first().getAttribute('href')) ===
      'https://www.netflix.com/search?q=Film%2C%20A',
  );
  if (process.env.CHECK_LAYOUT)
    await full.screenshot({ path: path.join(process.env.RYAN_TMP_ROOT, lang + '-full.png') });
  await full.selectOption('#days', '30');
  await full.click('#save');
  await full.waitForSelector('dialog[open]');
  check('confirmation before retention changes', (await read()).length === 2);
  await full.click('#confirm');
  await full.waitForSelector('.empty-message');
  check('expired rows removed', (await read()).length === 0);
  await full.selectOption('#days', '0');
  await full.click('#save');
  await full.waitForFunction(
    async () => (await chrome.storage.local.get('preferences')).preferences.days === 0,
  );
  await full.setInputFiles('#file', file);
  await full.click('#confirm');
  await full.waitForSelector('article');
  await full.click('#clear');
  await full.click('#confirm');
  await full.waitForSelector('.empty-message');
  await full.click('#favorites');
  await full.waitForSelector('article');
  check('clearing history retains favorites', (await read()).length === 0);
  await full.click('.heart');
  await full.waitForSelector('.empty-message');
  check('remove favorite', true);
  await full.close();
};
