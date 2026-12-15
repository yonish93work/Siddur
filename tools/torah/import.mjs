// Copies the Torah-reading data of "מן חקנא" (minhagane.com, used with the owner's written permission) into
// data/torah/, so the app can load it from its own site: the list of readings, and for each aliyah
//   - the text, line by line as in the scroll, with nikud, te'amim, the te'am of every pause, chapters and verses;
//   - the place of every word on their tikkun page (so the app sets each word where the tikkun has it);
//   - the marks printed on the page besides the words: "(שני)" and the like, and notes such as "ג'ד'ו";
//   - the word timings of every chazan.
// The recordings themselves (3-23 MB each) are not copied: the app plays them from minhagane.com.
//
// Run: node tools/torah/import.mjs ויגש ויחי שמות     (some readings, by name)
//      node tools/torah/import.mjs all                (everything, about 96 readings)
// Readings copied before are kept; "fresh" copies everything again, "retext" the text, the page layout and the timings
// (the site divides readings anew now and then, and old timings would then run too fast or too slow).
// The timings of וזאת הברכה are made here (times.mjs) and always kept. "pdf" also copies the tikkun page itself (<aliyah>.pdf, the two-column page, about 165 KB),
// which the app shows as it is, painting on it the red te'amim, the grey stops and the word being read.
// Pages are fetched one at a time, slowly.
// Every copied aliyah is checked word by word against the site's text before it is saved (see check()).
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = join(ROOT, 'data', 'torah');
const SITE = 'https://minhagane.com';
const wanted = process.argv.slice(2);
const mupdf = await import(pathToFileURL(join(ROOT, 'tools', 'render-check', 'node_modules', 'mupdf', 'dist', 'mupdf.js')).href);
const wait = ms => new Promise(r => setTimeout(r, ms));
async function get(url, kind = 'json', tries = 7) {
  await wait(400);
  let res;
  try { res = await fetch(SITE + url, { headers: { 'User-Agent': 'Mozilla/5.0 (siddur app, import)' } }); }
  catch (e) { if (tries > 1) { await wait((8 - tries) * 10000); return get(url, kind, tries - 1); } throw e; } // the connection dropped: try again, waiting longer each time
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return kind === 'json' ? res.json() : kind === 'bytes' ? new Uint8Array(await res.arrayBuffer()) : res.text();
}
const enc = p => p.split('/').map(encodeURIComponent).join('/');

// ---- the text
// A word: its text, or [text, flags] or [text, flags, the te'am of its pause].
// flags: 1 = a pause (a te'am מעמיד, shown in red), 2 = the main stop before the end of the verse (grey marker),
// 4 = maqaf (joined to the next word), 8 = paseq
const FLAG = w => (w.stop ? 1 : 0) | (w.last ? 2 : 0) | (w.maqaf ? 4 : 0) | (w.paseq ? 8 : 0);
const word = w => (FLAG(w) ? (w.stop ? [w.t, FLAG(w), w.stop] : [w.t, FLAG(w)]) : w.t);
// The Torah portions come line by line as in the scroll: [verse labels, split?, segments, short?, chapter].
// The haftarah (kind "haftara") comes verse by verse, and each verse is kept as one line.
const compactText = t => (t.lines
  ? t.lines.map(l => [l.verses?.join(' ') || '', l.split ? 1 : 0, (l.segs ?? []).map(s => s.map(word)), l.short ? 1 : 0, l.chapter ?? ''])
  : (t.verses ?? []).map(v => [v.v ?? '', 0, [v.words.map(word)], 0, '']));

