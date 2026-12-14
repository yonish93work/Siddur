// The table of contents of סידור רינת ישראל, נוסח ספרד (source/rinat-israel.pdf, pages 12-14) → data/rinat/contents.json:
// [{ gate, title, page }], page = the printed page, which is also the page of the file. Each part runs to the page
// before the next part (a part beginning on the same page shares it).
// Run: node tools/rinat/contents.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const mupdf = await import(pathToFileURL(join(ROOT, 'tools', 'render-check', 'node_modules', 'mupdf', 'dist', 'mupdf.js')).href);
const doc = mupdf.Document.openDocument(readFileSync(join(ROOT, 'source', 'rinat-israel.pdf')), 'application/pdf');

// Text in brackets comes out of the file turned around: ")ברכי נפשי (לראש חודש" is "ברכי נפשי (לראש חודש)".
const fix = t => {
  t = t.replace(/\s+/g, ' ').trim();
  const m = t.match(/^\)(.*?) \((.*)$/);
  return m ? `${m[1]} (${m[2]})` : t;
};
const entries = [];
let gate = '';
for (let p = 12; p <= 16; p++) {
  const lines = [];
  doc.loadPage(p - 1).toStructuredText().walk({ beginLine(b) { lines.push({ y: b[1], x: b[0], t: '', s: 0 }); }, onChar(c, o, f, size) { const l = lines.at(-1); l.t += c; l.s = Math.max(l.s, size); } });
  // two columns: right first, top to bottom
  lines.sort((a, b) => (b.x > 150) - (a.x > 150) || a.y - b.y);
  let pending = null;
  for (const l of lines) {
    const t = l.t.trim();
    if (!t || t === 'התוכן') continue;
    const m = t.match(/^(\d+)\s*\.{3,}\s*(.*)$/);
    if (l.s >= 10 && !m) { gate = fix(t); continue; } // the gates: "שער הבוקר"…
    if (m && m[2].trim()) entries.push({ gate, title: fix(m[2]), page: +m[1] });
    else if (m && pending) { entries.push({ gate, title: pending, page: +m[1] }); pending = null; } // a title on the line above its page
    else if (!m) pending = fix(t);
  }
  if (!lines.some(l => /^\d+\s*\.{3,}/.test(l.t.trim()))) break;
}
mkdirSync(join(ROOT, 'data', 'rinat'), { recursive: true });
writeFileSync(join(ROOT, 'data', 'rinat', 'contents.json'), JSON.stringify(entries, null, 1));
const gates = [...new Set(entries.map(e => e.gate))];
console.log(`${entries.length} parts in ${gates.length} gates: ${gates.join(' | ')}`);
