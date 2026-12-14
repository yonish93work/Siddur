// The website "מן חקנא – הבית ליהדות תימן" (minhagane.com) shown inside the app, with the written permission of
// the site's builder: Tehillim, daily halacha, the Megillot, the Diwan, recordings and more. It needs the internet.
// The screen covers the app; the phone's back button, or the arrow, closes it.
const SITE = 'https://minhagane.com';

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false && k !== '') n.append(k);
  return n;
}

const CSS = `
.mh { position: fixed; inset: 0; z-index: 55; display: flex; flex-direction: column; background: #f6efdf; }
.mh-head { display: flex; align-items: center; gap: 8px; padding: calc(env(safe-area-inset-top) + 8px) 10px 8px; background: var(--navy, #0f2346); color: var(--brand-ink, #f7eedb); }
.mh-head b { flex: 1; text-align: center; font: 700 1.05rem var(--serif); color: var(--goldtext, #f3d27a); }
.mh-head small { display: block; font: 400 .72rem var(--sans); color: var(--brand-ink, #f7eedb); opacity: .75; }
.mh-btn { width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(232,196,106,.5); background: rgba(255,255,255,.06); color: inherit; display: grid; place-items: center; font: 700 1.1rem var(--sans); text-decoration: none; flex: none; }
.mh-frame { flex: 1; width: 100%; border: 0; background: #fff; }
.mh-off { flex: 1; display: grid; place-items: center; padding: 24px; text-align: center; font: 500 1rem var(--sans); color: #6b5f49; }
`;
let styled = false, open = null;
addEventListener('popstate', () => { if (open) { open.remove(); open = null; } });

// path: a page of the site, such as '/tehilim' or '/tikun2'
export function openMinhagane(path = '/') {
  if (!styled) { document.head.append(el('style', { textContent: CSS })); styled = true; }
  const url = SITE + path;
  const body = navigator.onLine
    ? el('iframe', { className: 'mh-frame', src: url, title: 'מן חקנא', allow: 'autoplay; fullscreen; clipboard-write', referrerPolicy: 'strict-origin-when-cross-origin' })
    : el('div', { className: 'mh-off', textContent: 'אתר "מן חקנא" צריך חיבור לאינטרנט. כשיהיה חיבור, אפשר לפתוח אותו כאן.' });
  const back = el('button', { type: 'button', className: 'mh-btn', ariaLabel: 'חזרה לאפליקציה', textContent: '→', onclick: () => history.back() });
  const out = el('a', { className: 'mh-btn', href: url, target: '_blank', rel: 'noopener', ariaLabel: 'פתיחה בדפדפן', title: 'פתיחה בדפדפן', textContent: '↗' });
  const screen = el('section', { className: 'mh', role: 'dialog', ariaLabel: 'מן חקנא' },
    el('header', { className: 'mh-head' }, back, el('b', {}, 'מן חקנא', el('small', { textContent: 'הבית ליהדות תימן · minhagane.com' })), out),
    body);
  open?.remove();
  open = screen;
  document.body.append(screen);
  history.pushState({ minhagane: true }, '');
}
