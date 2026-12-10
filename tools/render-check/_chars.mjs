import * as mupdf from 'mupdf';
import { readFileSync } from 'node:fs';
const doc = mupdf.Document.openDocument(readFileSync('C:/Siddur-App/source/siddur.pdf'), 'application/pdf');
const [n, y0, y1] = process.argv.slice(2).map(Number);
const out = [];
doc.loadPage(n - 1).toStructuredText().walk({ onChar(c, o, f, size, q) { const y = (q[1] + q[7]) / 2; if (y > y0 && y < y1 && c.trim()) out.push([Math.round(q[0]), c, size.toFixed(0)]); } });
console.log(out.sort((a, b) => b[0] - a[0]).map(x => x.join('')).join(' '));
