// One box for each word of a Torah reading (data/torah/<id>/<aliyah>.json: "box" and "pos"). The site's list of boxes
// is taken from the page, and on about 80 readings it has more pieces than words (a verse note, a star, a word in two
// parts) or fewer. There the grey stops and the word being read stood one word off from that place on. Here each word
// is put with its own box: by the width of its letters, the red te'am inside it, and the grey stops, which the site
// gives by word. Checked on the 909 readings where words and boxes agree: no word changes.
// The times of the recordings (which word is read when) are numbered by the site's boxes too, so on these readings they
// are numbered again by word. Times made for an older division of the aliyot are taken again from the site.
// Run after each import, before align.mjs:   node tools/torah/words.mjs      or:   node tools/torah/words.mjs 722 735
// It changes only readings whose boxes and words differ in number (the boxes: only when not yet done); when boxes
// change, align.mjs is then to be run on them.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/torah', import.meta.url));
const only = process.argv.slice(2);
const OWN_TIMES = ['511'];
// the width of each letter on the page, in points, and (last) what each word has besides
const LETTERS = 'אבגדהוזחטיךכלםמןנסעףפץצקרשת־';
const WIDTHS = [6.14,5.8,3.98,5.63,6.04,3.13,3.3,5.97,6.41,3.13,5.68,5.51,5.88,5.94,6.36,3.12,4.08,6.02,5.67,5.31,5.49,5.76,5.68,5.81,5.48,7.36,7.05,0.01,2.57];
const ALONE = { '103/4': { x: 2.3, y: .45, w: 9.2, h: 3.99 }, '103/5': { x: 71.2, y: 97.03, w: 19.9, h: 4.65 } };
const widthOf = t => [...t].reduce((a, c) => a + (WIDTHS[LETTERS.indexOf(c)] ?? 0), WIDTHS.at(-1));

async function site(id, file, kind, chazan = '') {
  const info = JSON.parse(readFileSync(join(DATA, id, 'info.json'), 'utf8')), shami = file.startsWith('s');
  const folder = info.audio.replace('/data/seferTora/', shami ? '/data/seferTora-shami/' : '/data/seferTora-v2/').split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`https://minhagane.com${folder}_align/${file.replace(/^s/, '')}${chazan}.${kind}.json`, { headers: { 'User-Agent': 'Mozilla/5.0 (siddur app, import)' } });
  if (!res.ok) throw new Error(`${id}/${file} ${kind}: HTTP ${res.status}`);
  return res.json();
}
async function load(id, file) {
  const [t, b, s] = [await site(id, file, 'text'), await site(id, file, 'boxes'), await site(id, file, 'stops')];
  return { w: t.lines.flatMap(l => (l.segs ?? []).flat()), b: b.boxes, marks: s.marks ?? [], last: s.last ?? [], W: b.pages[0].w, H: b.pages[0].h };
}
const join2 = bs => { const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y)); return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y }; };
const onStop = (d, u, r) => Math.abs(u.x + u.w / 2 - r.x - r.w / 2) < 1.5 && Math.abs(u.y - r.y) / 100 * d.H < 4;
const greyOff = (d, boxes) => d.last.filter(r => !boxes[r.i] || !onStop(d, boxes[r.i], r)).length;

// the box of each word (null: none), both in reading order
function match(d) {
  const { w, b } = d, n = w.length, m = b.length, last = new Map(d.last.map(r => [r.i, r]));
  const marked = b.map(u => d.marks.some(k => { const x = k.x + k.w / 2, y = k.y + k.h / 2; return x > u.x - .5 && x < u.x + u.w + .5 && y > u.y - .3 && y < u.y + u.h + .3; }));
  const useMarks = d.marks.length === w.filter(x => x.stop).length, P = w.map(x => widthOf(x.t));
  const sameRow = (p, q) => Math.abs(p.y - q.y) / 100 * d.H < 4, gap = (p, q) => Math.abs(p.x - q.x - q.w) / 100 * d.W;
  const cost = (i, u, mark) => Math.min(25, Math.abs(u.w / 100 * d.W - P[i])) + (useMarks && mark !== !!w[i].stop ? 8 : 0) + (last.has(i) && !onStop(d, u, last.get(i)) ? 15 : 0);
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(1e9)), from = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  D[0][0] = 0;
  for (let i = 0; i <= n; i++) for (let j = Math.max(0, i - 60); j <= Math.min(m, i + 60); j++) {
    const v = D[i][j]; if (v > 1e8) continue;
    const put = (a, c, x, f) => { if (x < D[a][c]) { D[a][c] = x; from[a][c] = f; } };
    if (i < n && j < m) put(i + 1, j + 1, v + cost(i, b[j], marked[j]), 1);
    if (i < n && j + 1 < m && sameRow(b[j], b[j + 1]) && gap(b[j], b[j + 1]) < 2.5) put(i + 1, j + 2, v + 10 + cost(i, join2([b[j], b[j + 1]]), marked[j] || marked[j + 1]), 2);
    if (i < n) put(i + 1, j, v + 40, 3);                              // a word without a box
    if (j < m) put(i, j + 1, v + (i === 0 || i === n ? 1 : 8), 4);    // a piece that is no word
  }
  const out = Array(n).fill(null), took = Array.from({ length: n }, () => []);
  for (let i = n, j = m; i || j;) { const f = from[i][j]; if (f === 1) { out[--i] = b[--j]; took[i] = [j]; } else if (f === 2) { out[--i] = join2([b[j - 2], b[j - 1]]); j -= 2; took[i] = [j, j + 1]; } else if (f === 3) i--; else j--; }
  // a stop the site marks over both parts of a word
  for (const r of d.last) { const x = w[r.i]; if (x.b?.length === 2 && !(out[r.i] && onStop(d, out[r.i], r))) { const u = join2(x.b.map(k => b[k])); if (onStop(d, u, r)) { out[r.i] = u; took[r.i] = x.b; } } }
  return { boxes: out, took };
}
// the straight line that takes the values a to the values b
const line = (a, b) => { const n = a.length, p = a.reduce((x, y) => x + y) / n, q = b.reduce((x, y) => x + y) / n, k = a.reduce((s, x, i) => s + (x - p) * (b[i] - q), 0) / a.reduce((s, x) => s + (x - p) ** 2, 0); return { k, at: x => k * x + q - k * p }; };

