// Automatic scrolling, for reading a long text without touching the screen (חק לישראל, the library).
// autoScroll(home) gives the buttons: "גלילה אוטומטית" starts and stops, − and + change the speed (kept on the phone).
// It stops by itself at the end of the text and when the screen it was made in is left (home is no longer shown).
// A finger on the screen holds it; when the finger lifts it goes on from there. The screen stays on while it scrolls.
const SPEEDS = [10, 15, 22, 30, 40, 55, 75, 100, 135]; // pixels a second
const KEY = 'autoscroll';
// Speed 1 at first (the owner's choice); the speed chosen last is kept on the phone.
const load = () => { try { return Math.min(SPEEDS.length - 1, Math.max(0, +(localStorage.getItem(KEY) ?? 0))); } catch { return 0; } };
const CSS = `
.as { display: flex; align-items: center; gap: 6px; width: 100%; } /* a row of its own: the big button, and when on, − speed + */
.as .go { flex: 1; }
.as button { height: 40px; min-width: 40px; padding: 0 16px; border-radius: 99px; border: 1px solid var(--line, #e3d6bb); background: var(--card, #fff); color: inherit; font: 700 1rem var(--sans); white-space: nowrap; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
.as .go[aria-pressed=true] { background: var(--navy, #13284a); color: var(--goldtext, #f3d27a); border-color: transparent; }
.as .sp { padding: 0; width: 40px; font-size: 1.25rem; }
.as .sp, .as .lv { display: none; }
.as.on .sp, .as.on .lv { display: inline-block; }
.as .lv { min-width: 1.3em; text-align: center; font: 700 1rem var(--sans); color: var(--muted, #6c5a45); }
`;
let styled = false, running = null; // only one at a time

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}

export function autoScroll(home) {
  if (!styled) { document.head.append(el('style', { textContent: CSS })); styled = true; }
  let level = load(), on = false, last = 0, pos = null, hold = false, frame = 0, lock = null;
  const lv = el('span', { className: 'lv', textContent: String(level + 1), ariaLabel: 'מהירות' });
  const go = el('button', { type: 'button', className: 'go', textContent: '⇣ גלילה אוטומטית', ariaPressed: 'false', title: 'גלילה אוטומטית', onclick: () => (on ? stop() : start()) });
  const setLevel = d => () => { level = Math.min(SPEEDS.length - 1, Math.max(0, level + d)); lv.textContent = String(level + 1); try { localStorage.setItem(KEY, level); } catch { /* storage blocked */ } };
  const box = el('span', { className: 'as' }, go,
    el('button', { type: 'button', className: 'sp', textContent: '−', ariaLabel: 'לאט יותר', onclick: setLevel(-1) }), lv,
    el('button', { type: 'button', className: 'sp', textContent: '+', ariaLabel: 'מהר יותר', onclick: setLevel(1) }));

  const down = () => { hold = true; }, up = () => { hold = false; last = 0; pos = null; };
  function tick(t) {
    frame = 0;
    if (!on) return;
    if (!home.isConnected || home.offsetParent === null) { stop(); return; } // the screen was left
    if (last && !hold) {
      // Smooth: the place is kept as a fraction and set on every frame, so the phone moves it by its own fine pixels
      // (a third of a pixel on most phones) and not a whole pixel now and then.
      if (pos === null || Math.abs(scrollY - pos) > 3) pos = scrollY; // the user moved the page
      pos += SPEEDS[level] * Math.min(t - last, 100) / 1000;
      scrollTo({ top: pos, behavior: 'instant' });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) { stop(); return; } // the end
    }
    last = t;
    frame = requestAnimationFrame(tick);
  }
  function start() {
    running?.();
    on = true; last = 0; pos = null; running = stop;
    go.ariaPressed = 'true'; box.classList.add('on');
    addEventListener('touchstart', down, { passive: true }); addEventListener('touchend', up); addEventListener('touchcancel', up);
    navigator.wakeLock?.request('screen').then(l => { if (on) lock = l; else l.release(); }, () => {});
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    on = false; if (running === stop) running = null;
    go.ariaPressed = 'false'; box.classList.remove('on');
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    removeEventListener('touchstart', down); removeEventListener('touchend', up); removeEventListener('touchcancel', up);
    lock?.release?.().catch(() => {}); lock = null;
  }
  return box;
}
