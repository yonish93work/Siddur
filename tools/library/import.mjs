// Copies the library of "מן חקנא" (minhagane.com, with the owner's written permission) into data/library/:
// Tehillim (150 chapters), Pirkei Avot, Mishlei, Iyov, the five Megillot, prayers and piyyutim of the year, the
// Diwan, and more (about 30 categories). For each item: its page (PDF, kept on this computer, not in git) and the
// list of its recordings. The recordings themselves are not copied: the app plays them from minhagane.com.
//
// Run: node tools/library/import.mjs              (the lists and every page; pages copied before are kept)
//      node tools/library/import.mjs 10 tehilim   (only some: category numbers, or "tehilim")
//      node tools/library/import.mjs lists        (only the lists, no pages)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = join(ROOT, 'data', 'library');
const SITE = 'https://minhagane.com';
const args = process.argv.slice(2);
const pages = !args.includes('lists');
const only = args.filter(a => a !== 'lists');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function get(url, kind = 'json', tries = 7) {
  await wait(400);
  let res;
  try { res = await fetch(SITE + url, { headers: { 'User-Agent': 'Mozilla/5.0 (siddur app, import)' } }); }
  catch (e) { if (tries > 1) { await wait((8 - tries) * 10000); return get(url, kind, tries - 1); } throw e; }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return kind === 'json' ? res.json() : new Uint8Array(await res.arrayBuffer());
}
const enc = p => p.split('/').map(encodeURIComponent).join('/');
// the page of an item, saved under data/library at the same path as on the site (/data/tfilot/avot/1.pdf → tfilot/avot/1.pdf)
async function page(path) {
  if (!pages) return;
  const file = join(OUT, `${path.replace(/^\/data\//, '')}.pdf`);
  if (existsSync(file)) return;
  const pdf = await get(`${enc(path)}.pdf`, 'bytes');
  if (!pdf) { console.log(`  no page: ${path}`); return; }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, pdf);
}

mkdirSync(OUT, { recursive: true });
const categories = [];
for (let c = 1; c <= 40; c++) {
  const list = await get(`/api/tfilot/${c}`);
  if (!Array.isArray(list) || !list.length) continue;
  const items = list.map(x => ({ n: x.value, name: x.shem, path: x.path, chazan: (x.chazan ?? []).map(h => ({ code: h.value, name: h.shem })) }));
  categories.push({ id: c, name: list[0].sug, items });
  if (only.length && !only.includes(String(c))) continue;
  for (const x of items) await page(x.path);
  console.log(`${c} ${list[0].sug}: ${items.length}`);
}
const tehilim = (await get('/api/tehilim/')).map(x => ({ n: x.perek, name: x.perekHeb, book: x.sefer, week: x.dayInWeek, month: x.dayInMonth, path: x.path, chazan: (x.chazan ?? []).map(h => ({ code: h.value, name: h.shem })) }));
if (!only.length || only.includes('tehilim')) { for (const x of tehilim) await page(x.path); console.log(`tehilim: ${tehilim.length}`); }
writeFileSync(join(OUT, 'index.json'), JSON.stringify({ source: SITE, imported: new Date().toISOString().slice(0, 10), categories, tehilim }));
console.log('written data/library/index.json');
