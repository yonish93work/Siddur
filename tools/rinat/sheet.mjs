// A contact sheet of Rinat pages with the boxes of data/rinat/days.json outlined (blue: notes, red: by the day).
// Run: node tools/rinat/sheet.mjs out.png <page> <page> ...
import { readFileSync, writeFileSync } from 'node:fs';
import * as mupdf from '../render-check/node_modules/mupdf/dist/mupdf.js';
import { doc } from './lines.mjs';
const [outFile, ...list] = process.argv.slice(2);
const days = JSON.parse(readFileSync(new URL('../../data/rinat/days.json', import.meta.url)));
const Z = 1, CW = 383 * Z, CH = 595 * Z, COLS = Math.min(4, list.length);
const sheet = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, CW * COLS, CH * Math.ceil(list.length / COLS)], false);
sheet.clear(255);
const ss = new mupdf.StrokeState({ lineWidth: 1.5, lineCap: 'Butt', lineJoin: 'Miter', dashCap: 'Butt', startCap: 'Butt', endCap: 'Butt' });
list.forEach((n, k) => {
  const m = mupdf.Matrix.concat(mupdf.Matrix.scale(Z, Z), mupdf.Matrix.translate((k % COLS) * CW, Math.floor(k / COLS) * CH));
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, sheet);
  doc.loadPage(n - 1).run(dev, m);
  for (const b of days.filter(b => b.n === +n)) {
    const p = new mupdf.Path(); const [x0, y0, x1, y1] = b.r;
    p.moveTo(x0 + 1, y0); p.lineTo(x1 - 1, y0); p.lineTo(x1 - 1, y1); p.lineTo(x0 + 1, y1); p.closePath();
    dev.strokePath(p, ss, m, mupdf.ColorSpace.DeviceRGB, b.when === 'note' ? [0, 0, 1] : b.mark === false ? [0, .6, 0] : [.9, .2, 0], 1);
  }
  dev.close();
});
writeFileSync(outFile, sheet.asPNG());
