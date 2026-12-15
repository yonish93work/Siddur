// The Tichlal (נוסח בלדי) as pages, like תפילת שלמה: the prayer pages of the site מן חקנא (minhagane.com, with the
// builder's written permission), which come there in parts (שחרית in 13, מנחה in 6...). The reader reads them as one
// book in the order of the siddur, each page from its own part (joined into one file they would weigh 59 MB, every
// part carrying its own fonts). Reads the parts copied by tools/library (data/library/tfilot/...), and writes:
//   data/tichlal/contents.json    [{ gate, title, page, path }]: where each part starts in the book
//   data/tichlal/crops.json       the printed area of every page ([left, top, right, bottom, left, right, []])
//   data/tichlal/book.json        { parts: [[file, pages, frame]] }: the files, and the common frame of each part's
//                                 pages (parts differ in size: the Megillot are larger), so pages keep one size
// Run: node tools/tichlal/book.mjs   (needs "npm install" in tools/render-check, and tools/library run first)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import * as mupdf from '../render-check/node_modules/mupdf/dist/mupdf.js';

const at = p => new URL(`../../${p}`, import.meta.url);
const index = JSON.parse(readFileSync(at('data/library/index.json'), 'utf8'));
const item = path => index.categories.flatMap(c => c.items).find(i => i.path === `/data/tfilot/${path}`);
const seq = (dir, a, z) => Array.from({ length: z - a + 1 }, (_, k) => `${dir}/${a + k}`);

// The gates of the book, in order, and the parts in each.
export const GATES = [
  ['שחרית', seq('shachrit', 1, 13)],
  ['מנחה', seq('mincha', 1, 6)],
  ['ערבית', seq('arvit', 1, 11)],
  ['מוצאי שבת', seq('motze', 1, 6)],
  ['ראש חודש', seq('roshchodesh', 1, 5)],
  ['חנוכה', ['chanuka/10', 'chanuka/7', 'chanuka/8', ...seq('chanuka', 1, 6)]],
  ['פורים', seq('ester', 1, 14)],
  ['ארבע צומות', seq('arbaa', 1, 4)],
  ['תשעה באב', ['av/0', ...seq('av', 1, 6), 'av/8']],
  ['אשמורות', seq('ashmurot', 1, 32)],
  ['ברכות ותפילות', seq('mikbatz', 1, 8)],
];

// The book: its parts in order, and every page (a mupdf page, with the part it belongs to).
// On the site a part that ends in the middle of a page ends on the top of that page, cut short, and the next part
// starts with the whole page again. The cut copy is left out: the whole page ends the one part and starts the next
// (shared: true in the contents), and is shown once.
let book = null;
export function readBook() {
  if (book) return book;
  const contents = [], parts = [], pages = [];
  for (const [gate, list] of GATES) for (const path of list) {
    const file = at(`data/library/tfilot/${path}.pdf`);
    if (!existsSync(file)) { console.log(`missing: ${path}`); continue; }
    const src = mupdf.Document.openDocument(readFileSync(file), 'application/pdf');
    const first = src.loadPage(0), last = pages.at(-1);
    const shared = gate === contents.at(-1)?.gate && last && isTopOf(last.page, first);
    if (shared) { pages.pop(); parts.at(-1)[1]--; }
    contents.push({ gate, title: item(path)?.name ?? path, page: pages.length + 1, path, ...(shared ? { shared: true } : {}) });
    parts.push([`library/tfilot/${path}.pdf`, src.countPages()]);
    for (let k = 0; k < src.countPages(); k++) pages.push({ page: k ? src.loadPage(k) : first, part: parts.length - 1 });
  }
  return (book = { contents, parts, pages });
}
// Is page a the top of page b, cut short? (nearly all its lines are on b, at the same places)
function isTopOf(a, b) {
  if (a.getBounds()[3] >= b.getBounds()[3] - 2) return false;
  const linesOf = p => { const s = []; p.toStructuredText().walk({ beginLine(bbox) { s.push('' + Math.round(bbox[1])); s.at(-1); }, onChar(c) { s[s.length - 1] += c; } }); return s; };
  const la = linesOf(a), lb = new Set(linesOf(b));
  return la.length > 0 && la.filter(l => lb.has(l)).length >= la.length * 0.9;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').slice(-3).join('/'));
if (isMain) {
  const { contents, parts, pages } = readBook();
  writeFileSync(at('data/tichlal/contents.json'), '[\n' + contents.map(c => JSON.stringify(c)).join(',\n') + '\n]\n');

  // The printed area of each page, from a drawing of it with a small border.
  const SCALE = 1.5, PAD = 4, crops = [];
  for (const { page } of pages) {
    const [, , pw, ph] = page.getBounds();
    const pix = page.toPixmap(mupdf.Matrix.scale(SCALE, SCALE), mupdf.ColorSpace.DeviceGray, false, true);
    const w = pix.getWidth(), h = pix.getHeight(), stride = pix.getStride(), px = pix.getPixels();
    let l = w, t = h, r = 0, b = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * stride + x] < 235) {
      if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y;
    }
    if (r < l) { crops.push([0, 0, Math.round(pw), Math.round(ph), 0, Math.round(pw), []]); continue; }
    const L = Math.max(0, Math.floor(l / SCALE - PAD)), R = Math.min(Math.round(pw), Math.ceil((r + 1) / SCALE + PAD));
    crops.push([L, Math.max(0, Math.floor(t / SCALE - PAD)), R, Math.min(Math.round(ph), Math.ceil((b + 1) / SCALE + PAD)), L, R, []]);
  }
  writeFileSync(at('data/tichlal/crops.json'), '[\n' + crops.map(b => JSON.stringify(b)).join(',\n') + '\n]\n');

  // The frame of each part: the extent of the print on all pages of the same width (most parts are 433 points wide,
  // so they all get one frame and keep one size; the Megillot and the Ashmorot are set larger).
  const width = n => Math.round(pages[n].page.getBounds()[2]);
  const frames = new Map();
  crops.forEach((c, n) => {
    const f = frames.get(width(n)) ?? [Infinity, Infinity, 0, 0];
    frames.set(width(n), [Math.min(f[0], c[0]), Math.min(f[1], c[1]), Math.max(f[2], c[2]), Math.max(f[3], c[3])]);
  });
  parts.forEach((p, k) => p.push(frames.get(width(pages.findIndex(x => x.part === k)))));
  writeFileSync(at('data/tichlal/book.json'), '{"parts":[\n' + parts.map(p => JSON.stringify(p)).join(',\n') + '\n]}\n');
  console.log(`${pages.length} pages in ${contents.length} parts`);
}