// The check: the words read back from what is saved must be the site's words, letter by letter and mark by mark,
// in the same order, with the same pauses, verses and chapters. Anything else stops the copy.
function check(t, lines, where) {
  const src = t.lines ? t.lines.flatMap(l => (l.segs ?? []).flat()) : (t.verses ?? []).flatMap(v => v.words);
  const got = lines.flatMap(l => l[2].flat()).map(w => (Array.isArray(w) ? w : [w, 0]));
  if (src.length !== got.length) throw new Error(`${where}: ${src.length} words on the site, ${got.length} saved`);
  src.forEach((w, k) => {
    const [tt, f = 0, stop] = got[k];
    if (w.t !== tt || FLAG(w) !== f || (w.stop ?? undefined) !== stop) throw new Error(`${where}: word ${k} differs: ${w.t} / ${tt}`);
  });
  if (t.lines) t.lines.forEach((l, k) => {
    if ((l.verses?.join(' ') || '') !== lines[k][0] || (l.chapter ?? '') !== lines[k][4]) throw new Error(`${where}: line ${k}: verses or chapter differ`);
  });
}

// ---- the page: where each word sits on the tikkun page (in % of the page), and the marks printed besides the words
const HEB = { '`': 'א', a: 'ב', b: 'ג', c: 'ד', d: 'ה', e: 'ו', f: 'ז', g: 'ח', h: 'ט', i: 'י', j: 'ך', k: 'כ', l: 'ל', m: 'ם', n: 'מ', o: 'ן', p: 'נ', q: 'ס', r: 'ע', s: 'ף', t: 'פ', u: 'ץ', v: 'צ', w: 'ק', x: 'ר', y: 'ש', z: 'ת' };
// The page stores Hebrew in an old font encoding, each run written backwards: decode, turn around, mirror brackets.
const decode = s => [...s].map(c => HEB[c] ?? c).reverse().join('').replace(/[()]/g, c => (c === '(' ? ')' : '('));
const ORNAMENT = { P: '❧', p: '☙' };
async function page(folder, n, t) {
  if (!t.lines) return {};
  const boxes = await get(`${folder}_align/${n}.boxes.json`);
  if (!boxes?.boxes?.length) return {};
  const pos = boxes.boxes.flatMap(b => [Math.round(b.x * 100) / 100, Math.round(b.w * 100) / 100]);
  // the full box of each word [x, y, w, h] in % of the reading page, and the size of that page in points
  const box = boxes.boxes.flatMap(b => [b.x, b.y, b.w, b.h].map(v => Math.round(v * 1000) / 1000));
  const size = boxes.pages?.[0] ? [boxes.pages[0].w, boxes.pages[0].h] : null;
  // the red te'amim: the site's rectangles around each te'am מעמיד, in % of the reading page
  const stops = await get(`${folder}_align/${n}.stops.json`);
  const red = (stops?.marks ?? []).flatMap(m => [m.x, m.y, m.w, m.h].map(v => Math.round(v * 1000) / 1000));
  // the marks: text on the page that is not one of the words, has letters, and is not a verse or chapter number
  // in the margin (those come with the text)
  const notes = [], margin = [], stars = [];
  const bytes = await get(`${folder}${n}r.pdf`, 'bytes');
  if (bytes) {
    const doc = mupdf.Document.openDocument(bytes, 'application/pdf');
    const pg = doc.loadPage(0), [, , W, H] = pg.getBounds();
    const words = boxes.boxes.map(b => ({ x0: b.x / 100 * W, x1: (b.x + b.w) / 100 * W, y0: b.y / 100 * H, y1: (b.y + b.h) / 100 * H }));
    const right = Math.max(...words.map(w => w.x1));
    // the line of each word, from the text, to give each mark the line it stands on
    const lineOf = []; let i = 0;
    t.lines.forEach((l, k) => (l.segs ?? []).flat().forEach(() => { lineOf[i++] = k; }));
    const lineY = t.lines.map((l, k) => { const ys = words.filter((w, j) => lineOf[j] === k).map(w => (w.y0 + w.y1) / 2); return ys.length ? ys.reduce((a, b) => a + b) / ys.length : null; });
    const runs = [];
    pg.toStructuredText().walk({ onChar(c, o, font, size, q) {
      const big = size;
      const x0 = Math.min(q[0], q[4]), x1 = Math.max(q[2], q[6]), y = (q[1] + q[7]) / 2, x = (x0 + x1) / 2;
      if (words.some(w => x >= w.x0 - .5 && x <= w.x1 + .5 && y >= w.y0 - 2 && y <= w.y1 + 2)) return;
      const ch = /Ornament/i.test(font.getName()) ? (ORNAMENT[c] ?? '') : c;
      const last = runs.at(-1);
      if (last && Math.abs(last.y - y) < 4 && x0 <= last.x1 + 3 && x1 >= last.x0 - 3 && Math.abs(last.size - big) < 2) { last.t += ch; last.x0 = Math.min(last.x0, x0); last.x1 = Math.max(last.x1, x1); }
      else runs.push({ x0, x1, y, t: ch, size: big });
    } });
    const near = y => { let k = 0; lineY.forEach((ly, j) => { if (ly !== null && Math.abs(ly - y) < Math.abs((lineY[k] ?? 1e9) - y)) k = j; }); return k; };
    // The stars ★ of the Monday and Thursday aliyot (ראשון, שני, שלישי): a small glyph of the page's font ("å",
    // and "ä" next to a Chumash aliyah mark), among the words.
    for (const r of runs) {
      // [line, centre in %, kind]: kind 0 = ☆ ("å", a weekday aliyah), 1 = ★ ("ä", by a Chumash aliyah mark)
      if (/^[åä]$/.test(r.t.trim()) && r.size < 9.5 && r.x0 < right - 1) stars.push([near(r.y), Math.round((r.x0 + r.x1) / 2 / W * 10000) / 100, r.t.trim() === 'ä' ? 1 : 0]);
    }
    for (const r of runs) {
      const text = decode(r.t).trim();
      if (!/[א-ת]/.test(text)) continue; // spaces and punctuation that belong to the words
      if (r.x0 >= right - 1) {
        // the margin: the verse numbers (small) and the chapter (large), as printed
        const k = near(r.y);
        margin[k] ??= ['', ''];
        if (r.size >= 9) margin[k][1] = text; else margin[k][0] = text;
        continue;
      }
      // a mark among the words: "(שני)", or a note with gereshayim or ornaments ("❧ג'ד'ו'☙"). Words of the next or
      // the previous aliyah, printed on the same line for context, are not marks (they carry nikud).
      if (!/^[❧☙\s]*[א-ת'׳"״()\s]+[❧☙\s]*$/.test(text) || !/[()'׳❧☙]/.test(text)) continue;
      notes.push([near(r.y), Math.round(r.x0 / W * 10000) / 100, Math.round((r.x1 - r.x0) / W * 10000) / 100, text]);
    }
    doc.destroy?.();
  }
  // A large chapter number may stand a little above its line: it belongs with verse א.
  margin.forEach((m, k) => { if (m?.[1] && m[0] !== 'א' && margin[k + 1]?.[0] === 'א') { margin[k + 1][1] = m[1]; m[1] = ''; if (!m[0]) margin[k] = null; } });
  // margin: by line, [verse, chapter] as printed on the page (the text file of the site has some verses wrong)
  return { pos, box, size, red, notes, stars, margin: margin.map(m => m ?? null) };
}

