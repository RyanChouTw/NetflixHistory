// Parse the local Netflix viewing-activity download without executing spreadsheet formulas.
globalThis.NetflixCSV = (() => {
  function table(text) {
    const rows = [];
    let row = [],
      value = '',
      quoted = false,
      closed = false;
    for (let i = 0; i <= text.length; i++) {
      const ch = text[i] ?? '\n';
      if (quoted) {
        if (ch !== '"') value += ch;
        else if (text[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (ch === ',' || ch === '\n' || ch === '\r') {
        row.push(value.trim());
        value = '';
        closed = false;
        if (ch !== ',') {
          if (row.some(Boolean)) rows.push(row);
          row = [];
          if (ch === '\r' && text[i + 1] === '\n') i++;
        }
      } else if (ch === '"' && !value && !closed) quoted = true;
      else if (closed || ch === '"') throw Error('Invalid CSV');
      else value += ch;
    }
    if (quoted) throw Error('Invalid CSV');
    return rows;
  }
  function date(value, order) {
    const parts = /^(\d{1,4})[./年-]\s*(\d{1,2})[./月-]\s*(\d{1,4})日?$/.exec(value);
    if (!parts) return null;
    const [a, b, c] = parts.slice(1).map(Number);
    let [y, m, d] = parts[1].length === 4 ? [a, b, c] : order === 'dmy' ? [c, b, a] : [c, a, b];
    if (y < 100) y += 2000;
    const day = new Date(y, m - 1, d);
    if (y < 1997 || day > Date.now() || day.getMonth() !== m - 1 || day.getDate() !== d)
      return null;
    return day.getTime();
  }
  function parse(text, order) {
    if (typeof text !== 'string' || text.length > 5242880 || !['mdy', 'dmy'].includes(order))
      throw Error('Invalid input');
    const [header, ...lines] = table(text.replace(/^\uFEFF/, ''));
    const index = (names) => header.findIndex((h) => names.includes(h.toLowerCase()));
    const titleCol = index([
      'title',
      '片名',
      '標題',
      '名稱',
      '影片名稱',
      '節目名稱',
      '影片',
      '作品名稱',
      '标题',
      '名称',
    ]);
    const dateCol = index(['date', '日期', '觀看日期', '觀賞日期', '观影日期']);
    const idCol = index(['video id', 'videoid', '影片id', '影片 id']);
    if (titleCol < 0 || dateCol < 0) throw Error('Unknown header');
    const rows = [];
    for (const line of lines) {
      if (line.length !== header.length) continue;
      const title = line[titleCol].replace(/\s+/g, ' ');
      const timestamp = date(line[dateCol], order);
      if (!title || title.length > 1024 || timestamp === null) continue;
      const item = { title, timestamp };
      if (/^\d{1,20}$/.test(line[idCol])) item.id = line[idCol];
      rows.push(item);
    }
    return { rows, invalid: lines.length - rows.length };
  }
  return { parse };
})();
