// סידור רינת ישראל, נוסח ספרד (הוצאת מורשת; with the owner's written permission), as another siddur in the app.
// Stage 1: the original pages, by the contents of the siddur (data/rinat/contents.json, tools/rinat/contents.mjs).
// What is said on which day (the yellow and the hiding of תפילת שלמה) comes later, once checked by someone versed
// in nusach Sefard. Everything of it is in this folder, data/rinat, tools/rinat and source/rinat-israel.pdf; the app
// knows it through app/siddurim.js and one import line in main.js.
import { registerSiddur } from '../siddurim.js';
import { ICONS } from '../icons.js';

const PDF = 'rinat-israel.pdf';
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

// ---- the reader: the pages of a part, one under the other, drawn as they come into view
const CSS = `
.rn-reader { position: fixed; inset: 0; z-index: 50; display: flex; flex-direction: column; background: #e9e4da; }
.rn-head { display: flex; align-items: center; gap: 8px; padding: calc(env(safe-area-inset-top) + 8px) 10px 8px; background: var(--navy, #0f2346); color: var(--brand-ink, #f7eedb); }
.rn-head h1 { flex: 1; margin: 0; text-align: center; font: 700 1.1rem/1.2 var(--serif); color: var(--goldtext, #f3d27a); }
.rn-head small { display: block; font: 400 .75rem var(--sans); opacity: .8; color: var(--brand-ink, #f7eedb); }
.rn-btn { width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(232,196,106,.5); background: rgba(255,255,255,.06); color: inherit; display: grid; place-items: center; font: 700 .95rem var(--sans); flex: none; }
.rn-pages { flex: 1; overflow-y: auto; scrollbar-gutter: stable; padding: 10px 6px 90px; display: flex; flex-direction: column; align-items: center; gap: 10px; }
.rn-page { background: #fff; box-shadow: 0 6px 16px -8px rgba(0,0,0,.4); position: relative; }
.rn-page canvas { display: block; width: 100%; height: 100%; }
.rn-page b { position: absolute; top: 4px; left: 6px; font: 600 .7rem var(--sans); color: #9a8a6a; }
`;
let styled = false, pdfjs = null, doc = null, open = null;
addEventListener('popstate', () => { if (open) { open.remove(); open = null; } });
async function pdf() {
  if (!pdfjs) { pdfjs = await import(new URL('vendor/pdf.min.mjs', location.href).href); pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href; }
  return (doc ??= pdfjs.getDocument({ url: PDF, isEvalSupported: false }).promise);
}
async function openPages(title, from, to, subtitle = '') {
  if (!styled) { document.head.append(el('style', { textContent: CSS })); styled = true; }
  const d = await pdf();
  const first = await d.getPage(from), [, , w, h] = first.view;
  const pages = el('div', { className: 'rn-pages' });
  let zoom = 1;
  try { zoom = +localStorage.getItem('rinatZoom') || 1; } catch { /* storage blocked */ }
  const boxes = [];
  const width = () => Math.min(pages.clientWidth - 12, 820) * zoom;
  const draw = async (box, n) => {
    if (box.dataset.done) return; box.dataset.done = '1';
    const page = await d.getPage(n), s = width() / page.view[2], dpr = Math.min(3, devicePixelRatio || 1);
    const c = document.createElement('canvas'); c.width = Math.round(page.view[2] * s * dpr); c.height = Math.round(page.view[3] * s * dpr);
    const ctx = c.getContext('2d', { alpha: false }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: s * dpr }) }).promise;
    box.prepend(c);
  };
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) draw(e.target, +e.target.dataset.n); }), { root: pages, rootMargin: '600px 0px' });
  const layout = () => { for (const b of boxes) { b.style.width = width() + 'px'; b.style.height = (width() * h / w) + 'px'; } };
  for (let n = from; n <= to; n++) { const b = el('div', { className: 'rn-page' }, el('b', { textContent: n })); b.dataset.n = n; boxes.push(b); pages.append(b); seen.observe(b); }
  const setZoom = k => { zoom = Math.min(2, Math.max(.7, +(zoom + k).toFixed(2))); try { localStorage.setItem('rinatZoom', zoom); } catch { /* storage blocked */ } boxes.forEach(b => { delete b.dataset.done; b.querySelector('canvas')?.remove(); }); layout(); boxes.forEach(b => { seen.unobserve(b); seen.observe(b); }); };
  const reader = el('section', { className: 'rn-reader', role: 'dialog', ariaLabel: title },
    el('header', { className: 'rn-head' },
      el('button', { type: 'button', className: 'rn-btn', ariaLabel: 'חזרה', textContent: '→', onclick: () => history.back() }),
      el('h1', {}, title, el('small', { textContent: subtitle || `רינת ישראל · נוסח ספרד · עמ' ${from}${to > from ? `–${to}` : ''}` })),
      el('button', { type: 'button', className: 'rn-btn', ariaLabel: 'הקטנה', textContent: 'א-', onclick: () => setZoom(-0.1) }),
      el('button', { type: 'button', className: 'rn-btn', ariaLabel: 'הגדלה', textContent: 'א+', onclick: () => setZoom(0.1) })),
    pages);
  open?.remove(); open = reader;
  document.body.append(reader);
  history.pushState({ rinat: true }, '');
  layout(); layout(); // twice: the first sets the heights, which brings the scrollbar, which narrows the pages
}
async function openPart(title) {
  const list = await load(), k = find(list, title);
  if (k >= 0) openPages(list[k].title, list[k].page, endOf(list, k));
}

// ---- the prayers of the weekday: the whole gate, from its first page to the next gate
const PRAYER = { shacharit: ['ברכות השחר', 'הפרשת תרומות'], mincha: ['אשרי', 'שיר המעלות'], arvit: ['שיר המעלות', 'קריאת שמע שעל המיטה'] };
const NAMES = { shacharit: 'שחרית', mincha: 'מנחה', arvit: 'ערבית' };
async function openPrayer(prayer, info) {
  const list = await load(), [a, b] = PRAYER[prayer];
  const from = list[prayer === 'mincha' ? list.findIndex(e => e.gate.includes('מנחה')) : find(list, a)].page;
  const to = list[find(list, b)].page - 1;
  openPages(NAMES[prayer], from, to, `רינת ישראל · נוסח ספרד · ${info.d.renderGematriya(true)}`);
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
  tile: key => (TILES[key] ? () => openPart(TILES[key]) : null),
});
