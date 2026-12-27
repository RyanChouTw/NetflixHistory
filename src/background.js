importScripts('history.js', 'csv.js', 'library.js');
const { videoId, video } = globalThis.NetflixHistory;
let writes = Promise.resolve();

// Netflix may redirect an episode ID to the canonical series page.
// Never hold the history write queue open while waiting for the network.
async function lookupTitle(id, timestamp) {
  const response = await fetch('https://www.netflix.com/title/' + id, {
    credentials: 'omit',
    headers: { 'Accept-Language': chrome.i18n.getMessage('locale') },
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return;
  const target = new URL(response.url);
  if (
    target.origin !== 'https://www.netflix.com' ||
    !/^\/(?:[a-z-]+\/)?title\/\d+\/?$/i.test(target.pathname)
  )
    return;
  const html = await response.text();
  const info = globalThis.NetflixHistory.episodeInfo(
    html,
    id,
    target.pathname.split('/').filter(Boolean).pop(),
  );
  let cover = info?.cover;
  const head = html.split(/<\/head>/i, 1)[0];
  for (const [tag] of head.matchAll(/<meta\s[^>]*>/gi)) {
    if (!/\sproperty\s*=\s*["']og:image["']/i.test(tag)) continue;
    const src = tag.match(/\scontent\s*=\s*["']([^"']+)["']/i)?.[1];
    cover ??= globalThis.NetflixHistory.coverURL(src?.replaceAll('&amp;', '&'));
    if (cover) break;
  }
  if (cover || info) return enqueue({ type: 'COVER', id, timestamp, cover, info });
}
function enqueue(message) {
  const task = writes.then(async () => {
    const state = await chrome.storage.local.get(null);
    const { patch, summary } = globalThis.Library.change(state, message);
    if (Object.keys(patch).length) await chrome.storage.local.set(patch);
    if (
      message.type === 'SAVE_NETFLIX_HISTORY' &&
      (!patch.netflixHistory[0].cover || (message.data.episode && !patch.netflixHistory[0].number))
    ) {
      const { id, timestamp } = patch.netflixHistory[0];
      lookupTitle(id, timestamp).catch(() => {}); // Optional artwork must not break playback tracking.
    }
    const old = state.preferences ?? globalThis.Library.defaults;
    const opts = message.options;
    const shrinking =
      opts && (opts.limit < old.limit || (opts.days > 0 && (!old.days || opts.days < old.days)));
    return {
      success: true,
      summary,
      shrinking,
      revision: state.revision ?? 0,
      timestamp: patch.netflixHistory?.[0]?.timestamp,
    };
  });
  writes = task.catch(() => {});
  return task;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!message || sender.id !== chrome.runtime.id) {
    respond({ success: false });
    return;
  }
  if (message.type === 'SAVE_NETFLIX_HISTORY') {
    // sender.url can still refer to the old document after same-page navigation.
    const item = video(message.data);
    if (
      !item ||
      sender.frameId !== 0 ||
      sender.origin !== 'https://www.netflix.com' ||
      videoId(sender.tab?.url) !== item.id
    ) {
      respond({ success: false });
      return;
    }
    message.data = item;
  } else if (message.type === 'PROGRESS') {
    if (
      sender.origin !== 'https://www.netflix.com' ||
      sender.frameId !== 0 ||
      !sender.tab ||
      typeof message.id !== 'string'
    ) {
      respond({ success: false });
      return;
    }
  } else if (
    sender.origin !== 'chrome-extension://' + chrome.runtime.id ||
    !['DELETE', 'FAVORITE', 'CLEAR', 'IMPORT', 'SETTINGS', 'EXPIRE'].includes(message.type)
  ) {
    respond({ success: false });
    return;
  }
  enqueue(message).then(respond, (error) =>
    respond({
      success: false,
      reason: ['csvError', 'changed'].includes(error.message) ? error.message : 'failed',
    }),
  );
  return true;
});

const cleanup = () => enqueue({ type: 'EXPIRE' }).catch(() => {});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'retention') cleanup();
});
async function schedule() {
  await chrome.alarms.create('retention', { periodInMinutes: 60 });
  await cleanup();
}
chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
