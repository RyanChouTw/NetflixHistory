const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../src/csv.js');
const { parse } = globalThis.NetflixCSV;
test('UTF-8 BOM, quotes, embedded commas, newlines, and reordered fields', () => {
  const data = parse('\ufeffDate,Title\r\n12/31/25,"Hi, ""Sam""\nagain"\r\n', 'mdy');
  assert.equal(data.rows[0].title, 'Hi, "Sam" again');
  assert.equal(data.rows[0].timestamp, new Date(2025, 11, 31).getTime());
  assert.equal(data.invalid, 0);
});
test('localized columns, leap days and bad rows', () => {
  const data = parse('片名,日期\nA,2024/02/29\nB,2023-02-29\n,2023/01/01\nD,2024年3月2日', 'mdy');
  assert.deepEqual(
    data.rows.map((r) => r.title),
    ['A', 'D'],
  );
  assert.equal(data.invalid, 2);
});
test('explicit date ordering and optional numeric video IDs', () => {
  const csv = 'Title,Date,Video ID\nMovie,02/03/24,555';
  assert.equal(parse(csv, 'mdy').rows[0].timestamp, new Date(2024, 1, 3).getTime());
  assert.equal(parse(csv, 'dmy').rows[0].timestamp, new Date(2024, 2, 2).getTime());
  assert.equal(parse(csv, 'dmy').rows[0].id, '555');
});
test('malformed files cannot be applied silently', () => {
  for (const input of [
    '',
    'A,B\n1,2',
    'Title,Date\n"unclosed,01/01/24',
    'Title,Date\n"a"b,01/01/24',
  ])
    assert.throws(() => parse(input, 'mdy'));
});
