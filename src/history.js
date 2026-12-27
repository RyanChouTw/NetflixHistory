// Shared across the isolated content script, service worker and popup.
globalThis.NetflixHistory = (() => {
  function videoId(url) {
    if (typeof url !== 'string') return null;
    try {
      const parsed = new URL(url);
      if (parsed.origin !== 'https://www.netflix.com' || parsed.username || parsed.password)
        return null;
      return /^\/watch\/(\d+)\/?$/.exec(parsed.pathname)?.[1] ?? null;
    } catch {
      return null;
    }
  }

  function coverURL(value) {
    if (typeof value !== 'string' || value.length > 4096) return null;
    try {
      const url = new URL(value);
      if (
        url.protocol === 'https:' &&
        !url.username &&
        !url.password &&
        !url.port &&
        /(^|\.)(nflximg\.(net|com)|nflxext\.com|nflxso\.net)$/.test(url.hostname)
      )
        return url.href;
    } catch {}
    return null;
  }
  function episodeLabel(parts) {
    return [
      ...new Set(
        parts
          .map((part) =>
            part
              .trim()
              .replace(/[:：]$/u, '')
              .trim(),
          )
          .filter(Boolean),
      ),
    ].join(' · ');
  }
  // Read only the public catalogue entry. Never execute the page's script.
  function episodeInfo(html, id, seriesId) {
    const start = html.indexOf('{"__typename":"Show","title"');
    if (start < 0) return null;
    const marker = '"videoId":' + seriesId + ',"seasons":';
    const index = html.indexOf(marker, start);
    if (index < 0) return null;
    const begin = html.lastIndexOf('{"__typename":"Show"', index);
    let depth = 0,
      quoted = false;
    for (let i = begin; i < html.length; i++) {
      const c = html[i];
      if (quoted && c === '\\') {
        i++;
        continue;
      }
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (c === '{') depth++;
      if (c !== '}' || --depth !== 0) continue;
      try {
        const show = JSON.parse(
          html.slice(begin, i + 1).replace(/\\x([0-9a-fA-F]{2})/g, '\\u00$1'),
        );
        if (String(show.videoId) !== seriesId) return null;
        for (const { node } of show.seasons.edges) {
          const ep = node.episodes?.edges?.find((edge) => String(edge.node?.videoId) === id)?.node;
          if (!ep || ep.__typename !== 'Episode' || node.__typename !== 'Season') continue;
          const label = node.numberLabelV2 ?? node.shortTitle;
          const season = Number(
            typeof label === 'string' && label.match(/^(?:Season\s*|第\s*|S)?(\d+)\s*季?$/i)?.[1],
          );
          return {
            season,
            number: ep.number,
            runtime: ep.runtimeSec,
            cover: coverURL(ep.merchStill300?.url),
            episodeTitle: ep.title,
            seriesTitle: show.title,
          };
        }
      } catch {
        return null;
      }
      break;
    }
    return null;
  }
  function video(data) {
    if (
      !data ||
      typeof data.id !== 'string' ||
      videoId(data.url) !== data.id ||
      typeof data.title !== 'string' ||
      !data.title.trim()
    )
      return null;
    const item = {
      id: data.id,
      title: data.title,
      url: 'https://www.netflix.com/watch/' + data.id,
    };
    for (const field of ['season', 'number', 'runtime']) {
      if (Number.isSafeInteger(data[field]) && data[field] > 0 && data[field] < 100000)
        item[field] = data[field];
    }
    const cover = coverURL(data.cover);
    if (cover) item.cover = cover;
    if (typeof data.episode === 'string' && data.episode.length <= 512 && data.episode.trim())
      item.episode = episodeLabel(data.episode.split(' · '));
    return item;
  }

  function favorite(data) {
    if (
      typeof data?.id === 'string' &&
      /^csv:[a-f0-9-]{36}$/.test(data.id) &&
      typeof data.title === 'string' &&
      data.title.trim() &&
      data.title.length <= 1024
    )
      return { id: data.id, title: data.title };
    return video(data);
  }

  function record(data) {
    const item = favorite(data);
    if (
      !item ||
      !Number.isSafeInteger(data.timestamp) ||
      data.timestamp < 0 ||
      data.timestamp > 8640000000000000
    )
      return null;
    if (item.url && Number.isFinite(data.progress) && data.progress >= 0 && data.progress <= 1)
      item.progress = data.progress;
    if (data.imported === true || !item.url) item.imported = true;
    return { ...item, timestamp: data.timestamp };
  }
  function matches(item, query) {
    const normalize = (s) => s.normalize('NFKC').toLowerCase();
    const code =
      item.season && item.number
        ? 'S' + String(item.season).padStart(2, '0') + 'E' + String(item.number).padStart(2, '0')
        : '';
    const haystack = normalize(
      [item.title, item.seasonText, code, item.episode].filter(Boolean).join(' '),
    );
    return normalize(query)
      .trim()
      .split(/\s+/)
      .every((term) => haystack.includes(term));
  }

  return { episodeInfo, episodeLabel, coverURL, videoId, video, record, favorite, matches };
})();
