// קריאת התורה: the weekly portion, by aliyah, with recordings of Yemenite chazanim, the word being read lit up,
// and the places where the reader pauses (מעמידים). Text and timings: data/torah (tools/torah/import.mjs, from
// "מן חקנא", minhagane.com, with written permission). The recordings are played from minhagane.com.
import { HDate, Sedra, Locale } from '@hebcal/core';
import { ICONS } from '../icons.js';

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

// The portion read this Shabbat (or the next one), as named in the list of readings.
const ALIAS = { 'בא': 'כי אני הכבדתי (בא)', 'מצורע': 'זאת תהיה', 'שלח': 'שלח לך' };
const loose = s => s.replace(/[וי״"'\s]/g, '');
function thisWeek(list, il) {
  let d = new HDate();
  for (let k = 0; k < 4; k++, d = new HDate(d.abs() + 7)) {
    const r = new Sedra(d.getFullYear(), il).lookup(d);
    if (r.chag) continue;
    const names = r.parsha.map(p => Locale.gettext(p, 'he-x-NoNikud'));
    const want = names.length > 1 ? loose(names.join('-')) : loose(ALIAS[names[0]] ?? names[0]);
    const hit = list.find(p => loose(p.name) === want);
    if (hit) return hit;
  }
  return null;
}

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
.tr-scroll { background: #fffdf6; color: #17130c; border-radius: 16px; padding: 18px 14px 18px 26px; box-shadow: inset 0 0 0 1px #ecdfc0; font-family: "Frank Ruhl Libre", "Noto Serif Hebrew", "David", serif; }
.tr-line { display: flex; gap: 0; position: relative; line-height: 2.05; }
.tr-line .tr-seg2 { flex: 1; text-align: justify; text-align-last: justify; }
.tr-line.split .tr-seg2 + .tr-seg2 { margin-inline-start: 2.2em; }
.tr-v { position: absolute; inset-inline-end: -22px; font: 600 .62rem var(--sans); color: #a08a5c; top: .55em; }
.tr-flow .tr-line { display: block; }
.tr-flow .tr-line { margin-bottom: .2em; }
.tr-flow .tr-line .tr-seg2 { display: inline; }
.tr-flow .tr-v { position: static; margin-inline-end: 4px; }
.tr-w { border-radius: 4px; padding: 0 1px; cursor: pointer; }
.tr-w.now { background: rgba(255, 210, 70, .75); box-shadow: 0 0 0 2px rgba(255, 210, 70, .75); }
.tr-stops .tr-w.f2::after { content: "|"; color: #c0392b; font: 700 .9em var(--sans); margin-inline-start: 2px; }
.tr-note { font: 400 .78rem var(--sans); color: var(--muted, #6b5f49); text-align: center; margin: 8px 0 0; }
html.dark .tr-scroll, body.night .tr-scroll { background: #11141a; color: #ece5d3; box-shadow: inset 0 0 0 1px #2a2f38; }
html.dark .tr-w.now { background: rgba(255, 210, 70, .35); box-shadow: none; }
`;
let styled = false;

export async function renderTorah(container, { il = true } = {}) {
  if (!styled) { document.head.append(el('style', { textContent: CSS })); styled = true; }
  const hero = el('header', { className: 'hero' }, el('h1', { className: 'gold', textContent: 'קריאת התורה' }), el('p', { className: 'sub', textContent: 'תיקון קוראים והקלטות של חזנים תימנים' }));
  const body = el('div', { className: 'stack lift', style: 'gap:12px' }, el('p', { className: 'sub', textContent: 'טוען…' }));
  container.replaceChildren(hero, body);

  let list;
  try { list = await json('torah/index.json'); } catch { body.replaceChildren(el('p', { className: 'err', textContent: 'טעינת רשימת הפרשות נכשלה.' })); return; }
  const saved = store.get();
  const st = { id: saved.id ?? thisWeek(list, il)?.id ?? list[0].id, n: saved.n ?? '1', chazan: saved.chazan ?? '', view: saved.view ?? 'taamim', stops: saved.stops ?? true, size: saved.size ?? 1.35, speed: saved.speed ?? 1 };
  const save = () => store.set({ id: st.id, n: st.n, chazan: st.chazan, view: st.view, stops: st.stops, size: st.size, speed: st.speed });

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
  const seg = (options, key) => el('div', { className: 'tr-seg', role: 'group' }, options.map(([v, t]) => el('button', { type: 'button', textContent: t, ariaPressed: String(st[key] === v), onclick: e => { st[key] = v; save(); [...e.target.parentElement.children].forEach(b => b.ariaPressed = String(b === e.target)); draw(); } })));
  const stopsBtn = el('button', { type: 'button', className: 'tr-small', textContent: 'מעמידים', ariaPressed: String(st.stops), title: 'סימון המקומות שבהם עוצרים', onclick: () => { st.stops = !st.stops; stopsBtn.ariaPressed = String(st.stops); scroll.classList.toggle('tr-stops', st.stops); save(); } });
  const zoom = k => { st.size = Math.min(2.4, Math.max(1, +(st.size + k).toFixed(2))); scroll.style.fontSize = `${st.size}rem`; save(); };
  const audio = el('audio', { controls: true, preload: 'metadata' });
  const speed = el('select', { ariaLabel: 'מהירות' }, [0.75, 1, 1.25, 1.5].map(v => el('option', { value: v, textContent: `×${v}` })));
  speed.value = st.speed;
  speed.onchange = () => { st.speed = +speed.value; audio.playbackRate = st.speed; save(); };
  const loop = el('button', { type: 'button', className: 'tr-small', textContent: '↻ חזרה', ariaPressed: 'false', onclick: () => { audio.loop = !audio.loop; loop.ariaPressed = String(audio.loop); } });
  const follow = el('button', { type: 'button', className: 'tr-small', textContent: 'גלילה', ariaPressed: 'true', title: 'הטקסט נגלל עם הקריאה', onclick: () => { follow.ariaPressed = String(follow.ariaPressed !== 'true'); } });
  const credit = el('p', { className: 'tr-note' });
  const timedNote = el('span');
  const scroll = el('div', { className: `tr-scroll${st.stops ? ' tr-stops' : ''}`, style: `font-size:${st.size}rem` });

  body.replaceChildren(
    el('section', { className: 'card' },
      el('div', { className: 'tr-bar' }, el('label', {}, 'פרשה', pick), el('label', {}, 'חזן', chazanSel)),
      el('div', { style: 'margin-top:10px' }, chips),
      el('div', { className: 'tr-tools', style: 'margin-top:8px' },
        seg([['taamim', 'טעמים'], ['nikud', 'ניקוד'], ['tikun', 'תיקון']], 'view'),
        el('div', { style: 'display:flex;gap:6px' }, stopsBtn,
          el('button', { type: 'button', className: 'tr-small', textContent: 'א-', ariaLabel: 'הקטנת הכתב', onclick: () => zoom(-0.1) }),
          el('button', { type: 'button', className: 'tr-small', textContent: 'א+', ariaLabel: 'הגדלת הכתב', onclick: () => zoom(0.1) })))),
    el('section', { className: 'card tr-player' }, audio, el('div', { className: 'tr-row' }, el('div', { style: 'display:flex;gap:6px;align-items:center' }, speed, loop, follow), timedNote)),
    scroll, credit);

  let info = null, part = null, words = [], times = null, spans = [];
  async function loadPortion() {
    info = await json(`torah/${st.id}/info.json`);
    if (!info.parts.some(p => p.n === st.n)) st.n = info.parts[0].n;
    chips.replaceChildren(...info.parts.map(p => el('button', { type: 'button', textContent: p.haftara ? 'הפטרה' : p.name, ariaPressed: String(p.n === st.n), onclick: () => { st.n = p.n; save(); loadPart(); } })));
    await loadPart();
  }
  async function loadPart() {
    [...chips.children].forEach((b, k) => b.ariaPressed = String(info.parts[k].n === st.n));
    chips.children[info.parts.findIndex(p => p.n === st.n)]?.scrollIntoView({ inline: 'center', block: 'nearest' });
    part = info.parts.find(p => p.n === st.n);
    const data = await json(`torah/${st.id}/${st.n}.json`);
    words = data.lines;
    // the chazanim who recorded this aliyah; the one chosen before if he did
    const here = info.chazan.filter(c => part.audio.includes(c.code));
    chazanSel.replaceChildren(...here.map(c => el('option', { value: c.code, textContent: c.name })));
    if (!here.some(c => c.code === st.chazan)) st.chazan = (here.find(c => part.timed.includes(c.code)) ?? here[0])?.code ?? '';
    chazanSel.value = st.chazan;
    times = data.words;
    setAudio();
    draw();
  }
  function setAudio() {
    const c = info.chazan.find(x => x.code === st.chazan);
    audio.src = `${SITE}${info.audio.split('/').map(encodeURIComponent).join('/')}${st.n}${st.chazan}.mp3`;
    audio.playbackRate = st.speed;
    const timed = !!times?.[st.chazan];
    timedNote.textContent = timed ? 'המילה הנקראת מודגשת' : 'להקלטה הזו אין הדגשת מילים';
    credit.textContent = [part.credit, c?.credit, 'באדיבות אתר "מן חקנא"'].filter(Boolean).join(' · ');
  }
  chazanSel.onchange = () => { st.chazan = chazanSel.value; save(); const playing = !audio.paused; setAudio(); if (playing) audio.play().catch(() => {}); };
  pick.onchange = () => { st.id = +pick.value; st.n = '1'; save(); loadPortion(); };

  function shown(t) {
    if (st.view === 'nikud') return t.replace(TAAMIM, '');
    if (st.view === 'tikun') return t.replace(TAAMIM, '').replace(NIKUD, '').replace(MARKS, '').replace(/־/g, ' ');
    return t;
  }
  function draw() {
    spans = [];
    let i = 0;
    scroll.classList.toggle('tr-flow', !!part?.haftara);
    scroll.replaceChildren(...words.map(([v, split, segs]) => el('div', { className: `tr-line${split ? ' split' : ''}` },
      v ? el('span', { className: 'tr-v', textContent: v }) : '',
      segs.map(s => el('div', { className: 'tr-seg2' }, s.flatMap(w => {
        const [t, f] = Array.isArray(w) ? w : [w, 0];
        const k = i++;
        const span = el('span', { className: `tr-w${f & 2 ? ' f2' : ''}`, textContent: shown(t), onclick: () => seek(k) });
        spans[k] = span;
        return [span, f & 4 && st.view !== 'tikun' ? '' : ' '];
      }))))));
  }
  function seek(k) {
    const tm = times?.[st.chazan];
    if (!tm || tm[k * 2] < 0) return;
    audio.currentTime = tm[k * 2] / 10;
    audio.play().catch(() => {});
  }
  // light up the word being read
  let lit = -1;
  function tick() {
    const tm = times?.[st.chazan];
    if (!tm) return;
    const t = audio.currentTime * 10;
    let k = -1;
    for (let j = 0; j < tm.length / 2; j++) { if (tm[j * 2] >= 0 && tm[j * 2] <= t) k = j; else if (tm[j * 2] > t) break; }
    if (k === lit) return;
    spans[lit]?.classList.remove('now');
    lit = k;
    const s = spans[k];
    if (!s) return;
    s.classList.add('now');
    if (follow.ariaPressed === 'true') { const r = s.getBoundingClientRect(); if (r.top < 140 || r.bottom > innerHeight - 140) s.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }
  audio.addEventListener('timeupdate', tick);
  audio.addEventListener('seeked', tick);
  let raf = 0;
  audio.addEventListener('play', () => { const loopT = () => { tick(); raf = requestAnimationFrame(loopT); }; cancelAnimationFrame(raf); raf = requestAnimationFrame(loopT); });
  audio.addEventListener('pause', () => cancelAnimationFrame(raf));

  await loadPortion();
}

export const TORAH_ICON = ICONS.scroll;
