// The targum in "תורת אמת" (the source of חק לישראל) has thousands of words stuck together, where a space was lost:
// "עָלַירָחֵל", "בְּעוֹדכְּרוּבָא", "בֵּיתלָחֶם" (the owner found it, 2026-12-22). Only the targum; the verses, the
// Mishnah and the rest are fine. Here the spaces are put back, and nothing else in our text is changed (its vowels
// stay its own). For each word of the targum, by letters only (without vowels):
// 1. The verse is found in the targum as printed in Sefaria (Onkelos, Targum Jonathan on the Prophets, the targum of
//    Psalms and Proverbs). The letters of the two are lined up one by one, and a space is put where Sefaria has one
//    between two letters that are the same in both. This is how almost all the spaces come back.
// 2. In a verse not found there, a word that is not a word of Sefaria (nor stands alone in our targum twice or more) is split where it
//    is two or three words that stand side by side in Sefaria (each found there twice at least).
// 3. Else a final letter (ם ן ך ף ץ) in the middle of the word ends a word.
// Sefaria's texts only show where words end; they are kept in the computer's temp folder, not in the app.
// The order: loadTargum(), learnTargum(html) on every part of the book, then fixTargum(html) on every part.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const SOURCES = [
  ...['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy'].map(b => `Onkelos_${b}`),
  ...['Joshua', 'Judges', 'I_Samuel', 'II_Samuel', 'I_Kings', 'II_Kings', 'Isaiah', 'Jeremiah', 'Ezekiel', 'Hosea', 'Joel', 'Amos',
    'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah', 'Haggai', 'Zechariah', 'Malachi'].map(b => `Targum_Jonathan_on_${b}`),
  'Aramaic_Targum_to_Psalms', 'Aramaic_Targum_to_Proverbs',
];
const CACHE = join(tmpdir(), 'chok-sefaria');
const letters = w => w.replace(/[^א-ת]/g, '');
const words = s => s.split(/[\s\u05BE־-]+/).map(letters).filter(Boolean);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// One text from Sefaria; when it is busy (too many requests), wait and try again.
async function text(ref) {
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(`https://www.sefaria.org/api/v3/texts/${ref}`);
    if (r.status === 404 || r.status === 400) return null;
    const j = r.ok && /json/.test(r.headers.get('content-type')) ? await r.json() : null;
    if (j) return j.versions?.find(x => x.language === 'he')?.text ?? j.versions?.[0]?.text ?? null;
    await sleep(4000 * (tries + 1));
  }
  return null;
}
// A whole book; a big book (Isaiah, Jeremiah...) chapter by chapter, as Sefaria does not send it at once.
async function book(name) {
  const all = await text(name).catch(() => null);
  if (all?.length) return all;
  const chapters = [];
  for (let c = 1; ; c++) { const t = await text(`${name}.${c}`); if (!t?.length) break; chapters.push(t); await sleep(250); }
  if (!chapters.length) console.warn(`Sefaria: no text for ${name}`);
  return chapters;
}

const vocab = new Map(), pairs = new Set(); // Sefaria: how often each word, and which words stand side by side
const verses = [], grams = new Map(); // Sefaria's verses: { s: letters, starts: where its words begin }, by 8 letters
export async function loadTargum() {
  mkdirSync(CACHE, { recursive: true });
  for (const name of SOURCES) {
    const file = join(CACHE, `${name}.json`);
    if (!existsSync(file)) { const b = await book(name); if (b.length) writeFileSync(file, JSON.stringify(b)); }
    if (!existsSync(file)) continue;
    for (const verse of JSON.parse(readFileSync(file, 'utf8')).flat(3)) {
      if (typeof verse !== 'string') continue;
      const ws = words(verse.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' '));
      ws.forEach((w, i) => { vocab.set(w, (vocab.get(w) ?? 0) + 1); if (i) pairs.add(`${ws[i - 1]} ${w}`); });
      // where Sefaria's words begin: by spaces only (a maqaf joins two words into one, as in our text)
      const starts = new Set(); let at = 0;
      for (const w of verse.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').split(/\s+/).map(letters).filter(Boolean)) { starts.add(at); at += w.length; }
      const v = verses.push({ s: ws.join(''), starts }) - 1;
      for (let i = 0; i + 8 <= verses[v].s.length; i++) { const g = verses[v].s.slice(i, i + 8); const l = grams.get(g); if (!l) grams.set(g, [v]); else if (l.length < 40 && l.at(-1) !== v) l.push(v); }
    }
  }
}

const own = new Map(); // our own targum: how often each word stands alone
export function learnTargum(html) {
  for (const m of html.matchAll(/<span class="tg">([^<]*)<\/span>/g)) for (const w of words(m[1])) own.set(w, (own.get(w) ?? 0) + 1);
}
const often = w => (vocab.get(w) ?? 0) >= 2;
const ours = w => (own.get(w) ?? 0) >= 2;

