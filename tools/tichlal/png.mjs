// Draws a Tichlal book page to a PNG, with boxes from data/tichlal/days.json outlined (red: hidden when not today,
// blue: notes). Run: node tools/tichlal/png.mjs <page> <out.png> [zoom]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import * as mupdf from '../render-check/node_modules/mupdf/dist/mupdf.js';
import { readBook } from './book.mjs';
const [n, out, z = 1.2] = process.argv.slice(2);
const { pages } = readBook();
const page = pages[n - 1].page;
const days = existsSync(new URL('../../data/tichlal/days.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('../../data/tichlal/days.json', import.meta.url))) : [];
const pix = page.toPixmap(mupdf.Matrix.scale(+z, +z), mupdf.ColorSpace.DeviceRGB, false, true);
const dev = new mupdf.DrawDevice(mupdf.Matrix.scale(+z, +z), pix);
for (const b of days.filter(b => b.n === +n)) {
  const p = new mupdf.Path(); const [x0, y0, x1, y1] = b.r;
  p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.closePath();
  dev.strokePath(p, new mupdf.StrokeState({ lineWidth: 1.5 }), mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, b.when === 'note' ? [0, 0, 1] : [1, 0, 0], 1);
}
dev.close();
writeFileSync(out, pix.asPNG());
