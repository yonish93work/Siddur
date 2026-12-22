// חק לישראל: brings the whole book from the "אוצריא" library (github.com/Sivan22/otzaria-library, based on the
// "תורת אמת" collection, CC BY-NC-SA: free use, not for sale, with credit) into data/chok/, one file per portion.
// Run: node tools/chok/import.mjs
// Each portion becomes { name, days: [{ name, parts: [{ title, html }] }] }. The html is the book's own markup made
// plain: only <b>, <br>, <big> and <span class="..."> stay, with these classes:
//   src  the text itself          tg   targum (Onkelos and the targum of the Prophets and Writings)
//   cm   a commentary (רש"י, ברטנורה, תרגום הזוהר...), with its name in <span class="lbl">
//   kv   a kavana ("יכוין בקריאת...")   ref  where a passage is from ("הרמב"ם הלכות תשובה...")
//   aly  where an aliyah begins ("שני")
// The days: ראשון to חמישי, ליל שישי (Thursday night) and שישי.
// Set RAW=<folder> to read the files from a folder (already downloaded) instead of from GitHub.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parshiot, Locale } from '@hebcal/core';
import { loadTargum, learnTargum, fixTargum, stats } from './targum.mjs';

const REPO = 'Sivan22/otzaria-library';
const COMMIT = 'd1106d9a66528dc3e39cf1ea0732782927d9f678'; // the version checked on 2026-12-22
const DIR = 'OnYourWayToOtzaria/ספרים/לימוד יומי/חוק לישראל/';
const OUT = join(import.meta.dirname, '..', '..', 'data', 'chok');
const BOOKS = ['בראשית', 'שמות', 'ויקרא', 'במדבר', 'דברים'];

