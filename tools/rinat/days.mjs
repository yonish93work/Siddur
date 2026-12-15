// סידור רינת ישראל: its notes, and what is said on which day, as boxes on its pages. Writes data/rinat/days.json
// ([{ n, r: [x0, y0, x1, y1], when, what }], see app/book.js) and the frames of the text column into
// data/rinat/book.json (the column of even and odd pages differs: the sources stand in the outer margin).
//   notes (hidden unless "הערות בשולי הדף" is on): the running header, the page number, the explanations of words
//   below the line at the foot of the page, and the sources in the margin ("ישעיה ו");
//   the day: the passages after an instruction such as "בעשרת ימי תשובה מוסיפים" (tools/lib/day-boxes.mjs).
// A draft: checked by eye on the pages, not yet by someone versed in nusach Sefard.
// Run: node tools/rinat/days.mjs   (after tools/rinat/crops.mjs)
import { readFileSync, writeFileSync } from 'node:fs';
import * as mupdf from '../render-check/node_modules/mupdf/dist/mupdf.js';
import { doc, lines } from './lines.mjs';
import { rowsOf, findBlocks, clean } from '../lib/day-boxes.mjs';

const at = p => new URL(`../../${p}`, import.meta.url);
const contents = JSON.parse(readFileSync(at('data/rinat/contents.json'), 'utf8'));
const out = [];
const PLAIN = new Set(['day0', 'day1', 'day2', 'day3', 'day4', 'day5', 'tachanun']);
const box = (n, r, when, what) => out.push({ n, r: r.map(v => Math.round(v)), when, what, ...(PLAIN.has(when) ? { mark: false } : {}) });

// The strokes of a page: the line under the text, above the explanations of words (a horizontal stroke in the lower
// half of the page), and the upright lines between columns said on different days ([x, y0, y1]).
const strokesOf = page => {
  let rule = null;
  const seps = [];
  page.run(new mupdf.Device({
    strokePath(path, s, m) {
      const ys = [], xs = [];
      const pt = (a, b) => { xs.push(m[0] * a + m[2] * b + m[4]); ys.push(m[1] * a + m[3] * b + m[5]); };
      path.walk({ moveTo: pt, lineTo: pt, curveTo: (a, b, c, d, e, f) => { pt(a, b); pt(e, f); }, closePath() {} });
      const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      if (w > 150 && h < 2 && ys[0] > 250) rule = Math.min(rule ?? Infinity, ys[0]);
      if (w < 2 && h > 8) seps.push([xs[0], Math.min(...ys), Math.max(...ys)]);
    },
  }), mupdf.Matrix.identity);
  return { rule, seps };
};

