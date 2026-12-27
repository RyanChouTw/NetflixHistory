globalThis.Library = (() => {
  const { record, favorite } = globalThis.NetflixHistory;
  const defaults = { limit: 100, days: 0 };
  function settings(data) {
    if (![100, 500, 1000].includes(data?.limit) || ![0, 30, 90, 180, 365].includes(data.days))
      throw Error('Invalid settings');
    return { limit: data.limit, days: data.days };
  }
  function retain(rows, options, now) {
    const cutoff = now - options.days * 86400000;
    return rows
      .filter((r) => !options.days || !Number.isFinite(r?.timestamp) || r.timestamp >= cutoff)
      .slice(0, options.limit);
  }
  function key(item) {
    return (
      new Date(item.timestamp).toDateString() +
      '|' +
      item.title.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
    );
  }
  function merge(history, options, message, now) {
    let parsed;
    try {
      parsed = globalThis.NetflixCSV.parse(message.text, message.order);
    } catch {
      throw Error('csvError');
    }
    const { rows, invalid } = parsed;
    const seen = new Set(history.filter(record).map(key));
    const ids = new Set(history.map((item) => item?.id));
    const added = [];
    for (const row of rows.sort((a, b) => b.timestamp - a.timestamp)) {
      const fingerprint = key(row);
      if (seen.has(fingerprint) || (row.id && ids.has(row.id))) continue;
      seen.add(fingerprint);
      if (row.id) ids.add(row.id);
      added.push({
        ...row,
        imported: true,
        ...(row.id
          ? { url: 'https://www.netflix.com/watch/' + row.id }
          : { id: 'csv:' + crypto.randomUUID() }),
      });
    }
    const sorted = [...history, ...added].sort((a, b) => (b?.timestamp || 0) - (a?.timestamp || 0));
    const next = retain(sorted, options, now);
    const kept = new Set(next);
    const count = added.filter((r) => kept.has(r)).length;
    return {
      next,
      summary: {
        count,
        duplicates: rows.length - added.length,
        invalid,
        excluded: added.length - count,
        removed: history.filter((r) => !kept.has(r)).length,
        sample: rows.slice(0, 3),
      },
    };
  }

  function change(state, message, now = Date.now()) {
    const {
      netflixHistory: history = [],
      favorites = [],
      preferences = defaults,
      lastPlayedId,
    } = state;
    if (!Array.isArray(history) || !Array.isArray(favorites)) throw Error('Invalid storage');
    let options = settings(preferences);
    let next = history;
    const patch = {};
    let summary;
    const find = (rows) => rows.find((row) => row?.id === message.id);
    switch (message.type) {
      case 'SAVE_NETFLIX_HISTORY': {
        const item = message.data;
        const old = record(history.find((row) => row?.id === item.id));
        const updated = { ...old, ...item, timestamp: now };
        delete updated.imported;
        next = [updated, ...history.filter((r) => r?.id !== item.id).map((r) => record(r) ?? r)];
        patch.lastPlayedId = item.id;
        if (favorites.some((r) => r?.id === item.id))
          patch.favorites = favorites.map((r) => (r?.id === item.id ? favorite(updated) : r));
        break;
      }
      case 'COVER': {
        const current = record(find(history));
        const cover = globalThis.NetflixHistory.coverURL(message.cover);
        if (
          !current?.url ||
          current.timestamp !== message.timestamp ||
          (!message.info && (!cover || current.cover))
        )
          return { patch: {} };
        const updated = { ...current };
        if (cover) updated.cover = cover;
        const info = message.info;
        if (info) {
          const { season, number, runtime, episodeTitle } = info;
          Object.assign(updated, { season, number, runtime });
          // Use the player's localized episode title when it belongs to the same episode.
          if (
            !current.episode ||
            !current.episode.match(/\d+/)?.[0] ||
            Number(current.episode.match(/\d+/)[0]) !== number
          ) {
            if (typeof episodeTitle === 'string') updated.episode = episodeTitle;
          }
          if (!current.episode && typeof info.seriesTitle === 'string' && info.seriesTitle.trim())
            updated.title = info.seriesTitle;
        }
        const valid = record(updated);
        if (!valid) return { patch: {} };
        next = history.map((r) => (r?.id === message.id ? valid : r));
        if (find(favorites))
          patch.favorites = favorites.map((r) => (r?.id === message.id ? favorite(valid) : r));
        break;
      }
      case 'PROGRESS': {
        const current = record(find(history));
        if (
          !current ||
          current.timestamp !== message.timestamp ||
          (current.runtime && Math.abs(current.runtime - message.duration) > 5) ||
          !current.url ||
          !Number.isFinite(message.progress) ||
          message.progress < 0 ||
          message.progress > 1 ||
          message.progress === current.progress
        )
          return { patch: {} };
        next = history.map((r) =>
          r?.id === message.id ? { ...current, progress: message.progress } : r,
        );
        break;
      }
      case 'FAVORITE': {
        const item = favorite(find(history));
        if (message.add === true && item && !find(favorites))
          patch.favorites = [item, ...favorites];
        else if (message.add === false)
          patch.favorites = favorites.filter((r) => r?.id !== message.id);
        else throw Error('Invalid favorite');
        break;
      }
      case 'DELETE':
        if (!record(find(history))) throw Error('Invalid record');
        next = history.filter((r) => r?.id !== message.id);
        break;
      case 'CLEAR':
        next = [];
        break;
      case 'SETTINGS':
        options = settings(message.options);
        patch.preferences = options;
        break;
      case 'IMPORT': {
        const result = merge(history, options, message, now);
        next = result.next;
        summary = result.summary;
        break;
      }
      case 'EXPIRE':
        if (!options.days) return { patch: {} };
        break;
      default:
        throw Error('Unknown action');
    }
    const retained = retain(next, options, now);
    if (next !== history || retained.length !== history.length) patch.netflixHistory = retained;
    if (!('lastPlayedId' in patch) && lastPlayedId && !retained.some((r) => r?.id === lastPlayedId))
      patch.lastPlayedId = null;
    if (['CLEAR', 'SETTINGS', 'IMPORT'].includes(message.type)) {
      summary ??= { removed: history.length - retained.length };
      if (message.preview === true) return { summary, patch: {} };
      if (message.revision !== (state.revision ?? 0) || message.removed !== summary.removed)
        throw Error('changed');
    }
    if (Object.keys(patch).length) patch.revision = (state.revision ?? 0) + 1;
    return { patch, summary };
  }
  return { change, defaults, settings, retain };
})();
