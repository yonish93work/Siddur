// Copies the Torah-reading data of "מן חקנא" (minhagane.com, used with the owner's written permission) into
// data/torah/, so the app can load it from its own site: the list of readings, and for each aliyah the text
// (line by line as in the scroll, with nikud, te'amim and pause marks) and the word timings of every chazan.
// The recordings themselves (3-23 MB each) are not copied: the app plays them from minhagane.com.
//
// Run: node tools/torah/import.mjs ויגש ויחי שמות     (some readings, by name)
//      node tools/torah/import.mjs all                (everything, about 96 readings)
// Readings copied before are kept; "fresh" copies everything again, "retext" only the text (keeping the timings).
// Pages are fetched one at a time, slowly.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = join(ROOT, 'data', 'torah');
const SITE = 'https://minhagane.com';
const wanted = process.argv.slice(2);
const wait = ms => new Promise(r => setTimeout(r, ms));
async function get(url, json = true, tries = 7) {
  await wait(400);
  let res;
  try { res = await fetch(SITE + url, { headers: { 'User-Agent': 'Mozilla/5.0 (siddur app, import)' } }); }
  catch (e) { if (tries > 1) { await wait((8 - tries) * 10000); return get(url, json, tries - 1); } throw e; } // the connection dropped: try again, waiting longer each time (10 s to a minute)
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return json ? res.json() : res.text();
}
const enc = p => p.split('/').map(encodeURIComponent).join('/');

// The text of one aliyah, smaller: lines of [verse label, split?, segments of [word, flags]].
// flags: 1 = a pause (a disjunctive te'am), 2 = a stop where the reader pauses (מעמידים), 4 = maqaf, 8 = paseq
const FLAG = w => (w.stop ? 1 : 0) | (w.last ? 2 : 0) | (w.maqaf ? 4 : 0) | (w.paseq ? 8 : 0);
// a word: its text, or [text, flags] or [text, flags, the te'am of the pause] (shown in red where the reader stops)
const word = w => (FLAG(w) ? (w.last && w.stop ? [w.t, FLAG(w), w.stop] : [w.t, FLAG(w)]) : w.t);
// The Torah portions come line by line as in the scroll; the haftarah (kind "haftara") comes verse by verse, and
// each verse is kept as one line.
const compactText = t => (t.lines
  ? t.lines.map(l => [l.verses?.join(' ') || '', l.split ? 1 : 0, (l.segs ?? []).map(s => s.map(word)), l.short ? 1 : 0]) // short: the last line of a paragraph, not stretched
  : (t.verses ?? []).map(v => [v.v ?? '', 0, [v.words.map(word)]]));
// Word timings: a flat list [start0, end0, start1, end1, ...] in tenths of a second, by word number.
function compactWords(w, count) {
  const out = new Array(count * 2).fill(-1);
  for (const x of w.words) if (x.i < count) { out[x.i * 2] = Math.round(x.start * 10); out[x.i * 2 + 1] = Math.round(x.end * 10); }
  return out;
}

mkdirSync(OUT, { recursive: true });
const list = await get('/api/tikun2');
console.log(`${list.length} readings in the list`);

// One aliyah: its text and the timings of each chazan, saved as <file>.json. A file copied before is kept (unless
// "fresh"); returns what info.json lists for it, or null when the site has no text for it.
async function aliyah(align, n, audio, file, dir, name = '') {
  const out = join(dir, `${file}.json`);
  if (!wanted.includes('fresh') && existsSync(out)) {
    const old = JSON.parse(readFileSync(out, 'utf8'));
    // "retext": fetch the text again and keep the timings (after a change in what is kept of the text)
    if (wanted.includes('retext')) { const t = await get(`${align}${n}.text.json`); if (t) { old.lines = compactText(t); old.haftara = !t.lines; writeFileSync(out, JSON.stringify(old)); } }
    return { timed: Object.keys(old.words), haftara: old.haftara ?? /הפטר/.test(name) }; // (older copies did not say)
  }
  const text = await get(`${align}${n}.text.json`);
  if (!text) return null;
  const words = {};
  for (const c of audio) { const w = await get(`${align}${n}${c}.words.json`); if (w) words[c] = compactWords(w, text.words); }
  writeFileSync(out, JSON.stringify({ lines: compactText(text), count: text.words, words, haftara: !text.lines }));
  return { timed: Object.keys(words), haftara: !text.lines };
}

for (const p of list) {
  if (!wanted.includes('all') && !wanted.includes(p.name)) continue;
  const doc = await get(`/api/tikun2/doc?path=${encodeURIComponent(p.path)}`);
  const dir = join(OUT, String(p.value));
  mkdirSync(dir, { recursive: true });
  // The aliyot as divided by the Baladi custom (בסת"י, files <n>.json)...
  const align = enc(p.path.replace('/data/seferTora/', '/data/seferTora-v2/')) + '_align/';
  const parts = [];
  for (const part of doc.parts ?? []) {
    const n = part.n, audio = doc.files?.[n]?.audio ?? [];
    const a = await aliyah(align, n, audio, n, dir, part.shem);
    if (!a) { console.log(`  ${p.name} ${n}: no text`); continue; }
    parts.push({ n, name: part.shem, credit: part.credit ?? '', audio, ...a });
  }
  // ...and as divided in the Chumash, the Shami custom (files s<n>.json), when the site has it. The haftarah is
  // the same in both.
  const shamiAlign = enc(p.path.replace('/data/seferTora/', '/data/seferTora-shami/')) + '_align/';
  const shami = [];
  for (const [n, f] of Object.entries(doc.shamiFiles ?? {})) {
    const a = await aliyah(shamiAlign, n, f.audio ?? [], `s${n}`, dir);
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