// Word timings: a flat list [start0, end0, start1, end1, ...] in tenths of a second, by word number.
function compactWords(w, count) {
  const out = new Array(count * 2).fill(-1);
  for (const x of w.words) if (x.i < count) { out[x.i * 2] = Math.round(x.start * 10); out[x.i * 2 + 1] = Math.round(x.end * 10); }
  return out;
}

mkdirSync(OUT, { recursive: true });
const list = await get('/api/tikun2');
// The site gives the number 720 to two readings, שבת חול המועד סוכות and שמחת תורה; here each has its own folder.
for (const p of list) if (p.name === 'סוכות שבת ח.מ') p.value = 719;
if (new Set(list.map(p => p.value)).size !== list.length) throw new Error('two readings with one number: ' + list.filter(p => list.some(q => q !== p && q.value === p.value)).map(p => `${p.value} ${p.name}`).join(', '));
console.log(`${list.length} readings in the list`);

// One aliyah: saved as <file>.json. A file copied before is kept (unless "fresh"; with "retext" its text and page
// and its timings are copied again). Returns what info.json lists for it, or null when the site has no text.
async function aliyah(folder, n, audio, file, dir, name = '') {
  const out = join(dir, `${file}.json`);
  const where = `${dir.split(/[\\/]/).pop()}/${file}`;
  const old = !wanted.includes('fresh') && existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null;
  if (old && !wanted.includes('retext')) return { timed: Object.keys(old.words), haftara: old.haftara ?? /הפטר/.test(name) };
  const text = await get(`${folder}_align/${n}.text.json`);
  if (!text) return old ? { timed: Object.keys(old.words), haftara: !!old.haftara } : null;
  const lines = compactText(text);
  check(text, lines, where);
  const own = old?.clips; // timings and pieces of recordings made by times.mjs
  let words = own ? old.words : null;
  if (!words) { words = {}; for (const c of audio) { const w = await get(`${folder}_align/${n}${c}.words.json`); if (w) words[c] = compactWords(w, text.words); } }
  writeFileSync(out, JSON.stringify({ lines, count: text.words, words, haftara: !text.lines, ...(await page(folder, n, text)), ...(own ? { clips: own } : {}) }));
  // the tikkun page itself (the two columns: the reading, and the text as in the scroll)
  if (wanted.includes('pdf') && text.lines) { const pdf = await get(`${folder}${n}.pdf`, 'bytes'); if (pdf) writeFileSync(join(dir, `${file}.pdf`), pdf); }
  return { timed: Object.keys(words), haftara: !text.lines };
}