// The names in the files are a little different from Hebcal's.
const loose = s => s.replace(/[וי״"'\s\u05BE-]/g, '');
const ALIAS = { [loose('קרח')]: loose('קורח'), [loose('פנחס')]: loose('פינחס'), [loose('בחקתי')]: loose('בחוקותי'), [loose('שלח לך')]: loose('שלח') };
const key = name => ALIAS[loose(name)] ?? loose(name);

const TANACH = /^(תורה|נביאים|כתובים)/;
function clean(raw, title) {
  let s = raw.replace(/\r/g, '').replace(/&nbsp;?/g, ' ').replace(/''/g, '״');
  // A commentary: a coloured span, and in it a coloured label with the commentary's name.
  s = s.replace(/<span style="background-color:[^"]*"><small>\s*([^<]*?)\s*<\/small><\/span>/g, (_, n) => `<span class="lbl">${n.trim()}</span>`);
  s = s.replace(/<span style="color:[^"]*">/g, '<span class="cm">');
  // Where an aliyah begins ("שני", "שלישי - שני במחוברין").
  s = s.replace(/<small style="background-color:[^"]*">\s*([^<]*?)\s*<\/small>/g, (_, n) => `<span class="aly">${n.trim()}</span>`);
  s = s.replace(/<small><small>([\s\S]*?)<\/small><\/small>/g, (_, t) => `<span class="${/^\s*יכוין/.test(t) ? 'kv' : 'ref'}">${t.trim()}</span>`);
  // Notes of the book that are not needed in the app (the owner, 2026-12-22): on Friday, "כדי להשלים כל הסדרה שנים מקרא
  // ואחד תרגום הצגנו תשלום כל הסדרה..." (the rest of the portion is brought here to finish it with its targum); on ליל שישי,
  // "צרוף יהוה" (a kabbalistic name); at the end of the Friday haftarah, "אחר קריאת פרשת השבוע..." (what to say and learn next).
  s = s.replace(/<span class="ref">\s*(כדי להשלים כל הסדרה|צרוף |אחר קריאת פרשת השבוע)[^<]*<\/span>\s*(<br\s*\/?>\s*)?/g, '');
  s = s.replace(/<span style="font-size:110%;?">/g, '<span class="src">');
  // In the Bible parts, a plain span after the verse is its targum; elsewhere (Gemara, Zohar...) it is the text.
  s = s.replace(/<span style="font-size:\d+%;?">/g, TANACH.test(title) ? '<span class="tg">' : '<span class="src">');
  s = s.replace(/<b style="[^"]*">/g, '<b>').replace(/<br\s*\/?>/g, '<br>').replace(/<\/?small>/g, '');
  const left = s.match(/<(?!\/?(b|br|big|span)\b)[^>]*>|style=/);
  if (left) throw new Error(`unexpected markup in "${title}": ${left[0].slice(0, 80)}`);
  return s.trim();
}

function parse(text) {
  const days = [];
  for (const line of text.split('\n')) {
    let m;
    if ((m = line.match(/^<h2>(.*)<\/h2>/))) days.push({ name: m[1].trim(), parts: [] });
    else if ((m = line.match(/^<h3>(.*)<\/h3>/))) days.at(-1).parts.push({ title: m[1].replace(/''/g, '״').replace(/\s+-\s+/g, ' · ').trim(), html: '' });
    else if (line.trim() && days.at(-1)?.parts.length) { const p = days.at(-1).parts.at(-1); p.html += (p.html ? '\n' : '') + line; }
  }
  for (const d of days) for (const p of d.parts) p.html = clean(p.html, p.title);
  return days;
}

const tree = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${COMMIT}?recursive=1`).then(r => r.json());
const files = tree.tree.filter(x => x.type === 'blob' && x.path.startsWith(DIR) && x.path.endsWith('.txt'));
const byKey = new Map(files.map(f => [key(f.path.split('/').pop().replace(/^פרשת /, '').replace(/\.txt$/, '')), f]));
mkdirSync(OUT, { recursive: true });
const index = [], books = [];
for (const [i, p] of parshiot.entries()) {
  const name = Locale.gettext(p, 'he-x-NoNikud');
  const f = byKey.get(key(name));
  if (!f) throw new Error(`no file for ${name}`);
  const text = process.env.RAW ? readFileSync(join(process.env.RAW, f.path.split('/').pop()), 'utf8')
    : await fetch(`https://raw.githubusercontent.com/${REPO}/${COMMIT}/${f.path.split('/').map(encodeURIComponent).join('/')}`).then(r => r.text());
  const days = parse(text);
  const id = String(i + 1).padStart(2, '0');
  books.push({ id, name, days });
  index.push({ id, name, book: BOOKS.find(b => f.path.includes(`/${b}/`)), days: days.map(d => d.name) });
  console.log(id, name, days.length, 'days', days.map(d => d.parts.length).join(','));
}
// The targum: first learn its words from the whole book, then put back the missing spaces (targum.mjs).
await loadTargum();
// A slip of the source: in מסעי the ליל שישי reading is copied again at the end of Thursday's מוסר ("מסעי ליל שישי תורה
// צרוף..."), though it is in its own place too. It is cut off there (and the spans left open are closed).
for (const b of books) for (const d of b.days) for (const p of d.parts) {
  const cut = p.html.search(/\s*\S+ ליל שי[\u05B0-\u05C7]*שי תורה צרוף/);
  if (cut < 0) continue;
  p.html = p.html.slice(0, cut);
  p.html += '</span>'.repeat(Math.max(0, (p.html.match(/<span/g) ?? []).length - (p.html.match(/<\/span>/g) ?? []).length));
}
for (const b of books) for (const d of b.days) for (const p of d.parts) learnTargum(p.html);
for (const b of books) {
  for (const d of b.days) for (const p of d.parts) p.html = fixTargum(p.html);
  writeFileSync(join(OUT, `${b.id}.json`), JSON.stringify({ name: b.name, days: b.days }));
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify({ source: `${REPO}@${COMMIT.slice(0, 7)}`, list: index }));
console.log(index.length, 'portions');
console.log(`targum: ${stats.verses} of ${stats.spans} verses found in Sefaria, ${stats.byVerse} spaces from them; then split by Sefaria's words ${stats.sideBySide}, at a final letter ${stats.final}; left as they are ${[...stats.left.values()].reduce((a, b) => a + b, 0)} rare words`);
// To check by eye: SPLITS=<n> [HOW=verse|sideBySide|final] shows n splits at random; LEFT=<n> the words left most often.
if (process.env.SPLITS) { const all = stats.split.filter(s => !process.env.HOW || s[0] === process.env.HOW); for (let k = 0; k < +process.env.SPLITS && all.length; k++) { const [h, a, b] = all[Math.floor(Math.random() * all.length)]; console.log(h, a, '→', b); } }
if (process.env.LEFT) console.log([...stats.left].sort((a, b) => b[1] - a[1]).slice(0, +process.env.LEFT).map(([w, n]) => `${w} ${n}`).join('\n'));
