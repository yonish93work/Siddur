// Checks every box that the reader hides or paints (highlights.js, conditional.js): a box must not cut through a
// printed letter, that is, take only part of a letter at its top or bottom edge. Run: node check-boxes.mjs
import * as mupdf from 'mupdf';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT } from './config.mjs';

const { HIGHLIGHTS } = await import('file:///' + join(PROJECT, 'app/logic/highlights.js').replaceAll('\\', '/'));
const { CONDITIONAL } = await import('file:///' + join(PROJECT, 'app/logic/conditional.js').replaceAll('\\', '/'));
const doc = mupdf.Document.openDocument(readFileSync(join(PROJECT, 'source', 'siddur.pdf')), 'application/pdf');
const boxes = [];
for (const [prayer, marks] of Object.entries(HIGHLIGHTS)) for (const [name, [page, rects]] of Object.entries(marks)) for (const r of rects) boxes.push({ what: `${prayer}.${name}`, page, r, all: rects });
for (const c of CONDITIONAL) for (const r of c.rects) boxes.push({ what: c.what, page: c.page, r, all: c.rects });
const chars = new Map();
const charsOf = n => {
  if (!chars.has(n)) {
    const list = [];
    doc.loadPage(n - 1).toStructuredText().walk({ onChar(c, o, f, size, q) {
      if (!c.trim()) return;
      // the ink of a letter is about the middle 70% of its line box
      const y0 = Math.min(q[1], q[3]), y1 = Math.max(q[5], q[7]), pad = (y1 - y0) * 0.15;
      list.push([Math.min(q[0], q[4]), y0 + pad, Math.max(q[2], q[6]), y1 - pad, size]);
    } });
    chars.set(n, list);
  }
  return chars.get(n);
};
let bad = 0;
for (const { what, page, r, all } of boxes) {
  if (!page.startsWith('@')) continue;
  const n = +page.slice(1);
  const whole = ([x0, y0, x1, y1]) => all.some(b => x0 >= b[0] - 1 && x1 <= b[2] + 1 && y0 >= b[1] - 1 && y1 <= b[3] + 1);
  const cut = charsOf(n).filter(ch => { const [x0, y0, x1, y1] = ch; return x0 < r[2] && x1 > r[0] && ((y0 < r[1] && y1 > r[1] + 1) || (y0 < r[3] - 1 && y1 > r[3])) && !whole(ch); });
  if (cut.length) { bad++; console.log(`${what} on PDF page ${n} [${r.join(',')}]: cuts ${cut.length} letters, e.g. at y ${cut[0][1].toFixed(0)}-${cut[0][3].toFixed(0)}`); }
}
console.log(bad ? `${bad} boxes cut letters` : `all ${boxes.length} boxes are clear`);
