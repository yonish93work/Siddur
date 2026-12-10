import * as mupdf from 'mupdf';
import { readFileSync } from 'node:fs';
const doc = mupdf.Document.openDocument(readFileSync('C:/Siddur-App/source/siddur.pdf'), 'application/pdf');
for (const n of process.argv.slice(2).map(Number)) {
  const rows = [];
  doc.loadPage(n - 1).toStructuredText().walk({ onChar(c, o, f, size, q) {
    if (!c.trim()) return;
    const y0 = Math.min(q[1], q[3]), y1 = Math.max(q[5], q[7]), x0 = Math.min(q[0], q[4]), x1 = Math.max(q[2], q[6]);
    const r = rows.find(r => Math.abs((r.y0 + r.y1) / 2 - (y0 + y1) / 2) < 5);
    if (r) { r.y0 = Math.min(r.y0, y0); r.y1 = Math.max(r.y1, y1); r.x0 = Math.min(r.x0, x0); r.x1 = Math.max(r.x1, x1); r.n++; r.s = Math.max(r.s, size); }
    else rows.push({ y0, y1, x0, x1, n: 1, s: size });
  } });
  console.log('--- PDF', n);
  for (const r of rows.sort((a, b) => a.y0 - b.y0)) console.log(`y ${r.y0.toFixed(0)}-${r.y1.toFixed(0)}  x ${r.x0.toFixed(0)}-${r.x1.toFixed(0)}  chars ${r.n} size ${r.s.toFixed(1)}`);
}
