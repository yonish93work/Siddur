// סידור רינת ישראל, נוסח ספרד (הוצאת מורשת; with the owner's written permission), as another siddur in the app.
// Stage 1: the original pages, by the contents of the siddur (data/rinat/contents.json, tools/rinat/contents.mjs).
// What is said on which day (the yellow and the hiding of תפילת שלמה) comes later, once checked by someone versed
// in nusach Sefard. Everything of it is in this folder, data/rinat, tools/rinat and source/rinat-israel.pdf; the app
// knows it through app/siddurim.js and one import line in main.js.
import { registerSiddur, host } from '../siddurim.js';
import { ICONS } from '../icons.js';

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false && k !== '') n.append(k);
  return n;
}
let contents = null;
const load = () => (contents ??= fetch('rinat/contents.json').then(r => r.json()));
// the last page of a part: the page before the next part that starts on a later page
const endOf = (list, k) => { const next = list.slice(k + 1).find(e => e.page > list[k].page); return next ? next.page - 1 : list[k].page; };
const find = (list, title) => list.findIndex(e => e.title.includes(title));

// ---- the pages open in the app's reader (app/reader.js through host.show), like תפילת שלמה: page-turning, two
// pages when the phone lies sideways, the jump menu (here: the parts of the contents), resume, night mode.
let book = null;
const loadBook = () => (book ??= Promise.all(['book', 'crops'].map(n => fetch(`rinat/${n}.json`).then(r => r.json())))
  .then(([b, crops]) => ({ ...b, crops, idx: { label: n => String(n), first: l => +l } })));
// The parts of the contents that fall in pages from-to, each a section of the plan (a page ending one part and
// starting the next is shown once).
function sections(list, from, to) {
  const out = [];
  list.forEach((e, k) => { if (e.page >= from && e.page <= to) out.push({ title: e.title, why: '', pages: range(e.page, Math.min(endOf(list, k), to)) }); });
  if (!out.length || out[0].pages[0] > from) out.unshift({ title: 'פתיחה', why: '', pages: range(from, (out[0]?.pages[0] ?? to + 1) - 1) });
  return out;
}
const range = (a, z) => Array.from({ length: Math.max(0, z - a + 1) }, (_, k) => a + k);
async function openPages(title, from, to, { sub = '', startAt, prayer } = {}) {
  const [list, bk] = await Promise.all([load(), loadBook()]);
  const segments = prayer ? sections(list, from, to) : [{ title, why: '', pages: range(from, to) }];
  host.show({ title, sub: sub || `רינת ישראל · עמ' ${from}–${to}`, segments }, startAt, { kind: 'book', siddur: 'rinat', title, from, to, prayer: !!prayer }, bk);
}
async function openPart(title) {
  const list = await load(), k = find(list, title);
  if (k >= 0) openPages(list[k].title, list[k].page, endOf(list, k));
}
const reopen = r => openPages(r.title, r.from, r.to, { startAt: r.n, prayer: r.prayer });

// ---- the prayers of the weekday: the whole gate, from its first page to the next gate
const PRAYER = { shacharit: ['ברכות השחר', 'הפרשת תרומות'], mincha: ['אשרי', 'שיר המעלות'], arvit: ['שיר המעלות', 'קריאת שמע שעל המיטה'] };
const NAMES = { shacharit: 'שחרית', mincha: 'מנחה', arvit: 'ערבית' };
async function openPrayer(prayer, info) {
  const list = await load(), [a, b] = PRAYER[prayer];
  const from = list[prayer === 'mincha' ? list.findIndex(e => e.gate.includes('מנחה')) : find(list, a)].page;
  const to = list[find(list, b)].page - 1;
  openPages(NAMES[prayer], from, to, { sub: info.d.renderGematriya(true), prayer: true });
}

// ---- the contents tab
async function renderBrowse(container) {
  container.replaceChildren(el('header', { className: 'hero' }, el('h1', { className: 'gold', textContent: 'רינת ישראל' }), el('p', { className: 'sub', textContent: 'נוסח ספרד · הוצאת מורשת' })));
  const list = await load().catch(() => null);
  if (!list) { container.append(el('p', { className: 'err', textContent: 'טעינת התוכן נכשלה.' })); return; }
  const gates = [...new Set(list.map(e => e.gate || 'לפני התפילה'))];
  const groups = gates.map(g => {
    const chev = el('span', { className: 'chev' }); chev.innerHTML = ICONS.chevronDown;
    const items = list.map((e, k) => [e, k]).filter(([e]) => (e.gate || 'לפני התפילה') === g);
    return el('details', { className: 'card grp' },
      el('summary', {}, el('span', { className: 't' }, el('b', { textContent: g }), el('small', { textContent: `${items.length} חלקים` })), chev),
      el('ul', { className: 'list jumps' }, items.map(([e, k]) => el('li', {}, el('button', { type: 'button', className: 'item', onclick: () => openPages(e.title, e.page, endOf(list, k)) },
        el('span', { textContent: e.title }), el('span', { className: 'pg', textContent: `עמ' ${e.page}` }))))));
  });
  container.append(el('div', { className: 'stack lift', style: 'gap:12px' }, ...groups,
    el('p', { className: 'draft', textContent: 'סידור רינת ישראל, נוסח ספרד, באישור הוצאת מורשת. בשלב זה מוצגים דפי הסידור לפי התוכן; ההתאמה ליום תיבדק עם בקיא בנוסח.' })));
}

// ---- quick access: the parts of this siddur, by their titles in its contents
const TILES = { birkat: 'ברכת המזון', shaar: 'מעין שלוש', derech: 'תפילת הדרך', shma: 'קריאת שמע שעל המיטה', havdalah: 'הבדלה', omer: 'ספירת העומר', levana: 'קידוש לבנה', candles: 'הדלקת נרות חנוכה', shir: 'שיר השירים' };

registerSiddur('rinat', {
  name: 'רינת ישראל',
  nusach: 'נוסח ספרד',
  family: 'ספרד',
  openPrayer,
  renderBrowse,
  reopen,
  tile: key => (TILES[key] ? () => openPart(TILES[key]) : null),
});
