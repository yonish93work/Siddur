// The reading screen: one page at a time like a book (two side by side when the phone lies sideways),
// turned by a swipe, a tap on the page edge or the buttons. Today's additions are painted yellow, and what is
// printed next to them but not said today is painted grey. Double-tap zooms in; the moon button dims the pages.
import { ICONS } from './icons.js';
import { entriesOf, startOf } from './logic/sequence.js';
const $ = id => document.getElementById(id);
// Drawn icons on the reader's buttons (back points right: Hebrew reads right to left).
for (const [id, key] of [['r-back', 'chevronRight'], ['r-menu', 'menu'], ['r-prev', 'chevronRight'], ['r-next', 'chevron']]) $(id).innerHTML = ICONS[key];

let pdfjs = null;
const pdfs = new Map(); // file -> its loading

// The siddur's PDF (siddur.pdf, תפילת שלמה), or another siddur's (options.book.file, e.g. רינת ישראל).
export function loadPdf(onProgress, file = 'siddur.pdf') {
  if (!pdfs.has(file)) pdfs.set(file, (async () => {
    pdfjs = await import(new URL('vendor/pdf.min.mjs', location.href).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href;
    const task = pdfjs.getDocument({
      url: new URL(file, location.href).href,
      // The siddur's old Davka fonts come out broken when the browser draws them as text,
      // so PDF.js draws every letter as a shape straight from the embedded font.
      disableFontFace: true,
      // Fetch the file whole: it comes from the phone's own storage once the app is installed.
      disableRange: true, disableStream: true,
      standardFontDataUrl: new URL('vendor/standard_fonts/', location.href).href,
    });
    task.onProgress = p => onProgress?.(p.total ? p.loaded / p.total : 0);
    return task.promise;
  })().catch(e => { pdfs.delete(file); throw e; }));
  return pdfs.get(file);
}

// Colours for what is said today (settings: "צבע הסימון"); null = no colour.
export const SAY_COLORS = { yellow: 'rgba(255, 214, 0, 0.42)', green: 'rgba(70, 200, 110, 0.36)', blue: 'rgba(70, 150, 255, 0.30)', pink: 'rgba(255, 110, 170, 0.30)', none: null };
const SKIP = 'rgba(120, 120, 120, 0.30)';
const ZOOM = 2.2;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let state = null, wakeLock = null;

// plan: { title, segments: [{ title, why, pages }], notes: Map(pdf -> [text]), marks / skips: Map(pdf -> [[x0,y0,x1,y1]]),
//         general: [text], anchors: [[pdf, name]] }
// options: { book, idx, crops, onError, startAt, onMove(pdf), onReport(where), night, onNight(on) }
export function openReader(plan, options) {
  closeReader();
  const entries = [];
  entries.push(...entriesOf(plan.segments)); // a page that ends one part and starts the next is shown once
  // Another siddur's page with nothing left on it today (a whole page of halacha notes in the Tichlal, or the psalms
  // of the other days) is left out.
  if (options.book && !options.margins) {
    const hide = (options.notToday ?? 'hide') === 'hide';
    const empty = e => {
      const c = options.crops[e.n - 1];
      const boxes = [...(c?.[6] ?? []), ...(hide ? ((e.chazara && plan.chazara) || plan).skips?.get(e.n) ?? [] : [])];
      if (!boxes.length) return false;
      let y = c[1] + 4;
      for (const b of boxes.filter(b => b[2] - b[0] > (c[2] - c[0]) / 2).sort((a, b) => a[1] - b[1])) if (b[1] <= y + 8) y = Math.max(y, b[3]);
      return y >= c[3] - 4;
    };
    const kept = entries.filter(e => !empty(e));
    if (kept.length) entries.splice(0, entries.length, ...kept);
  }
  // A reminder or a coloured box is shown where its page first appears.
  const seen = new Set();
  // (The repetition of the Amida counts on its own: its pages get the reminders of the repetition.)
  for (const e of entries) { const k = `${e.chazara}:${e.n}`; e.first = !seen.has(k); seen.add(k); }

  state = { plan, ...options, entries, at: 0, cache: new Map(), busy: false, pending: 0, zoom: 1 };
  $('r-title').textContent = plan.title;
  $('r-panel').hidden = true;
  setNight(!!options.night, false);
  fillPanel();
  $('reader').hidden = false;
  document.body.classList.add('reading');
  const start = options.startAt ? entries.findIndex(e => e.n === options.startAt) : 0;
  show(Math.max(0, start), 0);
  keepAwake();
  if (options.toast) toast(options.toast, 4500);
}

function toast(text, ms) {
  $('reader').querySelector('.toast')?.remove();
  const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: text });
  t.setAttribute('role', 'status');
  $('reader').append(t);
  setTimeout(() => t.remove(), ms);
}

