// Puts the red te'amim, the word boxes and the word places exactly on the tikkun page (data/torah/<id>/<aliyah>).
// The marks come from the site's files, measured on the reading page alone (<n>r.pdf on the site). The app shows the
// full page (<n>.pdf: the reading on the right, the text as in the scroll on the left), and takes the reading to be
// its right part. On most pages that is so; on some the reading sits a few points off, so the marks stood beside the
// letters and a small te'am stayed black. Here the reading page of the site is laid on the full page, the place where
// its ink meets the full page's ink is found (to a quarter of a point), and the marks are moved there.
// Some pages (holiday readings above all) were put together from pieces of other pages, and each piece sits at its own
// place. There the place is found line by line. Such a file keeps the site's own marks too ("site"), and "shift" lists
// its pieces: [to line, x, y].
// Last, a red mark with no te'am printed at its spot is left out: the first word after the star of a new reading is
// printed without te'amim, and the mark the site has for it fell on a vowel of the line above, or on nothing.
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

// The pieces of a page: the place of each line of the reading page on the full page, neighbouring lines at the same
// place taken together. rows: the middle of each line, in points. Returns [{ to (line), dx, dy, share }], or null.
function pieces(rbytes, full, off, rows) {
  const at = s => ({ R: darkOf(ink(rbytes, s)), P: ink(full, s) });
  const two = at(2), four = at(4);
  // the line each pixel belongs to: the border is a little above the middle between two lines, where the marks under
  // the upper line end and those over the lower one begin
  const border = rows.slice(1).map((y, i) => rows[i] + (y - rows[i]) * .42);
  const lineAt = y => { let i = 0; while (i < border.length && y >= border[i]) i++; return i; };
  const split = (R, s) => { const out = rows.map(() => []); for (const k of R.dark) out[lineAt(Math.floor(k / R.W) / s)].push(k); return out; };
  const d2 = split(two.R, 2), d4 = split(four.R, 4);
  const place = (dark, W, P, s, cx, cy, rx, ry, step) => {
    let best = [cx, cy, -1];
    for (let x = cx - rx; x <= cx + rx; x += step) for (let y = cy - ry; y <= cy + ry; y += step) { const m = meet({ dark, W }, P, s, off + x, y); if (m > best[2]) best = [x, y, m]; }
    return best;
  };
  const lines = rows.map((_, i) => place(d2[i], two.R.W, two.P, 2, 0, 0, 14, 8, .5));
  const runs = [];
  lines.forEach(([x, y], i) => { const r = runs.at(-1); if (r && Math.abs(r.x - x) <= .5 && Math.abs(r.y - y) <= .75) r.to = i; else runs.push({ from: i, to: i, x, y }); });
  return runs.map(r => {
    const dark = d4.slice(r.from, r.to + 1).flat();
    const [dx, dy, m] = place(dark, four.R.W, four.P, 4, r.x, r.y, 1, 1, .25);
    return { to: r.to, dx, dy, share: m / dark.length };
  });
}

// The te'amim that make a pause, as the page's own font has them: the letter code of each, and the middle of its ink
// from the letter's origin, in points (measured over all the readings).
const TEAMIM = { ae: [1.39, 2.43], bc: [1.49, -9.6], c3: [.45, -9.51], bd: [.7, -9.41], be: [1.2, -9.47], c0: [1.02, -9.5], b2: [1.26, 2.51], b9: [.88, -9.58], ba: [1.75, -9.66], c2: [1.85, -9.72], bf: [1.08, -9.61] };
function teamimOf(bytes) {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf'), pg = doc.loadPage(0), [x0, , x1] = pg.getBounds(), list = [];
  pg.toStructuredText('preserve-whitespace').walk({ onChar(c, o) { const t = TEAMIM[c.codePointAt(0).toString(16)]; if (t) list.push([o[0] + t[0], o[1] + t[1], c.codePointAt(0).toString(16)]); } });
  pg.destroy(); doc.destroy();
  return { list, w: x1 - x0 };
}
// the marks of a file that have a te'am printed at their spot
function printed(red, full, [Wr, Hr]) {
  const { list, w } = teamimOf(full), off = w - Wr, out = [];
  for (let i = 0; i < red.length; i += 4) {
    const x = off + (red[i] + red[i + 2] / 2) / 100 * Wr, y = (red[i + 1] + red[i + 3] / 2) / 100 * Hr;
    if (list.some(t => Math.hypot(t[0] - x, t[1] - y) < 4)) out.push(...red.slice(i, i + 4));
  }
  return out;
}