for (const p of list) {
  if (!wanted.includes('all') && !wanted.includes(p.name)) continue;
  const doc = await get(`/api/tikun2/doc?path=${encodeURIComponent(p.path)}`);
  const dir = join(OUT, String(p.value));
  mkdirSync(dir, { recursive: true });
  // The aliyot as divided by the Baladi custom (בסת"י, files <n>.json)...
  const folder = enc(p.path.replace('/data/seferTora/', '/data/seferTora-v2/'));
  const parts = [];
  for (const part of doc.parts ?? []) {
    const n = part.n, audio = doc.files?.[n]?.audio ?? [];
    const a = await aliyah(folder, n, audio, n, dir, part.shem);
    if (!a) { console.log(`  ${p.name} ${n}: no text`); continue; }
    parts.push({ n, name: part.shem, credit: part.credit ?? '', audio, ...a });
  }
  // ...and as divided in the Chumash, the Shami custom (files s<n>.json), when the site has it. The haftarah is
  // the same in both.
  const shamiFolder = enc(p.path.replace('/data/seferTora/', '/data/seferTora-shami/'));
  const shami = [];
  for (const [n, f] of Object.entries(doc.shamiFiles ?? {})) {
    const a = await aliyah(shamiFolder, n, f.audio ?? [], `s${n}`, dir);
    if (a) shami.push({ n, audio: f.audio ?? [], ...a });
  }
  // Credits exactly as the site shows them: the full line, and the short one under the player.
  const chazan = (doc.chazan ?? []).map(c => ({ code: c.value, name: c.shem, credit: c.chazan, short: c.chazanMobile }));
  writeFileSync(join(dir, 'info.json'), JSON.stringify({ id: p.value, name: p.name, title: doc.nameParasha, sefer: p.sefer, audio: `${p.path}`, chazan, parts, shami }));
  console.log(`${p.name}: ${parts.length} aliyot (בסת"י), ${shami.length} (חומש), chazanim ${chazan.map(c => c.name).join(', ')}`);
}

// The list of readings, each marked ready when its files are here.
writeFileSync(join(OUT, 'index.json'), JSON.stringify(list.map(p => ({ id: p.value, name: p.name, sefer: p.sefer, ready: existsSync(join(OUT, String(p.value), 'info.json')) }))));
console.log('written data/torah/index.json');
