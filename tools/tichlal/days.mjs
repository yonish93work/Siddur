// What is said on which day, on the pages of the Tichlal (see book.mjs), found from the instructions printed in
// it, and the halacha notes (the grey "שעה תפלה" boxes). Writes data/tichlal/days.json:
//   [{ n: book page, r: [x0, y0, x1, y1] in PDF points, when: a rule in app/book.js (WHEN), what }]
// An addition opened by "בעשרת ימי תשובה מוסיפים:", "בקיץ אומרים:", "בחנוכה מוסיפים:"... reaches over the smaller
// lines after it (the prayer itself is set larger), up to the next instruction or a gap. The psalm of each day
// (שיר של יום) runs from its heading ("מזמור ליום ראשון") to the next one.
// A draft: checked by eye on the pages (node tools/tichlal/png.mjs <page> out.png outlines the boxes), not yet
// by a Baladi rav.
// Run: node tools/tichlal/days.mjs
import { writeFileSync } from 'node:fs';
import * as mupdf from '../render-check/node_modules/mupdf/dist/mupdf.js';
import { readBook } from './book.mjs';
import { lines } from './lines.mjs';
import { rowsOf, findBlocks } from '../lib/day-boxes.mjs';

const { pages, contents } = readBook();
const out = [];
// Said every usual day: hidden on the days it is not said, but not painted on the others (the psalm of the weekday,
// למנצח יענך on a day with Tachanun).
const PLAIN = new Set(['day0', 'day1', 'day2', 'day3', 'day4', 'day5', 'tachanun']);
const box = (n, r, when, what) => out.push({ n, r: r.map(v => Math.round(v)), when, what, ...(PLAIN.has(when) ? { mark: false } : {}) });
const partOf = n => contents.filter(c => c.page <= n).at(-1);

// ---- the halacha notes: grey boxes ("שעה תפלה")
const fillsOf = page => {
  const found = [];
  const dev = new mupdf.Device({
    fillPath(path, evenOdd, m, cs, color) {
      if (color.length !== 3 || Math.abs(color[0] - 0.9) > 0.02) return;
      const xs = [], ys = [];
      const pt = (x, y) => { xs.push(m[0] * x + m[2] * y + m[4]); ys.push(m[1] * x + m[3] * y + m[5]); };
      path.walk({ moveTo: pt, lineTo: pt, curveTo: (a, b, c, d, e, f) => { pt(a, b); pt(c, d); pt(e, f); }, closePath() {} });
      const r = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      if (r[2] - r[0] > 100 && r[3] > 0) found.push([r[0], Math.max(0, r[1]), r[2], r[3]]);
    },
  });
  page.run(dev, mupdf.Matrix.identity);
  return found;
};

