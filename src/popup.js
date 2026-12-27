const { videoId, record, favorite, matches } = globalThis.NetflixHistory;
const $ = (selector) => document.querySelector(selector);
const msg = (key, ...args) => chrome.i18n.getMessage(key, args);
const locale = msg('locale');
const number = (value) => value.toLocaleString(locale);
const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
const dateOnly = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
const container = $('#history-container');
const full = location.hash === '#full';
let saved = [],
  historyItems = [],
  lastId,
  showFavorites = false,
  busy = false,
  timer;
const dialog = $('dialog');
function toast(key, ...args) {
  clearTimeout(timer);
  $('.toast').textContent = msg(key, ...args);
  $('.toast').hidden = false;
  timer = setTimeout(() => ($('.toast').hidden = true), 4000);
}
async function request(message) {
  const result = await chrome.runtime.sendMessage(message);
  if (!result?.success) throw Error(result?.reason || 'failed');
  return result;
}
function run(fn) {
  return async (event) => {
    try {
      await fn(event);
    } catch (error) {
      toast(error.message === 'changed' ? 'changed' : 'failed');
    }
  };
}
function confirmChange(title, description, action, sample = [], disabled = false) {
  return new Promise((resolve) => {
    $('#question').textContent = msg(title);
    $('#summary').textContent = description;
    $('dialog ul').replaceChildren(
      ...sample.map((row) => {
        const li = document.createElement('li');
        li.textContent = dateOnly.format(row.timestamp) + ' · ' + row.title;
        return li;
      }),
    );
    $('#confirm').textContent = msg(action);
    $('#confirm').disabled = disabled;
    dialog.returnValue = 'cancel';
    dialog.onclose = () => resolve(dialog.returnValue === 'ok');
    dialog.showModal();
  });
}
async function play(item) {
  if (busy) return;
  busy = true;
  try {
    if (!item.url) {
      await chrome.tabs.create({ url: searchUrl(item) });
    } else {
      const tabs = await chrome.tabs.query({ url: 'https://www.netflix.com/*' });
      const target = tabs.find((tab) => videoId(tab.url)) ?? tabs[0];
      if (target) {
        await chrome.tabs.update(target.id, { url: item.url, active: true });
        await chrome.windows.update(target.windowId, { focused: true });
      } else await chrome.tabs.create({ url: item.url });
      await chrome.storage.local.set({ lastPlayedId: item.id });
    }
    if (!full) window.close();
  } catch {
    toast('playError');
  } finally {
    busy = false;
  }
}
function searchUrl(item) {
  return 'https://www.netflix.com/search?q=' + encodeURIComponent(item.title);
}
function buildRow(item, starred) {
  const div = $('#row').content.firstElementChild.cloneNode(true);
  const el = (selector) => div.querySelector(selector);
  div.classList.toggle('last-played', item.id === lastId && !showFavorites);
  const heading = el('h3');
  heading.textContent = heading.title = item.title;
  const parts = [item.seasonText, item.episode];
  if (item.number && !/^(?:第\s*\d+\s*集|(?:S\d+\s*)?E(?:pisode)?\s*\d+)/i.test(item.episode || ''))
    parts.splice(1, 0, msg('episodeLabel', number(item.number)));
  el('.episode').textContent = globalThis.NetflixHistory.episodeLabel(parts.filter(Boolean));
  if (item.timestamp !== undefined)
    el('.timestamp').textContent = (item.imported ? dateOnly : dateTime).format(item.timestamp);
  if (item.progress !== undefined) {
    const bar = document.createElement('progress');
    bar.value = item.progress;
    bar.setAttribute('aria-label', msg('progress'));
    const line = document.createElement('div');
    line.className = 'progress';
    line.append(bar, percent.format(item.progress));
    el('.info').append(line);
  }
  const button = el('.thumbnail-container');
  button.title = msg(item.url ? 'play' : 'find') + ' ' + item.title;
  button.setAttribute('aria-label', button.title);
  if (item.cover) {
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.onerror = () => image.remove();
    image.src = item.cover;
    button.prepend(image);
  }
  if (!item.url) {
    const icon = el('.thumbnail-container span');
    icon.textContent = '';
    icon.className = 'magnifier';
  }
  button.onclick = () => play(item);
  const link = el('a');
  link.textContent = msg(item.url ? 'watch' : 'find');
  link.href = item.url || searchUrl(item);
  link.onclick = (event) => {
    event.preventDefault();
    play(item);
  };
  const heart = el('.heart');
  heart.title = msg(starred ? 'removeFavorite' : 'addFavorite') + ' ' + item.title;
  heart.setAttribute('aria-label', heart.title);
  heart.setAttribute('aria-pressed', String(starred));
  heart.textContent = starred ? '♥' : '♡';
  heart.onclick = run(() => request({ type: 'FAVORITE', id: item.id, add: !starred }));
  const remove = el('.delete');
  remove.hidden = showFavorites;
  remove.textContent = msg('remove');
  remove.setAttribute('aria-label', msg('remove') + ' ' + item.title);
  remove.onclick = run(async () => {
    if (await confirmChange('deleteTitle', item.title + '\n' + msg('clearHint'), 'remove'))
      await request({ type: 'DELETE', id: item.id });
  });
  return div;
}
function render() {
  const query = $('#search').value;
  const stars = new Set(saved.map((r) => r.id));
  const recent = new Map(historyItems.map((r) => [r.id, r]));
  const items = showFavorites ? saved.map((r) => recent.get(r.id) ?? r) : historyItems;
  for (const item of items) {
    if (item.season && !/^(?:第\s*\d+\s*季|S(?:eason)?\s*\d+)/i.test(item.episode || ''))
      item.seasonText = msg('seasonLabel', number(item.season));
  }
  const rows = items.filter((item) => matches(item, query));
  container.replaceChildren(...rows.map((item) => buildRow(item, stars.has(item.id))));
  $('#clear').disabled = !historyItems.length;
  if (!rows.length) notice(items.length ? 'noMatch' : showFavorites ? 'emptyFavorites' : 'empty');
}
function notice(key) {
  const div = document.createElement('div');
  div.className = 'empty-message';
  div.textContent = msg(key);
  container.replaceChildren(div);
}
async function refresh(initial = false) {
  const state = await chrome.storage.local.get(null);
  const opts = globalThis.Library.settings(state.preferences ?? globalThis.Library.defaults);
  if (initial) {
    $('#limit').value = opts.limit;
    $('#days').value = opts.days;
  }
  historyItems = globalThis.Library.retain(
    (state.netflixHistory ?? []).map(record).filter(Boolean),
    opts,
    Date.now(),
  );
  saved = (state.favorites ?? []).map(favorite).filter(Boolean);
  lastId = state.lastPlayedId;
  render();
}
async function review(message) {
  const preview = await request({ ...message, preview: true });
  const { summary: s, revision } = preview;
  const removing = s.removed ? msg('removed', number(s.removed)) : msg('noRemoval');
  if (message.type === 'IMPORT') {
    const counts = msg('summary', ...[s.count, s.duplicates, s.invalid, s.excluded].map(number));
    if (
      !(await confirmChange(
        'preview',
        [counts, removing, msg('searchNote')].join('\n'),
        'apply',
        s.sample,
        !s.count,
      ))
    )
      return;
  } else if (message.type === 'CLEAR' || s.removed || preview.shrinking) {
    if (
      !(await confirmChange(
        message.type === 'CLEAR' ? 'clear' : 'settings',
        removing + '\n' + msg('clearHint'),
        'confirm',
      ))
    )
      return;
  }
  await request({ ...message, revision, removed: s.removed });
  if (message.type === 'IMPORT') toast('imported', number(s.count));
  else toast(message.type === 'CLEAR' ? 'cleared' : 'saved');
}
function setup() {
  document.documentElement.lang = locale;
  document.title = msg('heading');
  const brand = document.createElement('b');
  brand.textContent = msg('brand');
  $('h1').append(brand, document.title.slice(brand.textContent.length));
  document.body.classList.toggle('full', full);
  $('aside').hidden = !full;
  $('#expand').hidden = full;
  document
    .querySelectorAll('[data-msg]')
    .forEach((node) => (node.textContent = msg(node.dataset.msg)));
  $('#search').placeholder = msg('search');
  $('#search').setAttribute('aria-label', msg('search'));
  $('#search').oninput = render;
  $('#expand').onclick = run(() =>
    chrome.tabs.create({ url: chrome.runtime.getURL('src/popup.html#full') }),
  );
  for (const id of ['recent', 'favorites']) {
    $('#' + id).onclick = () => {
      showFavorites = id === 'favorites';
      $('#recent').setAttribute('aria-pressed', String(!showFavorites));
      $('#favorites').setAttribute('aria-pressed', String(showFavorites));
      render();
    };
  }
  if (!full) return;
  $('#guide').href = 'https://help.netflix.com/' + locale.toLowerCase() + '/node/101917';
  for (const limit of [100, 500, 1000]) $('#limit').add(new Option(number(limit), limit));
  for (const days of [0, 30, 90, 180, 365])
    $('#days').add(new Option(days ? msg('dayCount', number(days)) : msg('off'), days));
  $('#save').onclick = run(() =>
    review({
      type: 'SETTINGS',
      options: { limit: Number($('#limit').value), days: Number($('#days').value) },
    }),
  );
  $('#clear').onclick = run(() => review({ type: 'CLEAR' }));
  $('#choose').onclick = () => $('#file').click();
  $('#file').onchange = run(async () => {
    const file = $('#file').files[0];
    $('#file').value = '';
    if (!file) return;
    if (file.size > 5242880) return toast('csvError');
    const text = await file.text();
    if (text.includes('\uFFFD')) return toast('csvError');
    try {
      await review({ type: 'IMPORT', text, order: $('#order').value });
    } catch (error) {
      if (error.message === 'csvError') toast('csvError');
      else throw error;
    }
  });
}
setup();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && Object.keys(changes).some((key) => key !== 'revision'))
    refresh(Boolean(changes.preferences)).catch(() => notice('loadError'));
});
request({ type: 'EXPIRE' })
  .then(() => refresh(true))
  .catch(() => notice('loadError'));