// A turn past the first or the last page: the page moves a little and comes back, with a note.
function atEdge(spread, dir) {
  if (!reduceMotion()) spread.animate([{ translate: '0' }, { translate: `${dir > 0 ? 14 : -14}px` }, { translate: '0' }], { duration: 260, easing: 'ease-out' });
  toast(dir > 0 ? `סוף ${state.plan.title}` : 'זה הדף הראשון', 1800);
}

// Keep the screen on while praying, if the user wants it (settings: "מסך פעיל") and the phone allows it.
function keepAwake() {
  if (state && state.keepAwake !== false) navigator.wakeLock?.request('screen').then(l => { wakeLock = l; }, () => {});
}

const twoUp = () => innerWidth > innerHeight && innerWidth >= 560;
// The first entry of the spread that holds entry i.
const spreadStart = i => (twoUp() ? i - (i % 2) : i);
const step = () => (twoUp() ? 2 : 1);

async function show(i, dir, focus) {
  const s = state;
  if (!s) return;
  // A tap during the page-turn is kept and done right after it, so quick taps are not lost.
  if (s.busy) { s.pending += Math.sign(dir || i - s.at); return; }
  i = spreadStart(Math.min(Math.max(i, 0), s.entries.length - 1));
  const host = $('r-pages');
  const old = host.querySelector('.spread');
  // Already on the first or last page: no page-turn, only a small nudge and a note.
  if (dir && old && i === s.at) { atEdge(old, dir); return; }
  const spread = document.createElement('div');
  spread.className = 'spread';
  const list = s.entries.slice(i, i + step());
  const sizes = fit(list);
  const boxes = list.map((e, k) => {
    const d = document.createElement('div');
    d.className = 'page';
    d.style.width = `${sizes[k].w}px`;
    d.style.height = `${sizes[k].h}px`;
    const label = s.idx.label(e.n);
    d.setAttribute('role', 'img');
    d.setAttribute('aria-label', label ? `עמוד ${label}` : `דף ${e.n} בקובץ`);
    const wait = document.createElement('span');
    wait.className = 'wait';
    wait.textContent = label ? `עמוד ${label}` : '';
    d.append(wait);
    spread.append(d);
    return d;
  });
  s.at = i;
  updateBars(list);
  s.onMove?.(list[0].n);
  s.busy = true;
  host.classList.toggle('zoomed', s.zoom > 1);
  try {
    const canvases = await Promise.all(list.map((e, k) => drawPage(e, sizes[k])));
    if (state !== s) return;
    canvases.forEach((c, k) => { if (c) boxes[k].replaceChildren(c); });
    host.append(spread);
    if (s.zoom > 1) {
      // Zoomed: scroll to the tapped point, or to the top right corner (where a Hebrew page starts).
      const f = focus ?? { x: 1, y: 0 };
      host.scrollTop = f.y * spread.scrollHeight - host.clientHeight / 2;
      host.scrollLeft = -(1 - f.x) * (spread.scrollWidth - host.clientWidth) || 0;
      if (!focus) { host.scrollTop = 0; host.scrollLeft = 0; }
    }
    if (old) {
      if (dir && s.pageSound) rustle();
      if (dir && s.zoom === 1 && !reduceMotion()) await turn(old, spread, dir);
      old.remove();
    }
  } catch (e) {
    host.append(spread);
    old?.remove();
    s.onError?.(e);
  } finally {
    s.busy = false;
  }
  if (s.pending && state === s) {
    const n = s.pending;
    s.pending = 0;
    return show(s.at + n * step(), Math.sign(n));
  }
  // Get the next pages ready, so turning is instant.
  const ahead = s.entries.slice(i + step(), i + 2 * step());
  if (ahead.length) fit(ahead).forEach((size, k) => drawPage(ahead[k], size).catch(() => {}));
}

// The page sizes that fit the free screen area, keeping each page's shape (times the zoom).
// The size of each page on the screen: as large as the free space allows, for the part of the page actually shown
// (from its first printed line to its last, without what is hidden today). Side by side, both pages get one scale.
function fit(list) {
  const host = $('r-pages');
  const W = host.clientWidth - 8, H = host.clientHeight - 8;
  // Every page gets the same frame (the usual printed height of a page), so no page changes size when turning.
  const parts = list.map(e => { const c = cropOf(e); return { w: c[2] - c[0], h: pageH(e) }; });
  const scale = Math.min(W / parts.reduce((a, p) => a + p.w, 0), H / Math.max(...parts.map(p => p.h))) * state.zoom;
  return parts.map(p => ({ w: Math.floor(p.w * scale), h: Math.floor(p.h * scale) }));
}