// ---- instructions that open an addition of some days. [pattern, rule (or a function of the block's text), what]
const DAYS = [
  [/^ו?(בעשרת ימי תשובה|בעשי"ת)/, 'ayt', 'עשרת ימי תשובה'],
  [/^ו?בקיץ/, t => (/הטל/.test(t.replace(/\s/g, '')) ? 'tal' : 'summer'), 'קיץ'],
  [/^ו?בחורף/, t => (/הגשם/.test(t.replace(/\s/g, '')) ? 'geshem' : 'winter'), 'חורף'],
  [/^ו?בראש חודש ובחול המועד (מוסיפים|אומרים)/, 'yaale', 'ראש חודש וחול המועד'],
  [/^ו?בחנוכה/, 'chanukah', 'חנוכה'],
  [/^ו?בפורים/, 'purim', 'פורים'],
  [/^ו?בתענית ציבור,? (אומר שליח|כשמתפללים)/, 'fastChazan', 'תענית ציבור (חזרת הש"ץ)'],
  [/^ו?(בתענית ציבור|בליל תענית)/, 'fast', 'תענית'],
  [/^ו?במוצאי שבת ויום טוב/, 'motzash', 'מוצאי שבת ויום טוב'],
  [/^ו?בתשעה באב אומרים ברכה/, 'av', 'תשעה באב'],
  [/^ו?בימים שאומרים בהם תחנון/, 'tachanun', 'יום שאומרים בו תחנון'],
  [/^ו?בימים שאין אומרים (בהם )?תחנון, מדלגים/, 'tachanun', 'יום שאומרים בו תחנון'],
  [/^ו?בימים שאין אומרים (בהם )?תחנון/, 'noTachanun', 'יום שאין בו תחנון'],
];
// Inside יעלה ויבוא: the line of each day.
const SUB = [[/^בראש חודש:?$/, 'rc', 'ראש חודש'], [/^בחול המועד פסח/, 'pesach', 'חול המועד פסח'], [/^בחול המועד סוכות/, 'sukkot', 'חול המועד סוכות']];

const SMALL = 12.6, BIG = 22;

for (let n = 1; n <= pages.length; n++) {
  const part = partOf(n).path;
  const page = pages[n - 1].page;
  const notes = fillsOf(page);
  for (const r of notes) box(n, [r[0] - 3, r[1] - 3, r[2] + 3, r[3] + 3], 'note', 'הלכה (שעה תפלה)'); // with its dotted frame
  // Only the prayers of the weekday (the other parts are opened as they are).
  if (!/^(shachrit|mincha|arvit)\//.test(part)) continue;
  const inNote = y => notes.some(r => y > r[1] - 2 && y < r[3] + 2);
  const rows = rowsOf(lines(page).filter(l => !inNote((l.y0 + l.y1) / 2)), SMALL);
  const W = Math.round(page.getBounds()[2]);
  // The quotations of מהרי"ץ ("כתב מהרי"ץ", "וכתב מהרי"ץ"): notes as well, from the label to the end of its small lines.
  rows.forEach((row, k) => {
    if (!row.lines.some(l => /^ו?כתב מהרי"ץ/.test(l.text))) return;
    let y1 = row.y1;
    for (const r of rows.slice(k + 1)) { if (r.y0 - y1 > 12 || r.lines.some(l => l.size > SMALL + 0.5)) break; y1 = r.y1; }
    box(n, [2, row.y0 - 3, W - 2, y1 + 3], 'note', 'כתב מהרי"ץ');
  });
  const nextRows = () => {
    if (n >= pages.length) return null;
    const nextNotes = fillsOf(pages[n].page);
    return rowsOf(lines(pages[n].page).filter(l => !nextNotes.some(r => (l.y0 + l.y1) / 2 > r[1] && (l.y0 + l.y1) / 2 < r[3])), SMALL);
  };
  for (const b of findBlocks(rows, { SMALL, BIG, DAYS, SUB, col: [2, W - 2], H: page.getBounds()[3], nextRows })) box(b.next ? n + 1 : n, b.r, b.when, b.what);

  // ---- שיר של יום: from the heading of each psalm to the next heading
  if (part === 'shachrit/11') {
    const PSALMS = [[/ליום ראשון/, 'day0'], [/ליום שני/, 'day1'], [/ליום שלישי/, 'day2'], [/ליום רביעי/, 'day3'], [/ליום חמישי/, 'day4'], [/ליום ששי/, 'day5'],
      [/לראש חודש/, 'rc'], [/לחנוכה/, 'chanukah'], [/לתעניות/, 'fastPsalm' /* and Purim: "מזמור לתעניות ולפורים" */], [/לתענית אסתר/, 'esther'], [/לבית האבל/, 'avel'], [/לבית החתן/, 'chatan']];
    for (const row of rows) for (const l of row.lines) {
      const p = l.size > 20 && /^מזמור/.test(l.text) && PSALMS.find(([re]) => re.test(l.text));
      if (p) out.push({ n, y: row.y0, when: p[1], heading: true });
    }
  }
}

// The psalms run from their heading to the next heading (or to "ואומרים 'הושיענו'" after the last).
const heads = out.filter(b => b.heading);
for (const h of heads) out.splice(out.indexOf(h), 1);
heads.forEach((h, k) => {
  const next = heads[k + 1];
  const end = next ?? { n: h.n, y: 680 };
  for (let n = h.n; n <= end.n; n++) {
    const y0 = n === h.n ? h.y - 4 : 0, y1 = n === end.n ? end.y - 6 : 680;
    if (y1 > y0 + 4) box(n, [2, y0, 431, y1], h.when, 'שיר של יום');
  }
});

writeFileSync(new URL('../../data/tichlal/days.json', import.meta.url), '[\n' + out.map(b => JSON.stringify(b)).join(',\n') + '\n]\n');
const count = {};
for (const b of out) count[b.when] = (count[b.when] ?? 0) + 1;
console.log(`${out.length} boxes:`, count);
