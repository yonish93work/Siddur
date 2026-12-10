// Imports the Tichlal (Baladi nusach) from the Yad Meir website into data/tichlal/tichlal.json.
// Run: node tools/tichlal/import.mjs        (uses the saved pages in tools/tichlal/cache when they exist)
//      node tools/tichlal/import.mjs fresh  (downloads again)
//
// Each category of the site is one page that holds all its parts (FAQ-style blocks). A category with no parts
// of its own lists sub-categories, which are read one level down. Pages are fetched slowly, one at a time.
// The text is © ארגון "אור ההלכה"; used with the permission given to the project owner (see TICHLAL.md).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..', '..');
const CACHE = join(HERE, 'cache');
const SITE = 'https://www.yadmeir.co.il/';
const fresh = process.argv.includes('fresh');

// The categories of the Tichlal, in the order of the site. Shabbat and Yom Tov are left out (stage 1), except
// Havdalah. [id, title]
const CATEGORIES = [
  [656, 'שחרית'], [655, 'מנחה'], [657, 'ערבית'], [658, 'ברכות'], [659, 'מקבץ תפילות'], [660, 'קדיש'],
  [661, 'מעגל השנה'], [662, 'מעגל החיים'], [723, 'הבדלה'], [664, 'כללי'],
];

mkdirSync(CACHE, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
async function page(id) {
  const file = join(CACHE, `${id}.html`);
  if (!fresh && existsSync(file)) return readFileSync(file, 'utf8');
  await wait(1200);
  const res = await fetch(`${SITE}?CategoryID=${id}`, { headers: { 'User-Agent': 'Mozilla/5.0 (siddur app, one-time import)' } });
  if (!res.ok) throw new Error(`CategoryID=${id}: HTTP ${res.status}`);
  const html = await res.text();
  writeFileSync(file, html);
  console.log(`fetched ${id}`);
  return html;
}

const ENT = { quot: '"', amp: '&', lt: '<', gt: '>', nbsp: ' ', apos: "'", rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
const decode = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
// The paragraphs of one block of HTML: one per <div>, <p> or line break.
const paragraphs = html => decode(html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|h\d|li)>/gi, '\n').replace(/<[^>]+>/g, ''))
  .split('\n').map(s => s.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean);

// The parts of a category page: [{ title, paras }]. Each part is a title cell (<h2>) and a body cell, which ends
// where the "back to top" cell begins.
// Audio players, links, recordings and source notes of the website (not siddur text).
const NOISE = /להאזנה|לחץ כאן|^\(?מתוך |^\(?לקוח מתוך|^\(?ע"פ ספר|^קריאת המגילה מאת|^ר' עזרי חובארה|^Privacy|^©/;
function parts(html) {
  const out = [];
  const re = /FaqQuestionAnswerTitle"><a name="ans\d+"><\/a><h2[^>]*>([\s\S]*?)<\/h2>[\s\S]*?<td class="FaqQuestionAnswerBody">([\s\S]*?)<\/td><\/tr><tr><td class="FaqQuestionAnswerTop"/g;
  for (const m of html.matchAll(re)) {
    const paras = paragraphs(m[2]).filter(p => !NOISE.test(p));
    if (paras.length) out.push({ title: paragraphs(m[1]).join(' '), paras });
  }
  return out;
}
// Sub-categories listed in the content area of a category page.
const subs = html => [...new Map([...html.matchAll(/href="\?CategoryID=(\d+)"\s+class="SubCategory">([^<]+)</g)].map(m => [+m[1], decode(m[2]).trim()])).entries()];

const result = { source: `${SITE}?CategoryID=651`, rights: '© כל הזכויות שמורות לארגון "אור ההלכה" להפצת מסורת חכמי תימן', imported: new Date().toISOString().slice(0, 10), categories: [] };
for (const [id, title] of CATEGORIES) {
  const html = await page(id);
  const cat = { id, title, parts: parts(html) };
  if (!cat.parts.length) {
    for (const [sid, stitle] of subs(html)) {
      const sp = parts(await page(sid));
      for (const p of sp) cat.parts.push({ ...p, group: stitle });
      if (!sp.length) console.log(`  (no parts in ${sid} ${stitle})`);
    }
  }
  result.categories.push(cat);
  console.log(`${title}: ${cat.parts.length} parts, ${cat.parts.reduce((a, p) => a + p.paras.length, 0)} paragraphs`);
}
mkdirSync(join(ROOT, 'data', 'tichlal'), { recursive: true });
writeFileSync(join(ROOT, 'data', 'tichlal', 'tichlal.json'), JSON.stringify(result, null, 1));
console.log('written data/tichlal/tichlal.json');
