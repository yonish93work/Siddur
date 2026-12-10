// The Tichlal (תכלאל, נוסח בלדי) as a second siddur in the app. Everything of it is in this folder, in
// data/tichlal/ and in tools/tichlal/; the app knows it only through app/siddurim.js and one import line in
// main.js. To take it out: delete that line and these folders (see TICHLAL.md).
//
// Unlike תפילת שלמה (pages of the printed PDF), the Tichlal is text: it is shown as text, and what is not said
// today is left out by the labels printed in it ("בעשי"ת מוסיפים:", "בחורף:", "בראש חודש:"...), and by whole
// parts (שופט כל הארץ only in the Ten Days...). These rules are a first draft, not yet checked by a Baladi rav.
import { registerSiddur } from '../siddurim.js';
import { ICONS } from '../icons.js';

// ---- the text, loaded on first use (data/tichlal/tichlal.json, about 1 MB)
let data = null;
const load = () => (data ??= fetch('tichlal.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }));

// ---- which day each paragraph and part belongs to
const NIKUD = /[ְ-ׇּׁׂ֑-֯]/;
// The words before the first word with nikud: the printed instruction that opens a paragraph.
const lead = t => { const w = t.split(' '); const k = w.findIndex(x => NIKUD.test(x)); return (k < 0 ? w : w.slice(0, k)).join(' '); };
const torahDay = i => [1, 4].includes(i.weekday) || !!(i.roshChodesh || i.chanukah || i.purim || i.fast || i.cholHamoed);

// [label at the start of a paragraph, said today?, name of the day]. A paragraph with such a label is shown only on
// its day; on that day an addition to the prayer is painted like the additions in תפילת שלמה.
const LABELS = [
  [/^ו?(בעשי"ת|בעשרת ימי תשובה)/, i => !!i.ayt, 'עשרת ימי תשובה'],
  // ברך עלינו (both seasons open with "בָּרְכֵנוּ... מַעֲשֵׂה יָדֵינוּ") goes by the season of asking for rain;
  // משיב הרוח by the season of mentioning it.
  [/^ו?בקיץ/, (i, t) => (/מַעֲשֵׂה יָדֵינוּ/.test(t) ? !i.barech : !i.geshem), 'קיץ'],
  [/^ו?בחורף/, (i, t) => (/מַעֲשֵׂה יָדֵינוּ/.test(t) ? !!i.barech : !!i.geshem), 'חורף'],
  [/^ו?בראש חודש ובחול המועד/, i => !!(i.roshChodesh || i.cholHamoed), 'ראש חודש וחול המועד'],
  [/^ו?במוצאי שבת ויום טוב/, i => !!(i.afterShabbat || i.afterYomTov), 'מוצאי שבת ויום טוב'],
  [/^ו?(בליל ראש חודש|בראש חודש|בר"ח)/, i => !!i.roshChodesh, 'ראש חודש'],
  [/^ו?(בחוה"מ|בחול המועד) פסח/, i => i.cholHamoed === 'pesach', 'חול המועד פסח'],
  [/^ו?(בחוה"מ|בחול המועד) סוכות/, i => i.cholHamoed === 'sukkot', 'חול המועד סוכות'],
  [/^ו?(בחוה"מ|בחול המועד)/, i => !!i.cholHamoed, 'חול המועד'],
  [/^ו?בחנוכה/, i => !!i.chanukah, 'חנוכה'],
  [/^ו?בפורים/, i => !!i.purim, 'פורים'],
  [/^ו?(בתשעה באב|בט' באב)/, i => i.fast === 'av', 'תשעה באב'],
  [/^ו?(בתענית ציבור|בתענית)/, i => !!i.fast, 'תענית'],
  [/^ו?במוצאי שבת/, i => !!i.afterShabbat, 'מוצאי שבת'],
  [/^ו?בימים שאין אומרים בהם תחנון/, i => !!i.noTachanun, 'יום בלי תחנון'],
  [/^ו?בימים שאומרים בהם תחנון/, i => !i.noTachanun, 'יום עם תחנון'],
];
// The count of the Omer: one paragraph per night, opened by its date ("ט"ז בניסן"). Only tonight's is shown.
const GEM = n => { const o = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], t = ['', 'י', 'כ', 'ל']; return n === 15 ? 'טו' : n === 16 ? 'טז' : t[Math.floor(n / 10)] + o[n % 10]; };
const OMER_DATE = /^([א-ת]{1,2}["'׳״]?[א-ת]?) ב(ניסן|אייר|סיון)/;
const omerDate = i => { const m = { 1: 'ניסן', 2: 'אייר', 3: 'סיון' }[i.d.getMonth()]; return m && `${GEM(i.d.getDate())} ב${m}`; };
const bare = s => s.replace(/["'׳״]/g, '');

// What a paragraph is today: { show, mark, day }
function paraToday(t, i) {
  const l = lead(t);
  const om = l.match(OMER_DATE);
  if (om && /ניסן|אייר|סיון/.test(om[2])) { const ok = bare(om[0]) === bare(omerDate(i) ?? ''); return { show: ok, mark: ok, day: 'ספירת העומר' }; }
  for (const [re, said, day] of LABELS) if (re.test(l)) { const ok = said(i, t); return { show: ok, mark: ok && NIKUD.test(t), day }; }
  return { show: true };
}
// The paragraphs of a part, with the reach of labels that stand on a line of their own ("בחנוכה מוסיפים:"): such a
// label covers the paragraph after it; when that one is followed by lines with labels of their own ("בראש חודש:
// ...", "בחוה"מ פסח: ..."), the paragraph after those lines ends the same passage (the end of יעלה ויבוא).
function todayList(paras, i) {
  const out = paras.map(t => paraToday(t, i));
  const inline = j => out[j].day && NIKUD.test(paras[j]);
  for (let k = 0; k < paras.length; k++) {
    if (!out[k].day || NIKUD.test(paras[k]) || !/:\s*$/.test(paras[k])) continue;
    const cover = j => { out[j] = { show: out[k].show, mark: out[k].show, day: out[k].day }; };
    let j = k + 1;
    if (j < paras.length && !out[j].day) { cover(j); j++; }
    let alts = false;
    while (j < paras.length && inline(j)) { j++; alts = true; }
    if (alts && j < paras.length && !out[j].day) cover(j);
  }
  return out;
}
// Whole parts said only on some days. [part title, said today?(info, prayer), why]
const PARTS = [
  ['שופט כל הארץ', i => !!i.ayt, 'רק בעשרת ימי תשובה'],
  ['נפילת פנים ותחנון', i => !i.noTachanun, 'לא אומרים תחנון היום'],
  ['סדר תחנון לשני וחמישי', i => [1, 4].includes(i.weekday) && !i.noTachanun, 'רק בשני וחמישי שאומרים בהם תחנון'],
  ['סדר הוצאת ספר תורה', torahDay, 'אין קריאת התורה היום'],
  ['ברכות התורה', torahDay, 'אין קריאת התורה היום'],
  ['אבינו מלכנו', i => !!i.ayt, 'רק בעשרת ימי תשובה'],
  ['נפילת פנים והמזמורים', i => !i.noTachanunMincha, 'לא אומרים תחנון היום'],
  ['ליל ראש חודש', i => !!i.roshChodesh, 'רק בליל ראש חודש'],
  ['סדר מוצאי שבת', i => !!i.afterShabbat, 'רק במוצאי שבת'],
  ['סדר ספירת העומר', i => !!i.omer, 'רק בימי ספירת העומר'],
];
const partToday = (title, i) => { const r = PARTS.find(([t]) => t === title); return r ? { show: r[1](i), why: r[2] } : { show: true }; };

// ---- small helpers
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false && k !== '') n.append(k);
  return n;
}
const medal = key => { const s = el('span', { className: 'medal' }); s.innerHTML = ICONS[key] ?? ''; return s; };
const iconBtn = (key, label, onclick) => { const b = el('button', { type: 'button', className: 'tk-ib', ariaLabel: label, title: label, onclick }); b.innerHTML = ICONS[key] ?? ''; return b; };
let size = 1.25;
try { size = +localStorage.getItem('tichlalSize') || size; } catch { /* storage blocked */ }

// A paragraph: words with nikud are the prayer; words without nikud are the printed instructions (smaller).
function para(t, today) {
  const p = el('p', { className: `tk-p${today.mark ? ' tk-say' : ''}${today.show ? '' : ' tk-off'}` });
  let instr = null;
  for (const w of t.split(' ')) {
    const isInstr = /[א-ת]/.test(w) && !NIKUD.test(w);
    if (isInstr) { if (!instr) { instr = el('span', { className: 'tk-i' }); p.append(instr, ' '); } instr.append(w + ' '); }
    else { instr = null; p.append(w + ' '); }
  }
  return p;
}

// ---- the reader: one category, scrolled to a part
const CSS = `
.tk-reader { position: fixed; inset: 0; z-index: 50; display: flex; flex-direction: column; background: #fffdf6; color: #1d1a14; }
.tk-head { display: flex; align-items: center; gap: 6px; padding: calc(env(safe-area-inset-top) + 8px) 10px 8px; background: var(--navy, #0f2346); color: var(--brand-ink, #f7eedb); }
.tk-head h1 { flex: 1; margin: 0; font: 700 1.15rem/1.2 var(--serif); color: var(--goldtext, #f3d27a); text-align: center; }
.tk-head small { display: block; font: 400 .78rem var(--sans); color: var(--brand-ink, #f7eedb); opacity: .8; }
.tk-ib { width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(232,196,106,.5); background: rgba(255,255,255,.06); color: inherit; display: grid; place-items: center; font: 700 .95rem var(--sans); flex: none; }
.tk-ib svg { width: 20px; height: 20px; }
.tk-chips { display: flex; gap: 6px; overflow-x: auto; padding: 8px 10px; background: #f6ecd6; border-bottom: 1px solid #e3d3ae; scrollbar-width: none; }
.tk-chips button { flex: none; border: 1px solid #d9c08a; background: #fffaf0; color: #5a4520; border-radius: 99px; padding: 4px 12px; font: 500 .85rem var(--sans); }
.tk-chips button.off { opacity: .55; text-decoration: line-through; }
.tk-body { flex: 1; overflow-y: auto; padding: 8px 18px 80px; -webkit-overflow-scrolling: touch; }
.tk-body h2 { font: 700 1.3em/1.3 var(--serif); color: var(--gold-dark, #9a7428); margin: 1.2em 0 .4em; text-align: center; border-bottom: 1px solid #ecdcb5; padding-bottom: .2em; }
.tk-text { font-family: "Frank Ruhl Libre", "David", "Times New Roman", serif; line-height: 1.75; text-align: justify; }
.tk-p { margin: 0 0 .55em; }
.tk-i { font-family: var(--sans); font-size: .72em; color: #7b6a4a; }
.tk-say { background: rgba(255, 221, 87, .45); border-radius: 4px; box-shadow: 0 0 0 3px rgba(255, 221, 87, .45); }
.tk-off { display: none; }
.tk-all .tk-off { display: block; opacity: .4; }
.tk-skip { font: 400 .85rem var(--sans); color: #8a7a5c; text-align: center; margin: .3em 0 1em; }
.tk-skip button { border: 0; background: none; color: var(--brand2, #23457a); text-decoration: underline; font: inherit; }
.tk-note { font: 400 .78rem var(--sans); color: #8a7a5c; text-align: center; margin: 1.5em 0 0; }
html.dark .tk-reader, body.night .tk-reader { background: #0d0f14; color: #e8e2d4; }
html.dark .tk-chips { background: #1a1d24; border-color: #333; } html.dark .tk-chips button { background: #22262e; color: #e8d9b0; border-color: #444; }
html.dark .tk-say { background: rgba(255, 214, 80, .18); box-shadow: 0 0 0 3px rgba(255, 214, 80, .18); } html.dark .tk-i { color: #b0a284; }
`;
let styled = false;
const style = () => { if (!styled) { document.head.append(el('style', { textContent: CSS })); styled = true; } };

let open = null; // the reader element while it is open
addEventListener('popstate', () => { if (open) { open.remove(); open = null; } });

async function openCategory(title, startPart, info, subtitle = '') {
  style();
  const d = await load();
  const cat = d.categories.find(c => c.title === title);
  if (!cat) return;
  const body = el('div', { className: 'tk-body' });
  const text = el('div', { className: 'tk-text', style: `font-size:${size}rem` });
  const chips = el('div', { className: 'tk-chips' });
  const heads = [];
  for (const p of cat.parts) {
    const pt = info ? partToday(p.title, info) : { show: true };
    const h = el('h2', { textContent: p.title });
    heads.push(h);
    chips.append(el('button', { type: 'button', className: pt.show ? '' : 'off', textContent: p.title, onclick: () => { section.hidden = false; skip.hidden = true; h.scrollIntoView({ block: 'start' }); } }));
    const section = el('section', { hidden: !pt.show }, h, (info ? todayList(p.paras, info) : p.paras.map(() => ({ show: true }))).map((today, k) => para(p.paras[k], today)));
    const skip = el('p', { className: 'tk-skip', hidden: pt.show }, `${p.title}: ${pt.why ?? ''}. `, el('button', { type: 'button', textContent: 'להציג', onclick: () => { section.hidden = false; skip.hidden = true; } }));
    text.append(skip, section);
  }
  body.append(text, el('p', { className: 'tk-note', textContent: `${d.rights}. מתוך אתר יד מאיר. ההסתרות לפי היום הן טיוטה, ועדיין לא נבדקו בידי בקיא במנהג בלדי.` }));
  const zoom = k => { size = Math.min(2.2, Math.max(.9, +(size + k).toFixed(2))); text.style.fontSize = `${size}rem`; try { localStorage.setItem('tichlalSize', size); } catch { /* storage blocked */ } };
  let all = false;
  const toggle = el('button', { type: 'button', className: 'tk-ib', title: 'להציג גם את מה שלא אומרים היום', ariaLabel: 'להציג הכל', textContent: 'הכל', onclick: () => { all = !all; text.classList.toggle('tk-all', all); toggle.style.background = all ? 'rgba(232,196,106,.35)' : ''; } });
  const reader = el('section', { className: 'tk-reader', role: 'dialog', ariaLabel: cat.title },
    el('header', { className: 'tk-head' },
      iconBtn('chevronRight', 'חזרה', () => history.back()),
      el('h1', {}, cat.title, subtitle ? el('small', { textContent: subtitle }) : ''),
      el('button', { type: 'button', className: 'tk-ib', ariaLabel: 'הקטנת הכתב', textContent: 'א-', onclick: () => zoom(-0.1) }),
      el('button', { type: 'button', className: 'tk-ib', ariaLabel: 'הגדלת הכתב', textContent: 'א+', onclick: () => zoom(0.1) }),
      toggle),
    chips, body);
  open?.remove();
  open = reader;
  document.body.append(reader);
  history.pushState({ tichlal: true }, '');
  const k = startPart ? cat.parts.findIndex(p => p.title === startPart) : -1;
  if (k >= 0) { const s = heads[k].parentElement; s.hidden = false; s.previousElementSibling.hidden = true; heads[k].scrollIntoView({ block: 'start' }); }
}

// ---- the contents tab (wantGroup: a group to open, from a quick-access button)
let wantGroup = null;
async function renderBrowse(container, info) {
  style();
  container.replaceChildren(el('header', { className: 'hero' }, el('h1', { className: 'gold', textContent: 'תכלאל' }), el('p', { className: 'sub', textContent: 'נוסח בלדי · מתוך אתר יד מאיר' })));
  const d = await load().catch(() => null);
  if (!d) { container.append(el('p', { className: 'err', textContent: 'טעינת התכלאל נכשלה.' })); return; }
  const ICON = { 'שחרית': 'shacharit', 'מנחה': 'mincha', 'ערבית': 'arvit', 'ברכות': 'cup', 'מקבץ תפילות': 'book', 'קדיש': 'scroll', 'מעגל השנה': 'calendar', 'מעגל החיים': 'chaim', 'הבדלה': 'havdalah', 'כללי': 'book' };
  const groups = d.categories.map(c => {
    const chev = el('span', { className: 'chev' });
    chev.innerHTML = ICONS.chevronDown;
    return el('details', { className: 'card grp' },
      el('summary', {}, medal(ICON[c.title] ?? 'book'), el('span', { className: 't' }, el('b', { textContent: c.title }), el('small', { textContent: `${c.parts.length} חלקים` })), chev),
      el('ul', { className: 'list jumps' }, c.parts.map(p => el('li', {}, el('button', { type: 'button', className: 'item', onclick: () => openCategory(c.title, p.title, info) }, el('span', { textContent: p.title }))))));
  });
  container.append(el('div', { className: 'stack lift', style: 'gap:12px' }, ...groups,
    el('p', { className: 'draft', textContent: `${d.rights}. הטקסט יובא מאתר יד מאיר ב-${d.imported}.` })));
  const g = wantGroup && groups.find(x => x.querySelector('summary b').textContent === wantGroup);
  wantGroup = null;
  if (g) { g.open = true; g.scrollIntoView({ block: 'start' }); }
}

// ---- quick access: what the Tichlal has. [category, part]
const TILES = {
  birkat: ['ברכות', 'ברכת המזון'], shaar: ['ברכות', 'ברכה מעין שלש'], derech: ['מקבץ תפילות', 'תפילת הדרך'],
  shma: ['ברכות', 'קִרְיַת־שמע שעל המטה'], havdalah: ['הבדלה', null], candles: ['מעגל השנה', 'לימי חנוכה'],
  omer: ['ערבית', 'סדר ספירת העומר'], levana: ['ברכות', 'ברכת הלבנה'], ashmorot: ['מעגל השנה', 'עיקרי האשמורות ליחיד'],
  eicha: ['מעגל השנה', 'מגילת איכה'], shir: ['מקבץ תפילות', 'שיר השירים'],
};
const PRAYER_CATEGORY = { shacharit: 'שחרית', mincha: 'מנחה', arvit: 'ערבית' };

registerSiddur('tichlal', {
  name: 'תכלאל',
  nusach: 'נוסח בלדי',
  openPrayer: (prayer, info) => openCategory(PRAYER_CATEGORY[prayer], null, info, info.d.renderGematriya(true)),
  renderBrowse,
  tile: (key, info) => {
    const t = TILES[key];
    if (t) return () => openCategory(t[0], t[1], info);
    const group = { chaim: 'מעגל החיים', limud: 'מקבץ תפילות' }[key];
    if (group) return () => { wantGroup = group; document.querySelector('#nav [data-go="browse"]')?.click(); };
    return null;
  },
});
