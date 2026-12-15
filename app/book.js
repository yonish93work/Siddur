// A siddur shown as its own printed pages, like תפילת שלמה (the Tichlal of מן חקנא, רינת ישראל): its contents, the
// prayers of the day built from its parts, the contents tab and quick access. The pages open in the app's reader
// (app/reader.js through host.show), with page-turning, two pages sideways, the jump menu, resume and night mode.
//
// What is said on which day comes from two places:
//   - whole parts: the siddur's plan leaves out a part that is not said today (תחנון on a day without it...);
//   - boxes on the page (data/<dir>/days.json: [{ n, r: [x0, y0, x1, y1], when, what }]): an addition said today is
//     painted (yellow by default), one not said today is hidden in the page colour, as in תפילת שלמה. `when` names
//     a rule in WHEN below. "notes" boxes (when: 'note') are printed notes, hidden unless the setting
//     "הערות בשולי הדף" is on.
import { registerSiddur, host } from './siddurim.js';
import { ICONS } from './icons.js';
import { HDate } from '@hebcal/core';
import { dayInfo } from './logic/calendar.js';

export function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false && k !== '') n.append(k);
  return n;
}
export const range = (a, z) => Array.from({ length: Math.max(0, z - a + 1) }, (_, k) => a + k);
// The last page of a part: the page before the next part that starts on a later page (or that page itself, when the
// next part starts on it in the middle: shared, in the Tichlal).
export const endOf = (list, k) => { const next = list.slice(k + 1).find(e => e.page > list[k].page); return next ? next.page - (next.shared ? 0 : 1) : list[k].page; };

const torahDay = i => [1, 4].includes(i.weekday) || !!(i.roshChodesh || i.chanukah || i.purim || i.fast || i.cholHamoed);
// The rules a box on the page can name. (info: dayInfo of the prayer's date; prayer: shacharit / mincha / arvit)
export const WHEN = {
  ayt: i => !!i.ayt,                                   // the Ten Days of Repentance
  aytOrFast: i => !!(i.ayt || i.fast),                 // אבינו מלכנו
  shabbat: i => !!i.shabbat,
  geshem: i => !!i.geshem, tal: i => !i.geshem,        // משיב הרוח / מוריד הטל
  winter: i => !!i.barech, summer: i => !i.barech,     // ברך עלינו / ברכנו
  rc: i => !!i.roshChodesh, moed: i => !!i.cholHamoed,
  musaf: i => !!(i.roshChodesh || i.cholHamoed), noMusaf: i => !(i.roshChodesh || i.cholHamoed), // מגדול / מגדיל
  yaale: i => !!(i.roshChodesh || i.cholHamoed),       // יעלה ויבוא
  pesach: i => i.cholHamoed === 'pesach', sukkot: i => i.cholHamoed === 'sukkot',
  chanukah: i => !!i.chanukah, purim: i => !!i.purim, nisim: i => !!(i.chanukah || i.purim),
  fast: i => !!i.fast, av: i => i.fast === 'av', notAv: i => !!i.fast && i.fast !== 'av',
  motzash: i => !!(i.afterShabbat || i.afterYomTov), afterShabbat: i => !!i.afterShabbat,
  omer: i => !!i.omer,
  tachanun: (i, p) => !(p === 'mincha' ? i.noTachanunMincha : i.noTachanun),
  noTachanun: (i, p) => !!(p === 'mincha' ? i.noTachanunMincha : i.noTachanun),
  torah: torahDay,
  monThu: (i, p) => [1, 4].includes(i.weekday) && !i.noTachanun, // the longer supplications of Monday and Thursday
  fastChazan: (i, p) => !!i.fast && p !== 'arvit',   // עננו and ברכת כהנים in the chazan's repetition
  // שיר של יום: the psalm of the weekday (Sunday = day0), and those of some days
  day0: i => i.weekday === 0, day1: i => i.weekday === 1, day2: i => i.weekday === 2, day3: i => i.weekday === 3, day4: i => i.weekday === 4, day5: i => i.weekday === 5,
  fastPsalm: i => (!!i.fast && !['esther', 'av'].includes(i.fast)) || !!i.purim, esther: i => i.fast === 'esther',
  avel: i => !!i.avel, chatan: i => !!i.chatan,
  never: () => false,                                  // instructions the app carries out by itself
};