async function drawPage(e, size) {
  const s = state;
  const key = `${e.n}:${size.w}:${e.first ? 1 : 0}:${e.chazara ? 1 : 0}`;
  if (s.cache.has(key)) {
    const job = s.cache.get(key);
    s.cache.delete(key); s.cache.set(key, job); // most recently used goes last
    return clone(await job);
  }
  const job = (async () => {
    const [file, k] = fileOf(e.n);
    const page = await (await loadPdf(null, file)).getPage(k);
    const [l, , r] = cropOf(e), [t, b, cut] = shown(e);
    // Sharper than the screen, so zooming in with two fingers stays readable; capped to spare memory.
    const px = Math.min(size.w * Math.min(devicePixelRatio || 1, 3) * (s.zoom > 1 ? 1 : 1.25), 2600);
    const scale = px / (r - l);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((r - l) * scale);
    canvas.height = Math.round((b - t) * scale);
    const ctx = canvas.getContext('2d', { alpha: false });
    await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale, offsetX: -l * scale, offsetY: -t * scale }) }).promise;
    const fill = (boxes, color, mode) => {
      if (!color) return;
      ctx.globalCompositeOperation = mode;
      ctx.fillStyle = color;
      for (const [x0, y0, x1, y1] of boxes ?? []) ctx.fillRect((x0 - l) * scale, (y0 - t) * scale, (x1 - x0) * scale, (y1 - y0) * scale);
      ctx.globalCompositeOperation = 'source-over';
    };
    // Side notes that sit inside the text column are covered in the page colour (setting: "הערות בשולי הדף").
    // (An addition said today that is printed in the margin, like "בעשי"ת לעילא לעילא" in the Ten Days, stays.)
    const L = layerOf(e), keep = L.keep?.get(e.n) ?? [];
    const meets = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    if (!s.margins) fill(s.crops[e.n - 1][6].filter(b => !keep.some(k => meets(b, k))), '#fff', 'source-over');
    if (e.first) {
      // What is not said today: hidden in the page colour (the default), grey, or left as printed.
      const hide = s.notToday ?? 'hide';
      fill(L.skips?.get(e.n), hide === 'hide' ? '#fff' : hide === 'grey' ? SKIP : null, hide === 'hide' ? 'source-over' : 'multiply');
      fill(L.marks?.get(e.n), SAY_COLORS[s.sayColor ?? 'yellow'], 'multiply');
    }
    if (!cut.length) return framed(canvas, scale, e);
    // Parts hidden today in the middle of the page are cut out, so the text that is said fills the screen.
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = Math.round((b - t - cutLength(cut)) * scale);
    const octx = out.getContext('2d', { alpha: false });
    octx.fillStyle = '#fff'; octx.fillRect(0, 0, out.width, out.height); // (a new canvas starts black)
    let from = t, to = 0;
    for (const [y0, y1] of [...cut, [b, b]]) {
      const hgt = Math.round((y0 - from) * scale);
      if (hgt > 0) octx.drawImage(canvas, 0, Math.round((from - t) * scale), canvas.width, hgt, 0, to, canvas.width, hgt);
      to += hgt; from = y1;
    }
    canvas.width = canvas.height = 0;
    return framed(out, scale, e);
  })();
  s.cache.set(key, job);
  while (s.cache.size > 8) {
    const [k, v] = s.cache.entries().next().value;
    s.cache.delete(k);
    v.then(c => { c.width = c.height = 0; }, () => {}); // frees the memory right away on iPhones
  }
  try { return clone(await job); } catch (err) { s.cache.delete(key); throw err; }
}

