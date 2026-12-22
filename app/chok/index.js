// חק לישראל: the daily portion of the book, by the portion of the week and the day (ראשון to שישי, and ליל שישי on
// Thursday night): Torah, Prophets, Writings, Mishnah, Gemara, Zohar, halacha and musar.
// The text is from the "אוצריא" library (based on "תורת אמת", CC BY-NC-SA: free, not for sale, with credit), copied to
// data/chok by tools/chok/import.mjs. Each portion is saved on the phone the first time it is opened (sw.js).
import { HDate, Sedra, Locale } from '@hebcal/core';
import { autoScroll } from '../autoscroll.js';
import { between } from './between.js';

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false && k !== '') n.append(k);
  return n;
}
const store = { get() { try { return JSON.parse(localStorage.getItem('chok') ?? '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('chok', JSON.stringify(v)); } catch { /* storage blocked */ } } };
const json = url => fetch(url).then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); });

export const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'ליל שישי', 'שישי'];
const dayOf = name => DAYS.findIndex(d => name.endsWith(d)); // 'ליל שישי' is checked before 'שישי'

// Which portion and which day of the book today. On Shabbat: the coming week, from ראשון. From Thursday evening:
// ליל שישי. A week whose Shabbat is a festival learns the next portion; a week of two joined portions, the first
// (to be checked: QUESTIONS.md).
export function chokToday(list, il, date = new Date()) {
  let at = new Date(date), day = date.getDay();
  if (day === 6) { at = new Date(date.getTime() + 864e5); day = 0; }
  const slot = day === 4 && date.getHours() >= 18 ? 5 : day === 5 ? 6 : day;
  let d = new HDate(at);
  for (let k = 0; k < 4; k++, d = new HDate(d.abs() + 7)) {
    const r = new Sedra(d.getFullYear(), il).lookup(d);
    if (r.chag) continue;
    const hit = list.find(p => p.name === Locale.gettext(r.parsha[0], 'he-x-NoNikud'));
    if (hit) return { id: hit.id, slot };
  }
  return { id: list[0].id, slot };
}