const todo = [], r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;
for (const id of readdirSync(DATA).filter(n => /^\d+$/.test(n) && (!only.length || only.includes(n)))) for (const f of readdirSync(join(DATA, id)).filter(f => /^s?\d+\.json$/.test(f))) {
  const file = f.slice(0, -5), jf = join(DATA, id, `${file}.json`), j = JSON.parse(readFileSync(jf, 'utf8'));
  const count = j.lines.flatMap(l => l[2].flat()).length, stale = Object.values(j.words ?? {}).some(t => t.length !== count * 2);
  if (!j.box && !stale) continue;
  if (j.box && !stale && (await site(id, file, 'boxes')).boxes.length === count) continue;
  const d = j.box ? await load(id, file) : null, m = d ? match(d) : { took: Array.from({ length: count }, (_, i) => [i]) };
  if (OWN_TIMES.includes(id)) ; // their times are made here: times.mjs
  else {
    const wordOf = new Map(m.took.flatMap((q, i) => q.map(k => [k, i]))), words = {};
    const info = JSON.parse(readFileSync(join(DATA, id, 'info.json'), 'utf8'));
    const list = file.startsWith('s') ? info.shami : info.parts, part = list?.find(p => p.n === file.replace(/^s/, ''));
    for (const c of new Set([...info.chazan.map(c => c.code), ...Object.keys(j.words ?? {}), ...(part?.audio ?? [])])) {
      const t = await site(id, file, 'words', c).catch(() => null);
      if (!t) continue;
      const out = new Array(count * 2).fill(-1);
      for (const x of t.words) { const i = wordOf.get(x.i); if (i === undefined) continue; const a = Math.round(x.start * 10), b = Math.round(x.end * 10); if (out[i * 2] < 0) out[i * 2] = a; out[i * 2 + 1] = Math.max(out[i * 2 + 1], b); }
      words[c] = out;
    }
    if (JSON.stringify(words) !== JSON.stringify(j.words)) {
      j.words = words; writeFileSync(jf, JSON.stringify(j));
      if (part) { part.timed = Object.keys(words); writeFileSync(join(DATA, id, 'info.json'), JSON.stringify(info)); }
      console.log(`${id}/${file}: the times of ${Object.keys(words).length} recordings by word`);
    }
  }
  if (!j.box || j.box.length / 4 === count) continue;
  let boxes = m.boxes, none = boxes.filter(u => !u).length;
  if (none) { // the same aliyah in the other division, at another scale, has them all
    const other = file.startsWith('s') ? file.slice(1) : `s${file}`, o = await load(id, other).catch(() => null);
    if (o && o.b.length === o.w.length && o.w.map(x => x.t).join() === d.w.map(x => x.t).join() && o.marks.length === d.marks.length) {
      const X = line(o.marks.map(k => k.x), d.marks.map(k => k.x)), Y = line(o.marks.map(k => k.y), d.marks.map(k => k.y));
      boxes = o.b.map(u => ({ x: X.at(u.x), y: Y.at(u.y), w: X.k * u.w, h: Y.k * u.h })); none = 0;
    }
  }
  // a word alone on its line, which the site has no box for: measured on the page
  const alone = ALONE[`${id}/${file}`];
  if (none === 1 && alone) { boxes[boxes.findIndex(u => !u)] = alone; none = 0; }
  if (none) { console.log(`${id}/${file}: ${none} words without a box, left as it was`); continue; }
  j.box = boxes.flatMap(u => [u.x, u.y, u.w, u.h].map(r3)); j.pos = boxes.flatMap(u => [r2(u.x), r2(u.w)]);
  j.red = d.marks.flatMap(k => [k.x, k.y, k.w, k.h].map(r3));
  delete j.shift; delete j.site; // the site's own places again: align.mjs puts them on the page
  writeFileSync(jf, JSON.stringify(j));
  const off = greyOff(d, boxes);
  console.log(`${id}/${file}: ${d.b.length} boxes for ${d.w.length} words${off ? `, ${off} of ${d.last.length} grey stops not as on the site` : ''}`);
  if (!todo.includes(id)) todo.push(id);
}
console.log(todo.length ? `Now: node tools/torah/align.mjs ${todo.join(' ')}` : 'Every word has its box.');

