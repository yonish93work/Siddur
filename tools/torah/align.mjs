// Puts the red te'amim, the word boxes and the word places exactly on the tikkun page (data/torah/<id>/<aliyah>).
// The marks come from the site's files, measured on the reading page alone (<n>r.pdf on the site). The app shows the
// full page (<n>.pdf: the reading on the right, the text as in the scroll on the left), and takes the reading to be
// its right part. On most pages that is so; on some the reading sits a few points off, so the marks stood beside the
// letters and a small te'am stayed black. Here the reading page of the site is laid on the full page, the place where
// its ink meets the full page's ink is found (to a quarter of a point), and the marks are moved there.
// Run after each import:   node tools/torah/align.mjs          or for some readings:   node tools/torah/align.mjs 109 503
// The reading pages are kept in tools/torah/cache-rpdf (not in git).
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const mupdf = await import(pathToFileURL(join(ROOT, 'tools', 'render-check', 'node_modules', 'mupdf', 'dist', 'mupdf.js')).href);
const DATA = join(ROOT, 'data', 'torah');
const CACHE = join(ROOT, 'tools', 'torah', 'cache-rpdf');
mkdirSync(CACHE, { recursive: true });
const SITE = 'https://minhagane.com';
const enc = p => p.split('/').map(encodeURIComponent).join('/');
const only = process.argv.slice(2);

async function readingPage(id, file) {
  const cached = join(CACHE, `${id}-${file}r.pdf`);
  if (existsSync(cached)) return readFileSync(cached);
  const info = JSON.parse(readFileSync(join(DATA, id, 'info.json'), 'utf8'));
  const shami = file.startsWith('s'), n = file.replace(/^s/, '');
  const folder = enc(info.audio.replace('/data/seferTora/', shami ? '/data/seferTora-shami/' : '/data/seferTora-v2/'));
  for (let tries = 0; tries < 4; tries++) {
    try {
      const res = await fetch(SITE + folder + n + 'r.pdf', { headers: { 'User-Agent': 'Mozilla/5.0 (siddur app, align)' } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      writeFileSync(cached, bytes);
      return bytes;
    } catch (e) { await new Promise(r => setTimeout(r, 3000 * (tries + 1))); }
  }
  throw new Error(`${id}/${file}: the reading page could not be fetched`);
}
// the ink of a page: the dark pixels, at s pixels per point
function ink(bytes, s) {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf'), pg = doc.loadPage(0);
  const [x0, y0, x1, y1] = pg.getBounds();
  const pix = pg.toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceGray, false, true);
  const r = { W: pix.getWidth(), H: pix.getHeight(), px: Uint8Array.from(pix.getPixels()), w: x1 - x0, h: y1 - y0 };
  pix.destroy(); pg.destroy(); doc.destroy();
  return r;
}
const darkOf = R => { const d = []; for (let k = 0; k < R.px.length; k++) if (R.px[k] < 110) d.push(k); R.dark = d; return R; };
// how much of the reading page's ink lands on ink of the full page, with the reading page put at (x, y) points
function meet(R, P, s, x, y) {
  let m = 0;
  const X = Math.round(x * s), Y = Math.round(y * s);
  for (const k of R.dark) { const px = (k % R.W) + X, py = Math.floor(k / R.W) + Y; if (px >= 0 && py >= 0 && px < P.W && py < P.H && P.px[py * P.W + px] < 110) m++; }
  return m;
}

let pages = 0, moved = 0;
const odd = [];
for (const id of readdirSync(DATA).filter(n => /^\d+$/.test(n) && (!only.length || only.includes(n)))) {
  for (const f of readdirSync(join(DATA, id)).filter(f => f.endsWith('.pdf'))) {
    const file = f.replace(/\.pdf$/, ''), jf = join(DATA, id, `${file}.json`);
    if (!existsSync(jf)) continue;
    const j = JSON.parse(readFileSync(jf, 'utf8'));
    if (!j.size || !j.box) continue;
    const rbytes = await readingPage(id, file);
    if (!rbytes) { odd.push(`${id}/${file}: no reading page on the site`); continue; }
    pages++;
    const full = readFileSync(join(DATA, id, f));
    // first to the point, then to a quarter of a point
    let R = darkOf(ink(rbytes, 1)), P = ink(full, 1);
    const off = P.w - j.size[0]; // where the app puts the reading: the right part of the page
    let best = [off, 0, -1];
    for (let x = off - 16; x <= off + 16; x++) for (let y = -16; y <= 16; y++) { const m = meet(R, P, 1, x, y); if (m > best[2]) best = [x, y, m]; }
    R = darkOf(ink(rbytes, 4)); P = ink(full, 4);
    let fine = [best[0], best[1], -1];
    for (let x = best[0] - 1.5; x <= best[0] + 1.5; x += 0.25) for (let y = best[1] - 1.5; y <= best[1] + 1.5; y += 0.25) { const m = meet(R, P, 4, x, y); if (m > fine[2]) fine = [x, y, m]; }
    const share = fine[2] / R.dark.length;
    const at0 = meet(R, P, 4, off, 0) / R.dark.length;
    const dx = fine[0] - off, dy = fine[1];
    if (share < 0.8) { odd.push(`${id}/${file}: the reading page does not match the full page (${(share * 100).toFixed(0)}% of its ink)`); continue; }
    // moved only when that is clearly better than the right part of the page (half a point or more off). The shift
    // found depends on the pages only, so it is kept in the file ("shift"), and a second run moves by the difference.
    const want = Math.hypot(dx, dy) < 0.5 || share - at0 < 0.05 ? [0, 0] : [dx, dy];
    const [hx, hy] = j.shift ?? [0, 0];
    if (want[0] === hx && want[1] === hy) continue;
    const [Wr, Hr] = j.size, mx = (want[0] - hx) / Wr * 100, my = (want[1] - hy) / Hr * 100;
    if (want[0] || want[1]) j.shift = want; else delete j.shift;
    const r3 = v => Math.round(v * 1000) / 1000;
    const shift = arr => arr.map((v, i) => r3(i % 4 === 0 ? v + mx : i % 4 === 1 ? v + my : v));
    if (j.red) j.red = shift(j.red);
    j.box = shift(j.box);
    if (j.pos) j.pos = j.pos.map((v, i) => (i % 2 === 0 ? Math.round((v + mx) * 100) / 100 : v));
    writeFileSync(jf, JSON.stringify(j));
    moved++;
    console.log(`${id}/${file}: moved ${dx.toFixed(2)}, ${dy.toFixed(2)} points (the reading's ink on the page: ${(at0 * 100).toFixed(0)}% → ${(share * 100).toFixed(0)}%)`);
  }
}
console.log(`${pages} pages, ${moved} moved.`);
if (odd.length) console.log(`For a person to look at:\n  ${odd.join('\n  ')}`);
