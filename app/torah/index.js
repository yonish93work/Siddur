// קריאת התורה: the weekly portion, by aliyah, with recordings of Yemenite chazanim, the word being read lit up,
// and the places where the reader pauses (מעמידים). Text and timings: data/torah (tools/torah/import.mjs, from
// "מן חקנא", minhagane.com, with written permission). The recordings are played from minhagane.com.
import { thisWeek } from './week.js';
import { ICONS } from '../icons.js';
import { openMinhagane } from '../minhagane.js';
import { sendToUs, details } from '../contact.js';

const SITE = 'https://minhagane.com';
const TAAMIM = /[֑-֯]/g;
const NIKUD = /[ְ-ׇֽֿׁׂׅׄ]/g;
const MARKS = /[׃׀]/g;

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false && k !== '') n.append(k);
  return n;
}
const store = { get() { try { return JSON.parse(localStorage.getItem('torah') ?? '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('torah', JSON.stringify(v)); } catch { /* storage blocked */ } } };
const json = url => fetch(url).then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); });

const CSS = `
.tr-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.tr-bar label { display: flex; flex-direction: column; gap: 3px; font: 600 .78rem var(--sans); color: var(--muted, #6b5f49); flex: 1 1 140px; }
.tr-bar select { font: 500 1rem var(--sans); padding: 8px 10px; border-radius: 12px; border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; }
.tr-chips { display: flex; gap: 6px; overflow-x: auto; padding: 2px 0 4px; scrollbar-width: none; }
.tr-chips button { flex: none; border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; border-radius: 99px; padding: 6px 14px; font: 600 .9rem var(--sans); }
.tr-chips button[aria-pressed=true] { background: var(--navy, #0f2346); color: var(--goldtext, #f3d27a); border-color: var(--navy, #0f2346); }
.tr-seg { display: inline-flex; border: 1px solid var(--line, #e3d6bb); border-radius: 99px; overflow: hidden; }
.tr-seg button { border: 0; background: none; color: inherit; padding: 6px 12px; font: 600 .85rem var(--sans); }
.tr-seg button[aria-pressed=true] { background: var(--navy, #0f2346); color: var(--goldtext, #f3d27a); }
.tr-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
.tr-small { border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; border-radius: 99px; min-width: 38px; height: 34px; padding: 0 10px; font: 700 .85rem var(--sans); }
.tr-small[aria-pressed=true] { background: rgba(232,196,106,.35); }
.tr-player { position: sticky; top: 0; z-index: 3; display: flex; flex-direction: column; gap: 6px; }
.tr-player audio { width: 100%; height: 40px; }
.tr-row { display: flex; gap: 8px; align-items: center; justify-content: space-between; font: 500 .8rem var(--sans); color: var(--muted, #6b5f49); }
@font-face { font-family: "Keter YG"; src: url(fonts/torah/KeterYG-Medium.ttf) format("truetype"); font-display: swap; }
@font-face { font-family: "Keter YG Red"; src: url(fonts/torah/KeterYG-Red.ttf) format("truetype"); font-display: swap; }
@font-face { font-family: "Stam Ashkenaz"; src: url(fonts/torah/StamAshkenazCLM.ttf) format("truetype"); font-display: swap; }
.tr-scroll { background: #fffdf6; color: #17130c; border-radius: 16px; padding-block: 18px; padding-inline: 30px 14px; box-shadow: inset 0 0 0 1px #ecdfc0; overflow: hidden; }
/* Each column is as wide as its longest line (set by fit()), like a column of the scroll, and the columns are centred. */
.tr-line { display: grid; grid-template-columns: var(--rw, 1fr); justify-content: center; column-gap: 2em; position: relative; line-height: 2.15; }
.tr-both .tr-line { grid-template-columns: var(--rw, 1fr) var(--cw, 1fr); }
.tr-only-clean .tr-line { grid-template-columns: var(--cw, 1fr); }
.tr-read, .tr-clean { display: flex; align-items: baseline; min-width: 0; }
/* the reading in Keter YG, a little thickened like the printed tikkun (the bold Keter has no te'amim) */
.tr-read { font-family: "Keter YG", "Taamey Frank CLM", "SBL Hebrew", serif; -webkit-text-stroke: .03em currentColor; paint-order: stroke fill; }
.tr-clean { font-family: "Stam Ashkenaz", "Keter YG", serif; font-size: 1.02em; color: #14110c; }
.tr-only-read .tr-clean, .tr-only-clean .tr-read { display: none; }
.tr-part { flex: 1; text-align: justify; text-align-last: justify; white-space: nowrap; }
.tr-measure .tr-part { flex: none; }
.tr-line.short .tr-part { text-align-last: auto; }
.tr-star { flex: none; padding: 0 .5em; color: #8a7a5c; font-size: .7em; align-self: center; }
.tr-clean .tr-star { visibility: hidden; }
.tr-v { position: absolute; inset-inline-start: -26px; width: 20px; text-align: center; font: 600 .6rem var(--sans); color: #a08a5c; top: .8em; white-space: nowrap; }

.tr-flow .tr-line { display: block; margin-bottom: .2em; }
.tr-flow .tr-line::after, .tr-flow .tr-clean { display: none; }
.tr-flow .tr-read, .tr-flow .tr-part { display: inline; white-space: normal; }
.tr-flow .tr-v { position: static; margin-inline-end: 4px; }
.tr-w { border-radius: 4px; padding: 0 1px; cursor: pointer; }
.tr-w.now { background: rgba(255, 210, 70, .75); box-shadow: 0 0 0 2px rgba(255, 210, 70, .75); }
/* the tikkun page itself */
.tr-pdf { padding: 6px; overflow-x: auto; background: #fff; }
.tp-pdf { position: relative; margin: 0 auto; }
.tp-pdf canvas { display: block; }
.tp-hit { position: absolute; border-radius: 3px; cursor: pointer; mix-blend-mode: multiply; }
.tr-stops .tp-hit.last { background: #e4e2de; }
.tp-hit.now { background: rgba(255, 210, 70, .8); }
html.dark .tr-pdf { background: #fff; }
/* the tikkun page: lines of the scroll at the height of the printed page, words placed as printed */
.tr-page { padding-inline: 8px; }
.tp-page { display: flex; flex-direction: column; align-items: center; }
.tp-line { display: flex; flex-direction: row; gap: 24px; justify-content: center; }
.tp-read, .tp-clean { position: relative; width: var(--P, 320px); height: calc(var(--P, 320px) * .0704); }
.tr-only-read .tp-clean, .tr-only-clean .tp-read { display: none; }
.tp-read > *, .tp-clean > * { position: absolute; top: 0; height: 100%; display: flex; align-items: center; justify-content: center; white-space: nowrap; }
.tp-read .tr-w { font-family: "Keter YG", serif; font-size: var(--fr, 16px); -webkit-text-stroke: .03em currentColor; paint-order: stroke fill; line-height: 1; }
.tr-stops .tr-read, .tr-stops .tp-read .tr-w { font-family: "Keter YG Red", "Keter YG", serif; }
.tp-read > .tr-w.mm, .tp-read > .tr-w { position: absolute; display: flex; } /* (the stop words too: their own rule below would put them back in the flow) */
.tp-clean .tp-w { font-family: "Stam Ashkenaz", "Keter YG", serif; font-size: var(--fc, 16px); color: #14110c; line-height: 1; }
.tp-v { right: -4px; width: auto; transform: translateX(100%); font: 600 calc(var(--P) * .03) var(--sans); color: #8a7348; }
.tp-ch { right: -4px; transform: translateX(calc(100% + 1.4em)); font: 800 calc(var(--P) * .055) var(--serif); color: #5a4520; }
.tp-note { font: 700 calc(var(--P) * .03) var(--serif); color: #5a4520; }
.tp-star { font-size: calc(var(--P) * .035); color: #6b5f49; }
.tr-page .tr-w.mm .red { inset: 0; display: flex; align-items: center; justify-content: center; }
/* מעמידים: the word where the reader stops, on a grey marker, with its te'am in red. The red is a copy of the word
   under the black one, and the black one has that te'am taken out, so only the te'am shows in red. */
.tr-w.mm { position: relative; display: inline-block; }
.tr-w.mm .red { position: absolute; inset: 0 1px; color: #d0021b; visibility: hidden; }
.tr-w.mm .ink { position: relative; }
.tr-stops .tr-w.last { background: #e4e2de; border-radius: 3px; }
.tr-stops .tr-w.mm .red { visibility: visible; }
.tr-w.mm.now { background: rgba(255, 210, 70, .75); }
.tr-side { display: contents; }
.tr-back { display: none; }
/* A phone lying sideways: the controls and the player in a column at the side, the text beside them at full height,
   and no big header. (The tab bar is made low for all screens, in style.css.) */
@media (orientation: landscape) and (max-height: 600px) {
  .screen:has(.tr-wrap) { max-width: none; padding: 0 max(10px, env(safe-area-inset-left)) calc(62px + env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-right)); }
  .tr-hero { display: none; }
  .tr-wrap { margin-top: 0; display: grid; grid-template-columns: minmax(250px, 32%) minmax(0, 1fr); align-items: start; column-gap: 10px; }
  .tr-side { display: flex; flex-direction: column; gap: 8px; grid-row: 1 / span 3; position: sticky; top: 0; max-height: calc(100dvh - 62px - env(safe-area-inset-bottom)); overflow-y: auto; padding: max(8px, env(safe-area-inset-top)) 2px 8px; scrollbar-width: thin; }
  .tr-side .card { padding: 10px 12px; }
  .tr-side .tr-player { position: static; order: -1; }
  .tr-back { order: -2; }
  .tr-back { display: block; align-self: flex-start; flex: none; }
  .tr-wrap > .tr-scroll { margin-top: max(8px, env(safe-area-inset-top)); }
  .tr-wrap > .tr-scroll, .tr-wrap > .tr-note, .tr-wrap > .btn, .tr-wrap > .tr-small { grid-column: 2; }
  .tr-wrap > .btn { justify-self: center; }
}
.tr-credit { margin: 0; text-align: center; font: 600 .82rem var(--sans); color: var(--gold-dark, #9a7428); }
.tr-chazan { font: 600 .85rem var(--sans); color: inherit; }
.tr-note a { color: inherit; }
.tr-note { font: 400 .78rem var(--sans); color: var(--muted, #6b5f49); text-align: center; margin: 8px 0 0; }
html.dark .tr-scroll, body.night .tr-scroll { background: #11141a; color: #ece5d3; box-shadow: inset 0 0 0 1px #2a2f38; }
html.dark .tr-w.now { background: rgba(255, 210, 70, .35); box-shadow: none; }
html.dark .tr-clean, html.dark .tp-clean .tp-w { color: #ece5d3; } html.dark .tr-stops .tr-w.last { background: #2c3038; } html.dark .tr-w.mm .red { color: #ff5a4f; }
`;
let styled = false;

// division: how the portion is divided into aliyot. 'baladi' = בסת"י (the Baladi custom), 'shami' = as in the
// Chumash (the Shami custom). The first time, it follows the nusach chosen in the app.
// shelf: makes the shelf of the library (app/library), shown under the reading; atShelf: open the screen there
// chok: opens חק לישראל (app/chok)
export async function renderTorah(container, { il = true, division = 'baladi', shelf, atShelf = false, chok } = {}) {
  if (!styled) { document.head.append(el('style', { textContent: CSS })); styled = true; }
  const hero = el('header', { className: 'hero tr-hero' }, el('h1', { className: 'gold', textContent: 'קריאת התורה' }), el('p', { className: 'sub', textContent: 'תיקון קוראים והקלטות של חזנים תימנים' }),
    // down to the library of "מן חקנא" under the reading: Tehillim, Pirkei Avot, the Megillot, piyyutim (app/library)
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:10px' },
      chok ? el('button', { type: 'button', className: 'btn primary', textContent: 'חק לישראל של היום', onclick: chok }) : '',
      shelf ? el('button', { type: 'button', className: 'btn', textContent: 'תהלים, מגילות, פיוטים ועוד ↓', onclick: () => toShelf() }) : ''));
  // outside the reading area, so the player that stays on top while reading stops before it
  const shelfBox = el('div', { className: 'stack tr-shelf', style: 'margin-top:12px' });
  const toShelf = (smooth = true) => shelfBox.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  const body = el('div', { className: 'stack lift tr-wrap', style: 'gap:12px' }, el('p', { className: 'sub', textContent: 'טוען…' }));
  container.replaceChildren(hero, body, shelfBox);

  let list;
  try { list = await json('torah/index.json'); } catch { body.replaceChildren(el('p', { className: 'err', textContent: 'טעינת רשימת הפרשות נכשלה.' })); return; }
  const saved = store.get();
  // Each new week opens on its portion; another portion chosen during the week stays until the week changes.
  const week = thisWeek(list, il)?.id ?? null, newWeek = week !== null && saved.week !== week;
  // "קריאה", one column in large letters, on every device until another view is chosen (the owner, 2026-12-23). Before
  // that a tablet opened by itself with two columns and kept it, so "both" counts only when it was chosen by a tap.
  const view = ['read', 'clean'].includes(saved.view) || (saved.view === 'both' && saved.viewChosen) ? saved.view : 'read';
  const st = { id: (newWeek ? week : saved.id) ?? week ?? list[0].id, n: newWeek ? '1' : saved.n ?? '1', chazan: saved.chazan ?? '', view, viewChosen: saved.viewChosen ?? false, stops: saved.stops ?? true, size: saved.size ?? 1.35, speed: saved.speed ?? 1, division: saved.division ?? division };
  const save = () => store.set({ week, id: st.id, n: st.n, chazan: st.chazan, view: st.view, viewChosen: st.viewChosen, stops: st.stops, size: st.size, speed: st.speed, division: st.division });

  // the portion chooser: by book; a portion not copied yet cannot be chosen
  const have = new Set(list.filter(p => p.ready).map(p => p.id));
  if (!have.has(st.id)) st.id = [...have][0] ?? st.id;
  const pick = el('select', { ariaLabel: 'פרשה' });
  for (const sefer of [...new Set(list.map(p => p.sefer))]) {
    pick.append(el('optgroup', { label: sefer }, list.filter(p => p.sefer === sefer).map(p => el('option', { value: p.id, textContent: have.has(p.id) ? p.name : `${p.name} (בקרוב)`, disabled: !have.has(p.id) }))));
  }
  pick.value = st.id;
  const chazanSel = el('select', { ariaLabel: 'חזן' });
  const chips = el('div', { className: 'tr-chips', role: 'group', ariaLabel: 'עלייה' });
  const seg = (options, key) => el('div', { className: 'tr-seg', role: 'group' }, options.map(([v, t]) => el('button', { type: 'button', textContent: t, ariaPressed: String(st[key] === v), onclick: e => { st[key] = v; if (key === 'view') st.viewChosen = true; save(); [...e.target.parentElement.children].forEach(b => b.ariaPressed = String(b === e.target)); draw(); } })));
  const divSeg = el('div', { className: 'tr-seg', role: 'group', ariaLabel: 'חלוקת העליות' }, [['baladi', 'בסת"י'], ['shami', 'חומש']].map(([v, t]) =>
    el('button', { type: 'button', textContent: t, title: v === 'baladi' ? 'חלוקת העליות של בני בלדי' : 'חלוקת העליות כבחומש, כמנהג השאמי', ariaPressed: String(st.division === v), onclick: e => {
      st.division = v; save(); [...divSeg.children].forEach(b => b.ariaPressed = String(b === e.currentTarget)); loadPortion();
    } })));
  const stopsBtn = el('button', { type: 'button', className: 'tr-small', textContent: 'מעמידים', ariaPressed: String(st.stops), title: 'סימון המקומות שבהם עוצרים', onclick: () => { st.stops = !st.stops; stopsBtn.ariaPressed = String(st.stops); scroll.classList.toggle('tr-stops', st.stops); save(); if (scroll.classList.contains('tr-pdf')) draw(); } });
  const zoom = k => { st.size = Math.min(2.4, Math.max(1, +(st.size + k).toFixed(2))); save(); fit(); };
  const audio = el('audio', { controls: true, preload: 'metadata' });
  const speed = el('select', { ariaLabel: 'מהירות' }, [0.75, 1, 1.25, 1.5].map(v => el('option', { value: v, textContent: `×${v}` })));
  speed.value = st.speed;
  speed.onchange = () => { st.speed = +speed.value; audio.playbackRate = st.speed; save(); };
  const loop = el('button', { type: 'button', className: 'tr-small', textContent: '↻ חזרה', ariaPressed: 'false', onclick: () => { loop.ariaPressed = String(loop.ariaPressed !== 'true'); setLoop(); } });
  const follow = el('button', { type: 'button', className: 'tr-small', textContent: 'גלילה', ariaPressed: 'true', title: 'הטקסט נגלל עם הקריאה', onclick: () => { follow.ariaPressed = String(follow.ariaPressed !== 'true'); } });
  const credit = el('p', { className: 'tr-credit' });
  const chazanLine = el('span', { className: 'tr-chazan' });
  const timedNote = el('span');
  const side = el('div', { className: 'tr-side' });
  const scroll = el('div', { className: `tr-scroll${st.stops ? ' tr-stops' : ''}`, style: `font-size:${st.size}rem` });

  side.append(
    chok ? el('button', { type: 'button', className: 'tr-small tr-back', textContent: 'חק לישראל של היום', onclick: chok }) : '',
    shelf ? el('button', { type: 'button', className: 'tr-small tr-back', textContent: 'תהלים, מגילות ועוד ↓', onclick: () => toShelf() }) : '',
    el('section', { className: 'card' },
      el('div', { className: 'tr-bar' }, el('label', {}, 'פרשה', pick), el('label', {}, 'חזן', chazanSel)),
      el('div', { className: 'tr-row', style: 'margin-top:10px' }, el('span', { textContent: 'חלוקת העליות' }), divSeg),
      el('div', { style: 'margin-top:8px' }, chips),
      el('div', { className: 'tr-tools', style: 'margin-top:8px' },
        seg([['read', 'קריאה'], ['both', 'קריאה ונקי'], ['clean', 'נקי']], 'view'),
        el('div', { style: 'display:flex;gap:6px' }, stopsBtn,
          el('button', { type: 'button', className: 'tr-small', textContent: 'א-', ariaLabel: 'הקטנת הכתב', onclick: () => zoom(-0.1) }),
          el('button', { type: 'button', className: 'tr-small', textContent: 'א+', ariaLabel: 'הגדלת הכתב', onclick: () => zoom(0.1) })))),
    el('section', { className: 'card tr-player' }, credit, audio, el('div', { className: 'tr-row' }, chazanLine, timedNote),
      el('div', { className: 'tr-row' }, el('div', { style: 'display:flex;gap:6px;align-items:center' }, speed, loop, follow))));

  body.replaceChildren(
    // the controls and the player: above the text, or beside it when the phone lies sideways (CSS below)
    side,
    scroll,
    el('button', { type: 'button', className: 'tr-small', style: 'align-self:center', textContent: 'דווח על טעות בקריאה', onclick: reportTorah }),
    el('p', { className: 'tr-note' }, 'תיקון הקוראים, הטקסט וההקלטות באדיבות אתר ', el('a', { href: 'https://minhagane.com/tikun2', textContent: '"מן חקנא" – הבית ליהדות תימן', onclick: e => { e.preventDefault(); openMinhagane('/tikun2'); } })));
  if (shelf) shelf().then(s => { shelfBox.replaceChildren(s); if (atShelf) toShelf(false); });

  // "report a mistake": the portion, the aliyah, the chazan and the moment in the recording, for the owner of the app
  function reportTorah() {
    const c = info?.chazan.find(x => x.code === st.chazan), t = Math.floor(audio.currentTime || 0);
    sendToUs(['דיווח על טעות בקריאת התורה ("ובואי תימן")', `פרשה: ${info?.name ?? ''}, ${part?.haftara ? 'הפטרה' : `עלייה: ${part?.name ?? st.n}`} (${shamiHere() ? 'חומש' : 'בסת"י'})`,
      c ? `חזן: ${c.name}, דקה ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : '', details(), '', 'מה לא נכון:', ''].join('\n').replace(/\n\n\n+/g, '\n\n'), 'דיווח על טעות בקריאת התורה');
  }
  let info = null, part = null, words = [], times = null, spans = [], parts = [], layout = null, drawing = 0, loading = false;
  let cuts = null, clips = [], clip = 0; // the pieces of recordings that read this aliyah (see setAudio)
  const shamiHere = () => st.division === 'shami' && info.shami?.length > 0;
  async function loadPortion() {
    const id = st.id, got = await json(`torah/${id}/info.json`);
    if (id !== st.id) return; // another portion was chosen meanwhile
    info = got;
    divSeg.hidden = !info.shami?.length; // readings with one division only (haftarot, some holidays)
    parts = shamiHere()
      ? [...info.shami.map(p => ({ ...p, name: info.parts.find(b => b.n === p.n)?.name ?? p.n, credit: info.parts.find(b => b.n === p.n)?.credit ?? info.parts[0]?.credit, file: `s${p.n}`, shami: true })),
        ...info.parts.filter(p => p.haftara).map(p => ({ ...p, file: p.n }))]
      : info.parts.map(p => ({ ...p, file: p.n }));
    if (!parts.some(p => p.n === st.n)) st.n = parts[0].n;
    chips.replaceChildren(...parts.map(p => el('button', { type: 'button', textContent: p.haftara ? 'הפטרה' : p.name, ariaPressed: String(p.n === st.n), onclick: () => { st.n = p.n; save(); loadPart(); } })));
    await loadPart();
  }
  async function loadPart() {
    [...chips.children].forEach((b, k) => b.ariaPressed = String(parts[k].n === st.n));
    // the chosen aliyah into view in its row; only the row moves, not the page or the side column
    const chip = chips.children[parts.findIndex(p => p.n === st.n)], keep = [scrollY, side.scrollTop];
    chip?.scrollIntoView({ inline: 'center', block: 'nearest' });
    scrollTo(scrollX, keep[0]); side.scrollTop = keep[1];
    const mine = part = parts.find(p => p.n === st.n);
    loading = true; drawing++; // nothing is drawn until the text and the marks of this aliyah are here
    const data = await json(`torah/${st.id}/${part.file}.json`).catch(e => { if (part === mine) loading = false; throw e; });
    if (part !== mine) return;
    loading = false;
    words = data.lines;
    layout = data.pos ? data : null; // the place of each word on the tikkun page, when copied
    // the chazanim who recorded this aliyah; the one chosen before if he did
    const here = info.chazan.filter(c => part.audio.includes(c.code));
    chazanSel.replaceChildren(...here.map(c => el('option', { value: c.code, textContent: c.name })));
    if (!here.some(c => c.code === st.chazan)) st.chazan = (here.find(c => part.timed.includes(c.code)) ?? here[0])?.code ?? '';
    chazanSel.value = st.chazan;
    times = data.words;
    cuts = data.clips ?? null;
    setAudio();
    draw();
  }
  function setAudio() {
    const c = info.chazan.find(x => x.code === st.chazan);
    // Usually one recording reads the aliyah. Where the recordings are divided otherwise than the text (וזאת הברכה), the
    // aliyah is played from pieces: [file, first word, last word, from, to] (tenths of a second; to = -1: to its end).
    clips = cuts?.[st.chazan] ?? [[part.file, 0, Infinity, 0, -1]];
    setClip(0);
    credit.textContent = part.credit || '';
    credit.hidden = !part.credit;
    chazanLine.textContent = c?.short || c?.credit || '';
  }
  function setClip(k, at = clips[k][3] / 10) {
    clip = k;
    const [file, a, b] = clips[k], shami = file.startsWith('s');
    const folder = shami ? info.audio.replace('/data/seferTora/', '/data/seferTora-shami/') : info.audio;
    audio.src = `${SITE}${folder.split('/').map(encodeURIComponent).join('/')}${file.replace(/^s/, '')}${st.chazan}.mp3`;
    audio.playbackRate = st.speed;
    if (at > 0) audio.addEventListener('loadedmetadata', () => { audio.currentTime = at; }, { once: true });
    setLoop();
    timedNote.textContent = times?.[st.chazan]?.slice(a * 2, b * 2 + 2).some(t => t >= 0) ? 'המילה הנקראת מודגשת' : 'להקלטה הזו אין הדגשת מילים';
  }
  // a whole recording repeats by itself; pieces are repeated by nextClip
  const pieces = () => clips.length > 1 || clips[0]?.[3] > 0 || clips[0]?.[4] >= 0;
  function setLoop() { audio.loop = loop.ariaPressed === 'true' && !pieces(); }
  function nextClip() {
    const more = clip + 1 < clips.length, again = loop.ariaPressed === 'true';
    if (!pieces()) return;
    if (!more && !again) audio.pause();
    setClip(more ? clip + 1 : 0);
    if (more || again) audio.play().catch(() => {});
  }
  chazanSel.onchange = () => { st.chazan = chazanSel.value; save(); const playing = !audio.paused; setAudio(); if (playing) audio.play().catch(() => {}); };
  pick.onchange = () => { st.id = +pick.value; st.n = '1'; save(); loadPortion(); };

  const clean = t => t.replace(TAAMIM, '').replace(NIKUD, '').replace(MARKS, '').replace(/[־]/g, ' ').trim();
  // A word of the reading. At a stop (מעמידים) its te'am is shown in red: a red copy under a black copy without it.
  // The red of the te'amim מעמידים is drawn by the font (Keter YG Red: those te'amim are red in it, and nothing else
  // is). The one te'am that is a stop only on some words, geresh, is coloured here with a red copy under the word.
  const RED_IN_FONT = /[\u0591\u0592\u0593\u0594\u0595\u0597\u059B\u059E\u05A0\u05A1]/;
  function readWord(t, f, stop, k) {
    const span = el('span', { className: 'tr-w', onclick: () => seek(k) });
    if (f & 2) span.classList.add('last');
    if (f & 1 && stop && !RED_IN_FONT.test(stop)) {
      const plain = stop ? t.split(stop).join('') : t.replace(TAAMIM, '');
      span.classList.add('mm');
      span.append(el('span', { className: 'red', ariaHidden: 'true', textContent: t }), el('span', { className: 'ink', textContent: plain }));
      span.setAttribute('aria-label', t);
    } else span.textContent = t;
    return span;
  }
  // ---- the tikkun page: each word where the printed tikkun has it (x and width in % of the page), the verse and
  // chapter numbers in the margin as printed, the marks among the words ("(שני)", "❧ג'ד'ו'☙"), and ☆ in the space
  // between paragraphs. The clean text, on the left, has its words at the same places.
  function drawPage() {
    spans = [];
    const flat = words.flatMap(l => l[2].flat());
    const pos = k => [layout.pos[k * 2], layout.pos[k * 2 + 1]];
    let i = 0;
    const lines = words.map(([v, split, segs], li) => {
      const read = el('div', { className: 'tp-read' }), plain = el('div', { className: 'tp-clean', ariaHidden: 'true' });
      const place = (node, x, w) => { node.style.left = `${x}%`; node.style.width = `${w}%`; return node; };
      segs.forEach(sg => {
        for (const w of sg) {
          const [t, f = 0, stop] = Array.isArray(w) ? w : [w];
          const k = i++;
          const [x, wd] = pos(k);
          spans[k] = place(readWord(t, f, stop, k), x, wd);
          read.append(spans[k]);
          plain.append(place(el('span', { className: 'tp-w', textContent: clean(t) }), x, wd));
        }
      });
      // the margin, as printed on the page (verse number, and the chapter at its verse א)
      const m = layout.margin?.[li];
      if (m?.[0]) read.append(el('span', { className: 'tp-v', textContent: m[0] }));
      if (m?.[1]) read.append(el('span', { className: 'tp-ch', textContent: m[1] }));
      // the stars of the page: ☆ at the Monday and Thursday aliyot, ★ by a Chumash aliyah mark
      for (const [sl, x, kind] of layout.stars ?? []) if (sl === li) read.append(place(el('span', { className: 'tp-star', textContent: kind ? '★' : '☆' }), x - 3, 6));
      for (const [nl, x, w, t] of layout.notes ?? []) {
        if (nl !== li) continue;
        const text = /[❧☙]/.test(t) ? `❧ ${t.replace(/[❧☙]/g, '').trim()} ☙` : t;
        read.append(place(el('span', { className: 'tp-note', textContent: text }), x, w));
      }
      return el('div', { className: 'tp-line' }, read, plain);
    });
    if (i !== flat.length) console.warn('torah: words and places differ');
    scroll.replaceChildren(el('div', { className: 'tp-page' }, lines));
    fitPage();
  }
  // The size: the page as wide as the screen allows (two pages side by side for "קריאה ונקי"), and the letters as
  // large as the words' places on the page allow.
  function fitPage() {
    const both = st.view === 'both';
    const room = scroll.clientWidth - 30;
    const P = Math.min(both ? (room - 24) / 2 : room, 560 * st.size / 1.35);
    scroll.style.setProperty('--P', `${P.toFixed(1)}px`);
    const measure = cls => {
      const ratios = [...scroll.querySelectorAll(cls)].filter(n => n.offsetParent).slice(0, 160).map(n => {
        const w = n.style.width;
        n.style.fontSize = '20px'; n.style.width = 'auto';
        const r = n.getBoundingClientRect().width; n.style.width = w; n.style.fontSize = '';
        return r ? (parseFloat(w) / 100 * P) / r : 0;
      }).filter(Boolean).sort((a, b) => a - b);
      return ratios.length ? 20 * ratios[Math.floor(ratios.length * 0.35)] : 16;
    };
    scroll.style.setProperty('--fr', `${measure('.tp-read .tr-w').toFixed(2)}px`);
    scroll.style.setProperty('--fc', `${measure('.tp-clean .tp-w').toFixed(2)}px`);
  }
  // ---- the tikkun page itself (<aliyah>.pdf, copied from "מן חקנא"): shown as it is, as on their site. On it are
  // painted the red te'amim (the site's rectangles around each te'am מעמיד: the ink inside turns red, the paper stays
  // white), the grey marker of the main stops, and the word being read. The two-column page holds the reading on the
  // right and the text as in the scroll on the left; "קריאה" and "נקי" show one of them.
  let pdfjs = null, pdfDoc = null, pdfFor = '', pdfHere = new Map();
  async function hasPdf() {
    const url = `torah/${st.id}/${part.file}.pdf`;
    if (!pdfHere.has(url)) pdfHere.set(url, await fetch(url, { method: 'HEAD' }).then(r => r.ok && /pdf/.test(r.headers.get('content-type') ?? 'pdf')).catch(() => false));
    return pdfHere.get(url) ? url : null;
  }
  async function drawPdf(url, my) {
    // what this page is drawn with: another aliyah may be chosen while it loads, and its marks are not this page's
    const [words_, layout_] = [words, layout];
    if (!pdfjs) { pdfjs = await import(new URL('vendor/pdf.min.mjs', location.href).href); pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href; }
    if (my !== drawing) return;
    if (pdfFor !== url) { const doc = await pdfjs.getDocument({ url, isEvalSupported: false }).promise; if (my !== drawing) return; pdfDoc = doc; pdfFor = url; }
    const page = await pdfDoc.getPage(1);
    if (my !== drawing) return;
    // the page size: most of these pages do not start at 0 (their box starts 2 or 3 points in), so the size is
    // end minus start; with the end alone the red te'amim and the word boxes sat 2 or 3 points off the letters
    const Wb = page.view[2] - page.view[0], Hb = page.view[3] - page.view[1];
    const [Wr, Hr] = layout_.size ?? [211, Hb];
    const off = Wb - Wr; // the reading column is the right part of the page
    const [x0, x1] = st.view === 'read' ? [off, Wb] : st.view === 'clean' ? [0, off] : [0, Wb];
    const cssW = Math.round((scroll.clientWidth - 12) * Math.min(1.6, Math.max(.8, st.size / 1.35)));
    const k = cssW / (x1 - x0), dpr = Math.min(3, devicePixelRatio || 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((x1 - x0) * k * dpr); canvas.height = Math.round(Hb * k * dpr);
    canvas.style.width = cssW + 'px';
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: k * dpr, offsetX: -x0 * k * dpr }) }).promise;
    if (my !== drawing) return;
    const X = (x) => (off + x / 100 * Wr - x0) * k; // % of the reading page → css px on the canvas
    const Y = (y) => y / 100 * Hr * k;
    // the red te'amim: "screen" turns the black ink red and leaves the white paper white
    if (st.stops && st.view !== 'clean' && layout_.red?.length) {
      ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = '#d0021b';
      for (let i = 0; i < layout_.red.length; i += 4) {
        const [x, y, w, h] = layout_.red.slice(i, i + 4);
        ctx.fillRect((X(x) - .6) * dpr, (Y(y) - .6) * dpr, (w / 100 * Wr * k + 1.2) * dpr, (h / 100 * Hr * k + 1.2) * dpr);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // the words: a box over each word of the reading, for the grey stops, the word being read, and a tap to hear it
    const box = el('div', { className: 'tp-pdf', style: `width:${cssW}px` }, canvas);
    spans = [];
    if (st.view !== 'clean' && layout_.box) {
      const flags = words_.flatMap(l => l[2].flat()).map(w => (Array.isArray(w) ? w[1] ?? 0 : 0));
      for (let i = 0; i * 4 < layout_.box.length; i++) {
        const [x, y, w, h] = layout_.box.slice(i * 4, i * 4 + 4);
        const d = el('div', { className: `tp-hit${flags[i] & 2 ? ' last' : ''}`, onclick: () => seek(i) });
        Object.assign(d.style, { left: X(x) + 'px', top: Y(y) + 'px', width: w / 100 * Wr * k + 'px', height: h / 100 * Hr * k + 'px' });
        spans[i] = d; box.append(d);
      }
    }
    scroll.replaceChildren(box);
    lit = -1; tick();
  }
  async function draw() {
    if (loading) return;
    const my = ++drawing; // a page still being drawn for the aliyah before this one is dropped
    const url = part && !part.haftara && layout ? await hasPdf() : null;
    if (my !== drawing) return;
    scroll.classList.toggle('tr-pdf', !!url);
    if (url) { scroll.classList.remove('tr-page', 'tr-flow', 'tr-both', 'tr-only-read', 'tr-only-clean'); drawPdf(url, my); return; }
    scroll.classList.toggle('tr-page', !!layout && !part?.haftara);
    scroll.classList.toggle('tr-both', st.view === 'both' && !part?.haftara);
    scroll.classList.toggle('tr-only-read', st.view === 'read' || !!part?.haftara);
    scroll.classList.toggle('tr-only-clean', st.view === 'clean' && !part?.haftara);
    if (layout && !part?.haftara) { drawPage(); return; }
    drawFlow();
  }
  function drawFlow() {
    spans = [];
    let i = 0;
    scroll.classList.toggle('tr-flow', !!part?.haftara);
    scroll.replaceChildren(...words.map(([v, split, segs, short]) => {
      const read = el('div', { className: 'tr-read' }), plain = el('div', { className: 'tr-clean', ariaHidden: 'true' });
      segs.forEach((sg, j) => {
        if (j) { read.append(el('span', { className: 'tr-star', textContent: ' ' })); plain.append(el('span', { className: 'tr-star', textContent: ' ' })); }
        const r = el('span', { className: 'tr-part' }), c = el('span', { className: 'tr-part' });
        for (const w of sg) {
          const [t, f = 0, stop] = Array.isArray(w) ? w : [w];
          const k = i++;
          spans[k] = readWord(t, f, stop, k);
          r.append(spans[k], f & 4 ? '' : ' ');
          c.append(clean(t), ' ');
        }
        read.append(r); plain.append(c);
      });
      return el('div', { className: `tr-line${split ? ' split' : ''}${short ? ' short' : ''}` }, v ? el('span', { className: 'tr-v', textContent: v }) : '', read, plain);
    }));
    fit();
  }
  // A line of the scroll stays one row, as in the printed tikkun: when the longest line does not fit, the text is made
  // smaller (never larger than the size chosen with א+ / א-).
  function fit() {
    if (scroll.classList.contains('tr-pdf')) { clearTimeout(fit.t); fit.t = setTimeout(draw, 200); return; }
    if (layout && !part?.haftara) { fitPage(); return; }
    scroll.style.fontSize = `${st.size}rem`;
    scroll.style.removeProperty('--rw'); scroll.style.removeProperty('--cw');
    if (part?.haftara) return;
    scroll.classList.add('tr-measure');
    const widest = sel => Math.max(0, ...[...scroll.querySelectorAll(sel)].filter(c => c.offsetParent).map(c => [...c.children].reduce((a, x) => a + x.getBoundingClientRect().width, 0)));
    const rw = widest('.tr-read'), cw = widest('.tr-clean');
    scroll.classList.remove('tr-measure');
    const gap = parseFloat(getComputedStyle(scroll).fontSize) * 2;
    const both = st.view === 'both';
    const need = (st.view !== 'clean' ? rw : 0) + (st.view !== 'read' ? cw : 0) + (both ? gap : 0);
    const room = scroll.clientWidth - 44; // the padding, and room for the verse numbers
    const k = need > room ? room / need : 1;
    if (k < 1) scroll.style.fontSize = `${(st.size * k).toFixed(3)}rem`;
    scroll.style.setProperty('--rw', `${Math.ceil(rw * k) + 2}px`);
    scroll.style.setProperty('--cw', `${Math.ceil(cw * k) + 2}px`);
  }
  new ResizeObserver(() => requestAnimationFrame(fit)).observe(scroll);
  document.fonts?.ready.then(() => fit());
  function seek(k) {
    const tm = times?.[st.chazan];
    if (!tm || tm[k * 2] < 0) return;
    const c = clips.findIndex(c => k >= c[1] && k <= c[2]);
    if (c >= 0 && c !== clip) setClip(c, tm[k * 2] / 10);
    else audio.currentTime = tm[k * 2] / 10;
    audio.play().catch(() => {});
  }
  // light up the word being read
  let lit = -1;
  function tick() {
    const tm = times?.[st.chazan], t = audio.currentTime * 10, [, a, b, , to] = clips[clip] ?? [];
    if (to >= 0 && t >= to) { nextClip(); return; }
    if (!tm) return;
    let k = -1;
    for (let j = a; j < tm.length / 2 && j <= b; j++) { if (tm[j * 2] >= 0 && tm[j * 2] <= t) k = j; else if (tm[j * 2] > t) break; }
    // a stretch whose times are not known: no word is lit, rather than a wrong one
    if (k >= 0 && k < b && tm[k * 2 + 2] < 0 && t > tm[k * 2 + 1] + 10) k = -1;
    if (k === lit) return;
    spans[lit]?.classList.remove('now');
    lit = k;
    const s = spans[k];
    if (!s) return;
    s.classList.add('now');
    if (follow.ariaPressed === 'true') { const r = s.getBoundingClientRect(); if (r.top < 140 || r.bottom > innerHeight - 140) s.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }
  audio.addEventListener('timeupdate', tick);
  audio.addEventListener('seeked', () => { const from = clips[clip]?.[3] / 10; if (audio.currentTime < from - .3) audio.currentTime = from; else tick(); });
  audio.addEventListener('ended', nextClip);
  let raf = 0;
  audio.addEventListener('play', () => { const loopT = () => { tick(); raf = requestAnimationFrame(loopT); }; cancelAnimationFrame(raf); raf = requestAnimationFrame(loopT); });
  audio.addEventListener('pause', () => cancelAnimationFrame(raf));

  await loadPortion();
}

export const TORAH_ICON = ICONS.scroll;