// 2: the fewest pieces, each a word of Sefaria, side by side there. Gives the letter counts to cut after.
function sideBySide(c) {
  for (let n = 2; n <= 3; n++) {
    const find = (rest, prev, acc) => {
      if (acc.length === n - 1) return often(rest) && pairs.has(`${prev} ${rest}`) ? acc : null;
      for (let k = 2; k <= rest.length - 2; k++) {
        const a = rest.slice(0, k);
        if (!often(a) || (prev && !pairs.has(`${prev} ${a}`))) continue;
        const r = find(rest.slice(k), a, [...acc, k]);
        if (r) return r;
      }
      return null;
    };
    const r = find(c, '', []);
    if (r) { let at = 0; return r.map(k => (at += k)); }
  }
  return null;
}
// 1: the verse of Sefaria with the most 8 letters in common with ours (4 in 10 at least).
function verseOf(t) {
  const hits = new Map();
  for (let i = 0; i + 8 <= t.length; i++) for (const v of grams.get(t.slice(i, i + 8)) ?? []) hits.set(v, (hits.get(v) ?? 0) + 1);
  let best = -1, most = 0;
  for (const [v, n] of hits) if (n > most) { most = n; best = v; }
  return best >= 0 && most >= (t.length - 7) * 0.4 ? verses[best] : null;
}
// Line up two strings of letters (the longest common subsequence); gives for each letter of a its place in b, or -1.
function lineUp(a, b) {
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const map = new Int32Array(n).fill(-1);
  for (let i = 0, j = 0; i < n && j < m;) { if (a[i] === b[j]) { map[i++] = j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return map;
}
// The letter counts (in the word's own letters) after which Sefaria ends a word inside one of our words.
function fromVerse(text) {
  const ws = text.split(/(\s+)/), lets = ws.map(w => (/\s/.test(w) ? '' : letters(w)));
  const all = lets.join(''), v = all.length >= 12 && verseOf(all);
  if (!v) return null;
  const map = lineUp(all, v.s), cuts = ws.map(() => []);
  let pos = 0;
  lets.forEach((l, k) => {
    for (let i = 1; i < l.length; i++) {
      const p = pos + i, a = map[p - 1], b = map[p];
      // the same two letters, and a space between them in Sefaria; never a single letter alone
      if (a >= 0 && b === a + 1 && v.starts.has(b) && i - (cuts[k].at(-1) ?? 0) >= 2 && l.length - i >= 2) cuts[k].push(i);
    }
    pos += l.length;
  });
  stats.verses++;
  return { ws, cuts };
}

// Cut a word with its vowels after the given letter counts (the space goes before the next letter).
function cutAt(word, at) {
  const want = new Set(at);
  let out = '', seen = 0, pending = false;
  for (const ch of word) {
    const letter = /[א-ת]/.test(ch);
    if (letter && pending) { out += ' '; pending = false; }
    out += ch;
    if (letter && want.has(++seen)) pending = true;
  }
  return out;
}

export const stats = { verses: 0, spans: 0, byVerse: 0, sideBySide: 0, final: 0, left: new Map(), split: [] };
// lined: the verse was found in Sefaria, so only a final letter in the middle can still end a word.
function fixWord(w, lined) {
  const [, core, tail] = w.match(/^(.*?)([:.,;׃]*)$/s);
  const c = letters(core);
  const midFinal = /[םןךףץ]./.test(c);
  if (c.length < 4 || (!midFinal && (vocab.has(c) || ours(c)))) return w;
  let at = lined ? null : sideBySide(c), how = 'sideBySide';
  if (!at && midFinal) { at = [...c.matchAll(/[םןךףץ](?=.)/g)].map(x => x.index + 1); how = 'final'; }
  if (!at) { stats.left.set(core, (stats.left.get(core) ?? 0) + 1); return w; }
  stats[how]++;
  const out = cutAt(core, at);
  stats.split.push([how, core, out]);
  return out + tail;
}

// The targum spans of a part's html.
export const fixTargum = html => html.replace(/(<span class="tg">)([^<]*)(<\/span>)/g, (_, a, t, b) => {
  stats.spans++;
  // Two more slips of the source: the marks of open and closed sections (פפפ, ססס) left in the targum, and a final mem
  // printed for a samekh ("וְיַםְקִנוּן", "םְחוֹר"): a final mem never has a vowel under it.
  t = t.replace(/\s*(פפפ|ססס):?/g, '').replace(/ם(?=[\u05B0-\u05BC])/g, 'ס');
  const lined = fromVerse(t);
  if (lined) {
    t = lined.ws.map((w, k) => {
      if (!lined.cuts[k].length) return w;
      const out = cutAt(w, lined.cuts[k]);
      stats.byVerse += lined.cuts[k].length;
      stats.split.push(['verse', w, out]);
      return out;
    }).join('');
  }
  return a + t.split(/(\s+)/).map(x => (/\s/.test(x) ? x : fixWord(x, !!lined))).join('') + b;
});