// cfg: { id, dir, name, nusach, family, credit, plan(prayer, info, list) -> segments, tiles: { key: title }, groups }
export function bookSiddur(cfg) {
  const get = n => fetch(`${cfg.dir}/${n}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  let contents = null, book = null, days = null;
  const load = () => (contents ??= get('contents'));
  const loadBook = () => (book ??= Promise.all([get('book'), get('crops')]).then(([b, crops]) => ({ ...b, crops, idx: { label: n => String(n), first: l => +l } })));
  const loadDays = () => (days ??= get('days').catch(() => []));
  const find = (list, key) => { const k = list.findIndex(e => e.title === key || e.path === key); return k >= 0 ? k : list.findIndex(e => e.title.includes(key)); };

  // The parts of the contents that fall in pages from-to, each a section of the plan.
  const sections = (list, from, to) => {
    const out = [];
    list.forEach((e, k) => { if (e.page >= from && e.page <= to) out.push({ title: e.title, why: '', pages: range(e.page, Math.min(endOf(list, k), to)) }); });
    if (!out.length || out[0].pages[0] > from) out.unshift({ title: 'פתיחה', why: '', pages: range(from, (out[0]?.pages[0] ?? to + 1) - 1) });
    return out;
  };

  // The boxes of the day on the pages of the plan: marks (said today) and skips (not said today).
  const paint = (plan, info, prayer, boxes) => {
    const pages = new Set(plan.segments.flatMap(s => s.pages));
    const add = (map, n, r) => { if (!map.has(n)) map.set(n, []); map.get(n).push(r); };
    plan.marks = new Map(); plan.skips = new Map();
    for (const b of boxes) {
      if (!pages.has(b.n) || b.when === 'note') continue;
      // "avel+tachanun": both
      const rule = b.when.includes('+') ? (i, p) => b.when.split('+').every(w => WHEN[w]?.(i, p)) : WHEN[b.when];
      if (!rule) continue;
      if (info && rule(info, prayer)) { if (b.mark !== false) add(plan.marks, b.n, b.r); } else if (info) add(plan.skips, b.n, b.r);
    }
  };

  // Open pages in the reader. resume: how to come back here from "continue where I stopped".
  async function show(plan, resume, startAt, info, prayer) {
    const [bk, boxes] = await Promise.all([loadBook(), loadDays()]);
    paint(plan, info, prayer, boxes);
    // printed notes (when: 'note') are covered unless the setting asks for them, like the side notes of תפילת שלמה
    const crops = bk.crops.map(c => c.slice());
    for (const b of boxes) if (b.when === 'note' && crops[b.n - 1]) crops[b.n - 1][6] = [...crops[b.n - 1][6], b.r];
    host.show(plan, startAt, { kind: 'book', siddur: cfg.id, ...resume }, { ...bk, crops });
  }
  // A part opened from the contents or quick access: with today's marks (today = dayInfo of today, from the app).
  let today = null;
  async function openPages(title, from, to, { sub = '', startAt } = {}) {
    show({ title, sub: sub || `${cfg.name} · עמ' ${from}–${to}`, segments: [{ title, why: '', pages: range(from, to) }] }, { title, from, to }, startAt, today);
  }
  // key: a part (its title, or its path on the site), or "#gate" for a whole gate of the contents
  async function openPart(key) {
    const list = await load();
    if (key.startsWith('#')) {
      const ks = list.map((e, k) => [e, k]).filter(([e]) => e.gate === key.slice(1)).map(([, k]) => k);
      if (ks.length) openPages(key.slice(1), list[ks[0]].page, endOf(list, ks.at(-1)));
      return;
    }
    const k = find(list, key);
    if (k >= 0) openPages(list[k].title, list[k].page, endOf(list, k));
  }
  const NAMES = { shacharit: 'שחרית', mincha: 'מנחה', arvit: 'ערבית' };
  async function openPrayer(prayer, info, startAt) {
    const list = await load();
    const segments = cfg.plan(prayer, info, list, { sections, find, endOf: k => endOf(list, k) });
    show({ title: NAMES[prayer], sub: info.d.renderGematriya(true), segments }, { title: NAMES[prayer], prayer, civil: iso(info.d.greg()), il: info.il }, startAt, info, prayer);
  }
  const iso = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  async function reopen(r) {
    if (r.prayer && r.civil) {
      const [y, m, d] = r.civil.split('-').map(Number);
      return openPrayer(r.prayer, dayInfo(new HDate(new Date(y, m - 1, d)), { il: r.il ?? true }), r.n);
    }
    return openPages(r.title, r.from, r.to, { startAt: r.n });
  }

  // ---- the contents tab, by gates
  let wantGroup = null;
  async function renderBrowse(container, info) {
    today = info ?? today;
    container.replaceChildren(el('header', { className: 'hero' }, el('h1', { className: 'gold', textContent: cfg.name }), el('p', { className: 'sub', textContent: cfg.sub ?? cfg.nusach })));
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
    container.append(el('div', { className: 'stack lift', style: 'gap:12px' }, ...groups, el('p', { className: 'draft', textContent: cfg.credit })));
    const g = wantGroup && groups.find(x => x.querySelector('summary b').textContent === wantGroup);
    wantGroup = null;
    if (g) { g.open = true; g.scrollIntoView({ block: 'start' }); }
  }

  registerSiddur(cfg.id, {
    name: cfg.name, nusach: cfg.nusach, family: cfg.family,
    openPrayer, renderBrowse, reopen,
    tile: (key, info) => {
      today = info ?? today;
      if (cfg.tiles[key]) return () => openPart(cfg.tiles[key]);
      const group = cfg.groups?.[key];
      if (group) return () => { wantGroup = group; document.querySelector('#nav [data-go="browse"]')?.click(); };
      return null;
    },
  });
}