const DAYS = [
  [/^ו?בעשרת ימי תשובה.*ובתענית/, 'aytOrFast', 'עשרת ימי תשובה ותענית'],
  [/^ו?(בעשרת ימי תשובה|בעשי"ת)/, 'ayt', 'עשרת ימי תשובה'],
  [/^ו?בקיץ/, t => (/הטל/.test(t) ? 'tal' : 'summer'), 'קיץ'],
  [/^ו?בחורף/, t => (/הגשם/.test(t) ? 'geshem' : 'winter'), 'חורף'],
  [/^ו?בראש חודש ובחול המועד מוסיפים/, 'yaale', 'ראש חודש וחול המועד'],
  [/^ו?בראש חודש מוסיפים/, 'rc', 'ראש חודש'],
  [/^ו?בחנוכה ובפורים/, 'nisim', 'חנוכה ופורים'],
  [/^ו?בחנוכה/, 'chanukah', 'חנוכה'],
  [/^ו?בפורים/, 'purim', 'פורים'],
  [/^ו?בתענית ציבור.*(בחזרת|הש["״]ץ)/, 'fastChazan', 'תענית ציבור (חזרת הש"ץ)'],
  [/^ו?בתענית צי?בור/, 'fast', 'תענית'],
  [/^ו?במוצאי שבת/, 'motzash', 'מוצאי שבת'],
  [/^ו?בשבת מוסיפים|^המשך התוספת של שבת/, 'shabbat', 'שבת'],
  [/^הזכרת ראש חודש ומועד/, 'yaale', 'ראש חודש וחול המועד'],
  [/^בשבת, יום טוב, חוה"מ ור"ח/, 'musaf', 'שבת, ראש חודש וחול המועד'],
  [/^ביום חול$/, 'noMusaf', 'יום חול'],
  [/^ו?בבית האבל/, 'avel', 'בית האבל'],
  [/^ו?ביום שאומרים בו תחנון/, 'tachanun', 'יום שאומרים בו תחנון'],
  [/^ו?ביום שאין (אומרים )?בו תחנון/, 'noTachanun', 'יום שאין בו תחנון'],
];
// The line of each day in יעלה ויבוא, side by side: "בראש חודש:", "בפסח:", "בסוכות:"
// A line that opens with the day it is said on ("בשבת: ורצה והחליצנו", "בראש חודש: הרחמן הוא יחדש"): that line.
const INLINE = [[/^בשבת$/, 'shabbat', 'שבת'], [/^בראש חודש$/, 'rc', 'ראש חודש'], [/^בפסח$/, 'pesach', 'פסח'], [/^בסוכות$/, 'sukkot', 'סוכות'],
  [/^בחנוכה$/, 'chanukah', 'חנוכה'], [/^בפורים$/, 'purim', 'פורים'],
  [/^(בשבועות|בשמיני עצרת|בראש השנה|ביום טוב|ביום הזכרון|ביום הכיפורים|ביום הכפורים|ילדים)/, 'never', 'יום טוב']];
const SIDE = [[/^בראש חודש:?$/, 'rc'], [/^בפסח:?$/, 'pesach'], [/^בסוכות:?$/, 'sukkot']];
const bodySize = r => Math.max(0, ...r.lines.filter(l => !/^\d+$/.test(l.text)).map(l => l.size));
const SMALL = 9.6, BIG = 13.5; // instructions 8-9.5, additions 11-12, the prayer 14 (the Kaddish 11)

const frames = { 0: [], 1: [] };
const pages = doc.countPages();
const bodyOf = n => {
  const page = doc.loadPage(n - 1), [, , W, H] = page.getBounds();
  const ls = lines(n), { rule, seps } = strokesOf(page);
  const main = ls.filter(l => l.size >= 10 && l.y0 > 45 && (rule === null || l.y1 < rule) && !/^\d+$/.test(l.text));
  const L = main.length ? Math.min(...main.map(l => l.x0)) : 0, R = main.length ? Math.max(...main.map(l => l.x1)) : W;
  return { page, W, H, ls, rule, seps, main, L, R };
};
const first = contents[0].page; // the pages before the contents are the title pages
for (let n = 1; n <= pages; n++) {
  const { W, H, ls, rule, seps, main, L, R } = bodyOf(n);
  const notes = [];
  const note = (r, what) => { notes.push(r); box(n, r, 'note', what); };
  // the running header and the page number
  const top = main.length ? Math.min(...main.map(l => l.y0)) : H;
  const head = ls.filter(l => l.y1 <= top + 1 && l.y0 < 45 && l.size <= 9.5);
  if (head.length) note([0, Math.min(...head.map(l => l.y0)) - 3, W, Math.max(...head.map(l => l.y1)) + 3], 'כותרת העמוד');
  for (const l of ls.filter(l => /^\d+$/.test(l.text) && l.y0 > H - 60)) note([0, l.y0 - 3, W, l.y1 + 3], 'מספר העמוד'); // across the page, so the page ends above it
  // the explanations of words, under the line
  const below = rule === null ? [] : ls.filter(l => l.y0 > rule - 2 && !/^\d+$/.test(l.text));
  if (below.length) note([0, rule - 4, W, Math.max(...below.map(l => l.y1)) + 3], 'פירוש המילים');
  // the sources in the margin
  for (const l of ls.filter(l => l.size <= 7.5 && (l.x1 <= L + 2 || l.x0 >= R - 2) && l.y0 > 45 && (rule === null || l.y1 < rule))) note([l.x0 - 3, l.y0 - 2, l.x1 + 3, l.y1 + 2], 'מקור');
  if (n >= first && main.length > 5) frames[n % 2].push([L, top, R, rule ?? Math.max(...main.map(l => l.y1))]);

  // ---- the day
  const inNote = l => notes.some(r => (l.y0 + l.y1) / 2 > r[1] && (l.y0 + l.y1) / 2 < r[3] && l.x0 >= r[0] - 2 && l.x1 <= r[2] + 2);
  const rows = rowsOf(ls.filter(l => !inNote(l)), SMALL);
  const nextRows = () => (n < pages ? rowsOf(lines(n + 1).filter(l => l.y0 > 45 && l.size >= 7.6), SMALL) : null);
  // "ועל הנסים" (its instruction is on the page before): from its title to the columns of Chanukah and Purim
  const t = rows.findIndex(r => r.lines.some(l => /^ו?על הני?סים$/.test(clean(l.text)) && l.size < BIG));
  const c = t < 0 ? -1 : rows.findIndex((r, k) => k > t && r.runs.some(x => x.small && /^בחנוכה|^בפורים/.test(clean(x.text))));
  if (c > t) box(n, [L - 2, rows[t].y0 - 3, R + 2, rows[c].y0 - 2], 'nisim', 'חנוכה ופורים');
  // The end of the supplications of Monday and Thursday, at the top of the page that says "עד כאן התוספת לשני וחמישי"
  const mt = rows.find(r => r.lines.some(l => /^עד כאן התוספת לשני וחמישי/.test(clean(l.text))));
  if (mt) box(n, [L - 2, top - 3, R + 2, mt.y1 + 2], 'monThu', 'שני וחמישי');
  // "עננו" (ברכת תענית), printed at the foot of the Amida: from its title to "וממשיך"
  const a = rows.findIndex(r => r.lines.some(l => /^["״”“]?עננו["״”“]?\s*\(?ברכת תענית/.test(clean(l.text))));
  if (a >= 0) {
    let e = rows[a].y1;
    for (const r of rows.slice(a + 1)) { if (r.y0 - e > 12 || bodySize(r) >= BIG) break; e = r.y1; if (r.lines.some(l => /^ו?(ממשי[כך]|מסיימ)/.test(clean(l.text)))) break; }
    // (in שומע תפלה, after "היחיד אומר כאן עננו", it is every faster's)
    const own = ls.some(l => /היחיד אומר כאן/.test(l.text));
    box(n, [L - 2, rows[a].y0 - 4, R + 2, e + 3], own ? 'fast' : 'fastChazan', own ? 'תענית' : 'תענית ציבור (חזרת הש"ץ)');
  }
  for (const b of findBlocks(rows, { SMALL, BIG, DAYS, col: [L - 2, R + 2], gap: 10, H: rule ?? H, nextRows, seps, stop: /^[א-ת]{1,2}\. \S/ })) {
    if (b.when !== 'yaale') { box(b.next ? n + 1 : n, b.r, b.when, b.what); continue; }
    // יעלה ויבוא: the words of each day stand side by side under their labels
    const labels = rows.filter(r => r.y0 > b.r[1] && r.y1 < b.r[3]).flatMap(r => r.lines.map(l => ({ l, s: SIDE.find(([re]) => re.test(clean(l.text))), r })).filter(x => x.s));
    if (!labels.length) { box(n, b.r, b.when, b.what); continue; }
    const y0 = Math.min(...labels.map(x => x.r.y0)) - 2;
    const under = rows.find(r => r.y0 > Math.max(...labels.map(x => x.r.y1)) - 1);
    const y1 = (under?.y1 ?? y0 + 30) + 2;
    box(n, [b.r[0], b.r[1], b.r[2], y0], 'yaale', b.what);
    box(n, [b.r[0], y1, b.r[2], b.r[3]], 'yaale', b.what);
    // each day's words: between the upright lines around its label
    const near = seps.filter(v => v[1] < y1 && v[2] > y0);
    for (const { l, s } of labels) {
      const x = (l.x0 + l.x1) / 2;
      const x0 = near.length ? Math.max(b.r[0], ...near.filter(v => v[0] < x).map(v => v[0] - 1.5)) : l.x0 - 14;
      const x1 = near.length ? Math.min(b.r[2], ...near.filter(v => v[0] > x).map(v => v[0] + 1.5)) : l.x1 + 14;
      box(n, [x0, y0, x1, y1], s[1], { rc: 'ראש חודש', pesach: 'חול המועד פסח', sukkot: 'חול המועד סוכות' }[s[1]]);
    }
  }
  // lines that open with their day; a passage of the day around them (יעלה ויבוא in ברכת המזון) is cut around them
  const inline = [];
  for (const row of rows) {
    // (the label is a run of its own, or the start of the line itself)
    const first = row.lines[0], colon = first?.text.slice(0, 40).indexOf(':') ?? -1;
    const i = colon > 0 && INLINE.find(([re]) => re.test(clean(first.text.slice(0, colon))));
    if (i && (first.text.length - colon > 6 || row.lines.some(l => l.size > SMALL && l.x1 < first.x0 + 2))) inline.push({ r: [L - 2, row.y0 - 2, R + 2, row.y1 + 2], when: i[1], what: i[2] });
  }
  for (const b of out.filter(b => b.n === n && b.when !== 'note')) {
    const inner = inline.filter(x => x.r[1] >= b.r[1] - 2 && x.r[3] <= b.r[3] + 2 && b.r[2] - b.r[0] > (R - L) * 0.8);
    if (!inner.length) continue;
    out.splice(out.indexOf(b), 1);
    let from = b.r[1];
    for (const x of inner.sort((p, q) => p.r[1] - q.r[1])) { if (x.r[1] > from + 4) box(n, [b.r[0], from, b.r[2], x.r[1]], b.when, b.what); from = x.r[3]; }
    if (b.r[3] > from + 4) box(n, [b.r[0], from, b.r[2], b.r[3]], b.when, b.what);
  }
  for (const x of inline) box(n, x.r, x.when, x.what);
  // על הנסים: under the two columns the Chanukah text goes on across the page, until "וממשיכים".
  const ch = out.find(b => b.n === n && b.when === 'chanukah'), pu = out.find(b => b.n === n && b.when === 'purim');
  if (ch && pu && Math.abs(ch.r[1] - pu.r[1]) < 4) {
    const from = pu.r[3];
    ch.r[3] = Math.min(ch.r[3], from);
    let to = null;
    for (const r of rows.filter(r => r.y0 > from - 2)) {
      if (r.lines.some(l => /^ו?ממשיכים/.test(clean(l.text))) || bodySize(r) >= BIG || (to !== null && r.y0 - to > 10)) break;
      to = r.y1;
    }
    if (to !== null) box(n, [L - 2, from, R + 2, to + 3], 'chanukah', 'חנוכה');
  }
  // In a house of mourning: the psalms after "בבית האבל מוסיפים", one for a day with Tachanun and one for a day
  // without it.
  const avel = out.filter(b => b.n === n && b.when === 'avel');
  for (const b of out.filter(b => b.n === n && (b.when === 'tachanun' || b.when === 'noTachanun'))) {
    if (avel.some(a => b.r[1] >= a.r[3] - 8 && b.r[1] - a.r[3] < 20)) { b.when = `avel+${b.when}`; b.what = `בית האבל, ${b.what}`; delete b.mark; }
  }
}

// The frame of even and odd pages: the usual extent of their text column.
const q = (a, k) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(k * (s.length - 1))]; };
const book = JSON.parse(readFileSync(at('data/rinat/book.json'), 'utf8'));
book.frames = Object.fromEntries(Object.entries(frames).map(([k, f]) => [k, [q(f.map(x => x[0]), 0.1) - 3, q(f.map(x => x[1]), 0.1) - 4, q(f.map(x => x[2]), 0.9) + 3, q(f.map(x => x[3]), 0.9) + 2]]));
writeFileSync(at('data/rinat/book.json'), JSON.stringify(book) + '\n');
writeFileSync(at('data/rinat/days.json'), '[\n' + out.map(b => JSON.stringify(b)).join(',\n') + '\n]\n');
const count = {};
for (const b of out) count[b.what] = (count[b.what] ?? 0) + 1;
console.log(`${out.length} boxes; frames ${JSON.stringify(book.frames)}`, count);
