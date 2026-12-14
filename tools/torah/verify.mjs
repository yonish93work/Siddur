// Proofreading of the copied Torah text (data/torah), the way a Sefer Torah is checked: not one letter missing,
// added or changed.
//   1. Letters: each weekly portion, verse by verse, letter by letter, against an independent text that follows the
//      Aleppo Codex (Keter Aram Tzova), as Yemenite scrolls do: "Miqra according to the Masorah" (MAM), through
//      Sefaria. The written form (ketiv) is compared; the read form (qere) is set aside, as it is not in the scroll.
//   2. Verse and chapter numbers: the numbers in the margin of every aliyah must be the right ones.
//   3. The two divisions: the aliyot as divided in the Chumash (Shami) must give the very same text, sign by sign
//      (letters, nikud, te'amim), as the בסת"י division.
// Differences are listed for a person to look at.
// Run: node tools/torah/verify.mjs            (all portions)       node tools/torah/verify.mjs ויגש
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DATA = join(ROOT, 'data', 'torah');
const CACHE = join(ROOT, 'tools', 'torah', 'cache-sefaria');
mkdirSync(CACHE, { recursive: true });
const only = process.argv.slice(2);
const BOOKS = { 'בראשית': 'Genesis', 'שמות': 'Exodus', 'ויקרא': 'Leviticus', 'במדבר': 'Numbers', 'דברים': 'Deuteronomy' };
const letters = s => s.replace(/[^א-ת]/g, '');
const GEM = n => { const h = ['', 'ק', 'ר', 'ש', 'ת'][Math.floor(n / 100)] ?? '', t = n % 100; if (t === 15) return h + 'טו'; if (t === 16) return h + 'טז'; return h + ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'][Math.floor(t / 10)] + ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'][t % 10]; };
const bare = s => s.replace(/["'׳״\s]/g, '');

async function sefaria(path) {
  const file = join(CACHE, encodeURIComponent(path).replace(/%/g, '_') + '.json');
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  await new Promise(r => setTimeout(r, 500));
  const res = await fetch('https://www.sefaria.org' + path, { headers: { 'User-Agent': 'siddur-app proofreading' } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  const j = await res.json();
  writeFileSync(file, JSON.stringify(j));
  return j;
}
// The verses of a range like "Genesis 44:18-47:27": [{ chapter, verse, text }]
async function verses(ref) {
  const j = await sefaria(`/api/v3/texts/${encodeURIComponent(ref.replace(/ /g, '_'))}?version=${encodeURIComponent('hebrew|Miqra according to the Masorah')}`);
  const v = j.versions?.[0]?.text;
  const m = ref.match(/(\d+):(\d+)/);
  let ch = +m[1], vs = +m[2];
  const out = [];
  const chapters = Array.isArray(v?.[0]) ? v : [v];
  chapters.forEach((c, k) => { c.forEach((t, i) => out.push({ chapter: ch + k, verse: (k ? 1 : vs) + i, text: t.replace(/<sup class="footnote-marker">.*?<\/sup>/g, '').replace(/<i class="footnote">.*?<\/i>/g, '').replace(/<span class="mam-kq-q">.*?<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/\{[^}]*\}/g, '') })); });
  return out;
}

const list = JSON.parse(readFileSync(join(DATA, 'index.json'), 'utf8'));
const words = file => JSON.parse(readFileSync(file, 'utf8'));
const flat = d => d.lines.flatMap(l => l[2].flat()).map(w => (Array.isArray(w) ? w[0] : w));
let problems = 0, checked = 0;
for (const [book, eng] of Object.entries(BOOKS)) {
  const nodes = (await sefaria(`/api/v2/raw/index/${eng}`)).alt_structs.Parasha.nodes;
  list.filter(p => p.sefer === book).forEach((p, k) => (p.ref = nodes[k]?.wholeRef));
  for (const p of list.filter(p => p.sefer === book)) {
    if (only.length && !only.includes(p.name)) continue;
    const dir = join(DATA, String(p.id));
    if (!existsSync(join(dir, 'info.json'))) { console.log(`${p.name}: not copied yet`); continue; }
    const info = JSON.parse(readFileSync(join(dir, 'info.json'), 'utf8'));
    const report = [];
    // ---- the text of the portion in the בסת"י division, and in the Chumash division
    const baladi = info.parts.filter(x => !x.haftara).map(x => words(join(dir, `${x.n}.json`)));
    const ours = baladi.flatMap(flat);
    if (info.shami?.length) {
      const shami = info.shami.filter(x => !x.haftara).flatMap(x => flat(words(join(dir, `s${x.n}.json`))));
      if (shami.join(' ') !== ours.join(' ')) {
        const k = ours.findIndex((w, i) => w !== shami[i]);
        report.push(`the Chumash division differs from בסת"י at word ${k}: ${ours[k]} / ${shami[k]}`);
      }
    }
    // ---- 1. letters, verse by verse
    const ref = await verses(p.ref);
    const mine = []; let cur = [];
    for (const w of ours) { cur.push(w); if (w.includes('׃')) { mine.push(cur); cur = []; } }
    if (cur.length) mine.push(cur);
    if (mine.length !== ref.length) report.push(`${mine.length} verses here, ${ref.length} in Keter Aram Tzova (${p.ref})`);
    ref.forEach((r, i) => {
      const a = letters((mine[i] ?? []).join('')), b = letters(r.text);
      if (a === b) return;
      let k = 0; while (a[k] === b[k]) k++;
      report.push(`${GEM(r.chapter)}:${GEM(r.verse)} – here "${a.slice(Math.max(0, k - 6), k + 6)}", Keter "${b.slice(Math.max(0, k - 6), k + 6)}"`);
    });
    // ---- 2. the numbers in the margin: the verse beginning on each numbered line, and the chapter at its verse 1
    // a verse "begins on a line" when its first word is on it; the first line of an aliyah also counts the verse
    // it continues
    let vi = 0, newVerse = true;
    baladi.forEach((d, di) => {
      d.lines.forEach((l, li) => {
        const starts = new Set();
        if (li === 0) starts.add(vi);
        for (const w of l[2].flat()) { const t = Array.isArray(w) ? w[0] : w; if (newVerse) starts.add(vi); newVerse = t.includes('׃'); if (newVerse) vi++; }
        // the last line of an aliyah is printed whole: it also shows the next verses that begin on that scroll line
        if (li === d.lines.length - 1) { starts.add(vi); starts.add(vi + 1); }
        const m = d.margin?.[li];
        if (!m) return;
        // after the last verse of the portion comes the first verse of the next one (same chapter, next number)
        const at = v => ref[v] ?? { chapter: ref.at(-1).chapter, verse: ref.at(-1).verse + (v - ref.length + 1) };
        const vs = [...starts];
        const okVerse = !m[0] || vs.some(v => bare(GEM(at(v).verse)) === bare(m[0]));
        const okChapter = !m[1] || vs.some(v => ref[v] && bare(GEM(ref[v].chapter)) === bare(m[1]) && ref[v].verse === 1);
        if (!okVerse || !okChapter) report.push(`aliyah ${info.parts[di].n}, line ${li}: margin "${m.join(' ').trim()}", verses beginning there: ${vs.map(v => GEM(at(v).chapter) + ':' + GEM(at(v).verse)).join(', ')}`);
      });
    });
    checked++;
    problems += report.length;
    console.log(report.length ? `✗ ${p.name}:\n  ${report.join('\n  ')}` : `✓ ${p.name} (${ref.length} verses, ${ours.length} words)`);
  }
}
console.log(`\n${checked} portions checked, ${problems} differences to look at`);
