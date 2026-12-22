// The library of "מן חקנא" (minhagane.com, with written permission): Tehillim, Pirkei Avot, Mishlei, Iyov, the five
// Megillot, prayers and piyyutim of the year, the Diwan and more. Each item is shown as its original page (copied to
// library/, from tools/library/import.mjs), with the recordings of the chazanim played from minhagane.com.
import { ICONS } from '../icons.js';
import { autoScroll } from '../autoscroll.js';

const SITE = 'https://minhagane.com';
const enc = p => p.split('/').map(encodeURIComponent).join('/');
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false && k !== '') n.append(k);
  return n;
}
const store = { get() { try { return JSON.parse(localStorage.getItem('library') ?? '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('library', JSON.stringify(v)); } catch { /* storage blocked */ } } };

// The categories, in groups (the owner's wish, 2026-12-17: the library is for learning; prayers are found in the
// table of contents). The recordings of the prayers and the festivals are kept apart, at the end, for learning the tune.
export const GROUPS = [
  { name: 'ספרי קודש', ids: [10, 'tehilim', 13, 29] },
  { name: 'חמש מגילות', ids: [5, 6, 7, 17, 4] },
  { name: 'שירה ופיוט', ids: [26, 27, 28] },
  { name: 'לימוד קריאה ודקדוק', ids: [16, 30] },
  { name: 'האזנה לנוסח התפילות והמועדים', listen: true, ids: [14, 23, 24, 12, 25, 8, 3, 2, 9, 11, 15, 18, 1, 19, 20, 21, 22] },
];
const ORDER = GROUPS.flatMap(g => g.ids);
const TEHILIM_BOOKS = ['ספר ראשון', 'ספר שני', 'ספר שלישי', 'ספר רביעי', 'ספר חמישי'];

const CSS = `
.lb-cats { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
.lb-cats button { border: 1px solid var(--line, #e3d6bb); background: linear-gradient(180deg, var(--card, #fff), var(--card2, #f8f0e0)); border-radius: 18px; padding: 14px 10px; font: 700 1rem var(--serif); color: inherit; text-align: center; box-shadow: var(--shadow); }
/* the Torah reading, the heart of the library: first, across the row, in large letters */
.lb-cats .lb-main { grid-column: 1 / -1; display: flex; align-items: center; justify-content: center; gap: 14px; padding: 22px 14px; background: linear-gradient(180deg, #17336a, var(--navy, #0f2346)); color: var(--goldtext, #f3d27a); font-size: 1.75rem; border: 2px solid #c9a24e; }
.lb-cats .lb-main svg { width: 46px; height: 46px; flex: none; }
.lb-cats .lb-main small { color: var(--brand-ink, #f7eedb); font-size: .95rem; margin-top: 4px; }
/* out to the full website of מן חקנא, in the browser */
.lb-cats .lb-site { grid-column: 1 / -1; display: flex; align-items: center; justify-content: center; gap: 10px; text-decoration: none; padding: 12px 14px; border: 1.5px solid #c9a24e; background: linear-gradient(180deg, var(--card, #fffaf0), var(--card2, #f5e8c9)); font-size: 1.1rem; }
.lb-cats .lb-site span { text-align: center; color: var(--ink, #2a2116); font-weight: 700; }
.lb-cats .lb-site b { font: 700 1.6rem var(--sans); color: #b8862c; line-height: 1; }
html.dark .lb-cats .lb-site b { color: #e8c46a; } /* night mode: the card and its words follow the theme colours */
.lb-cats small { display: block; font: 500 .75rem var(--sans); color: var(--muted, #6b5f49); margin-top: 3px; }
/* one row: the part, the chazan, previous and next (on a narrow phone the buttons show only their arrows) */
.lb-head { font: 700 1.2rem var(--serif); margin: 0 0 8px; }
.lb-bar { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) auto; gap: 6px; align-items: end; }
.lb-bar label { display: flex; flex-direction: column; gap: 2px; margin: 0; min-width: 0; font: 600 .72rem var(--sans); color: var(--muted, #6b5f49); }
.lb-bar select { width: 100%; max-width: none; height: 38px; font: 600 .92rem var(--sans); padding: 0 6px; border-radius: 10px; border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; text-overflow: ellipsis; }
.lb-bar .lb-nav { gap: 4px; }
.lb-bar .lb-nav button { height: 38px; min-width: 38px; padding: 0 10px; border-radius: 10px; font: 700 .85rem var(--sans); white-space: nowrap; }
@media (max-width: 520px) { .lb-bar .lb-nav .t { display: none; } .lb-bar .lb-nav button { padding: 0; font-size: 1.05rem; } }
.lb-nav { display: flex; gap: 6px; }
.lb-nav button { border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; border-radius: 99px; padding: 6px 12px; font: 600 .85rem var(--sans); }
.lb-player { position: sticky; top: 0; z-index: 3; display: flex; flex-direction: column; gap: 6px; }
.lb-player audio { width: 100%; height: 40px; }
.lb-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font: 500 .8rem var(--sans); color: var(--muted, #6b5f49); }
.lb-row select { height: 28px; padding: 0 6px; border-radius: 8px; font: 600 .8rem var(--sans); border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; }
.lb-pages { background: #fff; border-radius: 16px; padding: 6px; box-shadow: inset 0 0 0 1px #ecdfc0; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.lb-pages canvas { display: block; max-width: 100%; }
.lb-note { font: 400 .78rem var(--sans); color: var(--muted, #6b5f49); text-align: center; margin: 8px 0 0; }
/* the shelf under the Torah reading: the books of the library in groups */
.lb-shelf { display: flex; flex-direction: column; gap: 6px; }
.lb-shelf > h2 { margin: 0; font: 700 1.3rem var(--serif); }
.lb-shelf > p { margin: 0; }
.lb-shelf h3 { margin: 10px 0 2px; font: 700 .95rem var(--sans); color: var(--gold-dark, #9a7428); }
.lb-shelf .lb-cats { grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
.lb-shelf .lb-cats button { padding: 11px 8px; font-size: .98rem; border-radius: 14px; }
.lb-shelf .lb-listen button { font: 600 .85rem var(--sans); padding: 8px 6px; box-shadow: none; background: var(--card, #fff); }
.lb-shelf .lb-hint { font: 500 .78rem var(--sans); color: var(--muted, #6b5f49); margin: 0 0 4px; }
.lb-shelf .lb-site { margin-top: 12px; }
`;
let styled = false, pdfjs = null;
const loadPdfjs = async () => {
  if (!pdfjs) { pdfjs = await import(new URL('vendor/pdf.min.mjs', location.href).href); pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href; }
  return pdfjs;
};

let index = null;
const loadIndex = async () => (index ??= await fetch('library/index.json').then(r => { if (!r.ok) throw Error(r.status); return r.json(); }));
const categories = ix => new Map(ORDER.map(k => [k, k === 'tehilim' ? { id: 'tehilim', name: 'תהלים', items: ix.tehilim.map(t => ({ ...t, name: `פרק ${t.name}`, group: TEHILIM_BOOKS[t.book - 1] })) } : ix.categories.find(c => c.id === k)]).filter(([, c]) => c));
const count = c => `${c.items.length} ${c.id === 'tehilim' ? 'פרקים' : 'חלקים'}`;

// The shelf under the Torah reading: every category of the library, in its group. onOpen(id) opens one.
// chok: opens חק לישראל (app/chok), shown first, as the daily learning
export async function libraryShelf(onOpen, { chok } = {}) {
  if (!styled) { document.head.append(el('style', { textContent: CSS })); styled = true; }
  let cats;
  try { cats = categories(await loadIndex()); } catch { return el('p', { className: 'err', textContent: 'טעינת הספרייה נכשלה.' }); }
  return el('section', { className: 'card lb-shelf', id: 'lb-shelf' },
    el('h2', { className: 'gold-ink', textContent: 'עוד ללימוד ולהאזנה' }),
    el('p', { className: 'sub', style: 'margin:0', textContent: 'דפים והקלטות של חזנים תימנים, באדיבות "מן חקנא"' }),
    chok ? [el('h3', { textContent: 'לימוד יומי' }), el('div', { className: 'lb-cats' }, el('button', { type: 'button', onclick: chok }, 'חק לישראל של היום', el('small', { textContent: 'תורה, נביאים, כתובים, משנה, גמרא, זוהר, הלכה ומוסר' })))] : '',
    GROUPS.flatMap(g => [
      el('h3', { textContent: g.name }),
      g.listen ? el('p', { className: 'lb-hint', textContent: 'ללימוד הניגון. כדי להתפלל: "תפילה" או "כל התפילות".' }) : '',
      el('div', { className: `lb-cats${g.listen ? ' lb-listen' : ''}` }, g.ids.map(id => cats.get(id)).filter(Boolean)
        .map(c => el('button', { type: 'button', onclick: () => onOpen(c.id) }, c.name, g.listen ? '' : el('small', { textContent: count(c) })))),
    ]),
    el('div', { className: 'lb-cats' }, el('a', { className: 'lb-site', href: 'https://minhagane.com', target: '_blank', rel: 'noopener' },
      el('span', {}, 'לאתר המלא של מן חקנא', el('small', { textContent: 'הלכה יומית, חדשות, הקלטות ועוד · נפתח בדפדפן' })), el('b', { ariaHidden: 'true', textContent: '↗' }))));
}

// back: returns to the Torah reading. open: the id of the category to open (without it, the whole shelf).
export async function renderLibrary(container, { back, open: openId } = {}) {
  if (!styled) { document.head.append(el('style', { textContent: CSS })); styled = true; }
  const hero = el('header', { className: 'hero' }, el('h1', { className: 'gold', textContent: 'תורה ולימוד' }), el('p', { className: 'sub', textContent: 'ספרים, מגילות ופיוטים, עם הקלטות של חזנים תימנים' }));
  const body = el('div', { className: 'stack lift', style: 'gap:12px' }, el('p', { className: 'sub', textContent: 'טוען…' }));
  container.replaceChildren(hero, body);
  let cats;
  try { cats = categories(await loadIndex()); } catch { body.replaceChildren(el('p', { className: 'err', textContent: 'טעינת הספרייה נכשלה.' })); return; }
  const credit = el('p', { className: 'lb-note' }, 'הדפים וההקלטות באדיבות אתר ', el('a', { href: 'https://minhagane.com', target: '_blank', rel: 'noopener', textContent: '"מן חקנא" – הבית ליהדות תימן' }));

  // ---- the list of categories
  async function home() {
    body.replaceChildren(back ? el('div', { className: 'lb-nav' }, el('button', { type: 'button', textContent: '→ לקריאת התורה', onclick: back })) : '',
      await libraryShelf(id => open(cats.get(id))), credit);
  }

  // ---- one category: the item, its chazan, its recording and its page
  async function open(cat, n) {
    const saved = store.get();
    let k = Math.max(0, cat.items.findIndex(x => x.n === (n ?? saved[cat.id]?.n)));
    const pick = el('select', { ariaLabel: cat.name });
    const groups = [...new Set(cat.items.map(x => x.group ?? ''))];
    for (const g of groups) {
      const opts = cat.items.map((x, i) => [x, i]).filter(([x]) => (x.group ?? '') === g).map(([x, i]) => el('option', { value: i, textContent: x.name }));
      pick.append(...(g ? [el('optgroup', { label: g }, opts)] : opts));
    }
    const chazanSel = el('select', { ariaLabel: 'חזן' });
    const audio = el('audio', { controls: true, preload: 'metadata' });
    const speed = el('select', { ariaLabel: 'מהירות' }, [0.75, 1, 1.25, 1.5].map(v => el('option', { value: v, textContent: `×${v}` })));
    speed.value = saved.speed ?? 1;
    speed.onchange = () => { audio.playbackRate = +speed.value; store.set({ ...store.get(), speed: +speed.value }); };
    const who = el('span');
    const pages = el('div', { className: 'lb-pages' });
    const go = i => { k = (i + cat.items.length) % cat.items.length; show(); };
    body.replaceChildren(
      el('div', { className: 'lb-nav' }, el('button', { type: 'button', textContent: back ? '→ לקריאת התורה ולספרייה' : '→ כל הספרייה', onclick: back ?? home })),
      el('section', { className: 'card' },
        el('h2', { className: 'lb-head', textContent: cat.name }),
        el('div', { className: 'lb-bar' }, el('label', { className: 'lb-part' }, cat.id === 'tehilim' ? 'פרק' : 'חלק', pick), el('label', { className: 'lb-chazan' }, 'חזן', chazanSel),
          el('div', { className: 'lb-nav' }, el('button', { type: 'button', ariaLabel: 'הקודם', title: 'הקודם', onclick: () => go(k - 1) }, '→', el('span', { className: 't', textContent: ' הקודם' })), el('button', { type: 'button', ariaLabel: 'הבא', title: 'הבא', onclick: () => go(k + 1) }, el('span', { className: 't', textContent: 'הבא ' }), '←')))),
      el('section', { className: 'card lb-player' }, audio, el('div', { className: 'lb-row' }, who, autoScroll(pages), speed)),
      pages, credit);
    pick.onchange = () => go(+pick.value);
    chazanSel.onchange = () => { const s = store.get(); store.set({ ...s, chazan: chazanSel.value }); setAudio(); };
    let drawing = 0;
    function setAudio() {
      const x = cat.items[k], c = x.chazan.find(h => h.code === chazanSel.value) ?? x.chazan[0];
      if (!c) { audio.removeAttribute('src'); who.textContent = 'אין הקלטה לחלק הזה'; return; }
      audio.src = `${SITE}${enc(x.path)}${c.code}.mp3`;
      audio.playbackRate = +speed.value;
      who.textContent = c.name;
    }
    async function show() {
      const x = cat.items[k];
      pick.value = k;
      store.set({ ...store.get(), [cat.id]: { n: x.n } });
      const want = store.get().chazan;
      chazanSel.replaceChildren(...x.chazan.map(h => el('option', { value: h.code, textContent: h.name })));
      if (x.chazan.some(h => h.code === want)) chazanSel.value = want;
      setAudio();
      // the page: every page of the item's PDF, as wide as the screen
      const my = ++drawing;
      pages.replaceChildren(el('p', { className: 'sub', textContent: 'טוען את הדף…' }));
      try {
        const lib = await loadPdfjs();
        const doc = await lib.getDocument({ url: `library/${x.path.replace(/^\/data\//, '')}.pdf`, isEvalSupported: false }).promise;
        const out = [];
        const width = Math.min(pages.clientWidth - 12, 900), dpr = Math.min(3, devicePixelRatio || 1);
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const [pw, ph] = [page.view[2] - page.view[0], page.view[3] - page.view[1]]; // the box may not start at 0
          const s = width / pw;
          const c = document.createElement('canvas');
          c.width = Math.round(pw * s * dpr); c.height = Math.round(ph * s * dpr); c.style.width = width + 'px';
          const ctx = c.getContext('2d', { alpha: false }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: s * dpr }) }).promise;
          if (my !== drawing) return;
          out.push(c);
        }
        pages.replaceChildren(...out);
      } catch {
        if (my === drawing) pages.replaceChildren(el('p', { className: 'sub', textContent: 'לחלק הזה יש הקלטה בלבד, בלי דף כתוב (כך גם באתר מן חקנא).' }));
      }
    }
    show();
  }
  if (openId !== undefined && cats.has(openId)) open(cats.get(openId)); else home();
}
export const LIBRARY_ICON = ICONS.book;