function clone(src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

// The page-turn: the page lifts at its free edge and folds over the spine (on the right, in a Hebrew book).
function turn(oldSpread, newSpread, dir) {
  // The effect chosen in the settings ("מעבר דף"): glide (the default), a book page, or none.
  const style = state?.turnStyle ?? 'slide';
  if (style === 'none') return Promise.resolve();
  if (style === 'slide') return slide(oldSpread, newSpread, dir);
  if (style === 'fold') return fold(oldSpread, newSpread, dir);
  const two = newSpread.children.length > 1;
  if (two && oldSpread.children.length > 1) return turnBook(oldSpread, newSpread, dir);
  return new Promise(resolve => {
    let leaf;
    if (dir > 0) {
      // Forward: the old (left, or only) page folds from left to right, revealing the new pages beneath.
      const from = two ? oldSpread.lastElementChild : oldSpread.firstElementChild;
      if (!from) return resolve();
      leaf = from.cloneNode(true);
      copyCanvas(from, leaf);
      leaf.classList.add('leaf', 'fwd');
      place(leaf, from);
    } else {
      // Back: the new (right, or only) page comes back over the spine.
      const target = newSpread.firstElementChild;
      if (!target) return resolve();
      leaf = target.cloneNode(true);
      copyCanvas(target, leaf);
      leaf.classList.add('leaf', 'back');
      if (two) leaf.classList.add('two');
      place(leaf, target);
    }
    if (dir > 0) oldSpread.remove(); // the new spread is already underneath
    else newSpread.style.visibility = 'hidden'; // the old pages stay in view until the leaf lands
    $('r-pages').append(leaf);
    const done = () => { newSpread.style.visibility = ''; leaf.remove(); resolve(); };
    leaf.addEventListener('animationend', done, { once: true });
    setTimeout(done, 900);
  });
}
// Glide: the new page slides in from the side, the old one out, flat and quick. In a Hebrew book the next page is
// to the left, so going forward the new page comes from the left (the same way a finger swipes it).
function slide(oldSpread, newSpread, dir) {
  const opts = { duration: 320, easing: 'cubic-bezier(.25, .8, .25, 1)' };
  const enter = dir > 0 ? '-100%' : '100%', leave = dir > 0 ? '100%' : '-100%';
  oldSpread.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${leave})`, opacity: .5 }], { ...opts, fill: 'forwards' });
  const a = newSpread.animate([{ transform: `translateX(${enter})` }, { transform: 'none' }], opts);
  return a.finished.catch(() => {});
}

// Folding page: the free edge of the page lifts and folds over towards the spine (on the right, in a Hebrew book),
// all flat, with a shadow along the fold. The flap shows the back of the paper, or with two pages side by side, the
// next right-hand page, which lands exactly in its place. Going back plays the same movement in reverse.
function fold(oldSpread, newSpread, dir) {
  return new Promise(resolve => {
    const host = $('r-pages'), hr = host.getBoundingClientRect();
    const fwd = dir > 0;
    const A = fwd ? oldSpread : newSpread, B = fwd ? newSpread : oldSpread; // before and after, going forward
    const box = el => { const r = el.getBoundingClientRect(); return { x: r.left - hr.left, y: r.top - hr.top, w: r.width, h: r.height }; };
    const two = A.children.length > 1 && B.children.length > 1;
    // In the spread, the first page is the right one (Hebrew order); the page that turns is the left one.
    const leafEl = A.lastElementChild, leaf = box(leafEl);
    const L = leaf.x, S = leaf.x + leaf.w, R = two ? box(A.firstElementChild).x + box(A.firstElementChild).w : S;
    const layer = (el, z) => {
      const c = el.cloneNode(true); copyCanvas(el, c);
      const b = box(el);
      Object.assign(c.style, { position: 'absolute', left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`, margin: 0, zIndex: z });
      host.append(c); return c;
    };
    const div = (z, css) => { const d = document.createElement('div'); Object.assign(d.style, { position: 'absolute', pointerEvents: 'none', zIndex: z, ...css }); host.append(d); return d; };
    const aRight = two ? layer(A.firstElementChild, 4) : null;
    const front = layer(leafEl, 5);
    const back = two ? layer(B.firstElementChild, 6) : div(6, { background: 'var(--page, #fff)', top: `${leaf.y}px`, height: `${leaf.h}px` });
    const backShade = div(7, { top: `${leaf.y}px`, height: `${Math.max(leaf.h, back.offsetHeight)}px` });
    const cast = div(3, { top: `${leaf.y}px`, height: `${leaf.h}px`, width: '28px', background: 'linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,.22))' });
    A.style.visibility = 'hidden';
    if (two) B.firstElementChild.style.visibility = 'hidden';
    const backBox = two ? box(B.firstElementChild) : null;
    const draw = p => {
      const e = p; // 0 = the page before, 1 = the page after
      const f = L + (S - L) * e, end = Math.min(2 * f - L, R);
      front.style.clipPath = `inset(0 0 0 ${f - L}px)`;
      if (two) {
        // The flap is the next right page, moved left by twice the distance of the fold from the spine.
        const x = 2 * f - S;
        back.style.left = `${x}px`;
        back.style.clipPath = `inset(0 ${Math.max(0, x + backBox.w - end)}px 0 ${Math.max(0, f - x)}px)`;
      } else Object.assign(back.style, { left: `${f}px`, width: `${Math.max(0, end - f)}px` });
      Object.assign(backShade.style, { left: `${f}px`, width: `${Math.max(0, end - f)}px`,
        background: 'linear-gradient(90deg, rgba(0,0,0,.28), rgba(0,0,0,.06) 18%, rgba(255,255,255,0) 45%, rgba(0,0,0,.10))' });
      cast.style.left = `${f - 28}px`;
      cast.style.opacity = String(Math.min(1, 4 * e * (1 - e) + .15));
      if (aRight) aRight.style.visibility = end >= R - .5 ? 'hidden' : '';
    };
    const ms = 340, t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / ms);
      const E = 1 - (1 - k) ** 3; // starts quickly, settles softly, in both directions
      draw(fwd ? E : 1 - E);
      if (k < 1) requestAnimationFrame(step);
      else {
        for (const el of [aRight, front, back, backShade, cast]) el?.remove();
        A.style.visibility = '';
        if (two) B.firstElementChild.style.visibility = '';
        resolve();
      }
    };
    draw(fwd ? 0 : 1);
    requestAnimationFrame(step);
  });
}

