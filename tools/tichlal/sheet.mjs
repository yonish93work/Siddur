// A contact sheet of Tichlal pages with the boxes of days.json outlined (red: by the day, blue: notes), to check them
// by eye. Run: node tools/tichlal/sheet.mjs out.png <page> <page> ...
import { readFileSync, writeFileSync } from 'node:fs';
import * as mupdf from '../render-check/node_modules/mupdf/dist/mupdf.js';
import { readBook } from './book.mjs';
const [outFile, ...list] = process.argv.slice(2);
const { pages } = readBook();
const days = JSON.parse(readFileSync(new URL('../../data/tichlal/days.json', import.meta.url)));
const Z = 0.75, CW = 440 * Z, CH = 700 * Z, COLS = Math.min(4, list.length);
const sheet = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, CW * COLS, CH * Math.ceil(list.length / COLS)], false);
sheet.clear(255);
const COLOR = { note: [0, 0, 1], ayt: [1, 0, 0], tal: [0, .6, 0], geshem: [0, .6, 0], summer: [0, .6, 0], winter: [0, .6, 0] };
list.forEach((n, k) => {
  const m = mupdf.Matrix.concat(mupdf.Matrix.scale(Z, Z), mupdf.Matrix.translate((k % COLS) * CW, Math.floor(k / COLS) * CH));
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, sheet);
  pages[n - 1].page.run(dev, m);
  for (const b of days.filter(b => b.n === +n)) {
    const p = new mupdf.Path(); const [x0, y0, x1, y1] = b.r;
    p.moveTo(x0 + 1, y0); p.lineTo(x1 - 1, y0); p.lineTo(x1 - 1, y1); p.lineTo(x0 + 1, y1); p.closePath();
    dev.strokePath(p, new mupdf.StrokeState({ lineWidth: 2, lineCap: 'Butt', lineJoin: 'Miter', dashCap: 'Butt', startCap: 'Butt', endCap: 'Butt' }), m, mupdf.ColorSpace.DeviceRGB, COLOR[b.when] ?? [.9, .3, 0], 1);
  }
  const lbl = new mupdf.Path(); lbl.moveTo(0, 0);
  dev.close();
});
writeFileSync(outFile, sheet.asPNG());