const CSS = `
.ch-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
.ch-bar select { height: 38px; border-radius: 10px; border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; font: 600 .95rem var(--sans); padding: 0 8px; }
.ch-chips { display: flex; gap: 6px; overflow-x: auto; padding: 2px 0 4px; scrollbar-width: none; }
.ch-chips::-webkit-scrollbar { display: none; }
.ch-chips button { flex: none; border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; border-radius: 99px; padding: 7px 13px; font: 600 .88rem var(--sans); }
.ch-chips button[aria-pressed=true] { background: var(--navy, #13284a); color: var(--goldtext, #f3d27a); border-color: transparent; }
.ch-chips button.today::after { content: ' •'; color: #c99a36; }
.ch-sticky { position: sticky; top: 0; z-index: 3; background: var(--bg, #f2e9d8); padding: 6px 0; display: flex; flex-direction: column; gap: 6px; }
.ch-opts { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font: 500 .82rem var(--sans); color: var(--muted, #6c5a45); }
.ch-opts label { display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--line, #e3d6bb); border-radius: 99px; padding: 4px 10px; background: var(--card, #fff); color: var(--ink, #24190f); }
.ch-opts .sz { margin-inline-start: auto; display: flex; gap: 4px; }
.ch-opts .sz button { width: 34px; height: 30px; border-radius: 8px; border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; font: 700 .9rem var(--sans); }
.ch-part { scroll-margin-top: 120px; }
.ch-part > h2 { margin: 0 0 8px; font: 700 1.25rem var(--serif); color: var(--gold-dark, #9a7428); }
/* the text in Shlomo Bold (Shlomo Orbach, OFL: app/chok/fonts/OFL.txt), the closest free font to the one of the tikkun
   pages in the Torah reading (Guttman Keren Bold, which has no free licence); the targum in Shlomo, the commentaries in
   Frank Ruhl, smaller */
@font-face { font-family: "Shlomo"; src: url(fonts/chok/ShlomoBold.ttf) format("truetype"); font-weight: 700; font-display: swap; }
@font-face { font-family: "Shlomo"; src: url(fonts/chok/Shlomo.ttf) format("truetype"); font-weight: 400; font-display: swap; }
.ch-text { font-family: "Shlomo", "Frank Ruhl Libre", serif; font-size: calc(1.18rem * var(--chs, 1)); line-height: 1.9; text-align: justify; color: #17130c; }
.ch-text .src { color: #17130c; font-weight: 700; }
.ch-text b { font-weight: 700; }
.ch-text .tg { display: block; font-weight: 400; font-size: .84em; color: #5d4c36; margin: 2px 0 8px; }
.ch-text .cm { display: block; font-family: "Frank Ruhl Libre", serif; font-size: .8em; line-height: 1.75; color: #3d3226; background: var(--soft, #f5ecda); border-radius: 10px; padding: 6px 10px; margin: 4px 0 10px; }
.ch-text .cm br:first-child { display: none; }
.ch-text .lbl { display: inline-block; font: 700 .85em var(--sans); background: #3377cc; color: #fff; border-radius: 6px; padding: 0 6px; margin-inline-end: 6px; }
.ch-text .kv + br, .ch-text > br:first-child { display: none; }
.ch-text .kv { display: block; font: italic 500 .75em var(--sans); color: var(--muted, #6c5a45); margin-bottom: 6px; }
.ch-text .ref { display: block; font: 700 .72em var(--sans); color: var(--gold-dark, #9a7428); margin: 6px 0 2px; }
.ch-text .aly { display: inline-block; font: 700 .7em var(--sans); background: #7694da; color: #fff; border-radius: 6px; padding: 0 6px; margin-inline-end: 4px; vertical-align: middle; }
.ch-text big { font: 700 1.15em var(--serif); color: var(--gold-dark, #9a7428); }
.ch-no-tg .tg, .ch-no-cm .cm, .ch-no-kv .kv { display: none; }
/* a hidden commentary leaves no empty lines behind it (the line breaks before it still part the passages) */
.ch-no-cm .cm + br, .ch-no-cm .cm + br + br { display: none; }
/* at the end of the day's reading: on to the next day (and back) */
.ch-next { display: flex; gap: 8px; }
.ch-next button { min-height: 52px; border-radius: 14px; border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; font: 700 1rem var(--sans); padding: 8px 14px; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
.ch-next .nx { flex: 1; background: var(--navy, #13284a); color: var(--goldtext, #f3d27a); border-color: transparent; }
.ch-next small { display: block; font-weight: 500; font-size: .78rem; opacity: .8; }
/* the verses said between the parts (app/chok/between.js): smaller, between the cards */
.ch-mid { padding: 2px 14px; text-align: center; font-family: "Shlomo", "Frank Ruhl Libre", serif; font-size: calc(.98rem * var(--chs, 1)); line-height: 1.8; color: #4a3c2a; }
.ch-mid b { display: block; font: 700 .72rem var(--sans); color: var(--gold-dark, #9a7428); margin-top: 4px; }
.ch-mid p { margin: 0 0 4px; }
.ch-mid small { font: 500 .7em var(--sans); color: var(--muted, #6c5a45); }
.ch-no-mid .ch-mid { display: none; }
html.dark .ch-mid { color: var(--muted); }
.ch-note { font: 400 .78rem var(--sans); color: var(--muted, #6c5a45); text-align: center; margin: 8px 0 0; }
html.dark .ch-text, html.dark .ch-text .src { color: var(--ink); } html.dark .ch-text .tg { color: var(--muted); } html.dark .ch-text .cm { color: var(--ink); background: var(--soft); }
`;
let styled = false, index = null;