// Two pages side by side (phone or tablet lying sideways): turned like a real book, around the spine in the middle.
// Forward, the left page lifts and turns over to the right; its back is the new right page. Back, the right page
// turns over to the left; its back is the new left page. Until it lands, the page it will cover stays in view.
function turnBook(oldSpread, newSpread, dir) {
  return new Promise(resolve => {
    const fwd = dir > 0;
    const lifting = fwd ? oldSpread.lastElementChild : oldSpread.firstElementChild; // left page / right page
    const landing = fwd ? newSpread.firstElementChild : newSpread.lastElementChild; // new right page / new left page
    const staying = fwd ? oldSpread.firstElementChild : oldSpread.lastElementChild; // the old page under the landing spot
    const covered = fwd ? newSpread.firstElementChild : newSpread.lastElementChild;
    const host = $('r-pages');
    // Each face keeps its own page's real size (pages may differ in height), so nothing is stretched or jumps.
    const face = (src, back) => { const f = src.cloneNode(true); copyCanvas(src, f); f.classList.add('face'); if (back) f.classList.add('back'); Object.assign(f.style, { width: '100%', height: `${src.getBoundingClientRect().height}px`, margin: 0 }); return f; };
    const under = face(staying, false);
    under.classList.remove('face');
    place(under, staying);
    under.style.zIndex = 2;
    const leaf = document.createElement('div');
    leaf.className = `book-leaf ${fwd ? 'fwd' : 'back'}`;
    place(leaf, lifting);
    leaf.style.height = `${Math.max(lifting.getBoundingClientRect().height, landing.getBoundingClientRect().height)}px`;
    leaf.append(face(lifting, false), face(landing, true));
    oldSpread.remove();
    host.append(under, leaf);
    const done = () => { under.remove(); leaf.remove(); resolve(); };
    leaf.addEventListener('animationend', done, { once: true });
    setTimeout(done, 800);
  });
}

// A soft paper rustle, made on the spot (no sound file): a short burst of noise, shaped like a page sliding.
let audio = null;
function rustle() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime, len = 0.42, rate = audio.sampleRate;
    const buf = audio.createBuffer(1, Math.floor(rate * len), rate), data = buf.getChannelData(0);
    for (let k = 0; k < data.length; k++) {
      const x = k / data.length;
      // two swishes: the page lifting, then landing; brown-ish noise so it is not harsh
      const env = Math.exp(-((x - 0.18) ** 2) / 0.006) * 0.8 + Math.exp(-((x - 0.62) ** 2) / 0.02) * 0.55;
      data[k] = (Math.random() * 2 - 1) * env;
    }
    const src = audio.createBufferSource(); src.buffer = buf;
    const band = audio.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 0.7;
    band.frequency.setValueAtTime(1800, t); band.frequency.linearRampToValueAtTime(3600, t + len * 0.5); band.frequency.linearRampToValueAtTime(1400, t + len);
    const gain = audio.createGain(); gain.gain.value = 0.22;
    src.connect(band).connect(gain).connect(audio.destination);
    src.start(t);
  } catch { /* no sound on this phone: the page still turns */ }
}