// Readings where the site has no red, or only part of it, though the stops are marked in its text: the owner asked for
// it there too (2026-12-15). Each word that is a stop gets the red on its own te'am, at the size the site uses.
const FILL = ['510', '511', '720', '721'];
// te'am: its letter code in the page's font, and the width and height of the red, in points
const RED = { '\u0591': ['ae', 3.08, 3.06], '\u0592': ['bc', 3.33, 2.81], '\u0593': ['c3', 3.5, 4.7], '\u0594': ['bd', 1.96, 2.99], '\u0595': ['be', 2.83, 3.07], '\u0597': ['c0', 2.44, 2.6], '\u059B': ['b2', 2.68, 3.02], '\u059C': ['b9', 2.26, 3.1], '\u059E': ['ba', 3.52, 3.18], '\u05A0': ['c2', 4, 3.53], '\u05A1': ['bf', 2.56, 2.95] };
function fill(id, file, j, red, full) {
  if (!FILL.includes(id)) return red;
  const { list, w } = teamimOf(full), [Wr, Hr] = j.size, off = w - Wr, out = red.slice(), none = [];
  const words = j.lines.flatMap(l => l[2].flat()).map(x => (Array.isArray(x) ? x : [x, 0]));
  words.forEach(([t, f, te], i) => {
    if (!(f & 1)) return;
    const [x, y, bw, bh] = j.box.slice(i * 4, i * 4 + 4), x0 = off + x / 100 * Wr - 1.5, x1 = off + (x + bw) / 100 * Wr + 1.5, y0 = y / 100 * Hr, y1 = (y + bh) / 100 * Hr;
    const [code, rw, rh] = RED[te] ?? [];
    const g = list.find(q => q[2] === code && q[0] > x0 && q[0] < x1 && q[1] > y0 - 2 && q[1] < y1 + 2);
    if (!g) { none.push(t); return; }
    for (let k = 0; k < red.length; k += 4) if (Math.hypot(off + (red[k] + red[k + 2] / 2) / 100 * Wr - g[0], (red[k + 1] + red[k + 3] / 2) / 100 * Hr - g[1]) < 2) return;
    out.push(...[(g[0] - rw / 2 - off) / Wr, (g[1] - rh / 2) / Hr, rw / Wr, rh / Hr].map(v => Math.round(v * 100000) / 1000));
  });
  if (none.length) odd.push(`${id}/${file}: no te'am found for ${none.length} stops: ${none.slice(0, 6).join(' ')}`);
  return out;
}

let pages = 0, moved = 0, dropped = 0, added = 0;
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
    if (share < 0.97) {
      // not one whole page: piece by piece, from the marks as the site has them
      const site = j.site ?? { red: j.red, box: j.box, pos: j.pos };
      if (!j.site && j.shift) { // moved as a whole before: back to the site's place first
        const bx = j.shift[0] / j.size[0] * 100, by = j.shift[1] / j.size[1] * 100;
        const back = arr => arr?.map((v, i) => Math.round((i % 4 === 0 ? v - bx : i % 4 === 1 ? v - by : v) * 1000) / 1000);
        site.red = back(j.red); site.box = back(j.box); site.pos = j.pos?.map((v, i) => (i % 2 ? v : Math.round((v - bx) * 100) / 100));
      }
      const [Wr, Hr] = j.size, mid = [];
      for (let i = 0; i < site.box.length; i += 4) mid.push((site.box[i + 1] + site.box[i + 3] / 2) / 100 * Hr);
      const rows = [];
      for (const y of [...mid].sort((a, b) => a - b)) if (!rows.length || y - rows.at(-1) > 4) rows.push(y);
      const parts = pieces(rbytes, full, off, rows);
      const weak = parts.filter(p => p.share < 0.9);
      if (weak.length) odd.push(`${id}/${file}: ${weak.map(p => `up to line ${p.to + 1} only ${(p.share * 100).toFixed(0)}%`).join(', ')}`);
      const of = line => parts.find(p => line <= p.to);
      const nearest = y => rows.reduce((b, r, i) => (Math.abs(r - y) < Math.abs(rows[b] - y) ? i : b), 0);
      const border = rows.slice(1).map((y, i) => rows[i] + (y - rows[i]) * .42);
      const lineAt = y => { let i = 0; while (i < border.length && y >= border[i]) i++; return i; };
      const r3 = v => Math.round(v * 1000) / 1000;
      const put = (arr, part) => { const out = arr.slice(); for (let i = 0; i < arr.length; i += 4) { const p = part(i); out[i] = r3(arr[i] + p.dx / Wr * 100); out[i + 1] = r3(arr[i + 1] + p.dy / Hr * 100); } return out; };
      const next = { ...j, site, shift: parts.map(p => [p.to + 1, p.dx, p.dy]) };
      next.box = put(site.box, i => of(nearest(mid[i / 4])));
      if (site.red) next.red = fill(id, file, next, printed(put(site.red, i => of(lineAt((site.red[i + 1] + site.red[i + 3] / 2) / 100 * Hr))), full, j.size), full);
      if (site.pos) next.pos = site.pos.map((v, i) => (i % 2 || !mid[i >> 1] ? v : Math.round((v + of(nearest(mid[i >> 1])).dx / Wr * 100) * 100) / 100));
      const text = JSON.stringify(next);
      if (text !== JSON.stringify(j)) { writeFileSync(jf, text); moved++; console.log(`${id}/${file}: ${parts.length} pieces: ${parts.map(p => `to line ${p.to + 1}: ${p.dx}, ${p.dy} (${(p.share * 100).toFixed(0)}%)`).join('; ')}`); }
      continue;
    }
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
// the marks that stand on no te'am
for (const id of readdirSync(DATA).filter(n => /^\d+$/.test(n) && (!only.length || only.includes(n)))) for (const file of readdirSync(join(DATA, id)).filter(f => f.endsWith('.pdf')).map(f => f.slice(0, -4))) {
  const jf = join(DATA, id, file + '.json'), j = JSON.parse(readFileSync(jf, 'utf8'));
  if (!j.size || (!j.red?.length && !FILL.includes(id))) continue;
  const full = readFileSync(join(DATA, id, file + '.pdf')), kept = printed(j.red ?? [], full, j.size), gone = ((j.red?.length ?? 0) - kept.length) / 4;
  const red = fill(id, file, j, kept, full), more = (red.length - kept.length) / 4;
  if (more) { added += more; console.log(`${id}/${file}: ${more} red te'amim added`); }
  if (!gone && !more) continue;
  j.red = red; writeFileSync(jf, JSON.stringify(j)); dropped += gone;
  if (gone) console.log(`${id}/${file}: ${gone} red mark${gone > 1 ? 's' : ''} with no te'am printed there, left out`);
}
console.log(`${pages} pages, ${moved} moved, ${dropped} marks left out, ${added} added.`);
if (odd.length) console.log(`For a person to look at:\n  ${odd.join('\n  ')}`);