// back: returns to the Torah reading and the library.
export async function renderChok(container, { il = true, back } = {}) {
  if (!styled) { document.head.append(el('style', { textContent: CSS })); styled = true; }
  const st = { tg: true, cm: true, kv: false, mid: true, size: 1, ...store.get() };
  const sub = el('p', { className: 'sub', textContent: 'הלימוד היומי לפי פרשת השבוע' });
  const hero = el('header', { className: 'hero' }, el('h1', { className: 'gold', textContent: 'חק לישראל' }), sub);
  const body = el('div', { className: 'stack lift', style: 'gap:12px' }, el('p', { className: 'sub', textContent: 'טוען…' }));
  container.replaceChildren(hero, body);
  try { index ??= await json('chok/index.json'); } catch { body.replaceChildren(el('p', { className: 'err', textContent: 'טעינת חק לישראל נכשלה. צריך חיבור לאינטרנט בפעם הראשונה.' })); return; }
  const list = index.list, today = chokToday(list, il);
  let cur = { ...today };

  const pick = el('select', { ariaLabel: 'פרשה' });
  for (const book of [...new Set(list.map(p => p.book))]) {
    pick.append(el('optgroup', { label: book }, list.filter(p => p.book === book).map(p => el('option', { value: p.id, textContent: p.name.replace(/־/g, ' ') }))));
  }
  pick.onchange = () => { cur = { id: pick.value, slot: cur.slot }; show(); };
  const toToday = el('button', { type: 'button', className: 'btn', textContent: 'היום', onclick: () => { cur = { ...today }; show(); } });
  const days = el('div', { className: 'ch-chips', role: 'group', ariaLabel: 'יום' });
  const parts = el('div', { className: 'ch-chips', role: 'group', ariaLabel: 'נושא' });
  const text = el('div', { className: 'stack', style: 'gap:12px' });
  const nav = el('div', { className: 'ch-next' });
  const look = () => {
    text.classList.toggle('ch-no-tg', !st.tg); text.classList.toggle('ch-no-cm', !st.cm); text.classList.toggle('ch-no-kv', !st.kv); text.classList.toggle('ch-no-mid', !st.mid);
    text.style.setProperty('--chs', st.size); store.set(st);
  };
  const toggle = (k, name) => { const c = el('input', { type: 'checkbox', checked: st[k], onchange: () => { st[k] = c.checked; look(); } }); return el('label', {}, c, name); };
  const size = d => () => { st.size = Math.min(1.8, Math.max(.8, Math.round((st.size + d) * 10) / 10)); look(); };
  const opts = el('div', { className: 'ch-opts' }, toggle('tg', 'תרגום'), toggle('cm', 'פירושים'), toggle('kv', 'כוונות'), toggle('mid', 'פסוקים בין החלקים'),
    el('span', { className: 'sz' }, el('button', { type: 'button', textContent: 'א-', ariaLabel: 'אות קטנה', onclick: size(-.1) }), el('button', { type: 'button', textContent: 'א+', ariaLabel: 'אות גדולה', onclick: size(.1) })));
  const credit = el('p', { className: 'ch-note' }, 'מקור הטקסט: ספר חק לישראל, מתוך ספריית ', el('a', { href: 'https://www.otzaria.org', target: '_blank', rel: 'noopener', textContent: 'אוצריא' }),
    ' (על בסיס מאגר "תורת אמת", CC BY-NC-SA). לשימוש חינמי בלבד.');
  body.replaceChildren(
    el('section', { className: 'card stack', style: 'gap:10px' },
      el('div', { className: 'ch-bar' }, back ? el('button', { type: 'button', className: 'btn', textContent: '→ לקריאת התורה', onclick: back }) : '', el('span', { style: 'display:flex;gap:8px' }, pick, toToday)),
      days),
    el('div', { className: 'ch-sticky' }, parts, opts, autoScroll(text)),
    text, nav, credit);
  look();

  const cache = new Map();
  async function show() {
    pick.value = cur.id;
    const meta = list.find(p => p.id === cur.id);
    text.replaceChildren(el('p', { className: 'sub', textContent: 'טוען…' }));
    let book;
    try { book = cache.get(cur.id) ?? await json(`chok/${cur.id}.json`); cache.set(cur.id, book); } catch { text.replaceChildren(el('p', { className: 'err', textContent: 'טעינת הפרשה נכשלה. צריך חיבור לאינטרנט בפעם הראשונה שפותחים אותה.' })); return; }
    if (cur.slot === -1) cur.slot = dayOf(book.days.at(-1).name); // the last day of the portion (coming back from the next one)
    const day = book.days.find(d => dayOf(d.name) === cur.slot) ?? book.days[0];
    sub.textContent = `פרשת ${meta.name.replace(/־/g, ' ')} · ${cur.slot === 5 ? 'ליל שישי' : `יום ${DAYS[cur.slot]}`}`;
    days.replaceChildren(...book.days.map(d => {
      const s = dayOf(d.name);
      return el('button', { type: 'button', textContent: DAYS[s], ariaPressed: String(s === cur.slot), className: cur.id === today.id && s === today.slot ? 'today' : '', onclick: () => { cur = { id: cur.id, slot: s }; show(); } });
    }));
    const secs = day.parts.map((p, i) => {
      const box = el('div', { className: 'ch-text' });
      box.innerHTML = p.html; // made plain by tools/chok/import.mjs: only <b>, <br>, <big> and classed <span>
      return el('section', { className: 'card ch-part', id: `ch-${i}` }, el('h2', { textContent: p.title }), box);
    });
    parts.replaceChildren(...day.parts.map((p, i) => el('button', { type: 'button', textContent: p.title.split(' · ')[0].split(' ')[0], onclick: () => secs[i].scrollIntoView({ behavior: 'smooth', block: 'start' }) })));
    // Between the parts, the Yemenite openings and closings (the sources in parentheses, smaller).
    const titles = day.parts.map(p => p.title);
    const mid = i => {
      const v = between(titles, i);
      if (!v.length) return [];
      return [el('div', { className: 'ch-mid' }, ...v.flatMap(({ label, text: t }) => [el('b', { textContent: label }),
        el('p', {}, ...t.split(/(\([^)]*\))/).map(x => (x.startsWith('(') ? el('small', { textContent: x }) : x)))]))];
    };
    text.replaceChildren(...secs.flatMap((sec, i) => [...mid(i), sec]), ...mid(secs.length));
    // At the end of the reading: the next day, and after שישי the first day of the next portion (the owner, 2026-12-22).
    const slots = book.days.map(d => dayOf(d.name)), at = Math.max(0, slots.indexOf(cur.slot)), k = list.findIndex(p => p.id === cur.id);
    const dayName = s => (s === 5 ? 'ליל שישי' : `יום ${DAYS[s]}`);
    const portion = p => `פרשת ${p.name.replace(/־/g, ' ')}`;
    const goTo = to => async () => { cur = to; await show(); scrollTo({ top: 0, behavior: 'instant' }); };
    const next = at < slots.length - 1 ? { to: { id: cur.id, slot: slots[at + 1] }, label: dayName(slots[at + 1]), more: '' }
      : list[k + 1] && { to: { id: list[k + 1].id, slot: 0 }, label: dayName(0), more: portion(list[k + 1]) };
    const prev = at > 0 ? { to: { id: cur.id, slot: slots[at - 1] }, label: dayName(slots[at - 1]) }
      : list[k - 1] && { to: { id: list[k - 1].id, slot: -1 }, label: portion(list[k - 1]) };
    nav.replaceChildren(
      prev ? el('button', { type: 'button', onclick: goTo(prev.to), ariaLabel: `הקודם: ${prev.label}` }, `→ ${prev.label}`) : '',
      next ? el('button', { type: 'button', className: 'nx', onclick: goTo(next.to) }, `ליום הבא: ${next.label} ←`, next.more ? el('small', { textContent: next.more }) : '') : '');
  }
  await show();
}
