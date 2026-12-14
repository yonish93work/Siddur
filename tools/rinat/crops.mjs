// The printed area of every page of סידור רינת ישראל (source/rinat-israel.pdf), measured from a drawing of the page
// with a small border, so the reader shows the page without empty margins and never cuts anything printed.
// Writes data/rinat/crops.json in the form of data/crops.json: [left, top, right, bottom, left, right, []] per page
// (this siddur has no side notes to hide), and data/rinat/book.json: the common frame of the pages (the column
// every page is shown in, and the usual top and bottom), so pages keep one size when turning.
// Run: node tools/rinat/crops.mjs   (needs "npm install" in tools/render-check)
import { readFileSync, writeFileSync } from 'node:fs';
import * as mupdf from '../render-check/node_modules/mupdf/dist/mupdf.js';

const doc = mupdf.Document.openDocument(readFileSync(new URL('../../source/rinat-israel.pdf', import.meta.url)), 'application/pdf');
const SCALE = 1.5, PAD = 5;
const boxes = [];
for (let n = 0; n < doc.countPages(); n++) {
  const page = doc.loadPage(n);
  const [, , pw, ph] = page.getBounds();
  const pix = page.toPixmap(mupdf.Matrix.scale(SCALE, SCALE), mupdf.ColorSpace.DeviceGray, false, true);
  const w = pix.getWidth(), h = pix.getHeight(), stride = pix.getStride(), px = pix.getPixels();
  let l = w, t = h, r = 0, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * stride + x] < 245) {
    if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y;
  }
  if (r < l) { boxes.push([0, 0, Math.round(pw), Math.round(ph), 0, Math.round(pw), []]); continue; }
  const L = Math.max(0, Math.floor(l / SCALE - PAD)), R = Math.min(Math.round(pw), Math.ceil((r + 1) / SCALE + PAD));
  boxes.push([L, Math.max(0, Math.floor(t / SCALE - PAD)), R, Math.min(Math.round(ph), Math.ceil((b + 1) / SCALE + PAD)), L, R, []]);
}
writeFileSync(new URL('../../data/rinat/crops.json', import.meta.url), '[\n' + boxes.map(b => JSON.stringify(b)).join(',\n') + '\n]\n');

// The common frame: the usual extent of the print (the 5th and 95th of all pages, so a few unusual pages don't
// widen every page; such a page is made a little smaller in the reader to fit).
const q = (a, k) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(k * (s.length - 1))]; };
const body = boxes.slice(16); // the prayers, not the title and opening pages
const [pw, ph] = doc.loadPage(20).getBounds().slice(2).map(Math.round);
const book = { file: 'rinat-israel.pdf', size: [pw, ph], frame: [q(body.map(b => b[0]), 0.05), q(body.map(b => b[1]), 0.05), q(body.map(b => b[2]), 0.95), q(body.map(b => b[3]), 0.95)] };
writeFileSync(new URL('../../data/rinat/book.json', import.meta.url), JSON.stringify(book) + '\n');
console.log(`${boxes.length} pages; page ${pw}x${ph}; frame ${book.frame.join(', ')}`);
