const { videoId, coverURL } = globalThis.NetflixHistory;
let activeId;
let pending;
let stopProgress;
let generation = 0;

function player() {
  const players = Array.from(document.querySelectorAll('video'));
  return (
    players.find((v) => !v.paused && v.duration > 0) ?? (players.length === 1 ? players[0] : null)
  );
}

function details(id) {
  const root =
    document.querySelector('[data-uia="video-title"]') ?? document.querySelector('.video-title');
  const heading = root?.querySelector('h4,h2,[data-uia="title"]') ?? root;
  const title = heading?.textContent.trim();
  if (!title) return null;
  const parts = Array.from(
    root.querySelectorAll(
      '[data-uia="season-number"],[data-uia="episode-number"],[data-uia="episode-title"],span,h3',
    ),
  )
    .filter((el) => !heading.contains(el) && !el.querySelector('span'))
    .map((el) => el.textContent.trim())
    .filter((text) => text && text !== title);
  const episode = globalThis.NetflixHistory.episodeLabel(parts);
  const meta = document.querySelector('meta[property="og:url"]')?.content;
  const candidates = [
    player()?.poster,
    document.querySelector('[data-uia="video-poster"] img,img[data-uia="video-poster"]')?.src,
    ...Array.from(document.querySelectorAll('a[href*="/watch/' + id + '"] img'))
      .filter((img) => videoId(img.closest('a').href) === id)
      .map((img) => img.src),
  ];
  if (videoId(meta) === id)
    candidates.push(document.querySelector('meta[property="og:image"]')?.content);
  const cover = candidates.map(coverURL).find(Boolean);
  return { id, title, url: location.href, episode, cover };
}

function follow(id, timestamp) {
  let last = Date.now();
  let previous;
  let source = player();
  function save(force = false) {
    const video = source;
    if (
      !video ||
      !Number.isFinite(video.duration) ||
      video.duration <= 0 ||
      !Number.isFinite(video.currentTime)
    )
      return;
    if (!force && Date.now() - last < 30000) return;
    const progress = Math.min(1, Math.max(0, video.currentTime / video.duration));
    if (previous === progress || (!progress && video.paused && previous === undefined)) return;
    last = Date.now();
    previous = progress;
    chrome.runtime
      .sendMessage({ type: 'PROGRESS', id, timestamp, progress, duration: video.duration })
      .catch(() => {
        previous = undefined;
      });
  }
  function event(e) {
    if (e.target !== player() || videoId(location.href) !== id) return;
    source = e.target;
    save(e.type !== 'timeupdate');
  }
  const events = ['timeupdate', 'pause', 'ended'];
  events.forEach((name) => document.addEventListener(name, event, true));
  return () => {
    events.forEach((name) => document.removeEventListener(name, event, true));
    save(true);
  };
}
function stop() {
  generation++;
  clearTimeout(pending);
  stopProgress?.();
  stopProgress = null;
  activeId = null;
}
function trackNavigation() {
  const id = videoId(location.href);
  if (id === activeId) return;
  stop();
  activeId = id;
  if (!id) return;
  const current = generation;
  let deadline = Date.now() + 15000;
  async function capture() {
    if (current !== generation || id !== videoId(location.href) || Date.now() > deadline) return;
    const data = details(id);
    // A season recap can use the same /watch/ URL as the episode.
    if (
      data &&
      ((/前情提要|前情回顾|前情回顧|\brecap\b/i.test(data.title) && !data.episode) ||
        document.querySelector('[data-uia*="skip-recap"]'))
    ) {
      deadline = Date.now() + 15000;
      pending = setTimeout(capture, 1000);
      return;
    }
    if (data) {
      try {
        const result = await chrome.runtime.sendMessage({ type: 'SAVE_NETFLIX_HISTORY', data });
        if (current !== generation) return;
        if (result?.success) {
          stopProgress = follow(id, result.timestamp);
          return;
        }
      } catch {
        if (!chrome.runtime?.id) return;
      }
    }
    if (current === generation && Date.now() < deadline) pending = setTimeout(capture, 1000);
  }
  pending = setTimeout(capture, 1000);
}
window.navigation.addEventListener('currententrychange', trackNavigation);
window.addEventListener('pagehide', stop);
window.addEventListener('pageshow', trackNavigation);
trackNavigation();