function copyCanvas(from, to) {
  const a = from.querySelector('canvas'), b = to.querySelector('canvas');
  if (a && b) { b.width = a.width; b.height = a.height; b.getContext('2d').drawImage(a, 0, 0); }
}
function place(leaf, like) {
  const r = like.getBoundingClientRect(), h = $('r-pages').getBoundingClientRect();
  Object.assign(leaf.style, { position: 'absolute', left: `${r.left - h.left}px`, top: `${r.top - h.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: 0 });
}

// The part of the page shown. Without side notes (the default) every page gets the same frame, so the text stays
// the same size from page to page; the frame grows only where a page prints beyond it. Most pages print from about
// 33 to 795-805 points.
// [left, top, right, bottom] in PDF points: for תפילת שלמה the text column 56-540 and the print 30-806; another
// siddur gives its own (options.book.frame, e.g. data/rinat/book.json).
// A siddur in parts (the Tichlal of מן חקנא: book.parts = [[file, pages, frame]]) gives each part its own file and frame.
const partOf = n => {
  for (const p of state.book?.parts ?? []) { if (n <= p[1]) return [p, n]; n -= p[1]; }
  return [null, n];
};
// (book.frames: the frame of even and odd pages, when their columns differ, as in רינת ישראל)
const frame = e => partOf(e.n)[0]?.[2] ?? state.book?.frames?.[e.n % 2] ?? state.book?.frame ?? [56, 30, 540, 806];
const pageH = e => frame(e)[3] - frame(e)[1]; // the height of the frame of the page, in PDF points
// The file a page is in, and its number there.
const fileOf = n => { const [p, k] = partOf(n); return p ? [p[0], k] : [state.book?.file, n]; };

// The drawn page put in the common frame: from the top, the rest in the page colour; a page that prints more than
// the frame holds is made a little smaller to fit (centred).
function framed(content, scale, e) {
  const H = Math.round(pageH(e) * scale);
  if (content.height === H) return content;
  const f = document.createElement('canvas');
  f.width = content.width; f.height = H;
  const fx = f.getContext('2d', { alpha: false });
  fx.fillStyle = '#fff'; fx.fillRect(0, 0, f.width, H);
  if (content.height <= H) fx.drawImage(content, 0, 0);
  else { const k = H / content.height, w = content.width * k; fx.drawImage(content, (f.width - w) / 2, 0, w, H); }
  content.width = content.height = 0;
  return f;
}

// The top and bottom actually shown, in PDF points: from the first printed line to the last one, leaving out a part
// at the top or the bottom that is hidden today (a wide hidden box reaching the edge of the print).
function shown(e) {
  const c = state.crops[e.n - 1], [l, , r] = cropOf(e);
  let t = c[1], b = c[3];
  const hidden = e.first && (state.notToday ?? 'hide') === 'hide' ? [...layerOf(e).skips?.get(e.n) ?? []] : [];
  // Another siddur's printed notes (the halacha boxes of the Tichlal), covered while the side notes are off, are left
  // out like a part not said today, so the prayer fills the page.
  if (state.book && !state.margins) hidden.push(...c[6]);
  const wide = hidden.filter(h => h[2] - h[0] >= (r - l) * 0.5);
  for (let changed = true; changed;) {
    changed = false;
    for (const h of wide) {
      if (h[3] >= b - 14 && h[1] < b && h[1] > t + 40) { b = h[1]; changed = true; }
      if (h[1] <= t + 14 && h[3] > t && h[3] < b - 40) { t = h[3]; changed = true; }
    }
  }
  // Wide hidden parts in between (the Kedusha in the silent Amida, זכרנו outside the Ten Days...): cut out, keeping a
  // small gap. Never where something said today is painted.
  const said = layerOf(e).marks?.get(e.n) ?? [];
  const cut = [];
  for (const h of wide.filter(h => h[2] - h[0] >= (r - l) * 0.8).map(h => [Math.max(h[1], t) + 5, Math.min(h[3], b) - 5]).sort((x, y) => x[0] - y[0])) {
    if (h[1] - h[0] < 14 || said.some(m => m[1] < h[1] && m[3] > h[0])) continue;
    const last = cut.at(-1);
    if (last && h[0] <= last[1] + 10) last[1] = Math.max(last[1], h[1]); else cut.push(h);
  }
  return [t, b, cut];
}
const cutLength = cut => cut.reduce((a, [y0, y1]) => a + (y1 - y0), 0);
// The reminders and boxes of an entry: those of the chazan's repetition on its pages, otherwise the plan's own.
const layerOf = e => (e.chazara && state.plan.chazara) || state.plan;

function cropOf(e) {
  const n = e.n, c = state.crops[n - 1];
  if (state.margins) return c;
  // Sideways: exactly the text column (so no side note peeks in), widened for an addition said today that is
  // printed in the margin. Up and down: the same frame on every page.
  const [cl, ft, cr, fb] = frame(e);
  const keep = (layerOf(e).keep?.get(n) ?? []).filter(k => k[2] <= cl + 14 || k[0] >= cr - 14); // only those in a margin
  // The same width on every page (the text column of the siddur, 56-540): pages keep one size, the spine stays in one
  // place, and a turned page lands exactly where the next one is. Side notes there are covered.
  const l = Math.min(cl, ...keep.map(k => k[0] - 2)), r = Math.max(cr, ...keep.map(k => k[2] + 2));
  return [Math.max(0, l), Math.min(ft, c[1]), r, Math.max(fb, c[3])];
}

const label = e => state.idx.label(e.n) ?? `דף ${e.n}`;

function updateBars(list) {
  const s = state, first = list[0], last = list.at(-1);
  $('r-where').textContent = s.plan.segments[first.seg].title;
  const at = s.entries.indexOf(last) + 1;
  $('r-pos').textContent = `עמוד ${list.length > 1 ? `${label(first)}–${label(last)}` : label(first)}`;
  $('r-place').title = `${at} מתוך ${s.entries.length}`;
  $('r-prog').style.width = `${Math.round(at / s.entries.length * 100)}%`;
  $('r-prev').disabled = s.at === 0;
  $('r-next').disabled = s.at + step() >= s.entries.length;
  const notes = list.filter(e => e.first).flatMap(e => layerOf(e).notes?.get(e.n) ?? []);
  const box = $('r-notes');
  box.replaceChildren(...notes.map(t => Object.assign(document.createElement('div'), { textContent: t })));
  box.hidden = !notes.length;
  const why = s.plan.segments[first.seg].why;
  $('r-why').textContent = why;
  $('r-why').hidden = !why || first !== s.entries.find(e => e.seg === first.seg);
}

export const next = () => state && show(state.at + step(), 1);
export const prev = () => state && show(state.at - step(), -1);
// Where the reader is now: { segment, page } for the error report.
export const where = () => state && { segment: state.plan.segments[state.entries[state.at].seg].title, page: label(state.entries[state.at]) };

function fillPanel() {
  const { plan, idx } = state, p = $('r-panel');
  p.replaceChildren();
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
  const pg = n => el('span', { className: 'pg', textContent: idx.label(n) ? `עמ' ${idx.label(n)}` : '' });
  const go = k => () => { p.hidden = true; show(k, 0); };

  // Places to jump to: each section, and inside it the known places (anchors) that fall on its pages.
  p.append(el('h2', { textContent: 'מעבר מהיר' }));
  const ul = el('ul', { className: 'list card jumps' });
  const used = new Set();
  plan.segments.forEach((s, k) => {
    const startIdx = startOf(state.entries, k);
    ul.append(el('li', {}, el('button', { type: 'button', className: 'item', onclick: go(startIdx) }, el('span', { textContent: s.title }), pg(s.pages[0]))));
    for (const [n, name] of plan.anchors ?? []) {
      if (n === s.pages[0] || used.has(n) || !s.pages.includes(n)) continue;
      used.add(n);
      const at = state.entries.findIndex(e => (e.seg === k || e.also?.includes(k)) && e.n === n);
      ul.append(el('li', { className: 'sub' }, el('button', { type: 'button', className: 'item', onclick: go(at) }, el('span', { textContent: name }), pg(n))));
    }
  });
  p.append(ul);

  const rows = [...(plan.general ?? []).map(t => ({ t }))];
  for (const [n, texts] of plan.notes ?? []) for (const t of texts) rows.push({ t, n });
  if (rows.length) {
    p.append(el('h2', { textContent: 'מה אומרים היום' }));
    p.append(el('ul', { className: 'list card' }, ...rows.map(a => el('li', { className: 'plain' }, el('span', { className: 'say', textContent: a.t }), a.n ? pg(a.n) : null))));
    const say = { yellow: 'בצהוב', green: 'בירוק', blue: 'בכחול', pink: 'בוורוד' }[state.sayColor ?? 'yellow'];
    const not = { hide: 'מה שלא אומרים היום מוסתר', grey: 'מה שלא אומרים היום באפור', show: '' }[state.notToday ?? 'hide'];
    const legend = [say && `מה שאומרים היום מסומן ${say}`, not].filter(Boolean).join('. ');
    if (legend) p.append(el('p', { className: 'sub', textContent: `${legend}. אפשר לשנות בהגדרות.` }));
  }
  if (state.onReport) {
    p.append(el('h2', { textContent: 'מצאת טעות?' }));
    p.append(el('div', { className: 'card' },
      el('p', { className: 'sub', style: 'margin-top:0', textContent: 'שולח הודעה עם התפילה, התאריך ומספר העמוד שפתוח עכשיו.' }),
      el('button', { type: 'button', className: 'btn primary', textContent: 'דווח על טעות', onclick: () => state.onReport(where()) })));
  }
}

function setNight(on, save = true) {
  document.body.classList.toggle('night', on);
  $('r-night').setAttribute('aria-pressed', String(on));
  $('r-night').innerHTML = on ? ICONS.sun : ICONS.moon;
  if (save) state?.onNight?.(on);
}

export function closeReader() {
  if (state) for (const v of state.cache.values()) v.then(c => { c.width = c.height = 0; }, () => {});
  state = null;
  wakeLock?.release?.().catch(() => {});
  wakeLock = null;
  $('r-pages').replaceChildren();
  $('r-pages').classList.remove('zoomed');
  $('reader').hidden = true;
  $('reader').querySelector('.toast')?.remove();
  document.body.classList.remove('reading', 'night');
}

function toggleZoom(clientX, clientY) {
  const s = state;
  if (!s || s.busy) return;
  const host = $('r-pages'), sp = host.querySelector('.spread');
  let focus;
  if (s.zoom === 1 && sp) {
    const r = sp.getBoundingClientRect();
    focus = { x: Math.min(Math.max((clientX - r.left) / r.width, 0), 1), y: Math.min(Math.max((clientY - r.top) / r.height, 0), 1) };
  }
  s.zoom = s.zoom === 1 ? ZOOM : 1;
  show(s.at, 0, focus);
}

// ---- turning by touch, mouse and keyboard
(() => {
  const host = $('r-pages');
  let x0 = null, y0 = null, t0 = 0, multi = false, lastTap = 0, tapTimer = null;
  host.addEventListener('touchstart', e => {
    multi = e.touches.length > 1;
    if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); }
  }, { passive: true });
  host.addEventListener('touchend', e => {
    if (x0 === null || multi || (visualViewport?.scale ?? 1) > 1.05) { x0 = null; return; }
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    x0 = null;
    const zoomed = state?.zoom > 1;
    if (!zoomed && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - t0 < 800) {
      // In a Hebrew book the next page is reached by pulling from left to right.
      dx > 0 ? next() : prev();
      e.preventDefault();
    } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      e.preventDefault();
      tap(t.clientX, t.clientY);
    }
  });
  host.addEventListener('click', e => { if (!('ontouchstart' in window)) tap(e.clientX, e.clientY); });
  // One tap on the page edge turns the page; two quick taps zoom in or out.
  function tap(x, y) {
    const now = Date.now();
    if (now - lastTap < 320) { clearTimeout(tapTimer); lastTap = 0; toggleZoom(x, y); return; }
    lastTap = now;
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => {
      if (!state || state.zoom > 1 || (visualViewport?.scale ?? 1) > 1.05) return;
      const r = host.getBoundingClientRect();
      if (x < r.left + r.width * 0.3) next(); else if (x > r.left + r.width * 0.7) prev();
    }, 320);
  }
  document.addEventListener('keydown', e => {
    if (!state || !$('r-panel').hidden) return;
    if (e.key === 'ArrowLeft' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); next(); }
    if (e.key === 'ArrowRight' || e.key === 'PageUp') { e.preventDefault(); prev(); }
  });
  $('r-next').onclick = () => next();
  $('r-prev').onclick = () => prev();
  $('r-night').onclick = () => setNight(!document.body.classList.contains('night'));
  // Turning the phone: show the same place as one page or as a spread.
  let w = innerWidth, h = innerHeight, timer;
  addEventListener('resize', () => {
    if (innerWidth === w && Math.abs(innerHeight - h) < 120) return;
    w = innerWidth; h = innerHeight;
    clearTimeout(timer);
    timer = setTimeout(() => { if (state) { state.busy = false; show(state.at, 0); } }, 200);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state) keepAwake();
  });
})();