// ---- are the times right? Words that one chazan draws out, the others draw out too; where the rhythm of a recording
// agrees with none of the others, its times are wrong (the recording reads other words, or also the targum) and they are
// left out: no marker rather than a wrong one. First whole recordings, then stretches of about 24 words.
// Checked by the sound on 100 recordings: every one under 0.6 was wrong, every one above 0.86 right.
const WHOLE = .6, PART = .4, SPAN = 24;
const OTHER_TUNE = ['204/4 a', '204/s4 a', '205/6 a', '205/7 a', '205/s6 a', '205/s7 a']; // the Song of the Sea and the Commandments: checked by the sound, right
const agree = (a, b, from = 0, to = a.length) => {
  const P = []; for (let i = from; i < to; i++) if (a[i] !== null && b[i] !== null) P.push([a[i], b[i]]);
  if (P.length < 12) return null;
  const mx = P.reduce((s, p) => s + p[0], 0) / P.length, my = P.reduce((s, p) => s + p[1], 0) / P.length;
  let x = 0, y = 0, z = 0; for (const [p, q] of P) { x += (p - mx) * (q - my); y += (p - mx) ** 2; z += (q - my) ** 2; }
  return x / Math.sqrt(y * z);
};
for (const id of readdirSync(DATA).filter(d => /^\d+$/.test(d) && !OWN_TIMES.includes(d) && (!only.length || only.includes(d)))) {
  const infoFile = join(DATA, id, 'info.json'), info = JSON.parse(readFileSync(infoFile, 'utf8')); let changed = false;
  for (const file of readdirSync(join(DATA, id)).filter(f => /^s?\d+\.json$/.test(f)).map(f => f.slice(0, -5))) {
    const jf = join(DATA, id, `${file}.json`), j = JSON.parse(readFileSync(jf, 'utf8')), all = Object.keys(j.words ?? {}); if (all.length < 3) continue; // with two, no telling which one is wrong
    // how long each word is held, to the start of the next
    const hold = c => { const t = j.words[c]; return Array.from({ length: t.length / 2 - 1 }, (_, i) => (t[i * 2] >= 0 && t[i * 2 + 2] >= 0 ? Math.log(Math.min(80, Math.max(2, t[i * 2 + 2] - t[i * 2]))) : null)); };
    const H = Object.fromEntries(all.map(c => [c, hold(c)]));
    const best = (c, among, ...range) => Math.max(...among.filter(r => r !== c).map(r => agree(H[c], H[r], ...range) ?? -2));
    const bad = all.filter(c => { const b = best(c, all); return b > -2 && b < WHOLE; }), good = all.filter(c => !bad.includes(c));
    for (const c of bad) { delete j.words[c]; console.log(`${id}/${file} ${c || '-'}: the times are wrong, left out`); }
    const parts = [];
    for (const c of good) {
      if (OTHER_TUNE.includes(`${id}/${file} ${c}`)) continue;
      const n = H[c].length, off = new Set();
      for (let s = 0; s + SPAN <= n; s += 4) { const b = best(c, good, s, s + SPAN); if (b > -2 && b < PART) for (let i = s; i < s + SPAN; i++) off.add(i); }
      if (off.size) parts.push([c, off]);
    }
    for (const [c, off] of parts) { for (const i of off) j.words[c][i * 2] = j.words[c][i * 2 + 1] = -1; console.log(`${id}/${file} ${c || '-'}: words ${Math.min(...off)}-${Math.max(...off)} left without times`); }
    if (!bad.length && !parts.length) continue;
    writeFileSync(jf, JSON.stringify(j)); changed = true;
    const p = (file.startsWith('s') ? info.shami : info.parts)?.find(p => p.n === file.replace(/^s/, '')); if (p) p.timed = Object.keys(j.words);
  }
  if (changed) writeFileSync(infoFile, JSON.stringify(info));
}
