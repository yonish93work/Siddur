// Other siddurim the user can choose in the settings ("סידור"), besides תפילת שלמה (the PDF pages).
// Each one lives in its own folder and adds itself here with registerSiddur (see app/tichlal/index.js).
// With none registered, the app is exactly the תפילת שלמה app and the choice does not appear.
//
// A siddur gives: { name, nusach, openPrayer(prayer, info), renderBrowse(container, today), tile(key, today) }
//   openPrayer: open Shacharit / Mincha / Arvit for the day (info = dayInfo of that prayer's date)
//   renderBrowse: draw its table of contents in the "תוכן העניינים" tab (today = dayInfo of today, for what is said)
//   tile(key): a function that opens the quick-access button `key` (logic/tiles.js), or null to keep the PDF one
export const SIDDURIM = new Map();
export const registerSiddur = (id, siddur) => SIDDURIM.set(id, siddur);
// What the app lends a siddur: show(plan, startAt, resume, book) opens pages in the app's reader (page-turning, two
// pages sideways, the jump menu, resume, night mode, every reader setting). resume = { kind: 'book', siddur, ... }
// comes back to the siddur's reopen(resume) on "continue where I stopped". Filled in by main.js.
export const host = {};
